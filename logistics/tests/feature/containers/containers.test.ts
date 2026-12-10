// ... existing code ...
import { UserRole } from '@prisma/client'
import { FastifyInstance } from 'fastify'
import { describe, beforeEach, test, expect } from 'vitest'
import { containers } from '#modules/containers/paths/container.path.js'
import {
  createContainer,
  createContainerProfile
} from '#factory/containers.factory.js'
import { createFacility } from '#factory/facility.factory.js'
import { createUser } from '#factory/user.factory.js'

describe('Container Domain', () => {
  let app: FastifyInstance
  let headers: Record<string, string> = {}

  beforeEach(async () => {
    app = globalThis.app
    const { token: adminToken } = await createUser(app, UserRole.Admin)
    headers = { authorization: `Bearer ${adminToken}` }
  })

  describe('Containers Domain - Module Management', () => {
    test('GET /containers (Index): successfully retrieves all containers', async () => {
      const container = await createContainer(app)

      const response = await app.inject({
        method: 'GET',
        url: containers.index,
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Containers retrieved successfully.')
      expect(Array.isArray(body.data)).toBe(true)
      expect(body.data.length).toBeGreaterThan(0)
      expect(body.data[0]).toMatchObject({
        id: container.id,
        profileId: container.profileId,
        currentFacilityId: container.currentFacilityId,
        nextFacilityId: container.nextFacilityId,
        createdAt: expect.any(String),
        updatedAt: expect.any(String)
      })
    })

    test('POST /containers (Store): successfully creates a new container', async () => {
      const profile = await createContainerProfile(app)
      const currentFacility = await createFacility(app)
      const nextFacility = await createFacility(app)

      const payload = {
        profileId: profile.id,
        currentFacilityId: currentFacility.id,
        nextFacilityId: nextFacility.id
      }

      const response = await app.inject({
        method: 'POST',
        url: containers.store,
        headers,
        body: payload
      })

      const body = response.json()

      expect(response.statusCode).toBe(201)
      expect(body.message).toBe('Container created successfully.')
      expect(body.data).toMatchObject({
        id: expect.any(Number),
        profileId: payload.profileId,
        currentFacilityId: payload.currentFacilityId,
        nextFacilityId: payload.nextFacilityId,
        createdAt: expect.any(String),
        updatedAt: expect.any(String)
      })
    })

    test('GET /containers/:id (Show): successfully retrieves a single container by id', async () => {
      const container = await createContainer(app)

      const response = await app.inject({
        method: 'GET',
        url: containers.show(container.id),
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Container retrieved successfully.')
      expect(body.data).toMatchObject({
        id: container.id,
        profileId: container.profileId,
        currentFacilityId: container.currentFacilityId,
        nextFacilityId: container.nextFacilityId
      })
    })

    test('PUT /containers/:id (Update): successfully updates container details', async () => {
      const container = await createContainer(app)
      const newNextFacility = await createFacility(app)

      const updatePayload = {
        nextFacilityId: newNextFacility.id
      }

      const response = await app.inject({
        method: 'PUT',
        url: containers.update(container.id),
        headers,
        body: updatePayload
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Container updated successfully.')
      expect(body.data).toMatchObject({
        id: container.id,
        nextFacilityId: newNextFacility.id
      })
    })

    test('DELETE /containers/:id (Delete): successfully deletes a container', async () => {
      const container = await createContainer(app)

      const response = await app.inject({
        method: 'DELETE',
        url: containers.delete(container.id),
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Container deleted successfully.')

      const deletedRecord = await app.prisma.container.findUnique({
        where: { id: container.id }
      })
      expect(deletedRecord).toBeNull()
    })
  })
})
