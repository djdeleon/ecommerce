import { FastifyRequest, FastifyReply } from 'fastify'
import {
  generateTrackingNumbers,
  indexTrackingNumbers,
  showTrackingNumber
} from './service.js'
import { StoreBody } from './schema.js'

export async function indexTrackingNumberHandler(
  request: FastifyRequest,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Tracking Numbers retrieved successfully.',
    data: await indexTrackingNumbers(request.server)
  })
}

export async function generateTrackingNumberHandler(
  request: FastifyRequest<{ Body: StoreBody }>,
  reply: FastifyReply
) {
  return reply.code(201).send({
    message: 'Tracking Numbers retrieved successfully.',
    data: await generateTrackingNumbers(request.server, {
      apiKey: request.apiKey,
      size: request.body.size
    })
  })
}

export async function showTrackingNumberHandler(
  request: FastifyRequest<{ Params: { number: string } }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Tracking number details retrieved successfully.',
    data: await showTrackingNumber(request.server, request.params.number)
  })
}
