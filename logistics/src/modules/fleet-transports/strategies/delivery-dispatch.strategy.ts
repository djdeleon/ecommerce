import { generateParcelEventDescription } from '#modules/parcels/state-machine.js'
import { DispatchContext } from './dispatch.strategy.js'
import { ParcelStatus } from '@prisma/client'

export async function handleDeliveryDispatch({
  tx,
  fleetTransport
}: DispatchContext): Promise<void> {
  if (!fleetTransport.delivery) {
    throw new Error(`FleetTransport ${fleetTransport.id} has no manifest`)
  }

  const deliveryParcels = fleetTransport.delivery?.parcels ?? []
  const parcelIds = deliveryParcels.map((p) => p.id)

  if (parcelIds.length > 0) {
    await tx.parcel.updateMany({
      where: { id: { in: parcelIds } },
      data: { status: ParcelStatus.OutForDelivery }
    })

    await tx.parcelLog.createMany({
      data: parcelIds.map((parcelId: number) => ({
        parcelId,
        courierId: fleetTransport.courierId,
        status: ParcelStatus.OutForDelivery,
        description: generateParcelEventDescription({
          status: ParcelStatus.OutForDelivery,
          courierName: fleetTransport.courier
            ? `${fleetTransport.courier.user.firstName} ${fleetTransport.courier.user.lastName}`
            : undefined
        })
      }))
    })
  }
}
