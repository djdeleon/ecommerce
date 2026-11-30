import { FastifyRequest, FastifyReply } from 'fastify'
import {
  deleteVehicleProfile,
  showVehicleProfile,
  indexVehicleProfile,
  updateVehicleProfile,
  storeVehicleProfile
} from '../services/vehicle-profile.service.js'
import {
  StoreVehicleProfileBody,
  DeleteVehicleProfileParams,
  ShowVehicleProfileParams,
  UpdateVehicleProfileBody,
  UpdateVehicleProfileParams
} from '../schemas/vehicle-profile.schema.js'

export async function indexVehicleProfileHandler(
  request: FastifyRequest,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Vehicle Profiles retrieved successfully.',
    data: await indexVehicleProfile(request.server)
  })
}

export async function createVehicleProfileHandler(
  request: FastifyRequest<{ Body: StoreVehicleProfileBody }>,
  reply: FastifyReply
) {
  return reply.code(201).send({
    message: 'Vehicle Profile created successfully.',
    data: await storeVehicleProfile(request.server, request.body)
  })
}

export async function showVehicleProfileHandler(
  request: FastifyRequest<{ Params: ShowVehicleProfileParams }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Vehicle Profile retrieved successfully.',
    data: await showVehicleProfile(request.server, request.params.id)
  })
}

export async function updateVehicleProfileHandler(
  request: FastifyRequest<{
    Body: UpdateVehicleProfileBody
    Params: UpdateVehicleProfileParams
  }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Vehicle Profile updated successfully.',
    data: await updateVehicleProfile(
      request.server,
      request.params.id,
      request.body
    )
  })
}

export async function deleteVehicleProfileHandler(
  request: FastifyRequest<{ Params: DeleteVehicleProfileParams }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Vehicle Profile deleted successfully.',
    data: await deleteVehicleProfile(request.server, request.params.id)
  })
}
