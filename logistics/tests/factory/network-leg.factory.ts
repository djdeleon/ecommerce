import { FastifyInstance } from 'fastify'
import { TransitMode } from '@prisma/client'
import { createFacility } from './facility.factory.js'
import { storeNetworkLeg } from '#modules/network-legs/service.js'
import { type CreateNetworkLegBody } from '#modules/network-legs/schema.js'

export async function createNetworkLeg(
  fastify: FastifyInstance,
  overrides: Partial<CreateNetworkLegBody> = {}
) {
  const randomSuffix = Math.floor(Math.random() * 9000)

  const sourceFacilityId =
    overrides.sourceFacilityId ??
    (
      await createFacility(fastify, {
        name: `Origin Hub ${randomSuffix}`
      })
    ).id

  const destinationFacilityId =
    overrides.destinationFacilityId ??
    (
      await createFacility(fastify, {
        name: `Destination Hub ${randomSuffix}`
      })
    ).id

  return await storeNetworkLeg(fastify, {
    laneCode: `LANE-${randomSuffix}`,
    distanceMtr: 45,
    vehicleProfile: 'Aluminum Van',
    baseTransitDuration: 7200,
    mode: TransitMode.HighwayLinehaul,
    cutOffTime: '18:00:00',
    route: {
      type: 'LineString',
      coordinates: [
        [120.98, 14.75],
        [121.05, 14.8]
      ]
    },
    ...overrides,
    sourceFacilityId,
    destinationFacilityId
  })
}
