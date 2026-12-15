import { generateParcelEventDescription } from '#modules/parcels/state-machine.js'
import { DispatchContext } from './dispatch.strategy.js'
import { ParcelStatus, PipelineStatus } from '@prisma/client'

export async function handleLineHaulDispatch({
  tx,
  fleetTransport
}: DispatchContext): Promise<void> {
  const parcelsInContainers = fleetTransport.barcodes.flatMap(
    (mb) => mb.parcels
  )
  const parcelIds = Array.from(new Set(parcelsInContainers.map((p) => p.id)))

  if (parcelIds.length) {
    await Promise.all(
      parcelsInContainers.map(async (parcel) => {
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
      })
    )

    await tx.parcelFacilityPipeline.createMany({
      data: parcelIds.map((parcelId) => ({
        parcelId,
        facilityId: fleetTransport.facilityId,
        status: PipelineStatus.Departed,
        arrivedAt: new Date()
      })),
      skipDuplicates: true
    })
  }
}
