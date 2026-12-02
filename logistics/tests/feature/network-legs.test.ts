import { FastifyInstance } from 'fastify'
import { beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { TransitMode, UserRole } from '@prisma/client'
import { createFacility } from '#factory'
import { networkLegs } from '#modules/network-legs/paths.js'
import {
  CreateNetworkLegBody,
  UpdateNetworkLegBody
} from '#modules/network-legs/schema.js'
import { transitModeMap } from '#modules/network-legs/transit-mode-map.js'
import { createNetworkLeg } from '#factory/network-leg.factory.js'
import { createUser } from '#factory/user.factory.js'

describe('Network Leg Domain', () => {
  let app: FastifyInstance
  let adminToken: string

  beforeAll(() => {
    app = globalThis.app
  })

  beforeEach(async () => {
    const admin = await createUser(app, UserRole.Admin)
    adminToken = admin.token
  })

  const authHeaders = () => ({ authorization: `Bearer ${adminToken}` })

  describe('Network Leg Domain - Module Management', () => {
    test('GET /network-legs (Index): successfully retrieves all network legs with facility relations', async () => {
      await createNetworkLeg(app)
      await createNetworkLeg(app)

      const response = await app.inject({
        method: 'GET',
        url: networkLegs.index,
        headers: authHeaders()
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Network Legs retrieved successfully.')
      expect(Array.isArray(body.data)).toBe(true)
      expect(body.data.length).toBeGreaterThanOrEqual(2)
      expect(body.data[0]).toMatchObject({
        id: expect.any(Number),
        sourceFacilityId: expect.any(Number),
        destinationFacilityId: expect.any(Number),
        laneCode: expect.any(String),
        distanceMtr: expect.any(Number),
        vehicleProfile: expect.any(String),
        baseTransitDuration: expect.any(Number),
        mode: expect.any(String),
        cutOffTime: expect.any(String),
        sourceFacility: expect.any(Object),
        destinationFacility: expect.any(Object),
        createdAt: expect.any(String),
        updatedAt: expect.any(String)
      })
    })

    test('POST /network-legs (Store): successfully creates a new network leg with route geometry', async () => {
      const sourceFacility = await createFacility(app, { name: 'Origin Hub' })
      const destinationFacility = await createFacility(app, {
        name: 'Destination Hub'
      })

      const payload: CreateNetworkLegBody = {
        sourceFacilityId: sourceFacility.id,
        destinationFacilityId: destinationFacility.id,
        laneCode: 'ORG-DST-HL',
        route: {
          type: 'LineString',
          coordinates: [
            [120.98, 14.75],
            [121.05, 14.8],
            [121.1, 14.85]
          ]
        },
        distanceMtr: 45,
        vehicleProfile: 'Aluminum Van',
        baseTransitDuration: 7200,
        mode: TransitMode.HighwayLinehaul,
        cutOffTime: '18:00:00'
      }

      const response = await app.inject({
        method: 'POST',
        url: networkLegs.store,
        headers: authHeaders(),
        body: payload
      })

      const body = response.json()

      expect(response.statusCode).toBe(201)
      expect(body.message).toBe('Network Leg created successfully.')
      expect(body.data).toMatchObject({
        id: expect.any(Number),
        laneCode: payload.laneCode,
        distanceMtr: payload.distanceMtr,
        mode: transitModeMap[payload.mode]
      })
    })

    test('GET /network-legs/:id (Show): successfully retrieves a single network leg by id', async () => {
      const createdLeg = await createNetworkLeg(app)

      const response = await app.inject({
        method: 'GET',
        url: networkLegs.show(createdLeg.id),
        headers: authHeaders()
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Network Leg retrieved successfully.')
      expect(body.data).toMatchObject({
        id: createdLeg.id,
        laneCode: createdLeg.laneCode
      })
    })

    test('PUT /network-legs/:id (Update): successfully updates network leg details and route geometry', async () => {
      const createdLeg = await createNetworkLeg(app)

      const payload: UpdateNetworkLegBody = {
        laneCode: 'UPDATED-LANE',
        distanceMtr: 50,
        mode: TransitMode.HighwayLinehaul
      }

      const response = await app.inject({
        method: 'PUT',
        url: networkLegs.update(createdLeg.id),
        headers: authHeaders(),
        body: payload
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Network Leg updated successfully.')
      expect(body.data).toMatchObject({
        id: createdLeg.id,
        laneCode: payload.laneCode,
        distanceMtr: payload.distanceMtr,
        mode: payload.mode
      })
    })

    test('DELETE /network-legs/:id (Delete): successfully deletes a network leg', async () => {
      const createdLeg = await createNetworkLeg(app)

      const response = await app.inject({
        method: 'DELETE',
        url: networkLegs.delete(createdLeg.id),
        headers: authHeaders()
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Network Leg deleted successfully.')

      const deletedRecord = await app.prisma.networkLeg.findUnique({
        where: { id: createdLeg.id }
      })
      expect(deletedRecord).toBeNull()
    })
  })
})
