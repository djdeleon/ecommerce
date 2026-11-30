import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { userAuth } from '#commons/middlewares/user-auth.js'
import { sortingBatches } from '../paths/sorting-batch.path.js'
import {
  StoreSortingBatchSchema,
  DeleteSortingBatchSchema,
  ShowSortingBatchSchema,
  TunnelScanSortingBatchSchema,
  UpdateSortingBatchSchema,
  ActiveSortingBatchSchema,
  CompleteSortingBatchSchema,
  CancelSortingBatchSchema
} from '../schemas/sorting-batch.schema.js'
import {
  storeSortingBatchHandler,
  deleteSortingBatchHandler,
  indexSortingBatchHandler,
  showSortingBatchHandler,
  tunnelScanSortingBatchHandler,
  updateSortingBatchHandler,
  activeSortingBatchHandler,
  completeSortingBatchHandler,
  cancelSortingBatchHandler
} from '../controllers/sorting-batch.controller.js'

export const sortingBatchRoutes: FastifyPluginAsyncTypebox = async (
  fastify
) => {
  fastify.get(
    sortingBatches.index,
    { preHandler: [userAuth] },
    indexSortingBatchHandler
  )

  fastify.post(
    sortingBatches.store,
    { schema: StoreSortingBatchSchema, preHandler: [userAuth] },
    storeSortingBatchHandler
  )

  fastify.get(
    sortingBatches.show.url,
    { schema: ShowSortingBatchSchema, preHandler: [userAuth] },
    showSortingBatchHandler
  )

  fastify.put(
    sortingBatches.update.url,
    { schema: UpdateSortingBatchSchema, preHandler: [userAuth] },
    updateSortingBatchHandler
  )

  fastify.delete(
    sortingBatches.delete.url,
    { schema: DeleteSortingBatchSchema, preHandler: [userAuth] },
    deleteSortingBatchHandler
  )

  fastify.post(
    sortingBatches.tunnelScan.url,
    { schema: TunnelScanSortingBatchSchema, preHandler: [userAuth] },
    tunnelScanSortingBatchHandler
  )

  fastify.patch(
    sortingBatches.active.url,
    { schema: ActiveSortingBatchSchema, preHandler: [userAuth] },
    activeSortingBatchHandler
  )

  fastify.patch(
    sortingBatches.complete.url,
    { schema: CompleteSortingBatchSchema, preHandler: [userAuth] },
    completeSortingBatchHandler
  )

  fastify.patch(
    sortingBatches.cancel.url,
    { schema: CancelSortingBatchSchema, preHandler: [userAuth] },
    cancelSortingBatchHandler
  )
}
