import { userAuth } from '#commons/middlewares/user-auth.js'
import { facilityGuard } from '#commons/middlewares/facility-guard.js'
import { linehauls } from './paths.js'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  allocateLinehaulHandler,
  deleteLinehaulHandler,
  indexLinehaulHandler,
  showLinehaulHandler,
  storeLinehaulHandler,
  updateLinehaulHandler
} from './controller.js'
import {
  DeleteLinehaulSchema,
  ShowLinehaulSchema,
  StoreLinehaulSchema,
  UpdateLinehaulSchema
} from './schema.js'

export const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(
    linehauls.index,
    { preHandler: [userAuth, facilityGuard] },
    indexLinehaulHandler
  )

  fastify.post(
    linehauls.store,
    { schema: StoreLinehaulSchema, preHandler: [userAuth, facilityGuard] },
    storeLinehaulHandler
  )

  fastify.get(
    linehauls.show.url,
    { schema: ShowLinehaulSchema, preHandler: [userAuth] },
    showLinehaulHandler
  )

  fastify.put(
    linehauls.update.url,
    { schema: UpdateLinehaulSchema, preHandler: [userAuth] },
    updateLinehaulHandler
  )

  fastify.delete(
    linehauls.delete.url,
    { schema: DeleteLinehaulSchema, preHandler: [userAuth] },
    deleteLinehaulHandler
  )

  fastify.get(
    linehauls.allocate,
    { preHandler: [userAuth, facilityGuard] },
    allocateLinehaulHandler
  )
}
