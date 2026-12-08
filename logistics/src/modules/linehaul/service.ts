// ... existing code ...
import { FastifyInstance } from 'fastify'
import {
  FleetTransportType,
  MasterBagStatus,
  PhysicalVehicleStatus,
  VehicleType
} from '@prisma/client'
import { StoreLinehaulBody, UpdateLinehaulBody } from './schema.js'
import { storeFleetTransport } from '#modules/fleet-transports/service.js'

export async function generateLinehaulCode(
  fastify: FastifyInstance
): Promise<string> {
  const today = new Date()
  const year = today.getFullYear()
  const month = String(today.getMonth() + 1).padStart(2, '0')
  const day = String(today.getDate()).padStart(2, '0')

  const datePrefix = `LNH-${year}${month}${day}`

  const countToday = await fastify.prisma.linehaul.count({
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

export async function indexLinehauls(
  fastify: FastifyInstance,
  facilityId: number
) {
  const facility = await getFacilityWithGeo(fastify, facilityId)

  // Fetch outbound network legs departing from this facility
  const networkLegs = await fastify.prisma.networkLeg.findMany({
    where: { sourceFacilityId: facilityId },
    include: {
      destinationFacility: true
    }
  })

  // Fetch available heavy vehicles (Trucks/Vans) assigned to this facility
  const physicalVehicles = await fastify.prisma.physicalVehicle.findMany({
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

  // Fetch sealed master bags currently at this facility ready for linehaul dispatch
  const pendingMasterBags = await fastify.prisma.masterBag.findMany({
    where: {
      currentFacilityId: facilityId,
      status: MasterBagStatus.Sealed,
      fleetTransportId: null
    },
    include: {
      nextFacility: true
    }
  })

  // Fetch existing linehauls scheduled/accumulating at this facility
  const linehauls = await fastify.prisma.linehaul.findMany({
    where: {
      fleetTransport: {
        facilityId: facilityId
      }
    },
    include: {
      fleetTransport: {
        include: {
          vehicle: { include: { vehicleProfile: true } },
          courier: { include: { user: true } },
          networkLeg: {
            include: { destinationFacility: true }
          }
        }
      },
      parcels: true
    },
    orderBy: { createdAt: 'desc' }
  })

  return {
    facility,
    networkLegs,
    availableVehicles: physicalVehicles,
    pendingMasterBags,
    linehauls
  }
}

export async function storeLinehaul(
  fastify: FastifyInstance,
  facilityId: number,
  body: StoreLinehaulBody
) {
  const {
    networkLegId,
    courierId,
    vehicleId,
    scheduledTime,
    masterBagIds,
    currentWeightGrams,
    currentVolumeCbm
  } = body

  const sanitizedCourierId = !courierId || courierId === 0 ? null : courierId

  const result = await fastify.prisma.$transaction(async (tx) => {
    const fleetTransport = await storeFleetTransport(tx, {
      facilityId,
      courierId: sanitizedCourierId,
      vehicleId,
      networkLegId,
      scheduledTime: new Date(scheduledTime),
      scheduledFor: FleetTransportType.LineHaul
    })

    const code = await generateLinehaulCode(fastify)
    const linehaul = await tx.linehaul.create({
      data: {
        fleetTransportId: fleetTransport.id,
        code,
        currentWeightGrams,
        currentVolumeCbm
      }
    })

    const updatedMasterBags = await tx.masterBag.updateManyAndReturn({
      where: { id: { in: masterBagIds } },
      data: {
        fleetTransportId: fleetTransport.id,
        status: MasterBagStatus.Dispatched
      }
    })

    return {
      linehaul,
      fleetTransport,
      updatedMasterBags
    }
  })

  return {
    linehaulId: result.linehaul.id,
    code: result.linehaul.code,
    status: result.linehaul.status,
    fleetTransport: result.fleetTransport,
    totalMasterBags: result.updatedMasterBags.length,
    currentWeightGrams: result.linehaul.currentWeightGrams,
    currentVolumeCbm: result.linehaul.currentVolumeCbm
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
          masterBags: {
            include: {
              nextFacility: true,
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
        ...(body.currentWeightGrams !== undefined && {
          currentWeightGrams: body.currentWeightGrams
        }),
        ...(body.currentVolumeCbm !== undefined && {
          currentVolumeCbm: body.currentVolumeCbm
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
            masterBags: true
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
    await tx.masterBag.updateMany({
      where: { fleetTransportId: linehaul.fleetTransportId },
      data: {
        fleetTransportId: null,
        status: MasterBagStatus.Sealed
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
