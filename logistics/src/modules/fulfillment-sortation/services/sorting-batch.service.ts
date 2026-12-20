import { FastifyInstance } from 'fastify'
import {
  ContainerStatus,
  Facility,
  ParcelStatus,
  SortingBatchStatus
} from '@prisma/client'
import { generateParcelEventDescription } from '#modules/parcels/state-machine.js'
import {
  CancelSortingBatchBody,
  type StoreSortingBatchBody,
  type UpdateSortingBatchBody
} from '../schemas/sorting-batch.schema.js'
import { generateSortingBatchEventDescription } from '../states/sorting-batch.state.js'
import { getNextFacility } from '#modules/routing/service.js'
import {
  generateContainerBarcodeCode,
  getOrCreateActiveContainerBarcode
} from '#modules/containers/services/container-barcode.service.js'
import { generateContainerBarcodeEventDescription } from '#modules/containers/container-barcode.state.js'
import { getLastTwoCodeParts } from '#commons/utils/sorting-code.js'

const MAX_BAG_WEIGHT_G = 30000 // 30kg limit
const MAX_BAG_VOLUME_CBM = 0.03 // 30ltr limit
const MAX_BAG_PARCELS = 50

// [FACILITY_CODE]-[YYYYMMDD]-[SHIFT_CODE]-[SEQUENCE]
export async function generateBatchCode(
  fastify: FastifyInstance,
  facilityId: number,
  shift: 'NIGHT' | 'MORNING'
): Promise<string> {
  const facility = await fastify.prisma.facility.findUniqueOrThrow({
    where: { id: facilityId },
    select: { code: true }
  })

  const today = new Date()
  const year = today.getFullYear()
  const month = String(today.getMonth() + 1).padStart(2, '0')
  const day = String(today.getDate()).padStart(2, '0')
  const prefix = `${facility.code}-${year}${month}${day}-${shift}`

  const countToday = await fastify.prisma.sortingBatch.count({
    where: {
      code: {
        startsWith: prefix
      }
    }
  })

  const sequence = String(countToday + 1).padStart(3, '0')

  return `${prefix}-${sequence}`
}

export async function indexSortingBatch(fastify: FastifyInstance) {
  const sortingBatches = await fastify.prisma.sortingBatch.findMany({
    include: {
      facility: true,
      _count: {
        select: { containerBarcodes: true, looseParcels: true }
      }
    },
    orderBy: { createdAt: 'desc' }
  })

  return {
    sortingBatches,
    sortingBatchTypes: Object.values(SortingBatchStatus)
  }
}

export async function storeSortingBatch(
  fastify: FastifyInstance,
  data: StoreSortingBatchBody
) {
  const { startTime, endTime, cutOffTime, facilityId } = data
  const code = await generateBatchCode(fastify, facilityId, 'NIGHT')

  return await fastify.prisma.sortingBatch.create({
    data: {
      code,
      startTime: startTime ? new Date(startTime) : undefined,
      endTime: endTime ? new Date(endTime) : undefined,
      cutOffTime: new Date(cutOffTime),
      facilityId
    }
  })
}

export async function showSortingBatch(fastify: FastifyInstance, id: number) {
  return await fastify.prisma.sortingBatch.findUniqueOrThrow({
    where: { id },
    include: {
      facility: true,
      containerBarcodes: true,
      looseParcels: true
    }
  })
}

export async function updateSortingBatch(
  fastify: FastifyInstance,
  id: number,
  data: UpdateSortingBatchBody
) {
  const { startTime, endTime, cutOffTime, facilityId, status, completedAt } =
    data

  return await fastify.prisma.sortingBatch.update({
    where: { id },
    data: {
      ...(startTime !== undefined && {
        startTime: startTime ? new Date(startTime) : null
      }),
      ...(endTime !== undefined && {
        endTime: endTime ? new Date(endTime) : null
      }),
      ...(cutOffTime !== undefined && {
        cutOffTime: new Date(cutOffTime)
      }),
      ...(facilityId !== undefined && { facilityId }),
      ...(status !== undefined && { status }),
      ...(completedAt !== undefined && {
        completedAt: completedAt ? new Date(completedAt) : null
      })
    }
  })
}

export async function deleteSortingBatch(fastify: FastifyInstance, id: number) {
  return await fastify.prisma.sortingBatch.delete({
    where: { id }
  })
}

