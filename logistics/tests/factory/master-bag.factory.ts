import { MasterBagStatus, type Prisma } from '@prisma/client'
import { FastifyInstance } from 'fastify'
import { generateMasterBagCode } from '#modules/fulfillment-sortation/services/master-bag.service.js'
import { createFacility } from './facility.factory.js'
import { createFleetTransport } from './fleet-transport.factory.js'
import { createSortingBatch } from './sorting-batch.factory.js'

export async function createMasterBag(
  fastify: FastifyInstance,
  overrides: Partial<Prisma.MasterBagUncheckedCreateInput> = {}
) {
  const currentFacilityId =
    overrides.currentFacilityId ?? (await createFacility(fastify)).id

  const nextFacilityId =
    overrides.nextFacilityId ?? (await createFacility(fastify)).id

  const sortingBatchId =
    overrides.sortingBatchId ??
    (await createSortingBatch(fastify, { facilityId: currentFacilityId })).id

  const fleetTransportId =
    overrides.fleetTransportId ?? (await createFleetTransport(fastify)).id

  const bagCode = await generateMasterBagCode(fastify, currentFacilityId)

  return await fastify.prisma.masterBag.create({
    data: {
      code: bagCode,
      totalWeight: 2000,
      totalCbm: 0.02,
      totalParcels: 5,
      status: MasterBagStatus.Open,
      ...overrides,
      sortingBatchId,
      fleetTransportId,
      currentFacilityId,
      nextFacilityId
    }
  })
}
