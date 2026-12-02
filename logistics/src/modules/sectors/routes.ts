import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { userAuth } from '#commons/middlewares/user-auth.js'
import { sectors } from './paths.js'
import {
  CreateSectorSchema,
  DeleteSectorSchema,
  ShowSectorSchema,
  UpdateSectorSchema
} from './schema.js'
import {
  storeSectorHandler,
  deleteSectorHandler,
  indexSectorHandler,
  showSectorHandler,
  updateSectorHandler
} from './controller.js'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(sectors.index, { preHandler: [userAuth] }, indexSectorHandler)

  fastify.post(
    sectors.store,
    { schema: CreateSectorSchema, preHandler: [userAuth] },
    storeSectorHandler
  )

  fastify.get(
    sectors.show.url,
    { schema: ShowSectorSchema, preHandler: [userAuth] },
    showSectorHandler
  )

  fastify.put(
    sectors.update.url,
    { schema: UpdateSectorSchema, preHandler: [userAuth] },
    updateSectorHandler
  )

  fastify.delete(
    sectors.delete.url,
    { schema: DeleteSectorSchema, preHandler: [userAuth] },
    deleteSectorHandler
  )
}

export default routes