export async function tunnelScanSortingBatch(
  fastify: FastifyInstance,
  trackingNumber: string
) {
  const activeSortingBatch = await fastify.prisma.sortingBatch.findFirst({
    where: { status: SortingBatchStatus.Active }
  })
  if (!activeSortingBatch) {
    throw new Error('No active Sorting Batch is created.')
  }

  const parcel = await fastify.prisma.parcel.findUniqueOrThrow({
    where: { trackingNumber },
    include: { destinationFacility: true }
  })

  if (parcel.destinationFacilityId === parcel.currentFacilityId) {
    // no need to get the next facility, the parcel has arrived at its final point.
  }

  if (!parcel.currentFacilityId) {
    throw new Error("Parcel doesn't have a current facility.")
  }

  const currentFacilityId = parcel.currentFacilityId
  const currentFacility = await fastify.prisma.facility.findUniqueOrThrow({
    where: { id: currentFacilityId }
  })

  let targetFacility: Facility | null = null

  if (parcel.destinationFacilityId !== parcel.currentFacilityId) {
    targetFacility = await getNextFacility(
      fastify,
      currentFacility.code,
      parcel.routingPipeline
    )
    if (!targetFacility) {
      throw new Error('Failed to identify or find next facility.')
    }
  }
  const parcelSector = await fastify.prisma.sector.findFirstOrThrow({
    where: {
      code: {
        contains: getLastTwoCodeParts(parcel.sortingCode),
        mode: 'insensitive'
      }
    },
    include: { facility: true }
  })

  // Slight realistic jitter (between -5% and +5%) to declared specs
  const jitterFactor = () => Math.random() * 0.1 + 0.95
  const simulatedWeightGrams = Math.round(parcel.weightGrams * jitterFactor())
  const lengthCm = Number((parcel.lengthCm * jitterFactor()).toFixed(1))
  const widthCm = Number((parcel.widthCm * jitterFactor()).toFixed(1))
  const heightCm = Number((parcel.heightCm * jitterFactor()).toFixed(1))
  const calculatedCbm = Number(
    ((lengthCm * widthCm * heightCm) / 1000000).toFixed(4)
  )

  const initialActiveBag = await getOrCreateActiveContainerBarcode(
    fastify,
    activeSortingBatch.id,
    currentFacilityId,
    targetFacility,
    parcelSector.id
  )

  const shouldRolloverBag =
    initialActiveBag.totalWeightGrams + simulatedWeightGrams >
      MAX_BAG_WEIGHT_G ||
    initialActiveBag.totalVolumeCbm + calculatedCbm > MAX_BAG_VOLUME_CBM ||
    initialActiveBag.totalParcels >= MAX_BAG_PARCELS

  const nextBagCode = shouldRolloverBag
    ? await generateContainerBarcodeCode(fastify, currentFacilityId)
    : null

  const auditedParcel = await fastify.prisma.$transaction(async (tx) => {
    let targetContainerBarcodeId = initialActiveBag.id

    if (shouldRolloverBag && nextBagCode) {
      if (initialActiveBag.status !== ContainerStatus.Open) {
        throw new Error('Active Master Bag cannot transition to Full.')
      }
      await tx.containerBarcode.update({
        where: { id: initialActiveBag.id },
        data: { status: ContainerStatus.Full }
      })

      await tx.containerBarcodeLog.create({
        data: {
          barcodeId: initialActiveBag.id,
          status: ContainerStatus.Full,
          description: generateContainerBarcodeEventDescription({
            status: ContainerStatus.Full
          })
        }
      })

      const fullBagParcels = await tx.parcel.findMany({
        where: { containerBarcodeId: initialActiveBag.id },
        select: { id: true }
      })
      const parcelIds = fullBagParcels.map((p) => p.id)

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

      const newContainerBarcode = await tx.containerBarcode.findFirstOrThrow({
        where: { sortingBatchId: activeSortingBatch.id }
      })

      targetContainerBarcodeId = newContainerBarcode.id
    }

    await tx.containerBarcode.update({
      where: { id: targetContainerBarcodeId },
      data: {
        totalParcels: { increment: 1 },
        totalWeightGrams: { increment: simulatedWeightGrams },
        totalVolumeCbm: { increment: calculatedCbm }
      }
    })

    const auditLog = await tx.parcelAuditLog.upsert({
      where: { parcelId: parcel.id },
      update: {
        weightGrams: simulatedWeightGrams,
        lengthCm,
        widthCm,
        heightCm,
        calculatedCbm
      },
      create: {
        parcelId: parcel.id,
        weightGrams: simulatedWeightGrams,
        lengthCm,
        widthCm,
        heightCm,
        calculatedCbm
      }
    })

    await tx.parcel.update({
      where: { id: parcel.id },
      data: {
        containerBarcodeId: targetContainerBarcodeId,
        status: ParcelStatus.Sorting,
        sortingBatchId: activeSortingBatch.id
      }
    })

    await tx.parcelLog.create({
      data: {
        parcelId: parcel.id,
        status: ParcelStatus.Sorting,
        description: `Automated scanner tunnel audit: Measured Weight ${simulatedWeightGrams}g (Declared: ${parcel.weightGrams}g), Dims ${lengthCm}x${widthCm}x${heightCm}cm.`
      }
    })

    await tx.parcel.update({
      where: { id: parcel.id },
      data: {
        status: ParcelStatus.Bagged
      }
    })

    await tx.parcelLog.create({
      data: {
        parcelId: parcel.id,
        status: ParcelStatus.Bagged,
        description: generateParcelEventDescription({
          status: ParcelStatus.Bagged
        })
      }
    })

    return auditLog
  })

  const updatedParcel = await fastify.prisma.parcel.findUniqueOrThrow({
    where: { id: parcel.id },
    include: { containerBarcode: true, sortingBatch: true }
  })

  return {
    tunnelSensorStatus: 'SUCCESS',
    hardwareMessage: `Parcel routed to Chute for facility: ${(targetFacility?.name ?? parcelSector.facility.name) || 'Main Hub'}`,
    data: {
      auditedParcel,
      targetFacility,
      parcelSector,
      updatedParcel
    }
  }
}

