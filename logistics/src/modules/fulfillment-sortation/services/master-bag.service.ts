import { FastifyInstance } from 'fastify'
import {
  CreateMasterBagBody,
  UpdateMasterBagBody
} from '../schemas/master-bag.schema.js'
import { MasterBagStatus, ParcelStatus } from '@prisma/client'
import { generateParcelEventDescription } from '#modules/parcels/state-machine.js'
import { renderMasterBagLabelHtml } from '../master-bag-label.js'
import { generateMasterBagEventDescription } from '../states/master-bag.state.js'

// [TARGET_FACILITY_CODE]-[YYYYMMDD]-[SHIFT_CODE]-[SEQUENCE]
export async function generateMasterBagCode(
  fastify: FastifyInstance,
  facilityId: number
): Promise<string> {
  const facility = await fastify.prisma.facility.findUniqueOrThrow({
    where: { id: facilityId },
    select: { code: true }
  })

  const today = new Date()
  const year = today.getFullYear()
  const month = String(today.getMonth() + 1).padStart(2, '0')
  const day = String(today.getDate()).padStart(2, '0')
  const dateStr = `${year}${month}${day}`

  const prefix = `${facility.code}-${dateStr}-BAG`

  const countToday = await fastify.prisma.masterBag.count({
    where: {
      code: {
        startsWith: prefix
      }
    }
  })

  const sequence = String(countToday + 1).padStart(3, '0')

  return `${prefix}-${sequence}`
}

export async function indexMasterBag(fastify: FastifyInstance) {
  const masterBags = await fastify.prisma.masterBag.findMany({
    include: {
      currentFacility: true,
      nextFacility: true,
      sortingBatch: true,
      parcels: true
    },
    orderBy: { createdAt: 'desc' }
  })

  const masterBagStatuses = Object.values(MasterBagStatus)

  return {
    masterBags,
    masterBagStatuses
  }
}

export async function getMasterBags(fastify: FastifyInstance) {
  return await fastify.prisma.masterBag.findMany({
    include: {
      currentFacility: true,
      nextFacility: true,
      sortingBatch: true,
      parcels: true
    },
    orderBy: { createdAt: 'desc' }
  })
}

export async function storeMasterBag(
  fastify: FastifyInstance,
  data: CreateMasterBagBody
) {
  const {
    fleetTransportId,
    sortingBatchId,
    currentFacilityId,
    nextFacilityId,
    totalWeight,
    totalCbm,
    totalParcels,
    status
  } = data

  const code = await generateMasterBagCode(fastify, nextFacilityId)

  return await fastify.prisma.masterBag.create({
    data: {
      code,
      fleetTransportId,
      sortingBatchId,
      currentFacilityId,
      nextFacilityId,
      totalWeight,
      totalCbm,
      totalParcels,
      status: status ? (status as MasterBagStatus) : undefined
    }
  })
}

export async function showMasterBag(fastify: FastifyInstance, code: string) {
  return await fastify.prisma.masterBag.findUniqueOrThrow({
    where: { code },
    include: {
      currentFacility: true,
      nextFacility: true,
      sortingBatch: true,
      parcels: true,
      logs: true
    }
  })
}

export async function getOrCreateActiveMasterBag(
  fastify: FastifyInstance,
  sortingBatchId: number,
  currentFacilityId: number,
  nextFacilityId: number
) {
  let masterBag = await fastify.prisma.masterBag.findFirst({
    where: {
      status: MasterBagStatus.Open,
      sortingBatchId,
      currentFacilityId,
      nextFacilityId
    }
  })

  if (!masterBag) {
    const code = await generateMasterBagCode(fastify, currentFacilityId)

    masterBag = await fastify.prisma.masterBag.create({
      data: {
        code,
        sortingBatchId,
        currentFacilityId,
        nextFacilityId,
        status: MasterBagStatus.Open
      }
    })
  }

  return masterBag
}

