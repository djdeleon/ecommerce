import { FastifyInstance } from 'fastify'
import {
  ContainerStatus,
  CourierStatus,
  DeliveryStatus,
  FleetTransport,
  FleetTransportType,
  ParcelStatus,
  PhysicalVehicleStatus,
  Prisma,
  UserRole,
  VehicleType
} from '@prisma/client'
import {
  AllocateDeliveryBody,
  CancelDeliveryBody,
  StoreDeliveryBody,
  UpdateDeliveryBody
} from './schema.js'
import { storeFleetTransport } from '#modules/fleet-transports/service.js'
import {
  assertDeliveryTransition,
  generateDeliveryEventDescription
} from './state-machine.js'
import { queueAllocatorDelivery } from './utils/queue-allocator.js'
import {
  calculateOsrmRoundtripRoute,
  CoordinatePoint
} from '#modules/routing/service.js'

export async function generateDeliveryCode(
  handler: Prisma.TransactionClient | FastifyInstance
): Promise<string> {
  const db = 'prisma' in handler ? handler.prisma : handler

  const today = new Date()
  const year = today.getFullYear()
  const month = String(today.getMonth() + 1).padStart(2, '0')
  const day = String(today.getDate()).padStart(2, '0')

  const datePrefix = `DLV-${year}${month}${day}`

  const countToday = await db.delivery.count({
    where: {
      code: {
        startsWith: datePrefix
      }
    }
  })

  const sequenceNumber = String(countToday + 1).padStart(3, '0')

  return `${datePrefix}-${sequenceNumber}`
}

export async function getFacilityWithGeo(
  fastify: FastifyInstance,
  facilityId: number
) {
  const [facilityRaw] = await fastify.prisma.$queryRaw<
    Array<{
      id: number
      name: string
      code: string
      address: string
      type: string
      parentId: number | null
      location: unknown
    }>
  >`
    SELECT id, name, code, address, type, parent_id AS "parentId", ST_AsGeoJSON(location)::json AS location
    FROM facilities WHERE id = ${facilityId}
  `
  return facilityRaw || null
}

export async function getFacilitySectorsWithGeo(
  fastify: FastifyInstance,
  facilityId: number
) {
  return await fastify.prisma.$queryRaw<
    Array<{
      id: number
      code: string
      facilityId: number
      zone: unknown
    }>
  >`
    SELECT id, code, facility_id AS "facilityId", ST_AsGeoJSON(zone)::json AS zone
    FROM sectors WHERE facility_id = ${facilityId}
  `
}

export async function getAvailablePhysicalVehicles(
  fastify: FastifyInstance,
  facilityId: number
) {
  return await fastify.prisma.physicalVehicle.findMany({
    where: {
      assignedFacilityId: facilityId,
      status: PhysicalVehicleStatus.Available,
      vehicleProfile: {
        type: {
          in: [VehicleType.Motorcycle, VehicleType.Van]
        }
      }
    },
    include: { vehicleProfile: true }
  })
}

export interface SectorAggregate {
  destinationSectorId: number
  totalCount: number
  totalWeightGrams: number
  totalCbm: number
  totalDeclaredValue: number
  parcelIds: number[]
}

export interface PhysicalVehicleWithProfile {
  id: number
  vehicleProfileId: number
  assignedFacilityId: number | null
  status: PhysicalVehicleStatus
  plateNumber: string
  vehicleProfile: {
    id: number
    maxWeightCapacityG: number
    maxUsableVolumeCbm: number
  }
}

