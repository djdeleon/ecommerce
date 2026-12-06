import { generateManifestEventDescription } from '#modules/manifests/state-machine.js'
import { DispatchContext } from './dispatch.strategy.js'
import { CourierStatus, ManifestStatus } from '@prisma/client'

export async function handleManifestDispatch({
  tx,
  fleetTransport
}: DispatchContext): Promise<void> {
  if (!fleetTransport.manifest) {
    throw new Error(`FleetTransport ${fleetTransport.id} has no manifest`)
  }

  const manifestId = fleetTransport.manifest.id
  const parcelIds = fleetTransport.manifest.parcels.map((p) => p.id)

  await tx.manifest.update({
    where: { id: manifestId },
    data: { status: ManifestStatus.Accumulating }
  })

  await tx.manifestLog.create({
    data: {
      manifestId,
      status: ManifestStatus.Accumulating,
      description: generateManifestEventDescription({
        status: ManifestStatus.Accumulating
      }),
      recordedAt: new Date()
    }
  })

  if (parcelIds.length > 0) {
    await tx.parcel.updateMany({
      where: { id: { in: parcelIds } },
      data: { manifestId: manifestId }
    })
  }

  if (fleetTransport.courierId) {
    await tx.courierLog.create({
      data: {
        courierId: fleetTransport.courierId,
        status: CourierStatus.Busy
      }
    })
  }
}
