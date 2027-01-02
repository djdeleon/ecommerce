import { FastifyInstance } from 'fastify'
import { CreateParcelCommand } from './parcel.commands.js'
import { Delivery, HandoffType, Manifest, Parcel, ParcelStatus } from '@prisma/client'
import { generateTrackingNumbers } from '../../tracking-numbers/service.js'
import { calculateRoutingPipeline } from '#modules/routing/service.js'
import { generateSortingCode } from '#commons/utils/sorting-code.js'
import {
  assertParcelTransition,
  generateParcelEventDescription
} from '../state-machine.js'
import { completeManifest } from '#modules/manifests/service.js'
import { completeDelivery } from '#modules/deliveries/service.js'

export async function looseParcels(
  fastify: FastifyInstance,
  facilityId: number
) {
  return await fastify.prisma.parcel.findMany({
    where: { currentFacilityId: facilityId }
  })
}

export async function createParcel(
  fastify: FastifyInstance,
  command: CreateParcelCommand
) {
  const {
    weightGrams,
    lengthCm,
    widthCm,
    heightCm,
    declaredValue,
    shippingServiceType,
    recipientName,
    recipientPhone,
    recipientAddress,
    recipientBarangayId,
    recipientCoordinates,
    handoffType,
    status,
    originFacilityId,
    actor
  } = command

  let senderBarangayId: string
  let storeId: number | null = null
  let customerId: number | null = null
  let externalOrderId: string | null = null

  if ('storeId' in command) {
    const store = await fastify.prisma.store.findUnique({
      where: { id: command.storeId }
    })
    if (!store) throw new Error('StoreNotFound')

    storeId = store.id
    externalOrderId = command.externalOrderId ?? null
    senderBarangayId = store.barangayId
  } else {
    const customer = await fastify.prisma.customer.findUnique({
      where: { id: command.customerId }
    })
    if (!customer) throw new Error('CustomerNotFound')

    customerId = customer.id
    senderBarangayId = customer.barangayId
  }

  // Validate PH Barangay Serviceability (Origin & Destination -> Sector -> LocalBranch)
  const [originBarangay, destinationBarangay] = await Promise.all([
    fastify.prisma.barangay.findUnique({
      where: { id: senderBarangayId },
      include: { sector: { include: { facility: true } } }
    }),
    fastify.prisma.barangay.findUnique({
      where: { id: recipientBarangayId },
      include: { sector: { include: { facility: true } } }
    })
  ])

  if (!originBarangay || !destinationBarangay) {
    throw new Error('InvalidBarangay')
  }

  if (!originBarangay.sector || !destinationBarangay.sector) {
    throw new Error('AreaNotServiceable')
  }

  const originSector = originBarangay.sector
  const destinationSector = destinationBarangay.sector

  // Resolve Facilities & Initial Status based on HandoffType
  const isDropoff = handoffType === HandoffType.SenderDropoff
  const resolvedOriginFacilityId = originFacilityId ?? originSector.facilityId
  const resolvedDestinationFacilityId = destinationSector.facilityId

  // Compute Logistics Metrics & Cache Strings
  const calculatedCbm = (lengthCm * widthCm * heightCm) / 1_000_000

  // ==========================================
  // CALCULATE DYNAMIC ROUTING & SORTING CODE
  // ==========================================
  const routingPipeline = await calculateRoutingPipeline(
    fastify,
    originBarangay?.sector?.facilityId,
    destinationBarangay?.sector?.facilityId
  )

  const sortingCode = generateSortingCode(
    routingPipeline,
    destinationSector.code
  )

  return await fastify.prisma.$transaction(async (tx) => {
    const trackingNumbers = await generateTrackingNumbers(tx, { size: 1 })
    const trackingNumber = `${trackingNumbers[0].number}`

    const parcel = await tx.parcel.create({
      data: {
        trackingNumber,
        externalOrderId,
        storeId,
        customerId,
        weightGrams,
        lengthCm,
        widthCm,
        heightCm,
        calculatedCbm,
        declaredValue,
        shippingServiceType,
        originSectorId: originSector.id,
        currentSectorId: isDropoff ? originSector.id : null,
        destinationSectorId: destinationSector.id,
        originFacilityId: resolvedOriginFacilityId,
        destinationFacilityId: resolvedDestinationFacilityId,
        currentFacilityId: isDropoff ? resolvedOriginFacilityId : null,
        sortingCode,
        routingPipeline,
        recipientName,
        recipientPhone,
        recipientAddress,
        recipientBarangayId,
        handoffType,
        status
      },
      include: {
        store: true,
        customer: true,
        recipientBarangay: true,
        originSector: true,
        destinationSector: true,
        originFacility: true,
        destinationFacility: true
      }
    })

    let formattedParcel: any = parcel

    // Save PostGIS Point if coordinates were provided
    if (recipientCoordinates) {
      await tx.$executeRaw`
        UPDATE "parcels"
        SET recipient_location = ST_SetSRID(ST_MakePoint(${recipientCoordinates.lng}, ${recipientCoordinates.lat}), 4326)
        WHERE id = ${parcel.id}
      `

      formattedParcel = {
        ...parcel,
        recipientCoordinates: {
          lat: recipientCoordinates.lat,
          lng: recipientCoordinates.lng
        }
      }
    }

    // Write initial tracking log
    await tx.parcelLog.create({
      data: {
        parcelId: parcel.id,
        status,
        description: isDropoff
          ? `Parcel dropped off at branch (Created by ${actor.role})`
          : `Parcel booked for courier pickup (Created by ${actor.role})`
      }
    })

    return formattedParcel
  })
}

