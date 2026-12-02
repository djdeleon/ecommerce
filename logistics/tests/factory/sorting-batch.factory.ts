import { SortingBatchStatus, type Prisma } from '@prisma/client'
import { FastifyInstance } from 'fastify'
import { generateBatchCode } from '#modules/fulfillment-sortation/services/sorting-batch.service.js'
import { createFacility } from './facility.factory.js'

export interface CreateSortingBatchOverrides extends Partial<Prisma.SortingBatchUncheckedCreateInput> {
  shift?: 'NIGHT' | 'MORNING'
}

export async function createSortingBatch(
  fastify: FastifyInstance,
  overrides: CreateSortingBatchOverrides = {}
) {
  const { shift = 'NIGHT', ...restOverrides } = overrides

  const facilityId =
    restOverrides.facilityId ?? (await createFacility(fastify)).id

  const code =
    restOverrides.code ?? (await generateBatchCode(fastify, facilityId, shift))

  // Define shift windows based on enterprise logistics rules
  const isNightShift = shift === 'NIGHT'
  const startTime = isNightShift
    ? new Date('1970-01-01T18:00:00Z')
    : new Date('1970-01-01T09:00:00Z')
  const endTime = isNightShift
    ? new Date('1970-01-01T04:00:00Z')
    : new Date('1970-01-01T14:00:00Z')
  const cutOffTime = isNightShift
    ? new Date('1970-01-01T23:00:00Z')
    : new Date('1970-01-01T12:00:00Z')

  return await fastify.prisma.sortingBatch.create({
    data: {
      status: SortingBatchStatus.Scheduled,
      startTime,
      endTime,
      cutOffTime,
      ...restOverrides,
      code,
      facilityId
    }
  })
}
