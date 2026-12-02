import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { userAuth } from '#commons/middlewares/user-auth.js'
import { facilities } from './paths.js'
import {
  AssignFacilitySchema,
  CreateFacilitySchema,
  DeleteFacilitySchema,
  ShowFacilitySchema,
  UpdateFacilitySchema
} from './schema.js'
import {
  assignCourierFacilityHandler,
  storeFacilityHandler,
  deleteFacilityHandler,
  indexFacilityCouriersHandler,
  indexFacilityHandler,
  showFacilityHandler,
  updateFacilityHandler
} from './controller.js'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(
    facilities.index,
    { preHandler: [userAuth] },
    indexFacilityHandler
  )

  fastify.get(
    facilities.show.url,
    { schema: ShowFacilitySchema, preHandler: [userAuth] },
    showFacilityHandler
  )

  fastify.post(
    facilities.store,
    { schema: CreateFacilitySchema, preHandler: [userAuth] },
    storeFacilityHandler
  )

  fastify.put(
    facilities.update.url,
    { schema: UpdateFacilitySchema, preHandler: [userAuth] },
    updateFacilityHandler
  )

  fastify.delete(
    facilities.delete.url,
    { schema: DeleteFacilitySchema, preHandler: [userAuth] },
    deleteFacilityHandler
  )

  fastify.patch(
    facilities.assignCourier.url,
    { schema: AssignFacilitySchema, preHandler: [userAuth] },
    assignCourierFacilityHandler
  )

  fastify.get(
    facilities.couriers,
    { preHandler: [userAuth] },
    indexFacilityCouriersHandler
  )
}

export default routes
