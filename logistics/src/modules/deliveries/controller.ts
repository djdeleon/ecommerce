import { FastifyRequest, FastifyReply } from 'fastify'
import {
  allocateDelivery,
  cancelDelivery,
  completeDelivery,
  createDelivery,
  deleteDelivery,
  distributeDelivery,
  indexDeliveries,
  showDelivery,
  storeDelivery,
  updateDelivery
} from './service.js'
import {
  AllocateDeliveryBody,
  CancelDeliveryBody,
  CancelDeliveryParams,
  CompleteDeliveryParams,
  DeleteDeliveryParams,
  DistributeDeliveryParams,
  ShowDeliveryParams,
  StoreDeliveryBody,
  UpdateDeliveryBody,
  UpdateDeliveryParams
} from './schema.js'

export async function indexDeliveryHandler(
  request: FastifyRequest,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Deliveries retrieved successfully.',
    data: await indexDeliveries(request.server, request.user.assignedFacilityId)
  })
}

export async function createDeliveryHandler(
  request: FastifyRequest,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Delivery options retrieved successfully.',
    data: await createDelivery(request.server, request.user.assignedFacilityId)
  })
}

export async function storeDeliveryHandler(
  request: FastifyRequest<{ Body: StoreDeliveryBody }>,
  reply: FastifyReply
) {
  return reply.code(201).send({
    message: 'Delivery created successfully.',
    data: await storeDelivery(
      request.server,
      request.user.assignedFacilityId,
      request.body
    )
  })
}

export async function showDeliveryHandler(
  request: FastifyRequest<{ Params: ShowDeliveryParams }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Delivery retrieved successfully.',
    data: await showDelivery(request.server, request.params.code)
  })
}

export async function updateDeliveryHandler(
  request: FastifyRequest<{
    Params: UpdateDeliveryParams
    Body: UpdateDeliveryBody
  }>,
  reply: FastifyReply
) {
  const data = await updateDelivery(
    request.server,
    request.params.code,
    request.body
  )

  return reply.code(200).send({
    message: 'Delivery updated successfully.',
    data
  })
}

export async function deleteDeliveryHandler(
  request: FastifyRequest<{ Params: DeleteDeliveryParams }>,
  reply: FastifyReply
) {
  await deleteDelivery(request.server, request.params.code)

  return reply.code(200).send({
    message: 'Delivery deleted successfully.'
  })
}

export async function distributeDeliveryHandler(
  request: FastifyRequest<{ Params: DistributeDeliveryParams }>,
  reply: FastifyReply
) {
  const data = await distributeDelivery(request.server, request.params.code)

  return reply.code(200).send({
    message: 'Delivery marked as distributing successfully.',
    data
  })
}

export async function completeDeliveryHandler(
  request: FastifyRequest<{ Params: CompleteDeliveryParams }>,
  reply: FastifyReply
) {
  const data = await completeDelivery(request.server, request.params.code)

  return reply.code(200).send({
    message: 'Delivery completed successfully.',
    data
  })
}

export async function cancelDeliveryHandler(
  request: FastifyRequest<{
    Params: CancelDeliveryParams
    Body: CancelDeliveryBody
  }>,
  reply: FastifyReply
) {
  const data = await cancelDelivery(
    request.server,
    request.params.code,
    request.body
  )

  return reply.code(200).send({
    message: 'Delivery cancelled successfully.',
    data
  })
}

export async function allocateDeliveryHandler(
  request: FastifyRequest<{ Body: AllocateDeliveryBody }>,
  reply: FastifyReply
) {
  return reply.code(201).send({
    message: 'Delivery allocated successfully.',
    data: await allocateDelivery(
      request.server,
      request.user.assignedFacilityId,
      request.body
    )
  })
}