export async function getClientParcelById(
  fastify: FastifyInstance,
  parcelId: number,
  clientId: number
) {
  const parcel = await fastify.prisma.parcel.findFirst({
    where: {
      id: parcelId,
      clientId // Enforces ownership at the query level
    },
    include: {
      senderBarangay: true,
      recipientBarangay: true,
      trackingLogs: { orderBy: { createdAt: 'desc' } }
    }
  })

  if (!parcel) {
    throw new Error('ParcelNotFound')
  }

  return parcel
}

export async function getAdminParcelById(
  fastify: FastifyInstance,
  parcelId: number
) {
  const parcel = await fastify.prisma.parcel.findUnique({
    where: { id: parcelId },
    include: {
      client: true,
      senderBarangay: { include: { sector: true } },
      recipientBarangay: { include: { sector: true } },
      originBranch: true,
      destinationBranch: true,
      trackingLogs: { orderBy: { createdAt: 'desc' } }
    }
  })

  if (!parcel) {
    throw new Error('ParcelNotFound')
  }

  return parcel
}

export async function getParcelsByCustomerId(
  fastify: FastifyInstance,
  customerId: number
) {
  return await fastify.prisma.parcel.findMany({
    where: { customerId }
  })
}

export async function readyForPickupParcel(
  fastify: FastifyInstance,
  trackingNumber: string
) {
  const parcel = await fastify.prisma.parcel.findUniqueOrThrow({
    where: { trackingNumber }
  })

  assertParcelTransition(
    parcel.status,
    ParcelStatus.ReadyForPickup,
    parcel.trackingNumber
  )

  return await fastify.prisma.$transaction(async (tx) => {
    const updatedParcel = await tx.parcel.update({
      where: { id: parcel.id },
      data: { status: ParcelStatus.ReadyForPickup }
    })

    await tx.parcelLog.create({
      data: {
        parcelId: parcel.id,
        status: ParcelStatus.ReadyForPickup,
        description: generateParcelEventDescription({
          status: ParcelStatus.ReadyForPickup
        })
      }
    })

    return updatedParcel
  })
}

