import { Parcel, Prisma } from '@prisma/client'

export type PhysicalVehicleWithRelations = Prisma.PhysicalVehicleGetPayload<{
  include: {
    vehicleProfile: true
  }
}>

export function allocateParcels(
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
