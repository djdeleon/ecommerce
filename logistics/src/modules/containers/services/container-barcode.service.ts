import { FastifyInstance } from 'fastify'
import {
  StoreContainerBarcodeBody,
  UpdateContainerBarcodeBody
} from '../schema/container-barcode.schema.js'
import { ContainerStatus } from '@prisma/client'
import { renderLabelContainerBarcode } from '../container-barcode-render-label.js'

// Format: [FACILITY_CODE]-[YYYYMMDD]-CB-[SEQUENCE] e.g., GW-MNL-01-20261005-CB-001
export async function generateContainerBarcodeCode(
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

  const prefix = `${facility.code}-${dateStr}-CB`

  const countToday = await fastify.prisma.containerBarcode.count({
    where: {
      code: {
        startsWith: prefix
      }
    }
  })

  const sequence = String(countToday + 1).padStart(3, '0')
  return `${prefix}-${sequence}`
}

export async function getOrCreateActiveContainerBarcode(
  fastify: FastifyInstance,
  sortingBatchId: number,
  containerId: number,
  facilityId: number
) {
  let containerBarcode = await fastify.prisma.containerBarcode.findFirst({
    where: {
      status: ContainerStatus.Open,
      sortingBatchId,
      containerId
    },
    include: {
      Container: {
        include: {
          profile: true,
          currentFacility: true,
          nextFacility: true
        }
      }
    }
  })

  if (!containerBarcode) {
    const code = await generateContainerBarcodeCode(fastify, facilityId)
    containerBarcode = await fastify.prisma.containerBarcode.create({
      data: {
        code,
        sortingBatchId,
        containerId,
        status: ContainerStatus.Open
      },
      include: {
        Container: {
          include: {
            profile: true,
            currentFacility: true,
            nextFacility: true
          }
        }
      }
    })
  }

  return containerBarcode
}

export async function indexContainerBarcode(fastify: FastifyInstance) {
  return await fastify.prisma.containerBarcode.findMany({
    include: {
      Container: {
        include: {
          profile: true,
          currentFacility: true,
          nextFacility: true
        }
      }
    },
    orderBy: { createdAt: 'desc' }
  })
}

export async function storeContainerBarcode(
  fastify: FastifyInstance,
  data: StoreContainerBarcodeBody
) {
  let code = data.code

  if (!code) {
    const container = await fastify.prisma.container.findUniqueOrThrow({
      where: { id: data.containerId },
      select: { currentFacilityId: true }
    })

    code = await generateContainerBarcodeCode(
      fastify,
      container.currentFacilityId
    )
  }

  return await fastify.prisma.containerBarcode.create({
    data: {
      ...data,
      code
    },
    include: {
      Container: {
        include: {
          profile: true,
          currentFacility: true,
          nextFacility: true
        }
      }
    }
  })
}

export async function showContainerBarcode(
  fastify: FastifyInstance,
  id: number
) {
  return await fastify.prisma.containerBarcode.findUniqueOrThrow({
    where: { id },
    include: {
      Container: {
        include: {
          profile: true,
          currentFacility: true,
          nextFacility: true
        }
      }
    }
  })
}

export async function updateContainerBarcode(
  fastify: FastifyInstance,
  id: number,
  data: UpdateContainerBarcodeBody
) {
  return await fastify.prisma.containerBarcode.update({
    where: { id },
    data,
    include: {
      Container: {
        include: {
          profile: true,
          currentFacility: true,
          nextFacility: true
        }
      }
    }
  })
}

export async function deleteContainerBarcode(
  fastify: FastifyInstance,
  id: number
) {
  return await fastify.prisma.containerBarcode.delete({
    where: { id }
  })
}

export async function fullContainerBarcode(
  fastify: FastifyInstance,
  id: number
) {
  return await fastify.prisma.$transaction(async (tx) => {
    const barcode = await tx.containerBarcode.update({
      where: { id },
      data: { status: ContainerStatus.Full },
      include: {
        Container: {
          include: {
            profile: true,
            currentFacility: true,
            nextFacility: true
          }
        }
      }
    })

    await tx.containerBarcodeLog.create({
      data: {
        barcodeId: barcode.id,
        status: ContainerStatus.Full,
        description: `Container barcode ${barcode.code} marked as Full.`
      }
    })

    return barcode
  })
}

export async function sealContainerBarcode(
  fastify: FastifyInstance,
  id: number
) {
  return await fastify.prisma.$transaction(async (tx) => {
    const barcode = await tx.containerBarcode.update({
      where: { id },
      data: { status: ContainerStatus.Sealed },
      include: {
        Container: {
          include: {
            profile: true,
            currentFacility: true,
            nextFacility: true
          }
        }
      }
    })

    await tx.containerBarcodeLog.create({
      data: {
        barcodeId: barcode.id,
        status: ContainerStatus.Sealed,
        description: `Container barcode ${barcode.code} sealed successfully.`
      }
    })

    return barcode
  })
}

export async function deliverContainerBarcode(
  fastify: FastifyInstance,
  id: number
) {
  return await fastify.prisma.$transaction(async (tx) => {
    const barcode = await tx.containerBarcode.update({
      where: { id },
      data: { status: ContainerStatus.Delivered },
      include: {
        Container: {
          include: {
            profile: true,
            currentFacility: true,
            nextFacility: true
          }
        }
      }
    })

    await tx.containerBarcodeLog.create({
      data: {
        barcodeId: barcode.id,
        status: ContainerStatus.Delivered,
        description: `Container barcode ${barcode.code} delivered successfully.`
      }
    })

    return barcode
  })
}

export async function unbagContainerBarcode(
  fastify: FastifyInstance,
  id: number
) {
  return await fastify.prisma.$transaction(async (tx) => {
    const barcode = await tx.containerBarcode.update({
      where: { id },
      data: { status: ContainerStatus.Unbagged },
      include: {
        Container: {
          include: {
            profile: true,
            currentFacility: true,
            nextFacility: true
          }
        }
      }
    })

    await tx.containerBarcodeLog.create({
      data: {
        barcodeId: barcode.id,
        status: ContainerStatus.Unbagged,
        description: `Container barcode ${barcode.code} unbagged successfully.`
      }
    })

    return barcode
  })
}

export async function labelContainerBarcode(
  fastify: FastifyInstance,
  id: number
): Promise<string> {
  const containerBarcode =
    await fastify.prisma.containerBarcode.findUniqueOrThrow({
      where: { id },
      include: {
        Container: {
          include: {
            currentFacility: true,
            nextFacility: true
          }
        },
        sortingBatch: true
      }
    })

  return renderLabelContainerBarcode(containerBarcode)
}
