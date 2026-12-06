import { userAuth } from '#commons/middlewares/user-auth.js'
import { deliveries } from './paths.js'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  cancelDeliveryHandler,
  completeDeliveryHandler,
  deleteDeliveryHandler,
  distributeDeliveryHandler,
  indexDeliveryHandler,
  showDeliveryHandler,
  storeDeliveryHandler,
  updateDeliveryHandler
} from './controller.js'
import {
  CancelDeliverySchema,
  CompleteDeliverySchema,
  DeleteDeliverySchema,
  DistributeDeliverySchema,
  ShowDeliverySchema,
  StoreDeliverySchema,
  UpdateDeliverySchema
} from './schema.js'
import { facilityGuard } from '#commons/middlewares/facility-guard.js'

// export default async function routes(fastify: FastifyInstance) {
//   fastify.patch(deliveries.completed.url, async (req, rep) => {
//     const { code } = req.params as { code: string }

//     const delivery = await fastify.prisma.delivery.findUniqueOrThrow({
//       where: { code }
//     })
//     const totalParcels = await fastify.prisma.parcel.aggregate({
//       where: { deliveryId: delivery.id },
//       _count: { id: true }
//     })
//     const totalPickedUpParcels = await fastify.prisma.parcel.aggregate({
//       where: { deliveryId: delivery.id, status: ParcelStatus.Delivered },
//       _count: { id: true }
//     })
//     const remainingParcels =
//       totalParcels._count.id - totalPickedUpParcels._count.id
//     if (remainingParcels) {
//       throw new Error(
//         `Delivery cannot be completed. There are ${remainingParcels} parcels left...`
//       )
//     }

//     const updatedDelivery = await fastify.prisma.$transaction(async (tx) => {
//       const updatedDelivery = await fastify.prisma.delivery.update({
//         where: { code },
//         data: { status: DeliveryStatus.Completed }
//       })

//       await tx.deliveryLog.create({
//         data: {
//           deliveryId: delivery.id,
//           status: DeliveryStatus.Completed
//         }
//       })

//       return updatedDelivery
//     })

//     return rep.status(200).send({
//       message: 'Delivery completed.',
//       data: updatedDelivery
//     })
//   })

//   fastify.patch(deliveries.arrived.url, async (req, rep) => {
//     const { code } = req.params as { code: string }

//     const delivery = await fastify.prisma.delivery.findUniqueOrThrow({
//       where: { code }
//     })
//     if (delivery.status !== DeliveryStatus.Completed) {
//       throw new Error(
//         `Delivery cannot be set to arrive. Complete the parcel distribution first.`
//       )
//     }

//     const fleetTransport =
//       await fastify.prisma.fleetTransport.findUniqueOrThrow({
//         where: { id: delivery.fleetTransportId }
//       })
//     if (!fleetTransport.courierId) {
//       throw new Error(
//         'Cannot dispatch delivery: No courier assigned to this schedule.'
//       )
//     }
//     const assignedCourierId = fleetTransport.courierId

//     const updatedDelivery = await fastify.prisma.$transaction(async (tx) => {
//       const updatedDelivery = await fastify.prisma.delivery.update({
//         where: { code },
//         data: { status: DeliveryStatus.Arrived }
//       })

//       await tx.deliveryLog.create({
//         data: {
//           deliveryId: delivery.id,
//           status: DeliveryStatus.Arrived
//         }
//       })

//       await tx.fleetTransport.update({
//         where: { id: fleetTransport.id },
//         data: {
//           arrivedAt: new Date()
//         }
//       })

//       await tx.courierLog.create({
//         data: {
//           courierId: assignedCourierId,
//           status: CourierStatus.Available
//         }
//       })

//       const updatedParcels = await tx.parcel.updateManyAndReturn({
//         where: { deliveryId: updatedDelivery.id },
//         data: { status: ParcelStatus.ArrivedAtOriginHub }
//       })

//       return updatedDelivery
//     })

//     return rep.status(200).send({
//       message: 'Distributor has arrived.',
//       data: updatedDelivery
//     })
//   })
// }

export const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(
    deliveries.index,
    { preHandler: [userAuth, facilityGuard] },
    indexDeliveryHandler
  )

  fastify.post(
    deliveries.store,
    { schema: StoreDeliverySchema, preHandler: [userAuth, facilityGuard] },
    storeDeliveryHandler
  )

  fastify.get(
    deliveries.show.url,
    { schema: ShowDeliverySchema, preHandler: [userAuth] },
    showDeliveryHandler
  )

  fastify.put(
    deliveries.update.url,
    { schema: UpdateDeliverySchema, preHandler: [userAuth] },
    updateDeliveryHandler
  )

  fastify.delete(
    deliveries.delete.url,
    { schema: DeleteDeliverySchema, preHandler: [userAuth] },
    deleteDeliveryHandler
  )

  fastify.patch(
    deliveries.distribute.url,
    { schema: DistributeDeliverySchema, preHandler: [userAuth] },
    distributeDeliveryHandler
  )

  fastify.patch(
    deliveries.complete.url,
    { schema: CompleteDeliverySchema, preHandler: [userAuth] },
    completeDeliveryHandler
  )

  fastify.patch(
    deliveries.cancel.url,
    { schema: CancelDeliverySchema, preHandler: [userAuth] },
    cancelDeliveryHandler
  )
}
