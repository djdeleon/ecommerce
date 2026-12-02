import { FastifyReply, FastifyRequest } from 'fastify'
import {
  assignCourierToFacility,
  storeFacility,
  indexFacility,
  deleteFacility,
  showFacility,
  getFacilityCouriers,
  updateFacility
} from './service.js'
import {
  type AssignFacilityBody,
  type AssignFacilityParams,
  type CreateFacilityBody,
  type DeleteFacilityParams,
  type ShowFacilityParams,
  type UpdateFacilityBody,
  type UpdateFacilityParams
} from './schema.js'

export async function indexFacilityHandler(
  request: FastifyRequest,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Facilities retrieved successfully.',
    data: await indexFacility(request.server)
  })
}

export async function showFacilityHandler(
  request: FastifyRequest<{ Params: ShowFacilityParams }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Facility retrieved successfully.',
    data: await showFacility(request.server, request.params.id)
  })
}

export async function storeFacilityHandler(
  request: FastifyRequest<{ Body: CreateFacilityBody }>,
  reply: FastifyReply
) {
  return reply.code(201).send({
    message: 'Facility created successfully.',
    data: await storeFacility(request.server, request.body)
  })
}

export async function updateFacilityHandler(
  request: FastifyRequest<{
    Params: UpdateFacilityParams
    Body: UpdateFacilityBody
  }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Facility updated successfully.',
    data: await updateFacility(request.server, request.params.id, request.body)
  })
}

export async function deleteFacilityHandler(
  request: FastifyRequest<{ Params: DeleteFacilityParams }>,
  reply: FastifyReply
) {
  await deleteFacility(request.server, request.params.id)

  return reply.code(200).send({
    message: 'Facility deleted successfully.'
  })
}

export async function assignCourierFacilityHandler(
  request: FastifyRequest<{
    Params: AssignFacilityParams
    Body: AssignFacilityBody
  }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Facility Courier assigned successfully.',
    data: await assignCourierToFacility(request.server, {
      id: request.params.id,
      userId: request.body.userId
    })
  })
}

export async function indexFacilityCouriersHandler(
  request: FastifyRequest,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Facility Couriers retrieved successfully.',
    data: await getFacilityCouriers(
      request.server,
      request.user.assignedFacilityId
    )
  })
}
