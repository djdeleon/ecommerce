import { UserRole } from '@prisma/client'
import { FastifyInstance } from 'fastify'
import { describe, beforeEach, test, expect } from 'vitest'
import { containerProfiles } from '#modules/containers/paths/container-profile.path.js'
import { createContainerProfile } from '#factory/containers.factory.js'
import { createUser } from '#factory/user.factory.js'

describe('Container Profile Domain', () => {
  let app: FastifyInstance
  let headers: Record<string, string> = {}

  beforeEach(async () => {
    app = globalThis.app
    const { token: adminToken } = await createUser(app, UserRole.Admin)
    headers = { authorization: `Bearer ${adminToken}` }
  })

  describe('Container Profiles Domain - Module Management', () => {
    test('GET /container-profiles (Index): successfully retrieves all container profiles', async () => {
      await createContainerProfile(app)

      const response = await app.inject({
        method: 'GET',
        url: containerProfiles.index,
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Container Profiles retrieved successfully.')
      expect(Array.isArray(body.data)).toBe(true)
      expect(body.data.length).toBeGreaterThan(0)
      expect(body.data[0]).toMatchObject({
        id: expect.any(Number),
        brand: expect.any(String),
        type: expect.any(String),
        variant: expect.any(String),
        maxWeightGrams: expect.any(Number),
        maxVolumeCbm: expect.any(Number),
        lengthCm: expect.any(Number),
        widthCm: expect.any(Number),
        heightCm: expect.any(Number),
        createdAt: expect.any(String),
        updatedAt: expect.any(String)
      })
    })

    test('POST /container-profiles (Store): successfully creates a new container profile', async () => {
      const payload = {
        brand: 'Orbis',
        type: 'Gaylord Box',
        variant: 'Single-Wall Standard',
        maxWeightGrams: 150000,
        maxVolumeCbm: 1.51,
        lengthCm: 121.9,
        widthCm: 101.6,
        heightCm: 121.9
      }

      const response = await app.inject({
        method: 'POST',
        url: containerProfiles.store,
        headers,
        body: payload
      })

      const body = response.json()

      expect(response.statusCode).toBe(201)
      expect(body.message).toBe('Container Profile created successfully.')
      expect(body.data).toMatchObject({
        id: expect.any(Number),
        brand: payload.brand,
        type: payload.type,
        variant: payload.variant,
        maxWeightGrams: payload.maxWeightGrams,
        maxVolumeCbm: payload.maxVolumeCbm,
        lengthCm: payload.lengthCm,
        widthCm: payload.widthCm,
        heightCm: payload.heightCm,
        createdAt: expect.any(String),
        updatedAt: expect.any(String)
      })
    })

    test('GET /container-profiles/:id (Show): successfully retrieves a single container profile by id', async () => {
      const createdProfile = await createContainerProfile(app)

      const response = await app.inject({
        method: 'GET',
        url: containerProfiles.show(createdProfile.id),
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Container Profile retrieved successfully.')
      expect(body.data).toMatchObject({
        id: createdProfile.id,
        brand: createdProfile.brand,
        type: createdProfile.type,
        variant: createdProfile.variant
      })
    })

    test('PUT /container-profiles/:id (Update): successfully updates container profile specifications', async () => {
      const createdProfile = await createContainerProfile(app)
      const updatePayload = {
        variant: 'Double-Wall Heavy Duty',
        maxWeightGrams: 200000
      }

      const response = await app.inject({
        method: 'PUT',
        url: containerProfiles.update(createdProfile.id),
        headers,
        body: updatePayload
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Container Profile updated successfully.')
      expect(body.data).toMatchObject({
        id: createdProfile.id,
        variant: updatePayload.variant,
        maxWeightGrams: updatePayload.maxWeightGrams
      })
    })

    test('DELETE /container-profiles/:id (Delete): successfully deletes a container profile', async () => {
      const createdProfile = await createContainerProfile(app)

      const response = await app.inject({
        method: 'DELETE',
        url: containerProfiles.delete(createdProfile.id),
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Container Profile deleted successfully.')

      const deletedRecord = await app.prisma.containerProfile.findUnique({
        where: { id: createdProfile.id }
      })
      expect(deletedRecord).toBeNull()
    })
  })
})
