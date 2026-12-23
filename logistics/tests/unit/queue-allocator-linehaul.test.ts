import { describe, it, expect } from 'vitest'
import { ContainerBarcode, ContainerStatus } from '@prisma/client'
import {
  QueueAllocatorLinehaulVehicle,
  queueAllocatorLinehaul
} from '#modules/linehaul/utils/queue-allocator.js'
import { Decimal } from '@prisma/client/runtime/client'

function makeContainer(
  id: number,
  totalWeightGrams: number,
  totalVolumeCbm: number
): ContainerBarcode {
  return {
    id,
    code: `CB-${id}`,
    containerId: id,
    sortingBatchId: 1,
    fleetTransportId: null,
    status: ContainerStatus.Open,
    totalWeightGrams,
    totalVolumeCbm,
    totalDeclaredValue: new Decimal(100.0),
    totalParcels: 1,
    createdAt: new Date(),
    updatedAt: new Date()
  }
}

function makeVehicle(
  id: number,
  maxWeightCapacityG: number,
  maxUsableVolumeCbm: number,
  allocationVolumeTarget: number | null = 1.0
): QueueAllocatorLinehaulVehicle {
  return {
    id,
    vehicleProfile: {
      maxWeightCapacityG,
      maxUsableVolumeCbm,
      allocationVolumeTarget
    }
  } as QueueAllocatorLinehaulVehicle
}

describe('queueAllocatorLinehaul', () => {
  it('returns an empty array when containers or vehicles are empty', () => {
    const vehicle = makeVehicle(1, 10000, 10)
    const container = makeContainer(1, 5000, 5)

    expect(queueAllocatorLinehaul([], [vehicle])).toEqual([])
    expect(queueAllocatorLinehaul([container], [])).toEqual([])
    expect(queueAllocatorLinehaul([], [])).toEqual([])
  })

  it('packs containers right up to exact weight and volume capacity', () => {
    const vehicle = makeVehicle(1, 10000, 10)
    const c1 = makeContainer(1, 6000, 6)
    const c2 = makeContainer(2, 4000, 4) // Hits exact 10,000g and 10 CBM

    const result = queueAllocatorLinehaul([c1, c2], [vehicle])

    expect(result).toHaveLength(1)
    expect(result[0].id).toBe(1)
    expect(result[0].containers.map((c) => c.id)).toEqual([1, 2])
  })

  it('spills over to the next vehicle when volume target is exceeded', () => {
    // Effective max volume = 10 * 0.8 = 8 CBM
    const v1 = makeVehicle(1, 20000, 10, 0.8)
    const v2 = makeVehicle(2, 20000, 10, 1.0)

    const c1 = makeContainer(1, 5000, 5)
    const c2 = makeContainer(2, 5000, 4) // 5 + 4 = 9 CBM > 8 CBM target

    const result = queueAllocatorLinehaul([c1, c2], [v1, v2])

    expect(result).toHaveLength(2)
    expect(result[0].containers.map((c) => c.id)).toEqual([1])
    expect(result[1].containers.map((c) => c.id)).toEqual([2])
  })

  it('skips a smaller vehicle if a single container is too large for it', () => {
    const smallVan = makeVehicle(1, 5000, 5)
    const bigTruck = makeVehicle(2, 20000, 20)
    const heavyContainer = makeContainer(1, 12000, 10)

    const result = queueAllocatorLinehaul(
      [heavyContainer],
      [smallVan, bigTruck]
    )

    // smallVan is skipped (no undefined hole), bigTruck gets the container
    expect(result).toHaveLength(1)
    expect(result[0].id).toBe(2)
    expect(result[0].containers.map((c) => c.id)).toEqual([1])
  })

  it('leaves remaining containers unloaded if all vehicles fill up', () => {
    const vehicle = makeVehicle(1, 5000, 5)
    const c1 = makeContainer(1, 5000, 5)
    const c2 = makeContainer(2, 2000, 2) // Cannot fit, no second vehicle

    const result = queueAllocatorLinehaul([c1, c2], [vehicle])

    expect(result).toHaveLength(1)
    expect(result[0].containers.map((c) => c.id)).toEqual([1])
  })
})
