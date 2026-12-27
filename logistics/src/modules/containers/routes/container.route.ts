import { containers } from '../paths/container.path.js'
import {
  deleteContainerHandler,
  indexContainerHandler,
  showContainerHandler,
  storeContainerHandler,
  updateContainerHandler
} from '../controllers/container.controller.js'
import { userAuth } from '#commons/middlewares/user-auth.js'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  DeleteContainerSchema,
  ShowContainerSchema,
  StoreContainerSchema,
  UpdateContainerSchema
} from '../schema/container.schema.js'

const containerRoutes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(
    containers.index,
    { preHandler: [userAuth] },
    indexContainerHandler
  )

  fastify.post(
    containers.store,
    {
      preHandler: [userAuth],
      schema: StoreContainerSchema
    },
    storeContainerHandler
  )

  fastify.get(
    containers.show.url,
    {
      preHandler: [userAuth],
      schema: ShowContainerSchema
    },
    showContainerHandler
  )

  fastify.put(
    containers.update.url,
    {
      preHandler: [userAuth],
      schema: UpdateContainerSchema
    },
    updateContainerHandler
  )

  fastify.delete(
    containers.delete.url,
    {
      preHandler: [userAuth],
      schema: DeleteContainerSchema
    },
    deleteContainerHandler
  )
}

export default containerRoutes
