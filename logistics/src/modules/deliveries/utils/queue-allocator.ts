export interface QueueAllocatorDeliveryParcel {
  id: number
  destinationSectorId: number
  weightGrams: number
  calculatedCbm: number
  declaredValue: number | string | null
  [key: string]: any
}

export interface QueueAllocatorDeliveryVehicle {
  id: number
  vehicleProfile: {
    maxWeightCapacityG: number
    maxUsableVolumeCbm: number
    allocationVolumeTarget?: number
    [key: string]: any
  }
  [key: string]: any
}

export interface DeliveryQueueItem {
  destinationSectorId: number
  totalCount: number
  totalWeightGrams: number
  totalCbm: number
  totalDeclaredValue: number
  parcelIds: number[]
  selectedVehicle: QueueAllocatorDeliveryVehicle | null
}

/**
 * Greedy bin-packing algorithm to chunk prioritized FIFO parcels into last-mile delivery queues
 * based on available physical vehicle capacities, respecting weight limits and volumetric targets.
 */
export function queueAllocatorDelivery(
  parcelsBySector: Record<number, QueueAllocatorDeliveryParcel[]>,
  availableVehicles: QueueAllocatorDeliveryVehicle[]
): DeliveryQueueItem[] {
  // Sort vehicles by capacity ascending so smaller vehicles / motorcycles are utilized first
  const sortedVehicles = [...availableVehicles].sort(
    (a, b) =>
      a.vehicleProfile.maxWeightCapacityG - b.vehicleProfile.maxWeightCapacityG
  )

  const assignedVehicleIds = new Set<number>()
  const deliveryQueue: DeliveryQueueItem[] = []

  for (const sectorIdStr of Object.keys(parcelsBySector)) {
    const sectorId = Number(sectorIdStr)
    const sectorParcels = parcelsBySector[sectorId]

    let parcelIndex = 0

    while (parcelIndex < sectorParcels.length) {
      const availableVehicle = sortedVehicles.find(
        (v) => !assignedVehicleIds.has(v.id)
      )

      const maxWeight =
        availableVehicle?.vehicleProfile.maxWeightCapacityG ?? 15000 // Default motorcycle limit e.g. 15kg
      const rawMaxVolume =
        availableVehicle?.vehicleProfile.maxUsableVolumeCbm ?? 0.5 // Default motorcycle CBM
      const volumeTarget =
        availableVehicle?.vehicleProfile.allocationVolumeTarget ?? 1.0
      const effectiveMaxVolume = rawMaxVolume * volumeTarget

      let currentWeight = 0
      let currentVolume = 0
      let currentDeclaredValue = 0
      const chunkParcelIds: number[] = []

      while (parcelIndex < sectorParcels.length) {
        const parcel = sectorParcels[parcelIndex]
        const pWeight = parcel.weightGrams ?? 0
        const pVolume = parcel.calculatedCbm ?? 0

        if (
          chunkParcelIds.length > 0 &&
          (currentWeight + pWeight > maxWeight ||
            currentVolume + pVolume > effectiveMaxVolume)
        ) {
          break
        }

        chunkParcelIds.push(parcel.id)
        currentWeight += pWeight
        currentVolume += pVolume
        currentDeclaredValue += Number(parcel.declaredValue ?? 0)
        parcelIndex++
      }

      if (chunkParcelIds.length > 0) {
        const selectedVehicle = availableVehicle || null
        if (selectedVehicle) {
          assignedVehicleIds.add(selectedVehicle.id)
        }

        deliveryQueue.push({
          destinationSectorId: sectorId,
          totalCount: chunkParcelIds.length,
          totalWeightGrams: currentWeight,
          totalCbm: Number(currentVolume.toFixed(4)),
          totalDeclaredValue: currentDeclaredValue,
          parcelIds: chunkParcelIds,
          selectedVehicle
        })
      }
    }
  }

  return deliveryQueue
}
