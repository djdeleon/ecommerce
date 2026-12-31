import { FastifyRequest, FastifyReply } from 'fastify'
import {
  indexBackhauls,
  showBackhaul,
} from './service.js'
import {
  ShowBackhaulParams,
} from './schema.js'

export async function indexBackhaulHandler(
  request: FastifyRequest,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Backhauls retrieved successfully.',
    data: await indexBackhauls(request.server, request.user.assignedFacilityId!)
  })
}

export async function showBackhaulHandler(
  request: FastifyRequest<{ Params: ShowBackhaulParams }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Backhaul retrieved successfully.',
    data: await showBackhaul(request.server, request.params.id)
  })
}