import { describe, test, expect, vi, beforeEach } from 'vitest'
import { registerEndpoint, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { readBody, getHeader, setResponseStatus } from 'h3'
import {
  useTrackingNumberService,
  type TrackingNumber,
} from '~/composables/useTrackingNumberService'

const mockToken = ref<string | null>('mock-token')

mockNuxtImport('useAuthService', () => () => ({
  userToken: mockToken,
}))

const sampleTrackingNumber: TrackingNumber = {
  id: 1,
  trackingNumber: 'TRK-20261230-0001',
  isUsed: false,
  clientId: 3,
  createdAt: '2026-12-30T08:00:00.000Z',
  updatedAt: '2026-12-30T08:00:00.000Z',
}

describe('useTrackingNumberService Composable', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockToken.value = 'mock-token'
  })

  test('getTrackingNumbers sends GET request with Authorization header', async () => {
    let authHeader: string | undefined
    const handler = vi.fn((event) => {
      authHeader = getHeader(event, 'authorization')
      return {
        message: 'Tracking numbers retrieved successfully.',
        data: [sampleTrackingNumber],
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/tracking-numbers', handler)

    const { getTrackingNumbers } = useTrackingNumberService()
    const res = await getTrackingNumbers()

    expect(handler).toHaveBeenCalledTimes(1)
    expect(authHeader).toBe('Bearer mock-token')
    expect(res.data).toEqual([sampleTrackingNumber])
  })

  test('getTrackingNumberByNumber sends GET request to /tracking-numbers/:number', async () => {
    const handler = vi.fn(() => ({
      message: 'Tracking number retrieved successfully.',
      data: sampleTrackingNumber,
    }))

    registerEndpoint(
      'http://localhost:8001/api/v1/tracking-numbers/TRK-20261230-0001',
      handler
    )

    const { getTrackingNumberByNumber } = useTrackingNumberService()
    const res = await getTrackingNumberByNumber('TRK-20261230-0001')

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.data).toEqual(sampleTrackingNumber)
  })

  test('generateTrackingNumbers sends POST request with both Authorization and x-api-key headers when apiKey is provided', async () => {
    let authHeader: string | undefined
    let apiKeyHeader: string | undefined
    let receivedBody: unknown

    const handler = vi.fn(async (event) => {
      authHeader = getHeader(event, 'authorization')
      apiKeyHeader = getHeader(event, 'x-api-key')
      receivedBody = await readBody(event)
      setResponseStatus(event, 201)
      return {
        message: 'Tracking numbers generated successfully.',
        data: [sampleTrackingNumber],
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/tracking-numbers', {
      method: 'POST',
      handler,
    })

    const { generateTrackingNumbers } = useTrackingNumberService()
    const res = await generateTrackingNumbers({ size: 10 }, 'client-secret-key-123')

    expect(handler).toHaveBeenCalledTimes(1)
    expect(authHeader).toBe('Bearer mock-token')
    expect(apiKeyHeader).toBe('client-secret-key-123')
    expect(receivedBody).toEqual({ size: 10 })
    expect(res.data).toEqual([sampleTrackingNumber])
  })

  test('generateTrackingNumbers omits x-api-key header when apiKey is not passed', async () => {
    let apiKeyHeader: string | undefined

    const handler = vi.fn((event) => {
      apiKeyHeader = getHeader(event, 'x-api-key')
      setResponseStatus(event, 201)
      return {
        message: 'Tracking numbers generated successfully.',
        data: [sampleTrackingNumber],
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/tracking-numbers', {
      method: 'POST',
      handler,
    })

    const { generateTrackingNumbers } = useTrackingNumberService()
    await generateTrackingNumbers({ size: 5 })

    expect(handler).toHaveBeenCalledTimes(1)
    expect(apiKeyHeader).toBeUndefined()
  })

  test('propagates API errors when request fails', async () => {
    registerEndpoint(
      'http://localhost:8001/api/v1/tracking-numbers/INVALID-TRK',
      (event) => {
        setResponseStatus(event, 404)
        return { message: 'Tracking number not found.' }
      }
    )

    const { getTrackingNumberByNumber } = useTrackingNumberService()

    await expect(getTrackingNumberByNumber('INVALID-TRK')).rejects.toThrow()
  })
})