async function getParcelsBySector(
  fastify: FastifyInstance,
  facilityId: number,
  sectorIds: number[]
) {
  if (sectorIds.length === 0) return []

  const pendingParcelsRaw = await fastify.prisma.$queryRaw<
    Array<{
      id: number
      trackingNumber: string
      destinationSectorId: number
      status: string
      weightGrams: number
      calculatedCbm: number
      declaredValue: number | string | null
      customerName: string
      location: { coordinates: [number, number] } | null
    }>
  >`
    SELECT 
      p.id, 
      p.tracking_number AS "trackingNumber", 
      p.destination_sector_id AS "destinationSectorId",
      p.weight_grams AS "weightGrams",
      p.calculated_cbm AS "calculatedCbm",
      p.declared_value AS "declaredValue",
      p.recipient_name AS "customerName",
      p.status,
      p.created_at AS "createdAt",
      ST_AsGeoJSON(p.recipient_location)::json AS "location" 
    FROM parcels p
    WHERE p.status = 'arrived_at_destination_hub'::parcel_status
      AND p.current_facility_id = ${facilityId}
      AND p.destination_facility_id = ${facilityId}
      AND p.manifest_id IS NOT NULL
      AND p.delivery_id IS NULL
      AND p.destination_sector_id = ANY(${sectorIds})
    ORDER BY p.destination_sector_id ASC, p.created_at ASC
  `

  return pendingParcelsRaw.map((p) => ({
    ...p,
    location: p.location?.coordinates || null
  }))
}

export interface FacilitySectorParcelResult {
  facility: {
    id: number
    name: string
    code: string
    address: string
    type: string
    parentId: number | null
    location: object
  }
  sectors: Array<{
    sectorId: number
    sectorCode: string
    parcels: Array<{
      id: number
      trackingNumber: string
      status: string
      location: object
    }>
  }>
}

export async function getFacilityWithSectorsAndParcels(
  fastify: FastifyInstance,
  facilityId: number
) {
  const [result] = await fastify.prisma.$queryRaw<
    Array<FacilitySectorParcelResult>
  >`
    SELECT 
      json_build_object(
        'id', f.id,
        'name', f.name,
        'code', f.code,
        'address', f.address,
        'type', f.type,
        'parentId', f.parent_id,
        'location', ST_AsGeoJSON(f.location)::json
      ) AS facility,
      COALESCE(
        json_agg(
          json_build_object(
            'sectorId', s.id,
            'sectorCode', s.code,
            'parcels', COALESCE(
              (
                SELECT json_agg(
                  json_build_object(
                    'id', p.id,
                    'trackingNumber', p.tracking_number,
                    'status', CASE p.status::text
                      WHEN 'offloaded' THEN 'Offloaded'
                      ELSE p.status::text
                    END,
                    'location', ST_AsGeoJSON(p.recipient_location)::json
                  )
                )
                FROM parcels p
                WHERE p.current_sector_id = s.id 
                  AND p.destination_sector_id = s.id
                  AND p.current_facility_id = f.id
                  AND p.destination_facility_id = f.id
                  AND p.status = 'offloaded'::parcel_status
              ),
              '[]'
            )
          )
        ) FILTER (WHERE s.id IS NOT NULL),
        '[]'
      ) AS sectors
    FROM facilities f
    LEFT JOIN sectors s ON s.facility_id = f.id
    WHERE f.id = ${facilityId}
    GROUP BY f.id, f.name, f.code, f.address, f.type, f.parent_id, f.location
  `

  return result || null
}

export async function indexDeliveries(
  fastify: FastifyInstance,
  facilityId: number
) {
  const facility = await getFacilityWithSectorsAndParcels(fastify, facilityId)

  if (!facility) {
    throw new Error(`Facility with ID ${facilityId} not found.`)
  }

  const sectorIds = facility.sectors.map((s) => s.sectorId)

  const deliveries = await fastify.prisma.delivery.findMany({
    where: { sectorId: { in: sectorIds } }
  })

  return {
    facility,
    deliveries
  }
}

export async function createDelivery(
  fastify: FastifyInstance,
  facilityId: number
) {
  const facility = await fastify.prisma.facility.findUniqueOrThrow({
    where: { id: facilityId },
    include: {
      sectors: true,
      vehicles: {
        where: {
          status: PhysicalVehicleStatus.Available,
          vehicleProfile: { type: VehicleType.Motorcycle }
        }
      },
      users: {
        where: { assignedFacilityId: facilityId, role: UserRole.Courier }
      }
    }
  })

  return {
    sectors: facility.sectors,
    availableMotorcycles: facility.vehicles,
    availableCouriers: facility.users
  }
}

