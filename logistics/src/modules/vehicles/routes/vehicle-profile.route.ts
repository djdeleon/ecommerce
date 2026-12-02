import {
  CreateVehicleProfileSchema,
  UpdateVehicleProfileSchema,
  DeleteVehicleProfileSchema,
  ShowVehicleProfileSchema
} from '../schemas/vehicle-profile.schema.js'
import { vehicleProfiles } from '../paths/vehicle-profile.path.js'
import {
  createVehicleProfileHandler,
  deleteVehicleProfileHandler,
  indexVehicleProfileHandler,
  showVehicleProfileHandler,
  updateVehicleProfileHandler
} from '../controllers/vehicle-profile.controller.js'
import { userAuth } from '#commons/middlewares/user-auth.js'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'

const vehicleProfileRoutes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(
    vehicleProfiles.index,
    { preHandler: [userAuth] },
    indexVehicleProfileHandler
  )

  fastify.post(
    vehicleProfiles.store,
    {
      preHandler: [userAuth],
      schema: CreateVehicleProfileSchema
    },
    createVehicleProfileHandler
  )

  fastify.get(
    vehicleProfiles.show.url,
    {
      preHandler: [userAuth],
      schema: ShowVehicleProfileSchema
    },
    showVehicleProfileHandler
  )

  fastify.put(
    vehicleProfiles.update.url,
    { schema: UpdateVehicleProfileSchema },
    updateVehicleProfileHandler
  )

  fastify.delete(
    vehicleProfiles.delete.url,
    { schema: DeleteVehicleProfileSchema },
    deleteVehicleProfileHandler
  )
}

export default vehicleProfileRoutes
