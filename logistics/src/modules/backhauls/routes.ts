import { userAuth } from '#commons/middlewares/user-auth.js'
import { facilityGuard } from '#commons/middlewares/facility-guard.js'
import { backhauls } from './paths.js'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  indexBackhaulHandler,
  showBackhaulHandler,
} from './controller.js'
import { ShowBackhaulSchema } from './schema.js'

export const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(
    backhauls.index,
    { preHandler: [userAuth, facilityGuard] },
    indexBackhaulHandler
  )
  
  fastify.get(
    backhauls.show.url,
    { schema: ShowBackhaulSchema, preHandler: [userAuth] },
    showBackhaulHandler
  )
}
