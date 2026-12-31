// ... existing code ...
import { FastifyInstance } from 'fastify'
import {
  FleetTransportType,
  ContainerStatus,
  PhysicalVehicleStatus,
  VehicleType,
  ParcelStatus,
  Prisma,
  UserRole
} from '@prisma/client'
import { StoreLinehaulBody, UpdateLinehaulBody } from './schema.js'
import { storeFleetTransport } from '#modules/fleet-transports/service.js'
import { generateParcelEventDescription } from '#modules/parcels/state-machine.js'

export async function generateLinehaulCode(
  handler: Prisma.TransactionClient | FastifyInstance
): Promise<string> {
  const db = 'prisma' in handler ? handler.prisma : handler

  const today = new Date()
  const year = today.getFullYear()
  const month = String(today.getMonth() + 1).padStart(2, '0')
  const day = String(today.getDate()).padStart(2, '0')

  const datePrefix = `LNH-${year}${month}${day}`

  const countToday = await db.linehaul.count({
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
      connectedFacilities: Array<{
        id: number
        name: string
        code: string
        location: unknown
        networkLeg: {
          id: number
          laneCode: string
          distanceMtr: number
          route: unknown
          baseTransitDuration: number
          mode: string
          vehicleProfile: string
        } | null
      }>
    }>
  >`
      SELECT 
        f.id, 
        f.name, 
        f.code, 
        f.address, 
        f.type, 
        f.parent_id AS "parentId", 
        ST_AsGeoJSON(f.location)::json AS location,
        COALESCE(
          json_agg(
            (
              SELECT json_build_object(
                'id', cff.id,
                'name', cff.name,
                'code', cff.code,
                'location', ST_AsGeoJSON(cff.location)::json,
                'networkLeg', (
                  SELECT json_build_object(
                    'id', nl.id,
                    'laneCode', nl.lane_code,
                    'route', nl.route,
                    'distanceMtr', nl.distance_mtr,
                    'baseTransitDuration', nl.base_transit_duration,
                    'mode', nl.mode,
                    'vehicleProfile', nl.vehicle_profile
                  )
                  FROM network_legs nl
                  WHERE nl.source_facility_id = f.id 
                    AND nl.destination_facility_id = cff.id
                  LIMIT 1
                )
              )
              FROM facilities cff
              WHERE cf.connected_to_facility_id = cff.id
            )
          ) FILTER (WHERE cf.id IS NOT NULL), 
          '[]'::json
        ) AS "connectedFacilities"
      FROM facilities f
      JOIN connected_facilities cf ON f.id = cf.facility_id
      WHERE f.id = ${facilityId}
      GROUP BY f.id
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
          in: [VehicleType.Truck, VehicleType.Van]
        }
      }
    },
    include: { vehicleProfile: true }
  })
}

export async function indexLinehauls(
  fastify: FastifyInstance,
  facilityId: number
) {
  const facilityRaw = await getFacilityWithGeo(fastify, facilityId)

  const linehauls = await fastify.prisma.linehaul.findMany({
    where: { facilityId }
  })

  return {
    ...facilityRaw,
    linehauls
  }
}

export async function storeLinehaul(
  fastify: FastifyInstance,
  facilityId: number,
  body: StoreLinehaulBody
) {
  const {
    connectedToFacilityId,
    courierId,
    vehicleId,
    scheduledTime,
    containerBarcodeIds
  } = body

  const sanitizedCourierId = !courierId || courierId === 0 ? null : courierId

  const networkLeg = await fastify.prisma.networkLeg.findFirstOrThrow({
    where: {
      sourceFacilityId: facilityId,
      destinationFacilityId: connectedToFacilityId
    }
  })

  const result = await fastify.prisma.$transaction(async (tx) => {
    const fleetTransport = await storeFleetTransport(tx, {
      facilityId,
      courierId: sanitizedCourierId,
      vehicleId,
      networkLegId: networkLeg.id,
      scheduledTime: new Date(scheduledTime),
      scheduledFor: FleetTransportType.Linehaul
    })

    const containerBarcodes = await Promise.all(
      containerBarcodeIds.map((barcodeId) =>
        tx.containerBarcode.update({
          where: { id: barcodeId },
          data: { fleetTransportId: fleetTransport.id, status: ContainerStatus.InCargo },
          include: { parcels: true }
        })
      )
    )

    let runningTotalWeightGrams = 0
    let runningTotalVolumeCbm = 0
    let runningTotalDeclaredValue = 0
    let runningTotalParcels = 0

    const linehaul = await tx.linehaul.create({
      data: {
        facilityId,
        fleetTransportId: fleetTransport.id,
        code: await generateLinehaulCode(tx)
      }
    })

    for (const barcode of containerBarcodes) {
      runningTotalWeightGrams += barcode.totalWeightGrams
      runningTotalVolumeCbm += barcode.totalVolumeCbm
      runningTotalDeclaredValue += Number(barcode.totalDeclaredValue)
      runningTotalParcels += barcode.totalParcels
      const parcelIds = barcode.parcels.map((p) => p.id)

      if (parcelIds && parcelIds.length) {
        await tx.parcel.updateMany({
          where: { id: { in: parcelIds } },
          data: {
            status: ParcelStatus.InCargo,
            linehaulId: linehaul.id
          }
        })

        await tx.parcelLog.createMany({
          data: parcelIds.map((parcelId) => ({
            parcelId,
            status: ParcelStatus.InCargo,
            facilityId: fleetTransport.facilityId,
            description: generateParcelEventDescription({
              status: ParcelStatus.InCargo,
              hubName: fleetTransport.facility.name
            })
          }))
        })
      }
    }

    const updatedLinehaul = await tx.linehaul.update({
      where: { id: linehaul.id },
      data: {
        fleetTransportId: fleetTransport.id,
        code: await generateLinehaulCode(tx),
        totalWeightGrams: runningTotalWeightGrams,
        totalVolumeCbm: runningTotalVolumeCbm,
        totalDeclaredValue: runningTotalDeclaredValue,
        totalParcels: runningTotalParcels,
        totalBarcodes: containerBarcodes.length
      },
      include: { parcels: true }
    })

    const updatedContainerBarcodes = await tx.containerBarcode.findMany({
      where: { id: { in: containerBarcodeIds } },
      include: { parcels: true }
    })

    return {
      updatedLinehaul,
      fleetTransport,
      updatedContainerBarcodes
    }
  })

  return {
    ...result.updatedLinehaul,
    fleetTransport: result.fleetTransport,
    containerBarcodes: result.updatedContainerBarcodes
  }
}

export async function showLinehaul(fastify: FastifyInstance, code: string) {
  const linehaul = await fastify.prisma.linehaul.findUnique({
    where: { code },
    include: {
      fleetTransport: {
        include: {
          vehicle: {
            include: { vehicleProfile: true }
          },
          courier: {
            include: { user: true }
          },
          networkLeg: {
            include: {
              sourceFacility: true,
              destinationFacility: true
            }
          },
          barcodes: {
            include: {
              container: {
                include: { nextFacility: true }
              },
              parcels: true
            }
          }
        }
      },
      parcels: {
        include: {
          destinationFacility: true
        }
      }
    }
  })

  if (!linehaul) {
    const error = new Error(
      `Linehaul with code '${code}' not found.`
    ) as Error & { statusCode: number }
    error.statusCode = 404
    throw error
  }

  return linehaul
}

export async function updateLinehaul(
  fastify: FastifyInstance,
  code: string,
  body: UpdateLinehaulBody
) {
  const linehaul = await fastify.prisma.linehaul.findUnique({
    where: { code },
    include: { fleetTransport: true }
  })

  if (!linehaul) {
    const error = new Error(
      `Linehaul with code '${code}' not found.`
    ) as Error & { statusCode: number }
    error.statusCode = 404
    throw error
  }

  const updatedLinehaul = await fastify.prisma.$transaction(async (tx) => {
    // If networkLegId is updated, we also sync it on the related fleet transport
    if (body.networkLegId && linehaul.fleetTransportId) {
      await tx.fleetTransport.update({
        where: { id: linehaul.fleetTransportId },
        data: { networkLegId: body.networkLegId }
      })
    }

    const result = await tx.linehaul.update({
      where: { code },
      data: {
        ...(body.status && { status: body.status }),
        ...(body.totalWeightGrams !== undefined && {
          totalWeightGrams: body.totalWeightGrams
        }),
        ...(body.totalVolumeCbm !== undefined && {
          totalVolumeCbm: body.totalVolumeCbm
        })
      },
      include: {
        fleetTransport: {
          include: {
            vehicle: { include: { vehicleProfile: true } },
            courier: { include: { user: true } },
            networkLeg: {
              include: { destinationFacility: true }
            },
            barcodes: true
          }
        },
        parcels: true
      }
    })

    return result
  })

  return updatedLinehaul
}

export async function deleteLinehaul(fastify: FastifyInstance, code: string) {
  const linehaul = await fastify.prisma.linehaul.findUnique({
    where: { code },
    include: { fleetTransport: true }
  })

  if (!linehaul) {
    const error = new Error(
      `Linehaul with code '${code}' not found.`
    ) as Error & { statusCode: number }
    error.statusCode = 404
    throw error
  }

  await fastify.prisma.$transaction(async (tx) => {
    // 1. Release master bags associated with this linehaul back to available status
    await tx.containerBarcode.updateMany({
      where: { fleetTransportId: linehaul.fleetTransportId },
      data: {
        fleetTransportId: null,
        status: ContainerStatus.Sealed
      }
    })

    // 2. Unassign parcels directly tied to this linehaul if any
    await tx.parcel.updateMany({
      where: { linehaulId: linehaul.id },
      data: { linehaulId: null }
    })

    // 3. Delete the linehaul record
    await tx.linehaul.delete({
      where: { id: linehaul.id }
    })

    // 4. Clean up the associated fleet transport record
    if (linehaul.fleetTransportId) {
      await tx.fleetTransport
        .delete({
          where: { id: linehaul.fleetTransportId }
        })
        .catch(() => {
          // Ignore if constrained or already handled
        })
    }
  })

  return true
}

export async function allocateLinehaul(
  fastify: FastifyInstance,
  facilityId: number
) {
  const {
    users: availableCouriers,
    vehicles: availableVehicles,
    connectedFacilities,
    ...facilityData
  } = await fastify.prisma.facility.findUniqueOrThrow({
    where: { id: facilityId },
    include: {
      vehicles: {
        where: {
          status: PhysicalVehicleStatus.Available,
          vehicleProfile: { type: { in: [VehicleType.Van, VehicleType.Truck] } }
        }
      },
      users: {
        where: { assignedFacilityId: facilityId, role: UserRole.Courier }
      },
      connectedFacilities: {
        include: {
          connectedToFacility: {
            include: {
              nextContainers: {
                include: {
                  barcodes: {
                    where: { status: ContainerStatus.Sealed },
                    include: { parcels: true }
                  }
                }
              }
            }
          }
        }
      }
    }
  })

  const constructedConnectedFacilities = []

  for (const facility of connectedFacilities) {
    const { connectedToFacility } = facility
    const { nextContainers, ...connectedToFacilityData } = connectedToFacility
    const containerBarcodes = []

    for (const container of nextContainers) {
      for (const containerBarcode of container.barcodes) {
        containerBarcodes.push(containerBarcode)
      }
    }

    constructedConnectedFacilities.push({
      ...connectedToFacilityData,
      containerBarcodes
    })
  }

  return {
    ...facilityData,
    availableCouriers,
    availableVehicles,
    connectedFacilities: constructedConnectedFacilities
  }
}
