import {
  StorePhysicalVehicleSchema,
  UpdatePhysicalVehicleBody,
  UpdatePhysicalVehicleParams,
  UpdatePhysicalVehicleSchema,
  DeletePhysicalVehicleSchema,
  ShowPhysicalVehicleSchema,
  StatePhysicalVehicleSchema
} from '../schemas/physical-vehicle.schema.js'
import { physicalVehicles } from '../paths/physical-vehicle.path.js'
import { userAuth } from '#commons/middlewares/user-auth.js'
import {
  availablePhysicalVehicleHandler,
  storePhysicalVehicleHandler,
  deletePhysicalVehicleHandler,
  indexPhysicalVehicleHandler,
  inTransitPhysicalVehicleHandler,
  maintenancePhysicalVehicleHandler,
  showPhysicalVehicleHandler,
  updatePhysicalVehicleHandler
} from '../controllers/physical-vehicle.controller.js'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'

const physicalVehicleRoutes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(
    physicalVehicles.index,
    { preHandler: [userAuth] },
    indexPhysicalVehicleHandler
  )

  fastify.post(
    physicalVehicles.store,
    { schema: StorePhysicalVehicleSchema, preHandler: [userAuth] },
    storePhysicalVehicleHandler
  )

  fastify.get(
    physicalVehicles.show.url,
    { schema: ShowPhysicalVehicleSchema, preHandler: [userAuth] },
    showPhysicalVehicleHandler
  )

  fastify.put<{
    Body: UpdatePhysicalVehicleBody
    Params: UpdatePhysicalVehicleParams
  }>(
    physicalVehicles.update.url,
    { schema: UpdatePhysicalVehicleSchema, preHandler: [userAuth] },
    updatePhysicalVehicleHandler
  )

  fastify.patch(
    physicalVehicles.available.url,
    {
      preHandler: [userAuth],
      schema: StatePhysicalVehicleSchema
    },
    availablePhysicalVehicleHandler
  )

  fastify.patch(
    physicalVehicles.inTransit.url,
    {
      preHandler: [userAuth],
      schema: StatePhysicalVehicleSchema
    },
    inTransitPhysicalVehicleHandler
  )

  fastify.patch(
    physicalVehicles.maintenance.url,
    {
      preHandler: [userAuth],
      schema: StatePhysicalVehicleSchema
    },
    maintenancePhysicalVehicleHandler
  )

  fastify.delete(
    physicalVehicles.delete.url,
    { schema: DeletePhysicalVehicleSchema, preHandler: [userAuth] },
    deletePhysicalVehicleHandler
  )
}

export default physicalVehicleRoutes
