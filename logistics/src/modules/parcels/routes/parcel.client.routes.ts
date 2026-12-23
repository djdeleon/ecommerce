import { clientParcels } from '../paths.js'
import {
  createClientParcelController,
  handoffTypeClientParcelHandler
} from '../controllers/parcel.client.controller.js'
import {
  CreateClientParcelSchema,
  HandoffClientTypeSchema
} from '../dto/parcel.client.dto.js'
import clientSignatureAuth from '#commons/middlewares/client-signature-auth.js'
import { clientApiKeyAuth } from '#commons/middlewares/client-api-key-auth.js'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'

export const clientParcelRoutes: FastifyPluginAsyncTypebox = async (
  fastify
) => {
  fastify.post(
    clientParcels.store,
    { schema: CreateClientParcelSchema, preHandler: [clientSignatureAuth] },
    createClientParcelController
  )

  fastify.patch(
    clientParcels.handoffType.url,
    { schema: HandoffClientTypeSchema, preHandler: [clientSignatureAuth] },
    handoffTypeClientParcelHandler
  )
}
