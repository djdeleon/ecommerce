import { FastifyReply, FastifyRequest } from 'fastify'
import {
  deleteMasterBag,
  deliverMasterBag,
  dispatchMasterBag,
  generateMasterBagLabel,
  indexMasterBag,
  sealMasterBag,
  showMasterBag,
  storeMasterBag,
  unbagMasterBag,
  updateMasterBag
} from '../services/master-bag.service.js'
import {
  CreateMasterBagBody,
  DeleteMasterBagParams,
  DeliverMasterBagParams,
  DispatchMasterBagParams,
  LabelMasterBagParams,
  SealMasterBagParams,
  ShowMasterBagParams,
  UnbagMasterBagParams,
  UpdateMasterBagBody,
  UpdateMasterBagParams
} from '../schemas/master-bag.schema.js'

export async function indexMasterBagHandler(
  request: FastifyRequest,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Master Bags retrieved successfully.',
    data: await indexMasterBag(request.server)
  })
}

export async function storeMasterBagHandler(
  request: FastifyRequest<{ Body: CreateMasterBagBody }>,
  reply: FastifyReply
) {
  return reply.code(201).send({
    message: 'Master Bag created successfully.',
    data: await storeMasterBag(request.server, request.body)
  })
}

export async function showMasterBagHandler(
  request: FastifyRequest<{
    Params: ShowMasterBagParams
  }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Master Bag retrieved successfully.',
    data: await showMasterBag(request.server, request.params.code)
  })
}

export async function updateMasterBagHandler(
  request: FastifyRequest<{
    Params: UpdateMasterBagParams
    Body: UpdateMasterBagBody
  }>,
  reply: FastifyReply
) {
  const data = await updateMasterBag(
    request.server,
    request.params.code,
    request.body
  )

  return reply.code(200).send({
    message: 'Master Bag updated successfully.',
    data
  })
}

export async function deleteMasterBagHandler(
  request: FastifyRequest<{ Params: DeleteMasterBagParams }>,
  reply: FastifyReply
) {
  await deleteMasterBag(request.server, request.params.code)

  return reply.code(200).send({
    message: 'Master Bag deleted successfully.'
  })
}

export async function sealMasterBagHandler(
  request: FastifyRequest<{ Params: SealMasterBagParams }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Master Bag sealed successfully.',
    data: await sealMasterBag(request.server, request.params.code)
  })
}

export async function dispatchMasterBagHandler(
  request: FastifyRequest<{ Params: DispatchMasterBagParams }>,
  reply: FastifyReply
) {
  const data = await dispatchMasterBag(request.server, request.params.code)

  return reply.code(200).send({
    message: 'Master Bag dispatched successfully.',
    data
  })
}

export async function deliverMasterBagHandler(
  request: FastifyRequest<{ Params: DeliverMasterBagParams }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Master Bag delivered successfully.',
    data: await deliverMasterBag(request.server, request.params.code)
  })
}

export async function unbagMasterBagHandler(
  request: FastifyRequest<{ Params: UnbagMasterBagParams }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Master Bag unbagged successfully.',
    data: await unbagMasterBag(request.server, request.params.code)
  })
}

export async function labelMasterBagHandler(
  request: FastifyRequest<{ Params: LabelMasterBagParams }>,
  reply: FastifyReply
) {
  const html = await generateMasterBagLabel(request.server, request.params.code)

  return reply.type('text/html').send(html)
}
