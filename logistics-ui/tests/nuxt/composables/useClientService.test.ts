import { describe, test, expect, vi, beforeEach } from 'vitest'
import { registerEndpoint, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { readBody, getHeader, getQuery, setResponseStatus } from 'h3'
import {
  useClientService,
  type Client,
} from '~/composables/useClientService'

const mockToken = ref<string | null>('mock-token')

mockNuxtImport('useAuthService', () => () => ({
  userToken: mockToken,
}))

const sampleClient: Client = {
  id: 1,
  name: 'Acme Retail Corp',
  webhookUrl: 'https://example.com',
  isActive: true,
  createdAt: '2026-12-30T08:00:00.000Z',
  updatedAt: '2026-12-30T08:00:00.000Z',
}

describe('useClientService Composable', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockToken.value = 'mock-token'
  })

  test('getClients sends GET request with Authorization header and optional query params', async () => {
    let authHeader: string | undefined
    let receivedQuery: Record<string, any> = {}

    const handler = vi.fn((event) => {
      authHeader = getHeader(event, 'authorization')
      receivedQuery = getQuery(event)
      return {
        message: 'Clients retrieved successfully.',
        data: [sampleClient],
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/clients', handler)

    const { getClients } = useClientService()
    const res = await getClients({ search: 'Acme', isActive: true })

    expect(handler).toHaveBeenCalledTimes(1)
    expect(authHeader).toBe('Bearer mock-token')
    expect(receivedQuery).toEqual({
      search: 'Acme',
      isActive: 'true',
    })
    expect(res.data).toEqual([sampleClient])
  })

  test('getClientById sends GET request to /clients/:id', async () => {
    const handler = vi.fn(() => ({
      message: 'Client retrieved successfully.',
      data: sampleClient,
    }))

    registerEndpoint('http://localhost:8001/api/v1/clients/1', handler)

    const { getClientById } = useClientService()
    const res = await getClientById(1)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.data).toEqual(sampleClient)
  })

  test('createClient sends POST request with payload', async () => {
    let receivedBody: unknown
    const handler = vi.fn(async (event) => {
      receivedBody = await readBody(event)
      setResponseStatus(event, 201)
      return {
        message: 'Client created successfully.',
        data: sampleClient,
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/clients', {
      method: 'POST',
      handler,
    })

    const { createClient } = useClientService()
    const res = await createClient({ name: 'Acme Retail Corp' })

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedBody).toEqual({ name: 'Acme Retail Corp' })
    expect(res.data.id).toBe(1)
  })

  test('updateClient sends PUT request with partial payload', async () => {
    let receivedBody: unknown
    const handler = vi.fn(async (event) => {
      receivedBody = await readBody(event)
      return {
        message: 'Client updated successfully.',
        data: { ...sampleClient, isActive: false },
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/clients/1', {
      method: 'PUT',
      handler,
    })

    const { updateClient } = useClientService()
    const res = await updateClient(1, {
      webhookUrl: 'https://example.com',
      isActive: false,
    })

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedBody).toEqual({
      webhookUrl: 'https://example.com',
      isActive: false,
    })
    expect(res.data.isActive).toBe(false)
  })

  test('deleteClient sends DELETE request to /clients/:id', async () => {
    const handler = vi.fn(() => ({
      message: 'Client deleted successfully.',
      data: sampleClient,
    }))

    registerEndpoint('http://localhost:8001/api/v1/clients/1', {
      method: 'DELETE',
      handler,
    })

    const { deleteClient } = useClientService()
    const res = await deleteClient(1)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.message).toBe('Client deleted successfully.')
  })

  test('propagates API errors when request fails', async () => {
    registerEndpoint('http://localhost:8001/api/v1/clients/999', (event) => {
      setResponseStatus(event, 404)
      return { message: 'Client not found.' }
    })

    const { getClientById } = useClientService()

    await expect(getClientById(999)).rejects.toThrow()
  })
})
