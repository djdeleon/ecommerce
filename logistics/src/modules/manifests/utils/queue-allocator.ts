import { PhysicalVehicleWithRelations } from '#modules/deliveries/utils/queue-allocator.js'
import { Parcel } from '@prisma/client'

export interface QueueAllocatorParcel {
  id: number
  originSectorId: number
  weightGrams: number
  calculatedCbm: number
  declaredValue: number | string | null
  [key: string]: any
}

export interface QueueAllocatorVehicle {
  id: number
  vehicleProfile: {
    maxWeightCapacityG: number
    maxUsableVolumeCbm: number
    allocationVolumeTarget?: number
    [key: string]: any
  }
  [key: string]: any
}

export interface ManifestQueueItem {
  originSectorId: number
  totalCount: number
  totalWeightGrams: number
  totalCbm: number
  totalDeclaredValue: number
  parcelIds: number[]
  selectedVehicle: QueueAllocatorVehicle | null
}

/**
 * Greedy bin-packing algorithm to chunk prioritized FIFO parcels into manifest queues
 * based on available physical vehicle capacities, taking into account both weight limits
 * and volumetric/usable CBM thresholds.
 */
// export function queueAllocatorManifest(
//   parcelsBySector: Record<number, QueueAllocatorParcel[]>,
//   availableVehicles: QueueAllocatorVehicle[]
// ): ManifestQueueItem[] {
//   // Sort vehicles by capacity ascending so smaller vehicles are utilized first
//   const sortedVehicles = [...availableVehicles].sort(
//     (a, b) =>
//       a.vehicleProfile.maxWeightCapacityG - b.vehicleProfile.maxWeightCapacityG
//   )

//   const assignedVehicleIds = new Set<number>()
//   const manifestsQueue: ManifestQueueItem[] = []

//   for (const sectorIdStr of Object.keys(parcelsBySector)) {
//     const sectorId = Number(sectorIdStr)
//     const sectorParcels = parcelsBySector[sectorId]

//     let parcelIndex = 0

//     while (parcelIndex < sectorParcels.length) {
//       const availableVehicle = sortedVehicles.find(
//         (v) => !assignedVehicleIds.has(v.id)
//       )

//       const maxWeight =
//         availableVehicle?.vehicleProfile.maxWeightCapacityG ?? 1000000
//       const rawMaxVolume =
//         availableVehicle?.vehicleProfile.maxUsableVolumeCbm ?? 3.3
//       const volumeTarget =
//         availableVehicle?.vehicleProfile.allocationVolumeTarget ?? 1.0
//       const effectiveMaxVolume = rawMaxVolume * volumeTarget

//       let currentWeight = 0
//       let currentVolume = 0
//       let currentDeclaredValue = 0
//       const chunkParcelIds: number[] = []

//       while (parcelIndex < sectorParcels.length) {
//         const parcel = sectorParcels[parcelIndex]
//         const pWeight = parcel.weightGrams ?? 0
//         const pVolume = parcel.calculatedCbm ?? 0

//         if (
//           chunkParcelIds.length > 0 &&
//           (currentWeight + pWeight > maxWeight ||
//             currentVolume + pVolume > effectiveMaxVolume)
//         ) {
//           break
//         }

//         chunkParcelIds.push(parcel.id)
//         currentWeight += pWeight
//         currentVolume += pVolume
//         currentDeclaredValue += Number(parcel.declaredValue ?? 0)
//         parcelIndex++
//       }

//       if (chunkParcelIds.length > 0) {
//         const selectedVehicle = availableVehicle || null
//         if (selectedVehicle) {
//           assignedVehicleIds.add(selectedVehicle.id)
//         }

//         manifestsQueue.push({
//           originSectorId: sectorId,
//           totalCount: chunkParcelIds.length,
//           totalWeightGrams: currentWeight,
//           totalCbm: Number(currentVolume.toFixed(4)),
//           totalDeclaredValue: currentDeclaredValue,
//           parcelIds: chunkParcelIds,
//           selectedVehicle
//         })
//       }
//     }
//   }

//   return manifestsQueue
// }

export function queueAllocatorManifest(
  parcels: Parcel[],
  motorcycle: PhysicalVehicleWithRelations
) {
  const maxWeight = motorcycle.vehicleProfile.maxWeightCapacityG
  const effectiveMaxVolume =
    motorcycle.vehicleProfile.maxUsableVolumeCbm *
    motorcycle.vehicleProfile.allocationVolumeTarget

  let currentWeight = 0
  let currentVolume = 0
  let currentDeclaredValue = 0

  const allocatedParcels: Parcel[] = []

  for (const parcel of parcels) {
    const pWeight = parcel.weightGrams ?? 0
    const pVolume = parcel.calculatedCbm ?? 0

    if (
      allocatedParcels.length === 0 &&
      (pWeight > maxWeight || pVolume > effectiveMaxVolume)
    ) {
      continue
    }

    if (
      currentWeight + pWeight > maxWeight ||
      currentVolume + pVolume > effectiveMaxVolume
    ) {
      break
    }

    allocatedParcels.push(parcel)
    currentWeight += pWeight
    currentVolume += pVolume
    currentDeclaredValue += Number(parcel.declaredValue)
  }

  return {
    totalWeightGrams: currentWeight,
    totalVolumeCbm: currentVolume,
    totalDeclaredValue: currentDeclaredValue,
    totalParcels: allocatedParcels.length,
    allocatedParcels
  }
}
