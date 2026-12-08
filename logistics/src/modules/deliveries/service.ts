import { FastifyInstance } from 'fastify'
import {
  CourierStatus,
  DeliveryStatus,
  FleetTransportType,
  ParcelStatus,
  PhysicalVehicleStatus,
  VehicleType
} from '@prisma/client'
import {
  CancelDeliveryBody,
  StoreDeliveryBody,
  UpdateDeliveryBody
} from './schema.js'
import { storeFleetTransport } from '#modules/fleet-transports/service.js'
import { assertDeliveryTransition } from './state-machine.js'
import { queueAllocatorDelivery } from './utils/queue-allocator.js'

export async function generateDeliveryCode(
  fastify: FastifyInstance
): Promise<string> {
  const today = new Date()
  const year = today.getFullYear()
  const month = String(today.getMonth() + 1).padStart(2, '0')
  const day = String(today.getDate()).padStart(2, '0')

  const datePrefix = `DLV-${year}${month}${day}`

  const countToday = await fastify.prisma.delivery.count({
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

export async function indexDeliveries(
  fastify: FastifyInstance,
  facilityId: number
) {
  const facilityRaw = await getFacilityWithGeo(fastify, facilityId)

  const sectorsRaw = await getFacilitySectorsWithGeo(fastify, facilityId)

  const facility = { ...facilityRaw, sectors: sectorsRaw }
  const sectorIds = sectorsRaw.map((s) => s.id)

  if (sectorIds.length === 0) {
    return {
      facility,
      availableVehicles: [],
      queue: [],
      pendingParcels: []
    }
  }

  // Fetch available physical vehicles sorted by capacity (smallest first or largest first based on strategy)
  const physicalVehicles = await getAvailablePhysicalVehicles(
    fastify,
    facilityId
  )

  // Sort vehicles by capacity ascending so smaller vehicles (e.g. Motorcycles) are utilized first
  physicalVehicles.sort(
    (a, b) =>
      a.vehicleProfile.maxWeightCapacityG - b.vehicleProfile.maxWeightCapacityG
  )

  // Fetch all eligible parcels for delivery across these sectors, prioritized by FIFO (created_at ASC)
  const eligibleParcelsRaw: any[] = await fastify.prisma.$queryRaw`
    SELECT 
      p.id,
      p.tracking_number AS "trackingNumber",
      p.destination_sector_id AS "destinationSectorId",
      p.weight_grams AS "weightGrams",
      p.calculated_cbm AS "calculatedCbm",
      p.declared_value AS "declaredValue",
      p.status,
      p.created_at AS "createdAt",
      p.recipient_name AS "customerName",
      ST_AsGeoJSON(p.recipient_location)::json AS "location"
    FROM parcels p
    WHERE p.status = 'in_cargo'::parcel_status
      AND p.current_facility_id = ${facilityId}
      AND p.destination_facility_id = ${facilityId}
      AND p.manifest_id IS NOT NULL
      AND p.delivery_id IS NULL
      AND p.destination_sector_id = ANY(${sectorIds})
    ORDER BY p.destination_sector_id ASC, p.created_at ASC
  `

  // Group parcels by destination sector
  const parcelsBySector: Record<number, any[]> = {}
  eligibleParcelsRaw.forEach((p) => {
    if (!parcelsBySector[p.destinationSectorId]) {
      parcelsBySector[p.destinationSectorId] = []
    }
    parcelsBySector[p.destinationSectorId].push(p)
  })

  const queue = queueAllocatorDelivery(parcelsBySector, physicalVehicles)

  const pendingParcels = eligibleParcelsRaw.map((p) => ({
    ...p,
    location: p.location?.coordinates || null
  }))

  return {
    facility,
    availableVehicles: physicalVehicles,
    queue,
    pendingParcels
  }
}

export async function storeDelivery(
  fastify: FastifyInstance,
  facilityId: number,
  body: StoreDeliveryBody
) {
  const {
    sectorId,
    courierId,
    vehicleId,
    scheduledTime,
    parcelIds,
    currentWeightGrams,
    currentVolumeCbm
  } = body

  const sanitizedCourierId = !courierId || courierId === 0 ? null : courierId

  const result = await fastify.prisma.$transaction(async (tx) => {
    const fleetTransport = await storeFleetTransport(tx, {
      facilityId,
      courierId: sanitizedCourierId,
      vehicleId,
      scheduledTime: new Date(scheduledTime),
      scheduledFor: FleetTransportType.Delivery
    })

    const code = await generateDeliveryCode(fastify)
    const delivery = await tx.delivery.create({
      data: {
        sectorId,
        fleetTransportId: fleetTransport.id,
        code,
        currentWeightGrams,
        currentVolumeCbm
      }
    })

    await tx.deliveryLog.create({
      data: {
        deliveryId: delivery.id
      }
    })

    const updatedParcels = await tx.parcel.updateManyAndReturn({
      where: { id: { in: parcelIds } },
      data: { deliveryId: delivery.id }
    })

    return {
      delivery,
      fleetTransport,
      updatedParcels
    }
  })

  return {
    deliveryId: result.delivery.id,
    code: result.delivery.code,
    status: result.delivery.status,
    fleetTransport: result.fleetTransport,
    totalParcels: result.updatedParcels.length,
    currentWeightGrams: result.delivery.currentWeightGrams,
    currentVolumeCbm: result.delivery.currentVolumeCbm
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
        ...(body.currentWeightGrams !== undefined && {
          currentWeightGrams: body.currentWeightGrams
        }),
        ...(body.currentVolumeCbm !== undefined && {
          currentVolumeCbm: body.currentVolumeCbm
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
          status: body.status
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
    // Unassign parcels associated with this delivery
    await tx.parcel.updateMany({
      where: { deliveryId: delivery.id },
      data: { deliveryId: null }
    })

    // Delete delivery logs
    await tx.deliveryLog.deleteMany({
      where: { deliveryId: delivery.id }
    })

    // Delete the delivery record
    await tx.delivery.delete({
      where: { id: delivery.id }
    })

    // Optionally clean up the associated fleet transport if needed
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
        status: DeliveryStatus.Distributing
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
        status: DeliveryStatus.Completed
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
    // 1. Update Delivery status to Cancelled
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

    // 2. Create Delivery Log
    const reasonText = body?.reason ? ` Reason: ${body.reason}` : ''
    await tx.deliveryLog.create({
      data: {
        deliveryId: delivery.id,
        status: DeliveryStatus.Cancelled
      }
    })

    // 3. Release associated parcels back to hub queue (unassign deliveryId)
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
