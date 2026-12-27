import { StoreSchema } from './schema.js'
import { trackingNumbers } from './paths.js'
import { clientApiKeyAuth } from '#commons/middlewares/client-api-key-auth.js'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  generateTrackingNumberHandler,
  indexTrackingNumberHandler,
  showTrackingNumberHandler
} from './controllers.js'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(trackingNumbers.index, indexTrackingNumberHandler)

  fastify.post(
    trackingNumbers.store,
    { schema: StoreSchema, preHandler: [clientApiKeyAuth] },
    generateTrackingNumberHandler
  )

  fastify.get(trackingNumbers.show.url, showTrackingNumberHandler)
}

export default routes
