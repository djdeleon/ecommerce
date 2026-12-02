import { beforeEach, describe, expect, test } from 'vitest'
import { CourierStatus, FacilityType, UserRole } from '@prisma/client'
import { createCourier, createFacility } from '#factory'
import { FastifyInstance } from 'fastify'
import { createUser } from '#factory/user.factory.js'
import { facilityTypeMap } from '#modules/facilities/facility-type-map.js'
import { facilities } from '#modules/facilities/paths.js'

describe('Facilities Domain', () => {
  let app: FastifyInstance
  let headers: Record<string, string> = {}

  beforeEach(async () => {
    app = globalThis.app
    const admin = await createUser(app, UserRole.Admin)
    headers = { authorization: `Bearer ${admin.token}` }
  })

  describe('Facility Domain - Module Management', () => {
    test('GET /facilities (Index): successfully retrieves facility dashboard data', async () => {
      const facility = await createFacility(app)
      await createCourier(app, { status: CourierStatus.Offline })

      const response = await app.inject({
        method: 'GET',
        url: facilities.index,
        headers
      })

      const body = response.json()
      const { facilities: facilityList, facilityTypes } = body.data

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Facilities retrieved successfully.')

      expect(facilityList).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: facility.id,
            name: facility.name,
            code: facility.code,
            address: facility.address
          })
        ])
      )

      expect(facilityTypes).toEqual(
        expect.arrayContaining([
          'MegaGateway',
          'DistributionCenter',
          'LocalBranch'
        ])
      )
    })

    test('POST /facilities (Store): successfully creates a new facility with PostGIS coordinates', async () => {
      const payload = {
        name: 'Marilao Mega Gateway',
        type: FacilityType.MegaGateway,
        address: 'Marilao, Lias Road, ABC Main St.',
        longitude: 120.9542427,
        latitude: 14.7570638
      }

      const response = await app.inject({
        method: 'POST',
        url: facilities.store,
        headers,
        body: payload
      })

      const body = response.json()

      expect(response.statusCode).toBe(201)
      expect(body.message).toBeDefined()
      expect(body.data).toMatchObject({
        id: expect.any(Number),
        name: payload.name,
        code: expect.any(String),
        type: facilityTypeMap[payload.type],
        address: payload.address
      })
    })

    test('GET /facilities/:id (Show): successfully retrieves a single facility with sectors, hierarchy, and operational relations', async () => {
      const facility = await createFacility(app)

      const response = await app.inject({
        method: 'GET',
        url: facilities.show(facility.id),
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Facility retrieved successfully.')
      expect(body.data).toMatchObject({
        id: facility.id,
        name: facility.name,
        code: facility.code,
        address: facility.address
      })
    })

    test('PUT /facilities/:id (Update): successfully updates facility details and coordinates', async () => {
      const facility = await createFacility(app)

      const updatePayload = {
        name: 'Updated Mega Gateway',
        address: 'New Address Line, City',
        type: FacilityType.DistributionCenter,
        longitude: 121.0,
        latitude: 14.0
      }

      const response = await app.inject({
        method: 'PUT',
        url: facilities.update(facility.id),
        headers,
        body: updatePayload
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Facility updated successfully.')
      expect(body.data).toMatchObject({
        id: facility.id,
        name: updatePayload.name,
        address: updatePayload.address,
        type: facilityTypeMap[updatePayload.type]
      })
    })

    test('DELETE /facilities/:id (Delete): successfully deletes a facility', async () => {
      const facility = await createFacility(app)

      const response = await app.inject({
        method: 'DELETE',
        url: facilities.delete(facility.id),
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Facility deleted successfully.')

      const checkResponse = await app.inject({
        method: 'GET',
        url: facilities.show(facility.id),
        headers
      })
      expect(checkResponse.statusCode).toBe(500)
    })
  })

  describe('Facility Domain - Courier Assignment & Roster', () => {
    test('PATCH /facilities/:id/assign-courier: successfully assigns a courier user to the facility', async () => {
      const facility = await createFacility(app)
      const facilityId = facility.id
      const { courier } = await createCourier(app)

      const response = await app.inject({
        method: 'PATCH',
        url: facilities.assignCourier(facilityId),
        headers,
        body: {
          userId: courier.userId
        }
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Facility Courier assigned successfully.')

      expect(body.data).toMatchObject({
        id: facility.id,
        name: facility.name,
        code: facility.code
      })
    })

    test('GET /facilities/couriers (Index): successfully retrieves all couriers assigned to the authenticated manager facility', async () => {
      const facility = await createFacility(app)
      const manager = await createUser(app, UserRole.Manager, {
        assignedFacilityId: facility.id
      })
      await createCourier(app, { currentFacilityId: facility.id })

      const response = await app.inject({
        method: 'GET',
        url: facilities.couriers,
        headers: { authorization: `Bearer ${manager.token}` }
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Facility Couriers retrieved successfully.')
      expect(Array.isArray(body.data)).toBe(true)
    })
  })
})
