import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  CreateNetworkLegSchema,
  DeleteNetworkLegSchema,
  ShowNetworkLegSchema,
  UpdateNetworkLegSchema
} from './schema.js'
import { networkLegs } from './paths.js'
import { userAuth } from '#commons/middlewares/user-auth.js'
import {
  deleteNetworkLegHandler,
  indexNetworkLegHandler,
  showNetworkLegHandler,
  storeNetworkLegHandler,
  updateNetworkLegHandler
} from './controller.js'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(
    networkLegs.index,
    { preHandler: [userAuth] },
    indexNetworkLegHandler
  )

  fastify.post(
    networkLegs.store,
    { schema: CreateNetworkLegSchema, preHandler: [userAuth] },
    storeNetworkLegHandler
  )

  fastify.get(
    networkLegs.show.url,
    { schema: ShowNetworkLegSchema, preHandler: [userAuth] },
    showNetworkLegHandler
  )

  fastify.put(
    networkLegs.update.url,
    { schema: UpdateNetworkLegSchema, preHandler: [userAuth] },
    updateNetworkLegHandler
  )

  fastify.delete(
    networkLegs.delete.url,
    { schema: DeleteNetworkLegSchema, preHandler: [userAuth] },
    deleteNetworkLegHandler
  )
}

export default routes
