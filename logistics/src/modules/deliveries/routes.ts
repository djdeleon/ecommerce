import { userAuth } from '#commons/middlewares/user-auth.js'
import { deliveries } from './paths.js'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  allocateDeliveryHandler,
  cancelDeliveryHandler,
  completeDeliveryHandler,
  createDeliveryHandler,
  deleteDeliveryHandler,
  distributeDeliveryHandler,
  indexDeliveryHandler,
  showDeliveryHandler,
  storeDeliveryHandler,
  updateDeliveryHandler
} from './controller.js'
import {
  AllocateDeliverySchema,
  CancelDeliverySchema,
  CompleteDeliverySchema,
  DeleteDeliverySchema,
  DistributeDeliverySchema,
  ShowDeliverySchema,
  StoreDeliverySchema,
  UpdateDeliverySchema
} from './schema.js'
import { facilityGuard } from '#commons/middlewares/facility-guard.js'

export const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(
    deliveries.index,
    { preHandler: [userAuth, facilityGuard] },
    indexDeliveryHandler
  )

  fastify.get(
    deliveries.create,
    { preHandler: [userAuth, facilityGuard] },
    createDeliveryHandler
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

  fastify.post(
    deliveries.allocate,
    { schema: AllocateDeliverySchema, preHandler: [userAuth, facilityGuard] },
    allocateDeliveryHandler
  )
}
