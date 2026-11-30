import {
  CreateClientSchema,
  DeleteClientSchema,
  ShowClientSchema,
  UpdateClientSchema
} from './schema.js'
import { clients } from './paths.js'
import { userAuth } from '#commons/middlewares/user-auth.js'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  createClientHandler,
  deleteClientHandler,
  indexClientHandler,
  showClientHandler,
  updateClientHandler
} from './controller.js'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(clients.index, { preHandler: [userAuth] }, indexClientHandler)

  fastify.post(
    clients.store,
    { schema: CreateClientSchema, preHandler: [userAuth] },
    createClientHandler
  )

  fastify.get(
    clients.show.url,
    { schema: ShowClientSchema, preHandler: [userAuth] },
    showClientHandler
  )

  fastify.put(
    clients.update.url,
    { schema: UpdateClientSchema, preHandler: [userAuth] },
    updateClientHandler
  )

  fastify.delete(
    clients.delete.url,
    { schema: DeleteClientSchema, preHandler: [userAuth] },
    deleteClientHandler
  )
}

export default routes
