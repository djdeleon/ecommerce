import { FastifyReply, FastifyRequest } from 'fastify'
import {
  deleteNetworkLeg,
  indexNetworkLeg,
  showNetworkLeg,
  storeNetworkLeg,
  updateNetworkLeg
} from './service.js'
import {
  CreateNetworkLegBody,
  DeleteNetworkLegParams,
  ShowNetworkLegParams,
  UpdateNetworkLegBody,
  UpdateNetworkLegParams
} from './schema.js'

export async function indexNetworkLegHandler(
  request: FastifyRequest,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Network Legs retrieved successfully.',
    data: await indexNetworkLeg(request.server)
  })
}

export async function storeNetworkLegHandler(
  request: FastifyRequest<{
    Body: CreateNetworkLegBody
  }>,
  reply: FastifyReply
) {
  return reply.code(201).send({
    message: 'Network Leg created successfully.',
    data: await storeNetworkLeg(request.server, request.body)
  })
}

export async function showNetworkLegHandler(
  request: FastifyRequest<{
    Params: ShowNetworkLegParams
  }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Network Leg retrieved successfully.',
    data: await showNetworkLeg(request.server, request.params.id)
  })
}

export async function updateNetworkLegHandler(
  request: FastifyRequest<{
    Params: UpdateNetworkLegParams
    Body: UpdateNetworkLegBody
  }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Network Leg updated successfully.',
    data: await updateNetworkLeg(
      request.server,
      request.params.id,
      request.body
    )
  })
}

export async function deleteNetworkLegHandler(
  request: FastifyRequest<{ Params: DeleteNetworkLegParams }>,
  reply: FastifyReply
) {
  await deleteNetworkLeg(request.server, request.params.id)

  return reply.code(200).send({
    message: 'Network Leg deleted successfully.'
  })
}