export async function storeDelivery(
  fastify: FastifyInstance,
  facilityId: number,
  body: StoreDeliveryBody
) {
  const { sectorId, courierId, vehicleId, scheduledTime } = body

  const sanitizedCourierId = !courierId || courierId === 0 ? null : courierId

  const result = await fastify.prisma.$transaction(async (tx) => {
    const fleetTransport = await storeFleetTransport(tx, {
      facilityId,
      courierId: sanitizedCourierId,
      vehicleId,
      scheduledTime: new Date(scheduledTime),
      scheduledFor: FleetTransportType.Delivery
    })

    const sectorParcels = await tx.sector.findUniqueOrThrow({
      where: { id: sectorId },
      include: { destinationParcels: true }
    })

    const motorcycle = await tx.physicalVehicle.findUniqueOrThrow({
      where: { id: vehicleId },
      include: { vehicleProfile: true }
    })

    const {
      totalWeightGrams,
      totalVolumeCbm,
      totalDeclaredValue,
      totalParcels,
      allocatedParcels
    } = queueAllocatorDelivery(sectorParcels.destinationParcels, motorcycle)

    const delivery = await tx.delivery.create({
      data: {
        sectorId,
        fleetTransportId: fleetTransport.id,
        code: await generateDeliveryCode(fastify),
        totalWeightGrams,
        totalVolumeCbm,
        totalDeclaredValue,
        totalParcels
      },
      include: { sector: true }
    })
    await tx.deliveryLog.create({
      data: {
        deliveryId: delivery.id,
        status: DeliveryStatus.Scheduled,
        description: generateDeliveryEventDescription({
          status: DeliveryStatus.Scheduled
        })
      }
    })

    const parcelIds = allocatedParcels.map((parcel) => parcel.id)
    const parcels = await tx.parcel.updateManyAndReturn({
      where: {
        id: {
          in: parcelIds
        }
      },
      data: {
        deliveryId: delivery.id
      }
    })

    const facilityCoordinates: any = await tx.$queryRaw`
      SELECT ST_X(location::geometry) as lng, ST_Y(location::geometry) as lat
      FROM facilities WHERE id = ${facilityId}
    `.catch(() => [])

    const origin: CoordinatePoint = {
      lng: Number(facilityCoordinates[0]?.lng) || 121.04,
      lat: Number(facilityCoordinates[0]?.lat) || 14.5
    }

    const storeIds = [
      ...new Set(
        parcels.map((p) => p.storeId).filter((id): id is number => Boolean(id))
      )
    ]

    let stops: CoordinatePoint[] = []
    if (storeIds.length > 0) {
      const storesRaw: any = await tx.$queryRaw`
            SELECT id, ST_X(location::geometry) as lng, ST_Y(location::geometry) as lat
            FROM stores WHERE id = ANY(${storeIds})
          `.catch(() => [])

      stops = storesRaw
        .filter((s: any) => s.lng != null && s.lat != null)
        .map((s: any) => ({ lng: Number(s.lng), lat: Number(s.lat) }))
    }

    return {
      delivery,
      parcels,
      fleetTransport,
      origin,
      stops
    }

    /**
     * Why ContainerBarcodes?
     * Why not simply Parcels that are aggregated to a specific Facility Sector?
     * - The reason is to have a one state change approach. Changing the state to OutForDelivery
     * - - Alright, that makes sense. Why many containers? Why not just one?
     * - - one delivery one container barcode.
     * - - - This means, we have to adjust the Delivery Queue Allocator
     * - - - - This time it is clearer, because when the motorcycle hits the max capacity, this is set as one Queue Entry for a Sector
     * - - - - - We don't have to consider creating the Container Barcode yet, we can do this in the delivery STORE endpoint.
     * - - - - - But what about the Container?
     *           - I think the Container doesn't need to have relationship to the system Queue Allocator.
     *            - Yeah and we can simply allow manager to manually select parcels in a Sector
     *           - THE CONTAINER BIN IS JUST FOR PHYSICAL IMAGINATION BUT I CAN BE IGNORE WHEN DEALING WITH THE QUEUE ALLOCATOR.
     *            - It is just for parcels to have a place to be organized based on their Sector.
     *            - - THIS MEANS to connect this to the prisma schema, the targetSectorId can be used to the Delivery Store sectorId field
     *                - and we can ignore the maxWeight and maxVolume of the Container Bins in its Container Profile
     * TO CONCLUDE: TODO
     * - containerBarcode generation is in the Delivery Store Endpoint
     * - Nothing to change in the schema design.
     * - Rework on the Delivery Index and Delivery Queue Allocator
     * - - we can get the parcels by facility Sectors and simply do the Queue Allocator for Motorcycle Vehicles.
     * - - - Rework on the delivery queue allocator
     * - - - Put the deliveries.test.ts back to GREEN STATE
     * - Work on the Audit Trail (Delivery Log) and other models. TODO: Rest of the other Logs
     * - - Make sure that every store, update and state changes, there is assertions to it.
     */
  })

  let finalFleetTransport: FleetTransport = result.fleetTransport

  if (!finalFleetTransport.route && result.stops.length > 0) {
    const osrmRoute = await calculateOsrmRoundtripRoute(
      result.origin,
      result.stops
    )

    if (osrmRoute?.geometry) {
      finalFleetTransport = await fastify.prisma.fleetTransport.update({
        where: { id: finalFleetTransport.id },
        data: { route: osrmRoute.geometry },
        include: { vehicle: { include: { vehicleProfile: true } } }
      })
    }
  }

  return {
    delivery: {
      ...result.delivery,
      fleetTransport: finalFleetTransport
    },
    parcels: result.parcels,
    totalWeightGrams: result.delivery.totalWeightGrams,
    totalVolumeCbm: result.delivery.totalVolumeCbm,
    totalDeclaredValue: result.delivery.totalDeclaredValue,
    totalParcels: result.delivery.totalParcels
  }
}

