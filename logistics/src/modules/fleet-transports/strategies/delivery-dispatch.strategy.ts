import { generateDeliveryEventDescription } from '#modules/deliveries/state-machine.js'
import { generateParcelEventDescription } from '#modules/parcels/state-machine.js'
import { DispatchContext } from './dispatch.strategy.js'
import { DeliveryStatus, ParcelStatus } from '@prisma/client'

export async function handleDeliveryDispatch({
  tx,
  fleetTransport
}: DispatchContext): Promise<void> {
  if (!fleetTransport.delivery) {
    throw new Error(`FleetTransport ${fleetTransport.id} has no delivery`)
  }

  const deliveryId = fleetTransport.delivery.id
  const deliveryParcels = fleetTransport.delivery?.parcels ?? []
  const parcelIds = deliveryParcels.map((p) => p.id)

  await tx.delivery.update({
    where: { id: deliveryId },
    data: { status: DeliveryStatus.Distributing }
  })

  await tx.deliveryLog.create({
    data: {
      deliveryId,
      status: DeliveryStatus.Distributing,
      description: generateDeliveryEventDescription({
        status: DeliveryStatus.Distributing
      }),
      recordedAt: new Date()
    }
  })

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
