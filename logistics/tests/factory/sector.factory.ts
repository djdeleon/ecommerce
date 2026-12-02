import { FastifyInstance } from 'fastify'
import { createFacility } from './facility.factory.js'
import { storeSector } from '#modules/sectors/service.js'
import { type CreateSectorBody } from '#modules/sectors/schema.js'

export async function createSector(
  fastify: FastifyInstance,
  overrides: Partial<CreateSectorBody> = {}
) {
  const randomSuffix = Math.floor(Math.random() * 100)

  const facilityId = overrides.facilityId ?? (await createFacility(fastify)).id

  const code = overrides.code ?? `R03-BUL-SJD-${randomSuffix}`

  const zone = overrides.zone ?? {
    type: 'Polygon',
    coordinates: [
      [
        [120.98, 14.75],
        [120.99, 14.75],
        [120.99, 14.76],
        [120.98, 14.76],
        [120.98, 14.75]
      ]
    ]
  }

  return await storeSector(fastify, {
    code,
    facilityId,
    zone,
    barangayIds: overrides.barangayIds
  })
}