export async function showDelivery(fastify: FastifyInstance, code: string) {
  const delivery = await fastify.prisma.delivery.findUnique({
    where: { code },
    include: {
      sector: {
        include: {
          barangays: true
        }
      },
      fleetTransport: {
        include: {
          vehicle: {
            include: { vehicleProfile: true }
          },
          courier: {
            include: { user: true }
          }
        }
      },
      parcels: {
        include: {
          recipientBarangay: true
        }
      },
      logs: true
    }
  })

  if (!delivery) {
    const error = new Error(
      `Delivery with code '${code}' not found.`
    ) as Error & { statusCode: number }
    error.statusCode = 404
    throw error
  }

  return delivery
}

export async function updateDelivery(
  fastify: FastifyInstance,
  code: string,
  body: UpdateDeliveryBody
) {
  const delivery = await fastify.prisma.delivery.findUnique({
    where: { code }
  })

  if (!delivery) {
    const error = new Error(
      `Delivery with code '${code}' not found.`
    ) as Error & { statusCode: number }
    error.statusCode = 404
    throw error
  }

  const updatedDelivery = await fastify.prisma.$transaction(async (tx) => {
    const result = await tx.delivery.update({
      where: { code },
      data: {
        ...(body.sectorId && { sectorId: body.sectorId }),
        ...(body.status && { status: body.status }),
        ...(body.totalWeightGrams !== undefined && {
          totalWeightGrams: body.totalWeightGrams
        }),
        ...(body.totalVolumeCbm !== undefined && {
          totalVolumeCbm: body.totalVolumeCbm
        })
      },
      include: {
        sector: true,
        fleetTransport: {
          include: {
            vehicle: { include: { vehicleProfile: true } },
            courier: { include: { user: true } }
          }
        },
        parcels: true
      }
    })

    if (body.status && body.status !== delivery.status) {
      await tx.deliveryLog.create({
        data: {
          deliveryId: result.id,
          status: body.status,
          description: generateDeliveryEventDescription({ status: body.status })
        }
      })
    }

    return result
  })

  return updatedDelivery
}

