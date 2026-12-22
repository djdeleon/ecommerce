import { Parcel, PhysicalVehicle, Prisma } from '@prisma/client'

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
  sectorId: number
  totalCount: number
  totalWeightGrams: number
  totalCbm: number
  totalDeclaredValue: number
  parcels: QueueAllocatorDeliveryParcel[]
  selectedVehicle: QueueAllocatorDeliveryVehicle | null
}

export type PhysicalVehicleWithRelations = Prisma.PhysicalVehicleGetPayload<{
  include: {
    vehicleProfile: true
  }
}>

export type SectorWithRelations = Prisma.SectorGetPayload<{
  include: { destinationParcels: true }
}>

/**
 * Greedy bin-packing algorithm to chunk prioritized FIFO parcels into last-mile delivery queues
 * based on available physical vehicle capacities, respecting weight limits and volumetric targets.
 */
// export function queueAllocatorDelivery(
//   parcelsBySector: Record<number, QueueAllocatorDeliveryParcel[]>,
//   motorcycles: QueueAllocatorDeliveryVehicle[]
// ): DeliveryQueueItem[] {
//   // Sort vehicles by capacity ascending so smaller vehicles / motorcycles are utilized first
//   const sortedVehicles = [...motorcycles].sort(
//     (a, b) =>
//       a.vehicleProfile.maxWeightCapacityG - b.vehicleProfile.maxWeightCapacityG
//   )

//   // vA has 60kg
//   // vB has 60kg

//   // pA has 10kg
//   // pB has 30kg
//   // pC has 20kg
//   // pD has 20kg

//   console.log({ parcelsBySector })

//   // for (const vehicle of sortedVehicles) {
//   //   const selectedVehicle = vehicle

//   //   const idx = 0

//   //   /**
//   //    * I HAVE COME TO REALIZE
//   //    * - What is happening is there is only one or two motorcycle but the facility has 3 Sectors and each seactor can have multiple queues.
//   //    * - - We are looping the parcelBySectors based on sectors but the vehicle is not determined.
//   //    * - - - I think the best way to design this is have the manager run the queue allocator by providing the sectorId and vehicleId?
//   //    * - - - - then we are going to prioritize to allocate older parcels.
//   //    */
//   //   // while (idx < parcelsBySector.length)
//   // }

//   const assignedVehicleIds = new Set<number>()
//   const deliveryQueue: DeliveryQueueItem[] = []

//   for (const sectorIdStr of Object.keys(parcelsBySector)) {
//     const sectorId = Number(sectorIdStr)
//     const sectorParcels = parcelsBySector[sectorId]
//     console.log({ sectorId })
//     console.log({ sectorParcels })

//     let parcelIndex = 0

//     while (parcelIndex < sectorParcels.length) {
//       console.log({ mainParcelIndex: parcelIndex })
//       const availableVehicle = sortedVehicles.find(
//         (v) => !assignedVehicleIds.has(v.id)
//       )

//       const maxWeight =
//         availableVehicle?.vehicleProfile.maxWeightCapacityG ?? 15000 // Default motorcycle limit e.g. 15kg
//       const rawMaxVolume =
//         availableVehicle?.vehicleProfile.maxUsableVolumeCbm ?? 0.5 // Default motorcycle CBM
//       const volumeTarget =
//         availableVehicle?.vehicleProfile.allocationVolumeTarget ?? 1.0
//       const effectiveMaxVolume = rawMaxVolume * volumeTarget
//       console.log({ parcelIndex })
//       console.log({ maxWeight })
//       console.log({ effectiveMaxVolume })

//       let currentWeight = 0
//       let currentVolume = 0
//       let currentDeclaredValue = 0
//       const chunkParcels: QueueAllocatorDeliveryParcel[] = []

//       while (parcelIndex < sectorParcels.length) {
//         const parcel = sectorParcels[parcelIndex]
//         const pWeight = parcel.weightGrams ?? 0
//         const pVolume = parcel.calculatedCbm ?? 0
//         console.log({ parcel })

//         if (
//           chunkParcels.length > 0 &&
//           (currentWeight + pWeight > maxWeight ||
//             currentVolume + pVolume > effectiveMaxVolume)
//         ) {
//           console.log({ parcelIndex })

//           break
//         }

//         chunkParcels.push(parcel)
//         currentWeight += pWeight
//         currentVolume += pVolume
//         currentDeclaredValue += Number(parcel.declaredValue ?? 0)
//         parcelIndex++
//       }