export async function pickUpParcel(
  fastify: FastifyInstance,
  trackingNumber: string
) {
  const parcel = await fastify.prisma.parcel.findUniqueOrThrow({
    where: { trackingNumber },
    include: {
      manifest: {
        include: {
          fleetTransport: {
            include: { courier: { include: { user: true } } }
          }
        }
      },
      delivery: {
        include: {
          fleetTransport: {
            include: { courier: { include: { user: true } } }
          }
        }
      }
    }
  })

  assertParcelTransition(
    parcel.status,
    ParcelStatus.PickedUp,
    parcel.trackingNumber
  )

  const courier =
    parcel.manifest?.fleetTransport?.courier ||
    parcel.delivery?.fleetTransport?.courier

  if (!courier) {
    throw new Error('CourierNotFoundOnFleetTransport')
  }

  return await fastify.prisma.$transaction(async (tx) => {
    await tx.parcel.update({
      where: { id: parcel.id },
      data: {
        status: ParcelStatus.PickedUp,
        assignedCourierId: courier.id
      },
      include: { manifest: true }
    })
    await tx.parcelLog.create({
      data: {
        parcelId: parcel.id,
        courierId: courier.id,
        status: ParcelStatus.PickedUp,
        description: generateParcelEventDescription({
          status: ParcelStatus.PickedUp,
          courierName: `${courier.user.firstName} ${courier.user.lastName}`,
          plateNumber: courier.vehicleType
        })
      }
    })

    const manifest = parcel.manifest as Manifest
    const totalParcels = manifest.totalParcels
    const totalPickedUpParcels = await tx.parcel.aggregate({
      where: { manifestId: manifest.id, status: ParcelStatus.PickedUp },
      _count: { id: true }
    })
    const remainingParcels = totalParcels - totalPickedUpParcels._count.id
    if (remainingParcels === 0) {
      await completeManifest(tx, manifest.code)
    }

    return await tx.parcel.findUniqueOrThrow({
      where: { id: parcel.id },
      include: { manifest: true }
    })
  })
}

export async function droppedAtOriginHubParcel(
  fastify: FastifyInstance,
  trackingNumber: string
) {
  const parcel = await fastify.prisma.parcel.findUniqueOrThrow({
    where: { trackingNumber },
    include: { originFacility: true }
  })

  assertParcelTransition(
    parcel.status,
    ParcelStatus.DroppedAtOriginHub,
    parcel.trackingNumber
  )

  const facilityName = parcel.originFacility?.name ?? 'FSTFY Facility Hub'

  return await fastify.prisma.$transaction(async (tx) => {
    const updatedParcel = await tx.parcel.update({
      where: { id: parcel.id },
      data: {
        status: ParcelStatus.DroppedAtOriginHub,
        currentFacilityId: parcel.originFacilityId,
        currentSectorId: parcel.originSectorId
      }
    })

    await tx.parcelLog.create({
      data: {
        parcelId: parcel.id,
        facilityId: parcel.originFacilityId,
        status: ParcelStatus.DroppedAtOriginHub,
        description: generateParcelEventDescription({
          status: ParcelStatus.DroppedAtOriginHub,
          hubName: facilityName
        })
      }
    })

    return updatedParcel
  })
}

export async function departedFromOriginHubParcel(
  fastify: FastifyInstance,
  trackingNumber: string
) {
  const parcel = await fastify.prisma.parcel.findUniqueOrThrow({
    where: { trackingNumber },
    include: { currentFacility: true }
  })

  assertParcelTransition(
    parcel.status,
    ParcelStatus.DepartedFromOriginHub,
    parcel.trackingNumber
  )

  const facilityName = parcel.currentFacility?.name ?? 'FSTFY Facility Hub'

  return await fastify.prisma.$transaction(async (tx) => {
    const updatedParcel = await tx.parcel.update({
      where: { id: parcel.id },
      data: {
        status: ParcelStatus.DepartedFromOriginHub
      }
    })

    await tx.parcelLog.create({
      data: {
        parcelId: parcel.id,
        facilityId: parcel.currentFacilityId,
        status: ParcelStatus.DepartedFromOriginHub,
        description: generateParcelEventDescription({
          status: ParcelStatus.DepartedFromOriginHub,
          hubName: facilityName
        })
      }
    })

    return updatedParcel
  })
}

