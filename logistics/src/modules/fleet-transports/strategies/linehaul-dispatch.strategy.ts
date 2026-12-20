import { generateParcelEventDescription } from '#modules/parcels/state-machine.js'
import { DispatchContext } from './dispatch.strategy.js'
import { LinehaulStatus, ParcelStatus, PipelineStatus } from '@prisma/client'

export async function handleLinehaulDispatch({
  tx,
  fleetTransport
}: DispatchContext): Promise<void> {
  const parcelsInContainers = fleetTransport.barcodes.flatMap(
    (mb) => mb.parcels
  )
  console.log({ fleetTransport })
  if (!fleetTransport.linehaul) {
    throw new Error(`FleetTransport ${fleetTransport.id} has no linehaul`)
  }

  const linehaulId = fleetTransport.linehaul.id
  const parcelIds = Array.from(new Set(parcelsInContainers.map((p) => p.id)))

  await tx.linehaul.update({
    where: { id: linehaulId },
    data: { status: LinehaulStatus.InTransit }
  })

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

        await tx.parcelFacilityPipeline.create({
          data: {
            parcelId: parcel.id,
            facilityId: fleetTransport.facilityId,
            status: PipelineStatus.Departed,
            arrivedAt: new Date()
          }
        })

        if (fleetTransport.networkLeg) {
          await tx.parcelFacilityPipeline.create({
            data: {
              parcelId: parcel.id,
              facilityId: fleetTransport.networkLeg.destinationFacilityId,
              status: PipelineStatus.Incoming,
              arrivedAt: new Date()
            }
          })
        }
      })
    )
  }
}
