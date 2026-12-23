import { FastifyRequest, FastifyReply } from 'fastify'
import {
  allocateLinehaul,
  deleteLinehaul,
  indexLinehauls,
  showLinehaul,
  storeLinehaul,
  updateLinehaul
} from './service.js'
import {
  DeleteLinehaulParams,
  ShowLinehaulParams,
  StoreLinehaulBody,
  UpdateLinehaulBody,
  UpdateLinehaulParams
} from './schema.js'

export async function indexLinehaulHandler(
  request: FastifyRequest,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Linehauls retrieved successfully.',
    data: await indexLinehauls(request.server, request.user.assignedFacilityId!)
  })
}

export async function storeLinehaulHandler(
  request: FastifyRequest<{ Body: StoreLinehaulBody }>,
  reply: FastifyReply
) {
  return reply.code(201).send({
    message: 'Linehaul created successfully.',
    data: await storeLinehaul(
      request.server,
      request.user.assignedFacilityId!,
      request.body
    )
  })
}

export async function showLinehaulHandler(
  request: FastifyRequest<{ Params: ShowLinehaulParams }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Linehaul retrieved successfully.',
    data: await showLinehaul(request.server, request.params.code)
  })
}

export async function updateLinehaulHandler(
  request: FastifyRequest<{
    Params: UpdateLinehaulParams
    Body: UpdateLinehaulBody
  }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Linehaul updated successfully.',
    data: await updateLinehaul(
      request.server,
      request.params.code,
      request.body
    )
  })
}

export async function deleteLinehaulHandler(
  request: FastifyRequest<{ Params: DeleteLinehaulParams }>,
  reply: FastifyReply
) {
  await deleteLinehaul(request.server, request.params.code)

  return reply.code(200).send({
    message: 'Linehaul deleted successfully.'
  })
}

export async function allocateLinehaulHandler(
  request: FastifyRequest,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Linehauls allocation retrieved successfully.',
    data: await allocateLinehaul(
      request.server,
      request.user.assignedFacilityId!
    )
  })
}