export async function arrivedAtHubParcel(
  fastify: FastifyInstance,
  trackingNumber: string
) {
  const parcel = await fastify.prisma.parcel.findUniqueOrThrow({
    where: { trackingNumber },
    include: { currentFacility: true }
  })

  assertParcelTransition(
    parcel.status,
    ParcelStatus.ArrivedAtHub,
    parcel.trackingNumber
  )

  if (!parcel.currentFacilityId) {
    throw new Error("Parcel doesn't have a current facility assigned.")
  }

  const currentFacility = await fastify.prisma.facility.findFirstOrThrow({
    where: { id: parcel.currentFacilityId }
  })

  const routingPipelineSegments = parcel.routingPipeline.split(' > ')
  let nextFacilityCode: string | null = null

  for (const [idx, code] of routingPipelineSegments.entries()) {
    if (
      code === currentFacility.code &&
      idx < routingPipelineSegments.length - 1
    ) {
      nextFacilityCode = routingPipelineSegments[idx + 1]
      break
    }
  }

  return await fastify.prisma.$transaction(async (tx) => {
    let updatedParcel: Parcel

    if (!nextFacilityCode) {
      updatedParcel = await tx.parcel.update({
        where: { trackingNumber },
        data: {
          status: ParcelStatus.ArrivedAtHub,
          currentFacilityId: parcel.destinationFacilityId
        }
      })
    } else {
      const nextFacility = await tx.facility.findFirstOrThrow({
        where: { code: nextFacilityCode }
      })
      updatedParcel = await tx.parcel.update({
        where: { trackingNumber },
        data: {
          status: ParcelStatus.ArrivedAtHub,
          currentFacilityId: nextFacility.id
        }
      })
    }

    await tx.parcelLog.create({
      data: {
        parcelId: parcel.id,
        facilityId: currentFacility.id,
        status: ParcelStatus.ArrivedAtHub,
        description: generateParcelEventDescription({
          status: ParcelStatus.ArrivedAtHub,
          hubName: currentFacility.name
        })
      }
    })

    return updatedParcel
  })
}

export async function offloadedParcel(
  fastify: FastifyInstance,
  trackingNumber: string
) {
  const parcel = await fastify.prisma.parcel.findUniqueOrThrow({
    where: { trackingNumber },
    include: { currentFacility: true }
  })

  assertParcelTransition(
    parcel.status,
    ParcelStatus.Offloaded,
    parcel.trackingNumber
  )

  const facilityName = parcel.currentFacility?.name ?? 'FSTFY Facility Hub'

  return await fastify.prisma.$transaction(async (tx) => {
    const updatedParcel = await tx.parcel.update({
      where: { id: parcel.id },
      data: {
        status: ParcelStatus.Offloaded
      }
    })

    await tx.parcelLog.create({
      data: {
        parcelId: parcel.id,
        facilityId: parcel.currentFacilityId,
        status: ParcelStatus.Offloaded,
        description: generateParcelEventDescription({
          status: ParcelStatus.Offloaded,
          hubName: facilityName
        })
      }
    })

    return updatedParcel
  })
}

export async function baggedParcel(
  fastify: FastifyInstance,
  trackingNumber: string
) {
  const parcel = await fastify.prisma.parcel.findUniqueOrThrow({
    where: { trackingNumber },
    include: {
      currentFacility: true,
      masterBag: true
    }
  })

  assertParcelTransition(
    parcel.status,
    ParcelStatus.Bagged,
    parcel.trackingNumber
  )

  const bagCode = parcel.masterBag?.code
  const facilityName = parcel.currentFacility?.name ?? 'FSTFY Facility Hub'

  return await fastify.prisma.$transaction(async (tx) => {
    const updatedParcel = await tx.parcel.update({
      where: { id: parcel.id },
      data: {
        status: ParcelStatus.Bagged
      }
    })

    await tx.parcelLog.create({
      data: {
        parcelId: parcel.id,
        facilityId: parcel.currentFacilityId,
        status: ParcelStatus.Bagged,
        description: generateParcelEventDescription({
          status: ParcelStatus.Bagged,
          bagCode,
          hubName: facilityName
        })
      }
    })

    return updatedParcel
  })
}

