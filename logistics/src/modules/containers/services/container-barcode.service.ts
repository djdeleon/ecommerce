import { FastifyInstance } from 'fastify'
import {
  StoreContainerBarcodeBody,
  UpdateContainerBarcodeBody
} from '../schema/container-barcode.schema.js'
import { Container, ContainerStatus, Facility } from '@prisma/client'
import { renderLabelContainerBarcode } from '../container-barcode-render-label.js'
import {
  assertContainerBarcodeTransition,
  generateContainerBarcodeEventDescription
} from '../container-barcode.state.js'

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
  currentFacilityId: number,
  nextFacility: Facility | null,
  targetSectorId: number | null
) {
  let containerBarcode = await fastify.prisma.containerBarcode.findFirst({
    where: {
      status: ContainerStatus.Open,
      sortingBatchId
    },
    include: {
      container: {
        include: {
          profile: true,
          currentFacility: true,
          nextFacility: true
        }
      }
    }
  })

  if (!containerBarcode) {
    let container: Container | null

    if (nextFacility) {
      container = await fastify.prisma.container.findFirstOrThrow({
        where: {
          currentFacilityId,
          nextFacilityId: nextFacility.id
        }
      })
    } else {
      container = await fastify.prisma.container.findFirstOrThrow({
        where: {
          currentFacilityId,
          targetSectorId
        }
      })
    }

    const code = await generateContainerBarcodeCode(fastify, currentFacilityId)
    containerBarcode = await fastify.prisma.containerBarcode.create({
      data: {
        code,
        sortingBatchId,
        containerId: container.id,
        status: ContainerStatus.Open
      },
      include: {
        container: {
          include: {
            profile: true,
            currentFacility: true,
            nextFacility: true
          }
        }
      }
    })
  }

  console.log({ containerBarcode })

  return containerBarcode
}

export async function indexContainerBarcode(fastify: FastifyInstance) {
  return await fastify.prisma.containerBarcode.findMany({
    include: {
      container: {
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

  return await fastify.prisma.$transaction(async (tx) => {
    const containerBarcode = await tx.containerBarcode.create({
      data: {
        ...data,
        code
      },
      include: {
        container: {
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
        barcodeId: containerBarcode.id,
        status: ContainerStatus.Open,
        description: generateContainerBarcodeEventDescription({
          status: ContainerStatus.Open,
          facilityName: containerBarcode.container.currentFacility.name
        })
      }
    })

    return containerBarcode
  })
}

export async function showContainerBarcode(
  fastify: FastifyInstance,
  id: number
) {
  return await fastify.prisma.containerBarcode.findUniqueOrThrow({
    where: { id },
    include: {
      container: {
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
      container: {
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
        container: {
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
  const containerBarcode =
    await fastify.prisma.containerBarcode.findUniqueOrThrow({
      where: { id }
    })

  assertContainerBarcodeTransition(
    containerBarcode.status,
    ContainerStatus.Sealed,
    containerBarcode.code
  )

  return await fastify.prisma.$transaction(async (tx) => {
    const containerBarcode = await tx.containerBarcode.update({
      where: { id },
      data: { status: ContainerStatus.Sealed },
      include: {
        parcels: true,
        container: {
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
        barcodeId: containerBarcode.id,
        status: ContainerStatus.Sealed,
        description: generateContainerBarcodeEventDescription({
          status: ContainerStatus.Sealed,
          barcodeCode: containerBarcode.code
        })
      }
    })

    return containerBarcode
  })
}

export async function inCargoContainerBarcode(
  fastify: FastifyInstance,
  id: number
) {
  const containerBarcode =
    await fastify.prisma.containerBarcode.findUniqueOrThrow({
      where: { id }
    })

  assertContainerBarcodeTransition(
    containerBarcode.status,
    ContainerStatus.InCargo,
    containerBarcode.code
  )

  return await fastify.prisma.$transaction(async (tx) => {
    const barcode = await tx.containerBarcode.update({
      where: { id },
      data: { status: ContainerStatus.InCargo },
      include: {
        container: {
          include: {
            profile: true,
            currentFacility: true,
            nextFacility: true
          }
        },
        fleetTransport: {
          include: {
            vehicle: true,
            manifest: true,
            linehaul: true,
            delivery: true
          }
        }
      }
    })

    const transportCode =
      barcode.fleetTransport?.manifest?.code ??
      barcode.fleetTransport?.linehaul?.code ??
      barcode.fleetTransport?.delivery?.code

    await tx.containerBarcodeLog.create({
      data: {
        barcodeId: barcode.id,
        status: ContainerStatus.InCargo,
        description: generateContainerBarcodeEventDescription({
          status: ContainerStatus.InCargo,
          transportCode,
          vehiclePlate: barcode.fleetTransport?.vehicle.plateNumber
        })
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
        container: {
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
  const containerBarcode =
    await fastify.prisma.containerBarcode.findUniqueOrThrow({ where: { id } })

  assertContainerBarcodeTransition(
    containerBarcode.status,
    ContainerStatus.Unbagged,
    containerBarcode.code
  )

  return await fastify.prisma.$transaction(async (tx) => {
    const barcode = await tx.containerBarcode.update({
      where: { id },
      data: { status: ContainerStatus.Unbagged },
      include: {
        container: {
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
        container: {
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