//       console.log({ currentWeight })
//       console.log({ currentVolume })
//       console.log({ chunkParcels })

//       if (chunkParcels.length > 0) {
//         const selectedVehicle = availableVehicle || null
//         if (selectedVehicle) {
//           assignedVehicleIds.add(selectedVehicle.id)
//         }

//         deliveryQueue.push({
//           sectorId,
//           totalCount: chunkParcels.length,
//           totalWeightGrams: currentWeight,
//           totalCbm: Number(currentVolume.toFixed(4)),
//           totalDeclaredValue: currentDeclaredValue,
//           parcels: chunkParcels,
//           selectedVehicle
//         })
//       }
//     }
//   }

//   return deliveryQueue
// }

export function queueAllocatorDelivery(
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

    /**
     * What if there are 500 parcels in the Sector?
     * - what would be the efficient way for the Rider to handover the parcels?
     * - - I think this is where we have to do the Go.
     * - - - No need at this phase, We have to lay down the foundation. so let's just handle 50 parcels for now.
     * - - - - let's simply prioritze old parcels
     * - - - - then WE CAN DIRECTLY IMPLEMENT THIS IN THE DELIVERY STORE ENDPOINT.
     *
     * TODO: I need list of scenarios that this queueAllocatorDelivery would handle.
     *
     * the 1st Old Parcels in the Array happens to exceed the motor capacity
     * Single Sector Scenarios
     * Single Sector with Single Parcel with Single Available Motor
     * Single Sector with Multiple Parcel with Single Avalable Motor
     * Single Sector with Single Parcel with Multiple Available Motor
     * Single Sector with Multiple Parcel with Multiple Avalable Motor
     * Multiple Sectors Scenarios
     * Multiple Sectors with Single Parcel with Single Available Motor
     * - what do you mean by this? Each Sectors have Single Parcel and Available Motor?
     * - - If this is what you mean then this specific scenario is already handled in the Single Sector Scenarios.
     *
     * let's give the involved Entities abilities
     * - Motor can allocate full capacity
     * - Motor can allocate full capacity w/ remaning parcels.
     * - Motor can allocate partial capacity
     * - Motor can be 0, 3, 5
     * - Parcel can be 0, 100, 10,000
     * - Sector can be 0, 3, 5
     */
  }

  return {
    totalWeightGrams: currentWeight,
    totalVolumeCbm: currentVolume,
    totalDeclaredValue: currentDeclaredValue,
    totalParcels: allocatedParcels.length,
    allocatedParcels
  }
}

// export function queueAllocatorDelivery(
//   containerBarcodes: ContainerBarcode[],
//   motorcycles: QueueAllocatorDeliveryVehicle[]
// ) {
//   type QueuedVehicle = (typeof motorcycles)[number] & {
//     containers: typeof containerBarcodes
//   }

//   if (!containerBarcodes || !motorcycles) {
//     return []
//   }

//   let i = 0
//   let j = 0
//   const queue: QueuedVehicle[] = []

//   while (i < motorcycles.length && j < containerBarcodes.length) {
//     const vehicle = motorcycles[i]

//     const maxWeightCapacityG = vehicle.vehicleProfile.maxWeightCapacityG
//     const maxUsableVolumeCbm = vehicle.vehicleProfile.maxUsableVolumeCbm
//     const allocationVolumeTarget =
//       vehicle.vehicleProfile.allocationVolumeTarget ?? 1.0
//     const effectiveMaxVolume = maxUsableVolumeCbm * allocationVolumeTarget

//     let currentContainerTotalWeight = 0
//     let currentContainerTotalCbm = 0

//     while (j < containerBarcodes.length) {
//       const container = containerBarcodes[j]
//       const containerTotalWeight = container.totalWeight
//       const containerTotalCbm = container.totalCbm

//       if (
//         currentContainerTotalWeight + containerTotalWeight >
//           maxWeightCapacityG ||
//         currentContainerTotalCbm + containerTotalCbm > effectiveMaxVolume
//       ) {
//         break
//       }

//       currentContainerTotalWeight += containerTotalWeight
//       currentContainerTotalCbm += containerTotalCbm

//       if (!queue[i]) {
//         queue[i] = { ...vehicle, containers: [] }
//       }
//       queue[i].containers.push(container)

//       j++
//     }

//     i++
//   }

//   return queue.filter(Boolean)
// }