export async function inCargoParcel(
  fastify: FastifyInstance,
  trackingNumber: string
) {
  const parcel = await fastify.prisma.parcel.findUniqueOrThrow({
    where: { trackingNumber },
    include: { currentFacility: true }
  })

  assertParcelTransition(
    parcel.status,
    ParcelStatus.InCargo,
    parcel.trackingNumber
  )

  const facilityName = parcel.currentFacility?.name ?? 'FSTFY Facility Hub'

  return await fastify.prisma.$transaction(async (tx) => {
    const updatedParcel = await tx.parcel.update({
      where: { id: parcel.id },
      data: {
        status: ParcelStatus.InCargo
      }
    })

    await tx.parcelLog.create({
      data: {
        parcelId: parcel.id,
        facilityId: parcel.currentFacilityId,
        status: ParcelStatus.InCargo,
        description: generateParcelEventDescription({
          status: ParcelStatus.InCargo,
          hubName: facilityName
        })
      }
    })

    return updatedParcel
  })
}

export async function departedFromHubParcel(
  fastify: FastifyInstance,
  trackingNumber: string
) {
  const parcel = await fastify.prisma.parcel.findUniqueOrThrow({
    where: { trackingNumber },
    include: { currentFacility: true }
  })

  assertParcelTransition(
    parcel.status,
    ParcelStatus.DepartedFromHub,
    parcel.trackingNumber
  )

  const facilityName = parcel.currentFacility?.name ?? 'FSTFY Facility Hub'

  return await fastify.prisma.$transaction(async (tx) => {
    const updatedParcel = await tx.parcel.update({
      where: { id: parcel.id },
      data: {
        status: ParcelStatus.DepartedFromHub
      }
    })

    await tx.parcelLog.create({
      data: {
        parcelId: parcel.id,
        facilityId: parcel.currentFacilityId,
        status: ParcelStatus.DepartedFromHub,
        description: generateParcelEventDescription({
          status: ParcelStatus.DepartedFromHub,
          hubName: facilityName
        })
      }
    })

    return updatedParcel
  })
}

export async function arrivedAtDestinationHubParcel(
  fastify: FastifyInstance,
  trackingNumber: string
) {
  const parcel = await fastify.prisma.parcel.findUniqueOrThrow({
    where: { trackingNumber },
    include: { destinationFacility: true }
  })

  assertParcelTransition(
    parcel.status,
    ParcelStatus.ArrivedAtDestinationHub,
    parcel.trackingNumber
  )

  const facilityName = parcel.destinationFacility?.name ?? 'FSTFY Facility Hub'

  return await fastify.prisma.$transaction(async (tx) => {
    const updatedParcel = await tx.parcel.update({
      where: { id: parcel.id },
      data: {
        status: ParcelStatus.ArrivedAtDestinationHub,
        currentFacilityId: parcel.destinationFacilityId,
        currentSectorId: parcel.destinationSectorId
      }
    })

    await tx.parcelLog.create({
      data: {
        parcelId: parcel.id,
        facilityId: parcel.destinationFacilityId,
        status: ParcelStatus.ArrivedAtDestinationHub,
        description: generateParcelEventDescription({
          status: ParcelStatus.ArrivedAtDestinationHub,
          hubName: facilityName
        })
      }
    })

    return updatedParcel
  })
}

export async function outForDeliveryParcel(
  fastify: FastifyInstance,
  trackingNumber: string
) {
  const parcel = await fastify.prisma.parcel.findUniqueOrThrow({
    where: { trackingNumber },
    include: {
      assignedCourier: { include: { user: true } },
      delivery: {
        include: {
          fleetTransport: {
            include: { courier: { include: { user: true } } }
          }
        }
      }
    }
  })

  assertParcelTransition(
    parcel.status,
    ParcelStatus.OutForDelivery,
    parcel.trackingNumber
  )

  const courier =
    parcel.assignedCourier || parcel.delivery?.fleetTransport?.courier

  const courierName = courier
    ? `${courier.user.firstName} ${courier.user.lastName}`
    : undefined

  return await fastify.prisma.$transaction(async (tx) => {
    const updatedParcel = await tx.parcel.update({
      where: { id: parcel.id },
      data: {
        status: ParcelStatus.OutForDelivery,
        ...(courier && { assignedCourierId: courier.id })
      }
    })

    await tx.parcelLog.create({
      data: {
        parcelId: parcel.id,
        courierId: courier?.id,
        status: ParcelStatus.OutForDelivery,
        description: generateParcelEventDescription({
          status: ParcelStatus.OutForDelivery,
          courierName
        })
      }
    })

    return updatedParcel
  })
}

