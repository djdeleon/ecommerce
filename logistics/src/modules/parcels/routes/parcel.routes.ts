import { userAuth } from '#commons/middlewares/user-auth.js'
import { parcels } from '../paths.js'
import {
  ArrivedAtDestinationHubSchema,
  ArrivedAtHubSchema,
  BaggedSchema,
  BagSchema,
  CreateParcelSchema,
  DeliverSchema,
  DeliverySchema,
  DepartedFromHubSchema,
  DepartedFromOriginHubSchema,
  DroppedAtOriginHubSchema,
  FailedDeliverySchema,
  GetParcelsByCustomerIdSchema,
  InCargoSchema,
  OffloadedSchema,
  OutForDeliverySchema,
  PickedUpSchema,
  ReadyForPickupSchema,
  RejectedSchema
} from '../dto/parcel.dto.js'
import {
  arrivedAtDestinationHubParcelHandler,
  arrivedAtHubParcelHandler,
  baggedParcelHandler,
  bagParcelHandler,
  createParcelHandler,
  deliverParcelHandler,
  deliveryParcelHandler,
  departedFromHubParcelHandler,
  departedFromOriginHubParcelHandler,
  droppedAtOriginHubParcelHandler,
  failedDeliveryParcelHandler,
  getParcelsByCustomerIdHandler,
  inCargoParcelHandler,
  looseParcelHandler,
  offloadedParcelHandler,
  outForDeliveryParcelHandler,
  pickUpParcelHandler,
  readyForPickupParcelHandler,
  rejectedParcelHandler
} from '../controllers/parcel.controller.js'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { clientApiKeyAuth } from '#commons/middlewares/client-api-key-auth.js'

const vehicleProfileRoutes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(parcels.loose, { preHandler: [userAuth] }, looseParcelHandler)

  fastify.get(
    parcels.getParcelsByCustomerId.url,
    { schema: GetParcelsByCustomerIdSchema, preHandler: [userAuth] },
    getParcelsByCustomerIdHandler
  )

  fastify.post(
    parcels.store,
    { schema: CreateParcelSchema, preHandler: [userAuth] },
    createParcelHandler
  )

  fastify.patch(
    parcels.readyForPickup.url,
    { schema: ReadyForPickupSchema, preHandler: [userAuth] },
    readyForPickupParcelHandler
  )

  fastify.patch(
    parcels.pickUp.url,
    { schema: PickedUpSchema, preHandler: [userAuth] },
    pickUpParcelHandler
  )

  fastify.patch(
    parcels.droppedAtOriginHub.url,
    { schema: DroppedAtOriginHubSchema, preHandler: [userAuth] },
    droppedAtOriginHubParcelHandler
  )

  fastify.patch(
    parcels.departedFromOriginHub.url,
    { schema: DepartedFromOriginHubSchema, preHandler: [userAuth] },
    departedFromOriginHubParcelHandler
  )

  fastify.patch(
    parcels.arrivedAtHub.url,
    { schema: ArrivedAtHubSchema, preHandler: [userAuth] },
    arrivedAtHubParcelHandler
  )

  fastify.patch(
    parcels.offload.url,
    { schema: OffloadedSchema, preHandler: [userAuth] },
    offloadedParcelHandler
  )

  fastify.patch(
    parcels.bagged.url,
    { schema: BaggedSchema, preHandler: [userAuth] },
    baggedParcelHandler
  )

  fastify.patch(
    parcels.inCargo.url,
    { schema: InCargoSchema, preHandler: [userAuth] },
    inCargoParcelHandler
  )

  fastify.patch(
    parcels.departedFromHub.url,
    { schema: DepartedFromHubSchema, preHandler: [userAuth] },
    departedFromHubParcelHandler
  )

  fastify.patch(
    parcels.arrivedAtDestinationHub.url,
    { schema: ArrivedAtDestinationHubSchema, preHandler: [userAuth] },
    arrivedAtDestinationHubParcelHandler
  )

  fastify.patch(
    parcels.outForDelivery.url,
    { schema: OutForDeliverySchema, preHandler: [userAuth] },
    outForDeliveryParcelHandler
  )

  fastify.patch(
    parcels.deliver.url,
    { schema: DeliverSchema, preHandler: [userAuth] },
    deliverParcelHandler
  )

  fastify.patch(
    parcels.failedDelivery.url,
    { schema: FailedDeliverySchema, preHandler: [userAuth] },
    failedDeliveryParcelHandler
  )

  fastify.patch(
    parcels.rejected.url,
    { schema: RejectedSchema, preHandler: [userAuth] },
    rejectedParcelHandler
  )

  fastify.patch(
    parcels.bag.url,
    { schema: BagSchema, preHandler: [userAuth] },
    bagParcelHandler
  )

  fastify.patch(
    parcels.delivery.url,
    { schema: DeliverySchema, preHandler: [userAuth] },
    deliveryParcelHandler
  )
}

export default vehicleProfileRoutes
