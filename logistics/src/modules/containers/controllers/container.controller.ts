import { FastifyRequest, FastifyReply } from 'fastify'
import {
  deleteContainer,
  indexContainer,
  showContainer,
  storeContainer,
  updateContainer
} from '../services/container.service.js'
import {
  DeleteContainerParams,
  ShowContainerParams,
  StoreContainerBody,
  UpdateContainerBody
} from '../schema/container.schema.js'
import { UpdateContainerProfileParams } from '../schema/container-profile.schema.js'

export async function indexContainerHandler(
  request: FastifyRequest,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Containers retrieved successfully.',
    data: await indexContainer(request.server)
  })
}

export async function storeContainerHandler(
  request: FastifyRequest<{ Body: StoreContainerBody }>,
  reply: FastifyReply
) {
  return reply.code(201).send({
    message: 'Container created successfully.',
    data: await storeContainer(request.server, request.body)
  })
}

export async function showContainerHandler(
  request: FastifyRequest<{ Params: ShowContainerParams }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Container retrieved successfully.',
    data: await showContainer(request.server, request.params.id)
  })
}

export async function updateContainerHandler(
  request: FastifyRequest<{
    Body: UpdateContainerBody
    Params: UpdateContainerProfileParams
  }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Container updated successfully.',
    data: await updateContainer(request.server, request.params.id, request.body)
  })
}

export async function deleteContainerHandler(
  request: FastifyRequest<{ Params: DeleteContainerParams }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Container deleted successfully.',
    data: await deleteContainer(request.server, request.params.id)
  })
}