export async function deliverParcel(
  fastify: FastifyInstance,
  trackingNumber: string
) {
  const parcel = await fastify.prisma.parcel.findUniqueOrThrow({
    where: { trackingNumber },
    include: { 
      assignedCourier: true,
      delivery: {
        include: {
          fleetTransport: {
            include: { courier: { include: { user: true } } }
          }
        }
      } 
    }
  })

  assertParcelTransition(
    parcel.status,
    ParcelStatus.Delivered,
    parcel.trackingNumber
  )

  return await fastify.prisma.$transaction(async (tx) => {
    const updatedParcel = await tx.parcel.update({
      where: { id: parcel.id },
      data: {
        status: ParcelStatus.Delivered,
        delivery: { 
          update: {
            totalRemainingParcels: { decrement: 1 }
          }
        }
      },
      include: { delivery: true }
    })

    const delivery = updatedParcel.delivery

    await tx.parcelLog.create({
      data: {
        parcelId: parcel.id,
        courierId: parcel.assignedCourierId,
        status: ParcelStatus.Delivered,
        description: generateParcelEventDescription({
          status: ParcelStatus.Delivered,
          recipientName: parcel.recipientName
        })
      }
    })

    if (delivery && delivery.totalRemainingParcels <= 0) {
      await completeDelivery(tx, delivery.code)
    }

    return await tx.parcel.findUniqueOrThrow({
      where: { id: parcel.id },
      include: { delivery: true }
    })
  })
}

export async function failedDeliveryParcel(
  fastify: FastifyInstance,
  trackingNumber: string,
  reason?: string
) {
  const parcel = await fastify.prisma.parcel.findUniqueOrThrow({
    where: { trackingNumber },
    include: { assignedCourier: true }
  })

  assertParcelTransition(
    parcel.status,
    ParcelStatus.FailedDelivery,
    parcel.trackingNumber
  )

  const failureReason = reason ?? 'Recipient unavailable or address incorrect.'

  return await fastify.prisma.$transaction(async (tx) => {
    const updatedParcel = await tx.parcel.update({
      where: { id: parcel.id },
      data: {
        status: ParcelStatus.FailedDelivery
      }
    })

    await tx.parcelLog.create({
      data: {
        parcelId: parcel.id,
        courierId: parcel.assignedCourierId,
        status: ParcelStatus.FailedDelivery,
        description: generateParcelEventDescription({
          status: ParcelStatus.FailedDelivery,
          reason: failureReason
        })
      }
    })

    return updatedParcel
  })
}

export async function rejectedParcel(
  fastify: FastifyInstance,
  trackingNumber: string,
  reason?: string
) {
  const parcel = await fastify.prisma.parcel.findUniqueOrThrow({
    where: { trackingNumber },
    include: { assignedCourier: true }
  })

  assertParcelTransition(
    parcel.status,
    ParcelStatus.Rejected,
    parcel.trackingNumber
  )

  const rejectionReason = reason ?? 'Parcel rejected by facility or recipient.'

  return await fastify.prisma.$transaction(async (tx) => {
    const updatedParcel = await tx.parcel.update({
      where: { id: parcel.id },
      data: {
        status: ParcelStatus.Rejected
      }
    })

    await tx.parcelLog.create({
      data: {
        parcelId: parcel.id,
        courierId: parcel.assignedCourierId,
        status: ParcelStatus.Rejected,
        description: generateParcelEventDescription({
          status: ParcelStatus.Rejected,
          reason: rejectionReason
        })
      }
    })

    return updatedParcel
  })
}