export async function deleteDelivery(fastify: FastifyInstance, code: string) {
  const delivery = await fastify.prisma.delivery.findUnique({
    where: { code },
    include: { fleetTransport: true }
  })

  if (!delivery) {
    const error = new Error(
      `Delivery with code '${code}' not found.`
    ) as Error & { statusCode: number }
    error.statusCode = 404
    throw error
  }

  await fastify.prisma.$transaction(async (tx) => {
    await tx.parcel.updateMany({
      where: { deliveryId: delivery.id },
      data: { deliveryId: null }
    })

    await tx.deliveryLog.deleteMany({
      where: { deliveryId: delivery.id }
    })

    await tx.delivery.delete({
      where: { id: delivery.id }
    })

    if (delivery.fleetTransportId) {
      await tx.fleetTransport
        .delete({
          where: { id: delivery.fleetTransportId }
        })
        .catch(() => {
          // Ignore if constrained or already handled
        })
    }
  })

  return true
}

export async function distributeDelivery(
  fastify: FastifyInstance,
  code: string
) {
  const delivery = await fastify.prisma.delivery.findUnique({
    where: { code },
    include: {
      fleetTransport: {
        include: { vehicle: true, courier: true }
      },
      parcels: true
    }
  })

  if (!delivery) {
    const error = new Error(
      `Delivery with code '${code}' not found.`
    ) as Error & { statusCode: number }
    error.statusCode = 404
    throw error
  }

  if (
    delivery.status === DeliveryStatus.Distributing ||
    delivery.status === DeliveryStatus.Completed
  ) {
    const error = new Error(
      `Delivery is already in '${delivery.status}' state.`
    ) as Error & { statusCode: number }
    error.statusCode = 400
    throw error
  }

  assertDeliveryTransition(delivery.status, DeliveryStatus.Distributing, code)

  const result = await fastify.prisma.$transaction(async (tx) => {
    const updatedDelivery = await tx.delivery.update({
      where: { code },
      data: { status: DeliveryStatus.Distributing },
      include: {
        sector: true,
        fleetTransport: {
          include: {
            vehicle: { include: { vehicleProfile: true } },
            courier: { include: { user: true } }
          }
        },
        parcels: true
      }
    })

    await tx.deliveryLog.create({
      data: {
        deliveryId: delivery.id,
        status: DeliveryStatus.Distributing,
        description: generateDeliveryEventDescription({
          status: DeliveryStatus.Distributing,
          totalParcels: delivery.totalParcels,
          currentWeightGrams: delivery.totalWeightGrams
        })
      }
    })

    if (delivery.parcels.length > 0) {
      await tx.parcel.updateMany({
        where: { deliveryId: delivery.id },
        data: {
          status: ParcelStatus.OutForDelivery,
          assignedCourierId: delivery.fleetTransport?.courierId ?? null
        }
      })

      for (const parcel of delivery.parcels) {
        await tx.parcelLog.create({
          data: {
            parcelId: parcel.id,
            status: ParcelStatus.OutForDelivery,
            description: `Parcel out for delivery under delivery run ${code}`,
            courierId: delivery.fleetTransport?.courierId ?? null
          }
        })
      }
    }

    // Update Vehicle status to InTransit
    if (delivery.fleetTransport?.vehicleId) {
      await tx.physicalVehicle.update({
        where: { id: delivery.fleetTransport.vehicleId },
        data: { status: PhysicalVehicleStatus.InTransit }
      })
    }

    // Update Courier status to Busy
    if (delivery.fleetTransport?.courierId) {
      await tx.courier.update({
        where: { id: delivery.fleetTransport.courierId },
        data: { status: CourierStatus.Busy }
      })
    }

    return updatedDelivery
  })

  return result
}

