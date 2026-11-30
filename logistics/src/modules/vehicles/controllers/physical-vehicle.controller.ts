import { FastifyRequest, FastifyReply } from 'fastify'
import {
  availablePhysicalVehicle,
  deletePhysicalVehicle,
  indexPhysicalVehicle,
  inTransitPhysicalVehicle,
  maintenancePhysicalVehicle,
  showPhysicalVehicle,
  storePhysicalVehicle,
  updatePhysicalVehicle
} from '../services/physical-vehicle.service.js'
import {
  StorePhysicalVehicleBody,
  ShowPhysicalVehicleParams,
  UpdatePhysicalVehicleBody,
  UpdatePhysicalVehicleParams,
  StatePhysicalVehicleParams,
  DeletePhysicalVehicleParams
} from '../schemas/physical-vehicle.schema.js'

export async function indexPhysicalVehicleHandler(
  request: FastifyRequest,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Physical Vehicles retrieved successfully.',
    data: await indexPhysicalVehicle(request.server)
  })
}

export async function storePhysicalVehicleHandler(
  request: FastifyRequest<{ Body: StorePhysicalVehicleBody }>,
  reply: FastifyReply
) {
  const payload = {
    ...request.body,
    assignedFacilityId: request.user.assignedFacilityId
  }

  return reply.code(201).send({
    message: 'Physical Vehicle created successfully.',
    data: await storePhysicalVehicle(request.server, payload)
  })
}

export async function showPhysicalVehicleHandler(
  request: FastifyRequest<{ Params: ShowPhysicalVehicleParams }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Physical Vehicle retrieved successfully.',
    data: await showPhysicalVehicle(request.server, request.params.id)
  })
}

export async function updatePhysicalVehicleHandler(
  request: FastifyRequest<{
    Body: UpdatePhysicalVehicleBody
    Params: UpdatePhysicalVehicleParams
  }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Physical Vehicle updated successfully.',
    data: await updatePhysicalVehicle(
      request.server,
      request.params.id,
      request.body
    )
  })
}

export async function availablePhysicalVehicleHandler(
  request: FastifyRequest<{ Params: StatePhysicalVehicleParams }>,
  reply: FastifyReply
) {
  return reply.send({
    message: 'Physical Vehicle marked as available successfully.',
    data: await availablePhysicalVehicle(request.server, request.params.id)
  })
}

export async function inTransitPhysicalVehicleHandler(
  request: FastifyRequest<{ Params: StatePhysicalVehicleParams }>,
  reply: FastifyReply
) {
  return reply.send({
    message: 'Physical Vehicle marked as In Transit successfully.',
    data: await inTransitPhysicalVehicle(request.server, request.params.id)
  })
}

export async function maintenancePhysicalVehicleHandler(
  request: FastifyRequest<{ Params: StatePhysicalVehicleParams }>,
  reply: FastifyReply
) {
  return reply.send({
    message: 'Physical Vehicle marked as Maintenance successfully.',
    data: await maintenancePhysicalVehicle(request.server, request.params.id)
  })
}

export async function deletePhysicalVehicleHandler(
  request: FastifyRequest<{ Params: DeletePhysicalVehicleParams }>,
  reply: FastifyReply
) {
  await deletePhysicalVehicle(request.server, request.params.id)

  return reply.code(200).send({
    message: 'Physical Vehicle deleted successfully.'
  })
}
