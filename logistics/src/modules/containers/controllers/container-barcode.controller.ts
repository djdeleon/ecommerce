import { FastifyRequest, FastifyReply } from 'fastify'
import {
  deleteContainerBarcode,
  deliverContainerBarcode,
  fullContainerBarcode,
  inCargoContainerBarcode,
  indexContainerBarcode,
  labelContainerBarcode,
  sealContainerBarcode,
  showContainerBarcode,
  storeContainerBarcode,
  unbagContainerBarcode,
  updateContainerBarcode
} from '../services/container-barcode.service.js'
import {
  DeleteContainerBarcodeParams,
  DeliverContainerBarcodeParams,
  FullContainerBarcodeParams,
  LabelContainerBarcodeParams,
  SealContainerBarcodeParams,
  ShowContainerBarcodeParams,
  StoreContainerBarcodeBody,
  UnbagContainerBarcodeParams,
  UpdateContainerBarcodeBody,
  UpdateContainerBarcodeParams
} from '../schema/container-barcode.schema.js'

export async function indexContainerBarcodeHandler(
  request: FastifyRequest,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Container Barcodes retrieved successfully.',
    data: await indexContainerBarcode(request.server)
  })
}

export async function storeContainerBarcodeHandler(
  request: FastifyRequest<{ Body: StoreContainerBarcodeBody }>,
  reply: FastifyReply
) {
  return reply.code(201).send({
    message: 'Container Barcode created successfully.',
    data: await storeContainerBarcode(request.server, request.body)
  })
}

export async function showContainerBarcodeHandler(
  request: FastifyRequest<{ Params: ShowContainerBarcodeParams }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Container Barcode retrieved successfully.',
    data: await showContainerBarcode(request.server, request.params.id)
  })
}

export async function updateContainerBarcodeHandler(
  request: FastifyRequest<{
    Body: UpdateContainerBarcodeBody
    Params: UpdateContainerBarcodeParams
  }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Container Barcode updated successfully.',
    data: await updateContainerBarcode(
      request.server,
      request.params.id,
      request.body
    )
  })
}

export async function deleteContainerBarcodeHandler(
  request: FastifyRequest<{ Params: DeleteContainerBarcodeParams }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Container Barcode deleted successfully.',
    data: await deleteContainerBarcode(request.server, request.params.id)
  })
}

export async function fullContainerBarcodeHandler(
  request: FastifyRequest<{ Params: FullContainerBarcodeParams }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Container Barcode marked as full successfully.',
    data: await fullContainerBarcode(request.server, request.params.id)
  })
}

export async function sealContainerBarcodeHandler(
  request: FastifyRequest<{ Params: SealContainerBarcodeParams }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Container Barcode sealed successfully.',
    data: await sealContainerBarcode(request.server, request.params.id)
  })
}

export async function inCargoContainerBarcodeHandler(
  request: FastifyRequest<{ Params: DeliverContainerBarcodeParams }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Container Barcode loaded into cargo successfully.',
    data: await inCargoContainerBarcode(request.server, request.params.id)
  })
}

export async function deliverContainerBarcodeHandler(
  request: FastifyRequest<{ Params: DeliverContainerBarcodeParams }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Container Barcode delivered successfully.',
    data: await deliverContainerBarcode(request.server, request.params.id)
  })
}

export async function unbagContainerBarcodeHandler(
  request: FastifyRequest<{ Params: UnbagContainerBarcodeParams }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Container Barcode unbagged successfully.',
    data: await unbagContainerBarcode(request.server, request.params.id)
  })
}

export async function labelContainerBarcodeHandler(
  request: FastifyRequest<{ Params: LabelContainerBarcodeParams }>,
  reply: FastifyReply
) {
  const html = await labelContainerBarcode(request.server, request.params.id)

  return reply.type('text/html').send(html)
}