export async function completeDelivery(fastify: FastifyInstance, code: string) {
  const delivery = await fastify.prisma.delivery.findUnique({
    where: { code },
    include: {
      fleetTransport: {
        include: { vehicle: true, courier: true }
      },
      parcels: true
    }
  })

  if (!delivery) {
    const error = new Error(
      `Delivery with code '${code}' not found.`
    ) as Error & { statusCode: number }
    error.statusCode = 404
    throw error
  }

  if (delivery.status === DeliveryStatus.Completed) {
    const error = new Error(
      `Delivery with code '${code}' is already completed.`
    ) as Error & { statusCode: number }
    error.statusCode = 400
    throw error
  }

  assertDeliveryTransition(delivery.status, DeliveryStatus.Completed, code)

  const totalParcels = await fastify.prisma.parcel.aggregate({
    where: { deliveryId: delivery.id },
    _count: { id: true }
  })
  const totalPickedUpParcels = await fastify.prisma.parcel.aggregate({
    where: { deliveryId: delivery.id, status: ParcelStatus.Delivered },
    _count: { id: true }
  })
  const remainingParcels =
    totalParcels._count.id - totalPickedUpParcels._count.id
  if (remainingParcels > 0) {
    const error = new Error(
      `Delivery cannot be completed. There are ${remainingParcels} parcels left...`
    ) as Error & { statusCode: number }
    error.statusCode = 400
    throw error
  }

  const result = await fastify.prisma.$transaction(async (tx) => {
    const updatedDelivery = await tx.delivery.update({
      where: { code },
      data: { status: DeliveryStatus.Completed },
      include: {
        sector: true,
        fleetTransport: {
          include: {
            vehicle: { include: { vehicleProfile: true } },
            courier: { include: { user: true } }
          }
        },
        parcels: true
      }
    })

    await tx.deliveryLog.create({
      data: {
        deliveryId: delivery.id,
        status: DeliveryStatus.Completed,
        description: await generateDeliveryEventDescription({
          status: DeliveryStatus.Completed,
          totalDelivered: delivery.totalParcels
        })
      }
    })

    if (delivery.fleetTransport?.vehicleId) {
      await tx.physicalVehicle.update({
        where: { id: delivery.fleetTransport.vehicleId },
        data: { status: PhysicalVehicleStatus.Available }
      })
    }

    if (delivery.fleetTransport?.courierId) {
      await tx.courier.update({
        where: { id: delivery.fleetTransport.courierId },
        data: { status: CourierStatus.Available }
      })
    }

    return updatedDelivery
  })

  return result
}

