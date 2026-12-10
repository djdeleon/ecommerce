import { generateParcelEventDescription } from '#modules/parcels/state-machine.js'
import { DispatchContext } from './dispatch.strategy.js'
import { ParcelStatus } from '@prisma/client'

export async function handleLineHaulDispatch({
  tx,
  fleetTransport
}: DispatchContext): Promise<void> {
  const parcelsInBags = fleetTransport.barcodes.flatMap((mb) => mb.parcels)
  const parcelIds = Array.from(new Set(parcelsInBags.map((p) => p.id)))

  if (parcelIds.length > 0) {
    for (const parcel of parcelsInBags) {
      const isOriginFacility =
        parcel.originFacilityId === fleetTransport.facilityId
      const targetStatus = isOriginFacility
        ? ParcelStatus.DepartedFromOriginHub
        : ParcelStatus.DepartedFromHub

      await tx.parcel.update({
        where: { id: parcel.id },
        data: { status: targetStatus }
      })

      await tx.parcelLog.create({
        data: {
          parcelId: parcel.id,
          facilityId: fleetTransport.facilityId,
          status: targetStatus,
          description: generateParcelEventDescription({
            status: targetStatus,
            hubName: fleetTransport.facility.name
          })
        }
      })
    }
  }
}
