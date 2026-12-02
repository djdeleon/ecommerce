import { FastifyReply, FastifyRequest } from 'fastify'
import {
  indexSortingBatch,
  storeSortingBatch,
  showSortingBatch,
  updateSortingBatch,
  deleteSortingBatch,
  tunnelScanSortingBatch,
  activeSortingBatch,
  completeSortingBatch,
  cancelSortingBatch
} from '../services/sorting-batch.service.js'
import {
  type StoreSortingBatchBody,
  type ShowSortingBatchParams,
  type TunnelScanSortingBatchParams,
  type UpdateSortingBatchBody,
  type UpdateSortingBatchParams,
  type DeleteSortingBatchParams,
  ActiveSortingBatchParams,
  CompletedSortingBatchParams,
  CancelSortingBatchBody,
  CancelSortingBatchParams
} from '../schemas/sorting-batch.schema.js'

export async function indexSortingBatchHandler(
  request: FastifyRequest,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Sorting Batches retrieved successfully.',
    data: await indexSortingBatch(request.server)
  })
}

export async function storeSortingBatchHandler(
  request: FastifyRequest<{ Body: StoreSortingBatchBody }>,
  reply: FastifyReply
) {
  return reply.code(201).send({
    message: 'Sorting Batch created successfully.',
    data: await storeSortingBatch(request.server, request.body)
  })
}

export async function showSortingBatchHandler(
  request: FastifyRequest<{ Params: ShowSortingBatchParams }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Sorting Batch retrieved successfully.',
    data: await showSortingBatch(request.server, request.params.id)
  })
}

export async function updateSortingBatchHandler(
  request: FastifyRequest<{
    Params: UpdateSortingBatchParams
    Body: UpdateSortingBatchBody
  }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Sorting Batch updated successfully.',
    data: await updateSortingBatch(
      request.server,
      request.params.id,
      request.body
    )
  })
}

export async function deleteSortingBatchHandler(
  request: FastifyRequest<{ Params: DeleteSortingBatchParams }>,
  reply: FastifyReply
) {
  await deleteSortingBatch(request.server, request.params.id)

  return reply.code(200).send({
    message: 'Sorting Batch deleted successfully.'
  })
}

export async function tunnelScanSortingBatchHandler(
  request: FastifyRequest<{ Params: TunnelScanSortingBatchParams }>,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Sorting Batch Parcel scanned successfully.',
    data: await tunnelScanSortingBatch(
      request.server,
      request.params.trackingNumber
    )
  })
}

export async function activeSortingBatchHandler(
  request: FastifyRequest<{ Params: ActiveSortingBatchParams }>,
  reply: FastifyReply
) {
  const data = await activeSortingBatch(request.server, request.params.id)

  return reply.code(200).send({
    message: 'Sorting Batch activated successfully.',
    data
  })
}

export async function completeSortingBatchHandler(
  request: FastifyRequest<{ Params: CompletedSortingBatchParams }>,
  reply: FastifyReply
) {
  const data = await completeSortingBatch(request.server, request.params.id)

  return reply.code(200).send({
    message: 'Sorting Batch completed successfully.',
    data
  })
}

export async function cancelSortingBatchHandler(
  request: FastifyRequest<{
    Params: CancelSortingBatchParams
    Body: CancelSortingBatchBody
  }>,
  reply: FastifyReply
) {
  const data = await cancelSortingBatch(
    request.server,
    request.params.id,
    request.body
  )

  return reply.code(200).send({
    message: 'Sorting Batch cancelled successfully.',
    data
  })
}