export async function bagParcel(
  fastify: FastifyInstance,
  trackingNumber: string,
  containerBarcodeId: number
) {
  const parcel = await fastify.prisma.parcel.findUniqueOrThrow({
    where: { trackingNumber },
    include: {
      currentFacility: true
    }
  })

  assertParcelTransition(
    parcel.status,
    ParcelStatus.Bagged,
    parcel.trackingNumber
  )

  const facilityName = parcel.currentFacility?.name ?? 'FSTFY Facility Hub'

  return await fastify.prisma.$transaction(async (tx) => {
    const updatedParcel = await tx.parcel.update({
      where: { id: parcel.id },
      data: {
        status: ParcelStatus.Bagged,
        containerBarcodeId: containerBarcodeId
      }
    })

    await tx.containerBarcode.update({
      where: { id: containerBarcodeId },
      data: {
        totalWeightGrams: {
          increment: updatedParcel.weightGrams
        },
        totalVolumeCbm: {
          increment: updatedParcel.calculatedCbm
        },
        totalDeclaredValue: {
          increment: updatedParcel.declaredValue
        },
        totalParcels: {
          increment: 1
        }
      }
    })

    await tx.parcelLog.create({
      data: {
        parcelId: parcel.id,
        facilityId: parcel.currentFacilityId,
        status: ParcelStatus.Bagged,
        description: generateParcelEventDescription({
          status: ParcelStatus.Bagged,
          bagCode: containerBarcodeId.toString(),
          hubName: facilityName
        })
      }
    })

    return updatedParcel
  })
}

export async function deliveryParcel(
  fastify: FastifyInstance,
  trackingNumber: string,
  deliveryId: number
) {
  const parcel = await fastify.prisma.parcel.findUniqueOrThrow({
    where: { trackingNumber },
    include: {
      currentFacility: true
    }
  })

  assertParcelTransition(
    parcel.status,
    ParcelStatus.Bagged,
    parcel.trackingNumber
  )

  const facilityName = parcel.currentFacility?.name ?? 'FSTFY Facility Hub'

  return await fastify.prisma.$transaction(async (tx) => {
    const updatedParcel = await tx.parcel.update({
      where: { id: parcel.id },
      data: {
        status: ParcelStatus.Bagged,
        deliveryId
      }
    })
    await tx.parcelLog.create({
      data: {
        parcelId: parcel.id,
        facilityId: parcel.currentFacilityId,
        status: ParcelStatus.Bagged,
        description: generateParcelEventDescription({
          status: ParcelStatus.Bagged,
          bagCode: deliveryId.toString(),
          hubName: facilityName
        })
      }
    })

    await tx.delivery.update({
      where: { id: deliveryId },
      data: {
        totalWeightGrams: {
          increment: updatedParcel.weightGrams
        },
        totalVolumeCbm: {
          increment: updatedParcel.calculatedCbm
        },
        totalParcels: {
          increment: 1
        }
      }
    })

    return updatedParcel
  })
}

export async function handoffTypeClientParcel(
  fastify: FastifyInstance,
  trackingNumber: string,
  handoffType: HandoffType
) {
  const parcel = await fastify.prisma.parcel.findUniqueOrThrow({
    where: { trackingNumber }
  })

  if (parcel.handoffType !== HandoffType.Undecided) {
    throw new Error('HandoffTypeAlreadyDecided')
  }

  const newStatus =
    handoffType === HandoffType.SenderDropoff
      ? ParcelStatus.ArrivedAtOriginHub
      : ParcelStatus.ReadyForPickup

  return await fastify.prisma.$transaction(async (tx) => {
    const updated = await tx.parcel.update({
      where: { id: parcel.id },
      data: {
        handoffType,
        status: newStatus,
        ...(handoffType === HandoffType.SenderDropoff && {
          currentFacilityId: parcel.originFacilityId,
          currentSectorId: parcel.originSectorId
        })
      }
    })

    await tx.parcelLog.create({
      data: {
        parcelId: parcel.id,
        status: newStatus,
        description: `Handoff type resolved to ${handoffType} by client.`
      }
    })

    return updated
  })
}
