import { FastifyInstance } from 'fastify'
import { beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { UserRole } from '@prisma/client'
import { clients } from '#modules/clients/paths.js'
import {
  type Client,
  type CreateClientBody,
  type UpdateClientBody
} from '#modules/clients/schema.js'
import { createClient } from '#factory/client.factory.js'
import { createUser } from '#factory/user.factory.js'

describe('Clients Domain', () => {
  let app: FastifyInstance
  let headers: Record<string, string> = {}

  beforeAll(() => {
    app = globalThis.app
  })

  beforeEach(async () => {
    const admin = await createUser(app, UserRole.Admin)
    headers = { authorization: `Bearer ${admin.token}` }
  })

  describe('Clients Domain - Module Management', () => {
    test('GET /clients (Index): successfully retrieves an empty or active client list', async () => {
      const response = await app.inject({
        method: 'GET',
        url: clients.index,
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Clients retrieved successfully.')
      expect(Array.isArray(body.data)).toBe(true)
    })

    test('GET /clients (Index): successfully retrieves multiple seeded clients with API keys', async () => {
      const createdClients = []
      for (let i = 1; i <= 10; i++) {
        const client = await createClient(app, {
          name: `Dashboard Client ${i}`
        })
        createdClients.push(client)
      }

      const response = await app.inject({
        method: 'GET',
        url: clients.index,
        headers
      })

      const clientList: Client[] = response.json().data

      expect(response.statusCode).toBe(200)
      expect(Array.isArray(clientList)).toBe(true)
      expect(clientList.length).toBeGreaterThanOrEqual(10)

      for (const seeded of createdClients) {
        const found = clientList.find((c) => c.id === seeded.id)
        expect(found).toBeTruthy()
        expect(found?.name).toContain('Dashboard Client')
        expect(found?.apiKey).toBeTypeOf('string')
      }
    })

    test('POST /clients (Store): successfully registers a new client with generated API and webhook credentials', async () => {
      const payload: CreateClientBody = {
        name: 'Laravel E-Commerce PH'
      }

      const response = await app.inject({
        method: 'POST',
        url: clients.store,
        headers,
        body: payload
      })

      const body = response.json()
      const client = body.data.client ?? body.data

      expect(response.statusCode).toBe(201)
      expect(body.message).toBe('Client registered successfully.')
      expect(client.name).toBe(payload.name)
      expect(client.apiKey).toBeTypeOf('string')
      expect(client.apiKey).toContain('apk_')
      expect(client.apiSecret).toBeTypeOf('string')
      expect(client.webhookUrl).toBeTypeOf('string')
      expect(client.webhookUrl).toContain('http://')
      expect(client.webhookSecret).toBeTypeOf('string')
    })

    test('GET /clients/:id (Show): successfully retrieves a single client by id', async () => {
      const client = await createClient(app, { name: 'Viewable Client' })

      const response = await app.inject({
        method: 'GET',
        url: clients.show(client.id),
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Client retrieved successfully.')
      expect(body.data.id).toBe(client.id)
      expect(body.data.name).toBe('Viewable Client')
    })

    test('PUT /clients/:id (Update): successfully updates client details', async () => {
      const client = await createClient(app)
      const payload: UpdateClientBody = {
        name: 'Updated Store Name'
      }

      const response = await app.inject({
        method: 'PUT',
        url: clients.update(client.id),
        headers,
        body: payload
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Client updated successfully.')
      expect(body.data.name).toBe(payload.name)
    })

    test('DELETE /clients/:id (Delete): successfully deletes a client and associated tracking pools', async () => {
      const client = await createClient(app)

      const response = await app.inject({
        method: 'DELETE',
        url: clients.delete(client.id),
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe(
        'Client and associated tracking pools deleted successfully.'
      )

      const deletedRecord = await app.prisma.client.findUnique({
        where: { id: client.id }
      })
      expect(deletedRecord).toBeNull()
    })
  })
})
