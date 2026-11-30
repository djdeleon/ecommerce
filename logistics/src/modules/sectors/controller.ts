import { FastifyReply, FastifyRequest } from 'fastify'
import {
  deleteSector,
  indexSector,
  showSector,
  storeSector,
  updateSector
} from './service.js'
import {
  type CreateSectorBody,
  type DeleteSectorParams,
  type ShowSectorParams,
  type UpdateSectorBody,
  type UpdateSectorParams
} from './schema.js'

export async function indexSectorHandler(
  request: FastifyRequest,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Sectors retrieved successfully.',
    data: await indexSector(request.server)
  })
}

export async function storeSectorHandler(
  request: FastifyRequest<{ Body: CreateSectorBody }>,
  reply: FastifyReply
) {
  return reply.code(201).send({
    message: 'Sector created successfully.',
    data: await storeSector(request.server, request.body)
  })
}

export async function showSectorHandler(
  request: FastifyRequest<{ Params: ShowSectorParams }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Sector retrieved successfully.',
    data: await showSector(request.server, request.params.id)
  })
}

export async function updateSectorHandler(
  request: FastifyRequest<{
    Params: UpdateSectorParams
    Body: UpdateSectorBody
  }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Sector updated successfully.',
    data: await updateSector(request.server, request.params.id, request.body)
  })
}

export async function deleteSectorHandler(
  request: FastifyRequest<{ Params: DeleteSectorParams }>,
  reply: FastifyReply
) {
  await deleteSector(request.server, request.params.id)

  return reply.code(200).send({
    message: 'Sector deleted successfully.'
  })
}
