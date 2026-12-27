import { containerBarcodes } from '../paths/container-barcode.path.js'
import {
  deleteContainerBarcodeHandler,
  deliverContainerBarcodeHandler,
  fullContainerBarcodeHandler,
  inCargoContainerBarcodeHandler,
  indexContainerBarcodeHandler,
  labelContainerBarcodeHandler,
  sealContainerBarcodeHandler,
  showContainerBarcodeHandler,
  storeContainerBarcodeHandler,
  unbagContainerBarcodeHandler,
  updateContainerBarcodeHandler
} from '../controllers/container-barcode.controller.js'
import { userAuth } from '#commons/middlewares/user-auth.js'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  DeleteContainerBarcodeSchema,
  DeliverContainerBarcodeSchema,
  FullContainerBarcodeSchema,
  InCargoContainerBarcodeSchema,
  LabelContainerBarcodeSchema,
  SealContainerBarcodeSchema,
  ShowContainerBarcodeSchema,
  StoreContainerBarcodeSchema,
  UnbagContainerBarcodeSchema,
  UpdateContainerBarcodeSchema
} from '../schema/container-barcode.schema.js'

const containerBarcodeRoutes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(
    containerBarcodes.index,
    { preHandler: [userAuth] },
    indexContainerBarcodeHandler
  )

  fastify.post(
    containerBarcodes.store,
    {
      preHandler: [userAuth],
      schema: StoreContainerBarcodeSchema
    },
    storeContainerBarcodeHandler
  )

  fastify.get(
    containerBarcodes.show.url,
    {
      preHandler: [userAuth],
      schema: ShowContainerBarcodeSchema
    },
    showContainerBarcodeHandler
  )

  fastify.put(
    containerBarcodes.update.url,
    {
      preHandler: [userAuth],
      schema: UpdateContainerBarcodeSchema
    },
    updateContainerBarcodeHandler
  )

  fastify.delete(
    containerBarcodes.delete.url,
    {
      preHandler: [userAuth],
      schema: DeleteContainerBarcodeSchema
    },
    deleteContainerBarcodeHandler
  )

  fastify.patch(
    containerBarcodes.full.url,
    {
      preHandler: [userAuth],
      schema: FullContainerBarcodeSchema
    },
    fullContainerBarcodeHandler
  )

  fastify.patch(
    containerBarcodes.seal.url,
    {
      preHandler: [userAuth],
      schema: SealContainerBarcodeSchema
    },
    sealContainerBarcodeHandler
  )

  fastify.patch(
    containerBarcodes.inCargo.url,
    {
      preHandler: [userAuth],
      schema: InCargoContainerBarcodeSchema
    },
    inCargoContainerBarcodeHandler
  )

  fastify.patch(
    containerBarcodes.deliver.url,
    {
      preHandler: [userAuth],
      schema: DeliverContainerBarcodeSchema
    },
    deliverContainerBarcodeHandler
  )

  fastify.patch(
    containerBarcodes.unbag.url,
    {
      preHandler: [userAuth],
      schema: UnbagContainerBarcodeSchema
    },
    unbagContainerBarcodeHandler
  )

  fastify.get(
    containerBarcodes.label.url,
    {
      preHandler: [userAuth],
      schema: LabelContainerBarcodeSchema
    },
    labelContainerBarcodeHandler
  )
}

export default containerBarcodeRoutes
