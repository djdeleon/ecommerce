import { ContainerBarcode } from '@prisma/client'

export interface QueueAllocatorLinehaulParcel {
  id: number
  weightGrams: number
  calculatedCbm: number
  declaredValue: number | string | null
  [key: string]: any
}

export interface QueueAllocatorLinehaulVehicle {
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
  selectedVehicle: QueueAllocatorLinehaulVehicle | null
}

// export function queueAllocatorLinehaul(
//   containerBarcodes: ContainerBarcode[],
//   availableVehicles: QueueAllocatorLinehaulVehicle[]
// ) {
//   for (const vehicle of availableVehicles) {
//     console.log({ vehicle })
//     const maxWeightCapacityG = vehicle.vehicleProfile.maxWeightCapacityG
//     const maxUsableVolumeCbm = vehicle.vehicleProfile.maxUsableVolumeCbm
//     const allocationVolumeTarget =
//       vehicle.vehicleProfile.allocationVolumeTarget ?? 1.0
//     const effectiveMaxVolume = maxUsableVolumeCbm * allocationVolumeTarget

//     let containerBarcodeIndex = 0
//     let containerBarcodeTotalWeight = 0
//     let containerBarcodeTotalCbm = 0

//     const queue: Record<number, any[]> = {}
//     if (!queue[vehicle.id]) {
//       queue[Number(vehicle.id)] = []
//     }

//     while (containerBarcodeIndex < containerBarcodes.length) {
//       const containerTotalWeight =
//         containerBarcodes[containerBarcodeIndex].totalWeight
//       const containerTotalCbm =
//         containerBarcodes[containerBarcodeIndex].totalCbm

//       // Do the Overflow
//       if (
//         containerBarcodeTotalWeight + containerTotalWeight >
//           maxWeightCapacityG ||
//         containerBarcodeTotalCbm + containerTotalCbm > effectiveMaxVolume
//       ) {
//         console.log('here', containerBarcodeIndex)
//         containerBarcodeTotalWeight = 0
//         containerBarcodeTotalCbm = 0

//         // reset the pointer
//         // containerBarcodeTotalWeight =
//         //   containerBarcodes[containerBarcodeIndex].totalWeight
//         // containerBarcodeTotalCbm =
//         //   containerBarcodes[containerBarcodeIndex].totalCbm
//         // how about the vehicle?
//         // - I think I have to make it pointerize so I can move on to the next vehicle iteration
//         /**
//          * VISUALIZE THE REAL WORLD SCENE
//          * imagine that there are vehicles lined up w/ maxCapacityWeight and Volume
//          * then there are containers w/ totalWeight and totalCbm
//          * using i for Container Pointer
//          * using j for Vehicle Pointer
//          * if it passes the condition (loadable), we load the container then increment the Container Pointer
//          * if it passes the condition (capped), we do nothing to the current container BUT increment the Vehicle Pointer, then run it in the loadble/capped condition (cycle).
//          * // Sample Result
//          * [{vehicleId: 1, maxCapacity: 20000, containers: [...]}]
//          */
//       }

//       queue[vehicle.id].push(containerBarcodes[containerBarcodeIndex])

//       containerBarcodeTotalWeight += containerTotalWeight
//       containerBarcodeTotalCbm += containerTotalCbm

//       containerBarcodeIndex++
//     }
//   }
// }

export function queueAllocatorLinehaul(
  containerBarcodes: ContainerBarcode[],
  availableVehicles: QueueAllocatorLinehaulVehicle[]
) {
  type QueuedVehicle = (typeof availableVehicles)[number] & {
    containers: typeof containerBarcodes
  }

  if (!containerBarcodes || !availableVehicles) {
    return []
  }

  let i = 0
  let j = 0
  const queue: QueuedVehicle[] = []

  while (i < availableVehicles.length && j < containerBarcodes.length) {
    const vehicle = availableVehicles[i]

    const maxWeightCapacityG = vehicle.vehicleProfile.maxWeightCapacityG
    const maxUsableVolumeCbm = vehicle.vehicleProfile.maxUsableVolumeCbm
    const allocationVolumeTarget =
      vehicle.vehicleProfile.allocationVolumeTarget ?? 1.0
    const effectiveMaxVolume = maxUsableVolumeCbm * allocationVolumeTarget

    let currentContainerTotalWeight = 0
    let currentContainerTotalCbm = 0

    while (j < containerBarcodes.length) {
      const container = containerBarcodes[j]
      const containerTotalWeight = container.totalWeightGrams
      const containerTotalCbm = container.totalVolumeCbm

      if (
        currentContainerTotalWeight + containerTotalWeight >
          maxWeightCapacityG ||
        currentContainerTotalCbm + containerTotalCbm > effectiveMaxVolume
      ) {
        break
      }

      currentContainerTotalWeight += containerTotalWeight
      currentContainerTotalCbm += containerTotalCbm

      if (!queue[i]) {
        queue[i] = { ...vehicle, containers: [] }
      }
      queue[i].containers.push(container)

      j++
    }

    i++
  }

  return queue.filter(Boolean)
}
