import { containerProfiles } from '../paths/container-profile.path.js'
import {
  storeContainerProfileHandler,
  deleteContainerProfileHandler,
  indexContainerProfileHandler,
  showContainerProfileHandler,
  updateContainerProfileHandler
} from '../controllers/container-profile.controller.js'
import { userAuth } from '#commons/middlewares/user-auth.js'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  StoreContainerProfileSchema,
  DeleteContainerProfileSchema,
  ShowContainerProfileSchema,
  UpdateContainerProfileSchema
} from '../schema/container-profile.schema.js'

const containerProfileRoutes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(
    containerProfiles.index,
    { preHandler: [userAuth] },
    indexContainerProfileHandler
  )

  fastify.post(
    containerProfiles.store,
    {
      preHandler: [userAuth],
      schema: StoreContainerProfileSchema
    },
    storeContainerProfileHandler
  )

  fastify.get(
    containerProfiles.show.url,
    {
      preHandler: [userAuth],
      schema: ShowContainerProfileSchema
    },
    showContainerProfileHandler
  )

  fastify.put(
    containerProfiles.update.url,
    {
      preHandler: [userAuth],
      schema: UpdateContainerProfileSchema
    },
    updateContainerProfileHandler
  )

  fastify.delete(
    containerProfiles.delete.url,
    {
      preHandler: [userAuth],
      schema: DeleteContainerProfileSchema
    },
    deleteContainerProfileHandler
  )
}

export default containerProfileRoutes
