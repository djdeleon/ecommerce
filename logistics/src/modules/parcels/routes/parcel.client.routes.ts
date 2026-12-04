import { FastifyInstance } from 'fastify'
import { clientParcels } from '../paths.js'
import { createClientParcelController } from '../controllers/parcel.client.controller.js'
import {
  CreateClientParcelBody,
  CreateClientParcelSchema
} from '../dto/parcel.client.dto.js'
import clientSignatureAuth from '#commons/middlewares/client-signature-auth.js'

export default async function clientParcelRoutes(fastify: FastifyInstance) {
  fastify.post<{ Body: CreateClientParcelBody }>(
    clientParcels.store,
    { schema: CreateClientParcelSchema, preHandler: [clientSignatureAuth] },
    createClientParcelController
  )
}
