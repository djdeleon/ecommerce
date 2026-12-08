import {
  QueueAllocatorVehicle,
  queueAllocatorManifest,
  QueueAllocatorParcel
} from '#modules/manifests/utils/queue-allocator.js'
import { describe, it, expect } from 'vitest'

describe('queueAllocatorManifest (Greedy Bin-Packing & FIFO Allocator)', () => {
  const mockVehicles: QueueAllocatorVehicle[] = [
    {
      id: 1,
      vehicleProfile: {
        maxWeightCapacityG: 50000, // 50kg
        maxUsableVolumeCbm: 1.0
      }
    },
    {
      id: 2,
      vehicleProfile: {
        maxWeightCapacityG: 100000, // 100kg
        maxUsableVolumeCbm: 2.5
      }
    }
  ]

  it('should return an empty queue if no parcels are provided', () => {
    const result = queueAllocatorManifest({}, mockVehicles)
    expect(result).toEqual([])
  })

  it('should pack parcels into a single vehicle when capacity permits', () => {
    const parcelsBySector: Record<number, QueueAllocatorParcel[]> = {
      101: [
        {
          id: 1,
          originSectorId: 101,
          weightGrams: 10000,
          calculatedCbm: 0.2,
          declaredValue: 1000,
          createdAt: new Date()
        },
        {
          id: 2,
          originSectorId: 101,
          weightGrams: 15000,
          calculatedCbm: 0.3,
          declaredValue: 1500,
          createdAt: new Date()
        }
      ]
    }

    const result = queueAllocatorManifest(parcelsBySector, mockVehicles)

    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({
      originSectorId: 101,
      totalCount: 2,
      totalWeightGrams: 25000,
      totalCbm: 0.5,
      parcelIds: [1, 2],
      selectedVehicle: mockVehicles[0] // Smaller vehicle (ID 1) used first
    })
  })

  it('should chunk parcels across multiple vehicles when capacity is exceeded', () => {
    const parcelsBySector: Record<number, QueueAllocatorParcel[]> = {
      101: [
        {
          id: 1,
          originSectorId: 101,
          weightGrams: 40000,
          calculatedCbm: 0.8,
          declaredValue: 4000,
          createdAt: new Date('2026-01-01T08:00:00Z')
        },
        {
          id: 2,
          originSectorId: 101,
          weightGrams: 30000,
          calculatedCbm: 0.6,
          declaredValue: 3000,
          createdAt: new Date('2026-01-01T09:00:00Z')
        }
      ]
    }

    const result = queueAllocatorManifest(parcelsBySector, mockVehicles)

    // Vehicle 1 (max 50kg/1.0 CBM) takes Parcel 1 (40kg/0.8 CBM). Parcel 2 overflows.
    // Vehicle 2 (max 100kg/2.5 CBM) takes Parcel 2 (30kg/0.6 CBM).
    expect(result).toHaveLength(2)
    expect(result[0].parcelIds).toEqual([1])
    expect(result[0].selectedVehicle?.id).toBe(1)

    expect(result[1].parcelIds).toEqual([2])
    expect(result[1].selectedVehicle?.id).toBe(2)
  })

  it('should handle unassigned chunks gracefully when vehicles run out', () => {
    const parcelsBySector: Record<number, QueueAllocatorParcel[]> = {
      101: [
        {
          id: 1,
          originSectorId: 101,
          weightGrams: 10000,
          calculatedCbm: 0.1,
          declaredValue: 1000,
          createdAt: new Date()
        },
        {
          id: 2,
          originSectorId: 101,
          weightGrams: 10000,
          calculatedCbm: 0.1,
          declaredValue: 1000,
          createdAt: new Date()
        }
      ]
    }

    // Pass only 1 vehicle, but 2 chunks needed? No, both fit in 1 vehicle.
    // Let's test when vehicles list is empty.
    const result = queueAllocatorManifest(parcelsBySector, [])

    expect(result).toHaveLength(1)
    expect(result[0].selectedVehicle).toBeNull()
    expect(result[0].parcelIds).toEqual([1, 2])
  })
})

describe('queueAllocatorManifest (Volumetric & Weight Constraints)', () => {
  const mockVehiclesWithAllocationTarget: QueueAllocatorVehicle[] = [
    {
      id: 10,
      vehicleProfile: {
        maxWeightCapacityG: 50000, // 50kg limit
        maxUsableVolumeCbm: 2.0, // 2.0 CBM raw
        allocationVolumeTarget: 0.8 // 80% effective target -> 1.6 CBM max usable
      }
    }
  ]

  it('should split chunk when volumetric limit (affected by allocationVolumeTarget) is reached first even if weight is low', () => {
    const parcelsBySector: Record<number, QueueAllocatorParcel[]> = {
      201: [
        // Volumetric heavy parcel: 5kg but 1.0 CBM
        {
          id: 1,
          originSectorId: 201,
          weightGrams: 5000,
          calculatedCbm: 1.0,
          declaredValue: 500,
          createdAt: new Date('2026-01-01T08:00:00Z')
        },
        // Second parcel: 5kg and 0.8 CBM -> Total volume would be 1.8 CBM, exceeding effective 1.6 CBM limit
        {
          id: 2,
          originSectorId: 201,
          weightGrams: 5000,
          calculatedCbm: 0.8,
          declaredValue: 500,
          createdAt: new Date('2026-01-01T09:00:00Z')
        }
      ]
    }

    const result = queueAllocatorManifest(
      parcelsBySector,
      mockVehiclesWithAllocationTarget
    )

    // Should create two chunks because Parcel 2 breaches the 1.6 CBM volumetric ceiling (2.0 * 0.8)
    expect(result).toHaveLength(2)
    expect(result[0].parcelIds).toEqual([1])
    expect(result[0].totalCbm).toBe(1.0)

    expect(result[1].parcelIds).toEqual([2])
    expect(result[1].totalCbm).toBe(0.8)
  })

  it('should split chunk when weight capacity is reached first even if volume is low', () => {
    const heavyCapacityVehicles: QueueAllocatorVehicle[] = [
      {
        id: 20,
        vehicleProfile: {
          maxWeightCapacityG: 20000, // 20kg limit
          maxUsableVolumeCbm: 5.0, // Large volume
          allocationVolumeTarget: 1.0
        }
      }
    ]

    const parcelsBySector: Record<number, QueueAllocatorParcel[]> = {
      202: [
        // Heavy parcel: 15kg but only 0.1 CBM
        {
          id: 101,
          originSectorId: 202,
          weightGrams: 15000,
          calculatedCbm: 0.1,
          declaredValue: 1000,
          createdAt: new Date('2026-01-01T08:00:00Z')
        },
        // Second parcel: 10kg and 0.1 CBM -> Total weight would be 25kg, exceeding 20kg weight limit
        {
          id: 102,
          originSectorId: 202,
          weightGrams: 10000,
          calculatedCbm: 0.1,
          declaredValue: 1000,
          createdAt: new Date('2026-01-01T09:00:00Z')
        }
      ]
    }

    const result = queueAllocatorManifest(
      parcelsBySector,
      heavyCapacityVehicles
    )

    // Should create two chunks because Parcel 102 breaches the 20kg weight capacity
    expect(result).toHaveLength(2)
    expect(result[0].parcelIds).toEqual([101])
    expect(result[0].totalWeightGrams).toBe(15000)

    expect(result[1].parcelIds).toEqual([102])
    expect(result[1].totalWeightGrams).toBe(10000)
  })
})