export async function updateMasterBag(
  fastify: FastifyInstance,
  code: string,
  data: UpdateMasterBagBody
) {
  const {
    fleetTransportId,
    sortingBatchId,
    currentFacilityId,
    nextFacilityId,
    totalWeight,
    totalCbm,
    totalParcels,
    status,
    sealedAt
  } = data

  return await fastify.prisma.masterBag.update({
    where: { code },
    data: {
      ...(fleetTransportId !== undefined && { fleetTransportId }),
      ...(sortingBatchId !== undefined && { sortingBatchId }),
      ...(currentFacilityId !== undefined && { currentFacilityId }),
      ...(nextFacilityId !== undefined && { nextFacilityId }),
      ...(totalWeight !== undefined && { totalWeight }),
      ...(totalCbm !== undefined && { totalCbm }),
      ...(totalParcels !== undefined && { totalParcels }),
      ...(status !== undefined && { status }),
      ...(sealedAt !== undefined && {
        sealedAt: sealedAt ? new Date(sealedAt) : null
      })
    }
  })
}

export async function deleteMasterBag(fastify: FastifyInstance, code: string) {
  return await fastify.prisma.masterBag.delete({
    where: { code }
  })
}

export async function sealMasterBag(fastify: FastifyInstance, code: string) {
  const masterBag = await fastify.prisma.masterBag.findUniqueOrThrow({
    where: { code },
    include: { parcels: true }
  })

  if (masterBag.status !== MasterBagStatus.Open) {
    throw new Error(
      `Invalid State Transition: Master Bag '${masterBag.code}' cannot transition from '${masterBag.status}' to '${MasterBagStatus.Sealed}'.`
    )
  }

  return await fastify.prisma.$transaction(async (tx) => {
    const updatedMasterBag = await tx.masterBag.update({
      where: { id: masterBag.id },
      data: {
        status: MasterBagStatus.Sealed,
        sealedAt: new Date()
      }
    })

    await tx.masterBagLog.create({
      data: {
        masterBagId: masterBag.id,
        status: MasterBagStatus.Sealed,
        description: generateMasterBagEventDescription({
          status: MasterBagStatus.Sealed
        })
      }
    })

    const parcelIds = masterBag.parcels.map((p) => p.id)

    if (parcelIds.length > 0) {
      await tx.parcel.updateMany({
        where: { id: { in: parcelIds } },
        data: { status: ParcelStatus.Bagged }
      })

      await tx.parcelLog.createMany({
        data: parcelIds.map((parcelId) => ({
          parcelId,
          status: ParcelStatus.Bagged,
          description: generateParcelEventDescription({
            status: ParcelStatus.Bagged
          })
        }))
      })
    }

    return updatedMasterBag
  })
}

export async function dispatchMasterBag(
  fastify: FastifyInstance,
  code: string
) {
  return await fastify.prisma.$transaction(async (tx) => {
    const masterBag = await tx.masterBag.findUniqueOrThrow({
      where: { code },
      include: { parcels: true }
    })

    if (masterBag.status !== MasterBagStatus.Sealed) {
      throw new Error(
        `Invalid State Transition: Master Bag '${masterBag.code}' cannot transition from '${masterBag.status}' to '${MasterBagStatus.Dispatched}'. Seal it first.`
      )
    }

    const updatedMasterBag = await tx.masterBag.update({
      where: { id: masterBag.id },
      data: { status: MasterBagStatus.Dispatched }
    })

    await tx.masterBagLog.create({
      data: {
        masterBagId: masterBag.id,
        status: MasterBagStatus.Dispatched,
        description: generateMasterBagEventDescription({
          status: MasterBagStatus.Dispatched
        })
      }
    })

    const parcelIds = masterBag.parcels.map((p) => p.id)

    if (parcelIds.length > 0) {
      await tx.parcel.updateMany({
        where: { id: { in: parcelIds } },
        data: { status: ParcelStatus.DepartedFromHub }
      })

      await tx.parcelLog.createMany({
        data: parcelIds.map((parcelId) => ({
          parcelId,
          status: ParcelStatus.DepartedFromHub,
          description: generateParcelEventDescription({
            status: ParcelStatus.DepartedFromHub
          })
        }))
      })
    }

    return updatedMasterBag
  })
}

