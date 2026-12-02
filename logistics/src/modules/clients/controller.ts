import { FastifyReply, FastifyRequest } from 'fastify'
import {
  deleteClient,
  indexClient,
  showClient,
  storeClient,
  updateClient
} from './service.js'
import {
  CreateClientBody,
  DeleteClientParams,
  ShowClientParams,
  UpdateClientBody,
  UpdateClientParams
} from './schema.js'

export async function indexClientHandler(
  request: FastifyRequest,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Clients retrieved successfully.',
    data: await indexClient()
  })
}

export async function createClientHandler(
  request: FastifyRequest<{ Body: CreateClientBody }>,
  reply: FastifyReply
) {
  return reply.code(201).send({
    message: 'Client registered successfully.',
    data: await storeClient(request.server, request.body.name)
  })
}

export async function showClientHandler(
  request: FastifyRequest<{ Params: ShowClientParams }>,
  reply: FastifyReply
) {
  const data = await showClient(request.server, request.params.id)

  return reply.code(200).send({
    message: 'Client retrieved successfully.',
    data
  })
}
export async function updateClientHandler(
  request: FastifyRequest<{
    Params: UpdateClientParams
    Body: UpdateClientBody
  }>,
  reply: FastifyReply
) {
  const data = await updateClient(
    request.server,
    request.params.id,
    request.body
  )

  return reply.code(200).send({
    message: 'Client updated successfully.',
    data
  })
}

export async function deleteClientHandler(
  request: FastifyRequest<{ Params: DeleteClientParams }>,
  reply: FastifyReply
) {
  await deleteClient(request.server, request.params.id)

  return reply.code(200).send({
    message: 'Client and associated tracking pools deleted successfully.'
  })
}