export async function cancelDelivery(
  fastify: FastifyInstance,
  code: string,
  body?: CancelDeliveryBody
) {
  const delivery = await fastify.prisma.delivery.findUnique({
    where: { code },
    include: {
      fleetTransport: {
        include: { vehicle: true, courier: true }
      },
      parcels: true
    }
  })

  if (!delivery) {
    const error = new Error(
      `Delivery with code '${code}' not found.`
    ) as Error & { statusCode: number }
    error.statusCode = 404
    throw error
  }

  assertDeliveryTransition(delivery.status, DeliveryStatus.Cancelled, code)

  if (delivery.status === DeliveryStatus.Cancelled) {
    const error = new Error(
      `Delivery with code '${code}' is already cancelled.`
    ) as Error & { statusCode: number }
    error.statusCode = 400
    throw error
  }

  if (delivery.status === DeliveryStatus.Completed) {
    const error = new Error(`Cannot cancel a completed delivery.`) as Error & {
      statusCode: number
    }
    error.statusCode = 400
    throw error
  }

  const result = await fastify.prisma.$transaction(async (tx) => {
    const updatedDelivery = await tx.delivery.update({
      where: { code },
      data: { status: DeliveryStatus.Cancelled },
      include: {
        sector: true,
        fleetTransport: {
          include: {
            vehicle: { include: { vehicleProfile: true } },
            courier: { include: { user: true } }
          }
        },
        parcels: true
      }
    })

    const reasonText = body?.reason ? ` Reason: ${body.reason}` : ''
    await tx.deliveryLog.create({
      data: {
        deliveryId: delivery.id,
        status: DeliveryStatus.Cancelled,
        description: generateDeliveryEventDescription({
          status: DeliveryStatus.Cancelled,
          reason: reasonText
        })
      }
    })

    if (delivery.parcels.length > 0) {
      await tx.parcel.updateMany({
        where: { deliveryId: delivery.id },
        data: {
          deliveryId: null,
          status: ParcelStatus.ArrivedAtDestinationHub,
          assignedCourierId: null
        }
      })

      for (const parcel of delivery.parcels) {
        await tx.parcelLog.create({
          data: {
            parcelId: parcel.id,
            status: ParcelStatus.ArrivedAtDestinationHub,
            description: `Delivery ${code} cancelled.${reasonText} Parcel returned to destination hub queue.`
          }
        })
      }
    }

    // 4. Free up Vehicle status back to Available
    if (delivery.fleetTransport?.vehicleId) {
      await tx.physicalVehicle.update({
        where: { id: delivery.fleetTransport.vehicleId },
        data: { status: PhysicalVehicleStatus.Available }
      })
    }

    // 5. Free up Courier status back to Available
    if (delivery.fleetTransport?.courierId) {
      await tx.courier.update({
        where: { id: delivery.fleetTransport.courierId },
        data: { status: CourierStatus.Available }
      })
    }

    return updatedDelivery
  })

  return result
}

export async function allocateDelivery(
  fastify: FastifyInstance,
  facilityId: number,
  body: AllocateDeliveryBody
) {
  const { sectorId, vehicleId } = body

  return await fastify.prisma.$transaction(async (tx) => {
    const sectorParcels = await tx.sector.findUniqueOrThrow({
      where: { id: sectorId, facilityId },
      include: { destinationParcels: true }
    })
    const { destinationParcels, ...sector } = sectorParcels

    const motorcycle = await tx.physicalVehicle.findUniqueOrThrow({
      where: { id: vehicleId, assignedFacilityId: facilityId },
      include: { vehicleProfile: true }
    })

    const {
      totalWeightGrams,
      totalVolumeCbm,
      totalDeclaredValue,
      totalParcels,
      allocatedParcels
    } = queueAllocatorDelivery(destinationParcels, motorcycle)

    const maxWeight = motorcycle.vehicleProfile.maxWeightCapacityG
    const maxVolume =
      motorcycle.vehicleProfile.maxUsableVolumeCbm *
      (motorcycle.vehicleProfile.allocationVolumeTarget ?? 1.0)

    const weightPercentage = (totalWeightGrams / maxWeight) * 100
    const volumePercentage = (totalVolumeCbm / maxVolume) * 100
    const maxPercentage = Math.max(weightPercentage, volumePercentage)

    let thresholdStatus: 'PARTIAL' | 'FULL' = 'PARTIAL'
    if (maxPercentage >= 100) {
      thresholdStatus = 'FULL'
    } else if (maxPercentage >= 85) {
      thresholdStatus = 'PARTIAL' // or close to full
    }

    const totalWeightKg = totalWeightGrams / 1000
    const totalMaxWeightKg = maxWeight / 1000

    const displayBar = `${totalWeightKg.toLocaleString()}kg / ${totalMaxWeightKg.toLocaleString()}kg (${maxPercentage.toFixed(1)}%)`

    return {
      status: thresholdStatus,
      metrics: {
        totalWeightGrams,
        maxWeightCapacityG: maxWeight,
        currentCbm: Number(totalVolumeCbm.toFixed(4)),
        maxCbm: Number(maxVolume.toFixed(4)),
        utilizationPercentage: Number(maxPercentage.toFixed(1))
      },
      sector,
      totalParcels,
      totalDeclaredValue,
      displayBar,
      parcels: allocatedParcels
    }
  })
}