export async function deliverMasterBag(fastify: FastifyInstance, code: string) {
  return await fastify.prisma.$transaction(async (tx) => {
    const masterBag = await tx.masterBag.findUniqueOrThrow({
      where: { code },
      include: { parcels: true, nextFacility: true }
    })

    if (masterBag.status !== MasterBagStatus.Dispatched) {
      throw new Error(
        `Invalid State Transition: Master Bag '${masterBag.code}' cannot transition from '${masterBag.status}' to '${MasterBagStatus.Delivered}'. Dispatch it first.`
      )
    }

    const updatedMasterBag = await tx.masterBag.update({
      where: { id: masterBag.id },
      data: {
        status: MasterBagStatus.Delivered,
        currentFacilityId: masterBag.nextFacilityId
      }
    })

    await tx.masterBagLog.create({
      data: {
        masterBagId: masterBag.id,
        status: MasterBagStatus.Delivered,
        description: generateMasterBagEventDescription({
          status: MasterBagStatus.Delivered
        })
      }
    })

    if (masterBag.parcels.length > 0) {
      const hubName = masterBag.nextFacility?.name || 'Destination Hub'
      const destinationParcelIds: number[] = []
      const transitParcelIds: number[] = []

      const parcelLogEntries = masterBag.parcels.map((parcel) => {
        const isFinalDestination =
          parcel.destinationFacilityId === masterBag.nextFacilityId
        const targetStatus = isFinalDestination
          ? ParcelStatus.ArrivedAtDestinationHub
          : ParcelStatus.ArrivedAtHub

        if (isFinalDestination) {
          destinationParcelIds.push(parcel.id)
        } else {
          transitParcelIds.push(parcel.id)
        }

        return {
          parcelId: parcel.id,
          status: targetStatus,
          description: generateParcelEventDescription({
            status: targetStatus,
            hubName
          })
        }
      })

      if (destinationParcelIds.length > 0) {
        await tx.parcel.updateMany({
          where: { id: { in: destinationParcelIds } },
          data: {
            status: ParcelStatus.ArrivedAtDestinationHub,
            currentFacilityId: masterBag.nextFacilityId
          }
        })
      }

      if (transitParcelIds.length > 0) {
        await tx.parcel.updateMany({
          where: { id: { in: transitParcelIds } },
          data: {
            status: ParcelStatus.ArrivedAtHub,
            currentFacilityId: masterBag.nextFacilityId
          }
        })
      }

      await tx.parcelLog.createMany({
        data: parcelLogEntries
      })
    }

    return updatedMasterBag
  })
}

export async function unbagMasterBag(fastify: FastifyInstance, code: string) {
  return await fastify.prisma.$transaction(async (tx) => {
    const masterBag = await tx.masterBag.findUniqueOrThrow({
      where: { code },
      include: { parcels: true }
    })

    if (masterBag.status !== MasterBagStatus.Delivered) {
      throw new Error(
        `Invalid State Transition: Master Bag '${masterBag.code}' must be '${MasterBagStatus.Delivered}' before it can be unbagged (current status: '${masterBag.status}').`
      )
    }

    const parcelIds = masterBag.parcels.map((p) => p.id)
    if (parcelIds.length > 0) {
      await tx.parcel.updateMany({
        where: { id: { in: parcelIds } },
        data: { masterBagId: null }
      })
    }

    const updatedMasterBag = await tx.masterBag.update({
      where: { id: masterBag.id },
      data: { status: MasterBagStatus.Unbagged }
    })

    await tx.masterBagLog.create({
      data: {
        masterBagId: masterBag.id,
        status: MasterBagStatus.Unbagged,
        description: generateMasterBagEventDescription({
          status: MasterBagStatus.Unbagged
        })
      }
    })

    return updatedMasterBag
  })
}

export async function generateMasterBagLabel(
  fastify: FastifyInstance,
  code: string
) {
  const masterBag = await fastify.prisma.masterBag.findUniqueOrThrow({
    where: { code },
    include: {
      currentFacility: true,
      nextFacility: true,
      sortingBatch: true
    }
  })

  return renderMasterBagLabelHtml(masterBag)
}
