import {
  AllocateManifestSchema,
  CreateManifestSchema,
  ManifestRouteParamsSchema,
  UpdateManifestSchema
} from './schema.js'
import { userAuth } from '#commons/middlewares/user-auth.js'
import { manifests } from './paths.js'
import {
  accumulateManifestHandler,
  cancelManifestHandler,
  completeManifestHandler,
  storeManifestHandler,
  deleteManifestHandler,
  indexManifestHandler,
  showManifestHandler,
  updateManifestHandler,
  allocateManifestHandler,
  createManifestHandler
} from './controller.js'
import { facilityGuard } from '#commons/middlewares/facility-guard.js'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'

export const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(
    manifests.index,
    { preHandler: [userAuth, facilityGuard] },
    indexManifestHandler
  )

  fastify.get(
    manifests.create,
    { preHandler: [userAuth, facilityGuard] },
    createManifestHandler
  )

  fastify.post(
    manifests.store,
    {
      schema: CreateManifestSchema,
      preHandler: [userAuth, facilityGuard]
    },
    storeManifestHandler
  )

  fastify.get(
    manifests.show.url,
    {
      schema: ManifestRouteParamsSchema,
      preHandler: [userAuth, facilityGuard]
    },
    showManifestHandler
  )

  fastify.put(
    manifests.update.url,
    {
      schema: UpdateManifestSchema,
      preHandler: [userAuth, facilityGuard]
    },
    updateManifestHandler
  )

  fastify.patch(
    manifests.accumulate.url,
    {
      preHandler: [userAuth],
      schema: ManifestRouteParamsSchema
    },
    accumulateManifestHandler
  )

  fastify.patch(
    manifests.complete.url,
    {
      preHandler: [userAuth],
      schema: ManifestRouteParamsSchema
    },
    completeManifestHandler
  )

  fastify.patch(
    manifests.cancel.url,
    {
      preHandler: [userAuth],
      schema: ManifestRouteParamsSchema
    },
    cancelManifestHandler
  )

  fastify.delete(
    manifests.delete.url,
    {
      schema: ManifestRouteParamsSchema,
      preHandler: [userAuth, facilityGuard]
    },
    deleteManifestHandler
  )

  fastify.post(
    manifests.allocate,
    { schema: AllocateManifestSchema, preHandler: [userAuth, facilityGuard] },
    allocateManifestHandler
  )
}
