import { FastifyRequest, FastifyReply } from 'fastify'
import {
  deleteContainerProfile,
  indexContainerProfile,
  showContainerProfile,
  storeContainerProfile,
  updateContainerProfile
} from '../services/container-profile.service.js'
import {
  DeleteContainerProfileParams,
  ShowContainerProfileParams,
  StoreContainerProfileBody,
  UpdateContainerProfileBody,
  UpdateContainerProfileParams
} from '../schema/container-profile.schema.js'

export async function indexContainerProfileHandler(
  request: FastifyRequest,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Container Profiles retrieved successfully.',
    data: await indexContainerProfile(request.server)
  })
}

export async function storeContainerProfileHandler(
  request: FastifyRequest<{ Body: StoreContainerProfileBody }>,
  reply: FastifyReply
) {
  return reply.code(201).send({
    message: 'Container Profile created successfully.',
    data: await storeContainerProfile(request.server, request.body)
  })
}

export async function showContainerProfileHandler(
  request: FastifyRequest<{ Params: ShowContainerProfileParams }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Container Profile retrieved successfully.',
    data: await showContainerProfile(request.server, request.params.id)
  })
}

export async function updateContainerProfileHandler(
  request: FastifyRequest<{
    Body: UpdateContainerProfileBody
    Params: UpdateContainerProfileParams
  }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Container Profile updated successfully.',
    data: await updateContainerProfile(
      request.server,
      request.params.id,
      request.body
    )
  })
}

export async function deleteContainerProfileHandler(
  request: FastifyRequest<{ Params: DeleteContainerProfileParams }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Container Profile deleted successfully.',
    data: await deleteContainerProfile(request.server, request.params.id)
  })
}