export async function activeSortingBatch(fastify: FastifyInstance, id: number) {
  const batch = await fastify.prisma.sortingBatch.findUniqueOrThrow({
    where: { id },
    include: { facility: true }
  })

  if (batch.status !== SortingBatchStatus.Scheduled) {
    throw new Error(
      `Invalid State Transition: Sorting Batch '${batch.code}' cannot transition from '${batch.status}' to '${SortingBatchStatus.Active}'.`
    )
  }

  return await fastify.prisma.$transaction(async (tx) => {
    const updatedBatch = await tx.sortingBatch.update({
      where: { id: batch.id },
      data: {
        status: SortingBatchStatus.Active,
        startTime: batch.startTime ?? new Date()
      }
    })

    await tx.sortingBatchLog.create({
      data: {
        sortingBatchId: batch.id,
        status: SortingBatchStatus.Active,
        description: generateSortingBatchEventDescription({
          status: SortingBatchStatus.Active,
          batchCode: batch.code,
          facilityName: batch.facility.name
        })
      }
    })

    return updatedBatch
  })
}

export async function completeSortingBatch(
  fastify: FastifyInstance,
  id: number
) {
  const batch = await fastify.prisma.sortingBatch.findUniqueOrThrow({
    where: { id },
    include: {
      barcodes: { select: { totalParcels: true } },
      _count: { select: { looseParcels: true } }
    }
  })

  if (batch.status !== SortingBatchStatus.Active) {
    throw new Error(
      `Invalid State Transition: Sorting Batch '${batch.code}' cannot transition from '${batch.status}' to '${SortingBatchStatus.Completed}'. Activate it first.`
    )
  }

  const baggedParcelsCount = batch.barcodes.reduce(
    (sum, bag) => sum + bag.totalParcels,
    0
  )
  const totalParcels = baggedParcelsCount + batch._count.looseParcels
  const now = new Date()

  return await fastify.prisma.$transaction(async (tx) => {
    const updatedBatch = await tx.sortingBatch.update({
      where: { id: batch.id },
      data: {
        status: SortingBatchStatus.Completed,
        completedAt: now,
        endTime: batch.endTime ?? now
      }
    })

    await tx.sortingBatchLog.create({
      data: {
        sortingBatchId: batch.id,
        status: SortingBatchStatus.Completed,
        description: generateSortingBatchEventDescription({
          status: SortingBatchStatus.Completed,
          batchCode: batch.code,
          totalParcels
        })
      }
    })

    return updatedBatch
  })
}

export async function cancelSortingBatch(
  fastify: FastifyInstance,
  id: number,
  data?: CancelSortingBatchBody
) {
  const batch = await fastify.prisma.sortingBatch.findUniqueOrThrow({
    where: { id }
  })

  if (
    batch.status === SortingBatchStatus.Completed ||
    batch.status === SortingBatchStatus.Cancelled
  ) {
    throw new Error(
      `Invalid State Transition: Sorting Batch '${batch.code}' cannot transition from '${batch.status}' to '${SortingBatchStatus.Cancelled}'.`
    )
  }

  return await fastify.prisma.$transaction(async (tx) => {
    const updatedBatch = await tx.sortingBatch.update({
      where: { id: batch.id },
      data: {
        status: SortingBatchStatus.Cancelled
      }
    })

    await tx.sortingBatchLog.create({
      data: {
        sortingBatchId: batch.id,
        status: SortingBatchStatus.Cancelled,
        description: generateSortingBatchEventDescription({
          status: SortingBatchStatus.Cancelled,
          reason: data?.reason
        })
      }
    })

    return updatedBatch
  })
}
