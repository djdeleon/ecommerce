import { describe, test, expect, vi, beforeEach } from 'vitest'
import { registerEndpoint, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { readBody, getHeader, setResponseStatus } from 'h3'
import {
  useDeliveryService,
  type Delivery,
  type CreateDeliveryPayload,
} from '~/composables/useDeliveryService'

const mockToken = ref<string | null>('mock-token')

mockNuxtImport('useAuthService', () => () => ({
  userToken: mockToken,
}))

const sampleDelivery: Delivery = {
  id: 1,
  sectorId: 2,
  fleetTransportId: 5,
  code: 'DLV-20261230-001',
  status: 'Scheduled',
  totalWeightGrams: 12000,
  totalVolumeCbm: 0.06,
  createdAt: '2026-12-30T08:00:00.000Z',
  updatedAt: '2026-12-30T08:00:00.000Z',
}

describe('useDeliveryService Composable', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockToken.value = 'mock-token'
  })

  test('getDeliveries sends GET request with Authorization header', async () => {
    let authHeader: string | undefined
    const handler = vi.fn((event) => {
      authHeader = getHeader(event, 'authorization')
      return {
        message: 'Deliveries retrieved successfully.',
        data: [sampleDelivery],
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/deliveries', handler)

    const { getDeliveries } = useDeliveryService()
    const res = await getDeliveries()

    expect(handler).toHaveBeenCalledTimes(1)
    expect(authHeader).toBe('Bearer mock-token')
    expect(res.data).toEqual([sampleDelivery])
  })

  test('getDeliveryCreateOptions sends GET request to /deliveries/create', async () => {
    const mockOptions = {
      sectors: [{ id: 2, code: 'SEC-01' }],
      availableMotorcycles: [],
      availableCouriers: [],
    }
    const handler = vi.fn(() => ({
      message: 'Delivery options retrieved successfully.',
      data: mockOptions,
    }))

    registerEndpoint('http://localhost:8001/api/v1/deliveries/create', handler)

    const { getDeliveryCreateOptions } = useDeliveryService()
    const res = await getDeliveryCreateOptions()

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.data).toEqual(mockOptions)
  })

  test('createDelivery sends POST request with payload and returns 201', async () => {
    let receivedBody: unknown
    const handler = vi.fn(async (event) => {
      receivedBody = await readBody(event)
      setResponseStatus(event, 201)
      return {
        message: 'Delivery created successfully.',
        data: sampleDelivery,
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/deliveries', {
      method: 'POST',
      handler,
    })

    const payload: CreateDeliveryPayload = {
      sectorId: 2,
      courierId: 3,
      vehicleId: 4,
      scheduledTime: '2026-12-30T10:00:00.000Z',
    }

    const { createDelivery } = useDeliveryService()
    const res = await createDelivery(payload)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedBody).toEqual(payload)
    expect(res.data.code).toBe('DLV-20261230-001')
  })

  test('getDeliveryByCode sends GET request to /deliveries/:code', async () => {
    const handler = vi.fn(() => ({
      message: 'Delivery retrieved successfully.',
      data: sampleDelivery,
    }))

    registerEndpoint('http://localhost:8001/api/v1/deliveries/DLV-20261230-001', handler)

    const { getDeliveryByCode } = useDeliveryService()
    const res = await getDeliveryByCode('DLV-20261230-001')

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.data).toEqual(sampleDelivery)
  })

  test('updateDelivery sends PUT request with partial payload', async () => {
    let receivedBody: unknown
    const handler = vi.fn(async (event) => {
      receivedBody = await readBody(event)
      return {
        message: 'Delivery updated successfully.',
        data: { ...sampleDelivery, status: 'Distributing' },
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/deliveries/DLV-20261230-001', {
      method: 'PUT',
      handler,
    })

    const { updateDelivery } = useDeliveryService()
    const res = await updateDelivery('DLV-20261230-001', { status: 'Distributing' })

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedBody).toEqual({ status: 'Distributing' })
    expect(res.data.status).toBe('Distributing')
  })

  test('deleteDelivery sends DELETE request to /deliveries/:code', async () => {
    const handler = vi.fn(() => ({
      message: 'Delivery deleted successfully.',
    }))

    registerEndpoint('http://localhost:8001/api/v1/deliveries/DLV-20261230-001', {
      method: 'DELETE',
      handler,
    })

    const { deleteDelivery } = useDeliveryService()
    const res = await deleteDelivery('DLV-20261230-001')

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.message).toBe('Delivery deleted successfully.')
  })

  test('distributeDelivery sends PATCH request to /deliveries/:code/distribute', async () => {
    const handler = vi.fn(() => ({
      message: 'Delivery marked as distributing successfully.',
      data: { ...sampleDelivery, status: 'Distributing' },
    }))

    registerEndpoint('http://localhost:8001/api/v1/deliveries/DLV-20261230-001/distribute', {
      method: 'PATCH',
      handler,
    })

    const { distributeDelivery } = useDeliveryService()
    const res = await distributeDelivery('DLV-20261230-001')

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.data.status).toBe('Distributing')
  })

  test('completeDelivery sends PATCH request to /deliveries/:code/complete', async () => {
    const handler = vi.fn(() => ({
      message: 'Delivery completed successfully.',
      data: { ...sampleDelivery, status: 'Completed' },
    }))

    registerEndpoint('http://localhost:8001/api/v1/deliveries/DLV-20261230-001/complete', {
      method: 'PATCH',
      handler,
    })

    const { completeDelivery } = useDeliveryService()
    const res = await completeDelivery('DLV-20261230-001')

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.data.status).toBe('Completed')
  })

  test('cancelDelivery sends PATCH request with optional reason body', async () => {
    let receivedBody: unknown
    const handler = vi.fn(async (event) => {
      receivedBody = await readBody(event)
      return {
        message: 'Delivery cancelled successfully.',
        data: { ...sampleDelivery, status: 'Cancelled' },
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/deliveries/DLV-20261230-001/cancel', {
      method: 'PATCH',
      handler,
    })

    const { cancelDelivery } = useDeliveryService()
    const res = await cancelDelivery('DLV-20261230-001', { reason: 'Vehicle breakdown' })

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedBody).toEqual({ reason: 'Vehicle breakdown' })
    expect(res.data.status).toBe('Cancelled')
  })

  test('allocateDelivery sends POST request to /deliveries/allocate and returns 201', async () => {
    let receivedBody: unknown
    const handler = vi.fn(async (event) => {
      receivedBody = await readBody(event)
      setResponseStatus(event, 201)
      return {
        message: 'Delivery allocated successfully.',
        data: { status: 'FULL', parcels: [{ id: 501 }] },
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/deliveries/allocate', {
      method: 'POST',
      handler,
    })

    const { allocateDelivery } = useDeliveryService()
    const res = await allocateDelivery({ sectorId: 2, vehicleId: 4 })

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedBody).toEqual({ sectorId: 2, vehicleId: 4 })
    expect(res.data.status).toBe('FULL')
  })

  test('propagates API errors when request fails', async () => {
    registerEndpoint('http://localhost:8001/api/v1/deliveries/INVALID-CODE', (event) => {
      setResponseStatus(event, 404)
      return { message: 'Delivery not found.' }
    })

    const { getDeliveryByCode } = useDeliveryService()

    await expect(getDeliveryByCode('INVALID-CODE')).rejects.toThrow()
  })
})
