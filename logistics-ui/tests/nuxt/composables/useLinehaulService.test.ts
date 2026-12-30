import { describe, test, expect, vi, beforeEach } from 'vitest'
import { registerEndpoint, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { readBody, getHeader, setResponseStatus } from 'h3'
import {
  useLinehaulService,
  type Linehaul,
  type CreateLinehaulPayload,
} from '~/composables/useLinehaulService'

const mockToken = ref<string | null>('mock-token')

mockNuxtImport('useAuthService', () => () => ({
  userToken: mockToken,
}))

const sampleLinehaul: Linehaul = {
  id: 1,
  networkLegId: 4,
  fleetTransportId: 9,
  code: 'LNH-20261230-001',
  status: 'Scheduled',
  createdAt: '2026-12-30T08:00:00.000Z',
  updatedAt: '2026-12-30T08:00:00.000Z',
}

describe('useLinehaulService Composable', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockToken.value = 'mock-token'
  })

  test('getLinehauls sends GET request with Authorization header', async () => {
    let authHeader: string | undefined
    const handler = vi.fn((event) => {
      authHeader = getHeader(event, 'authorization')
      return {
        message: 'Linehauls retrieved successfully.',
        data: [sampleLinehaul],
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/linehauls', handler)

    const { getLinehauls } = useLinehaulService()
    const res = await getLinehauls()

    expect(handler).toHaveBeenCalledTimes(1)
    expect(authHeader).toBe('Bearer mock-token')
    expect(res.data).toEqual([sampleLinehaul])
  })

  test('getLinehaulAllocateOptions sends GET request to /linehauls/allocate', async () => {
    const mockOptions = {
      connectedFacilities: [{ id: 2, name: 'Manila Hub' }],
      availableVehicles: [],
      availableCouriers: [],
      readyContainerBarcodes: [],
    }
    const handler = vi.fn(() => ({
      message: 'Linehauls allocation retrieved successfully.',
      data: mockOptions,
    }))

    registerEndpoint('http://localhost:8001/api/v1/linehauls/allocate', handler)

    const { getLinehaulAllocateOptions } = useLinehaulService()
    const res = await getLinehaulAllocateOptions()

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.data).toEqual(mockOptions)
  })

  test('createLinehaul sends POST request with payload and returns 201', async () => {
    let receivedBody: unknown
    const handler = vi.fn(async (event) => {
      receivedBody = await readBody(event)
      setResponseStatus(event, 201)
      return {
        message: 'Linehaul created successfully.',
        data: sampleLinehaul,
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/linehauls', {
      method: 'POST',
      handler,
    })

    const payload: CreateLinehaulPayload = {
      connectedToFacilityId: 2,
      courierId: 3,
      vehicleId: 5,
      scheduledTime: '2026-12-30T10:00:00.000Z',
      containerBarcodeIds: [101, 102],
    }

    const { createLinehaul } = useLinehaulService()
    const res = await createLinehaul(payload)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedBody).toEqual(payload)
    expect(res.data.code).toBe('LNH-20261230-001')
  })

  test('getLinehaulByCode sends GET request to /linehauls/:code', async () => {
    const handler = vi.fn(() => ({
      message: 'Linehaul retrieved successfully.',
      data: sampleLinehaul,
    }))

    registerEndpoint('http://localhost:8001/api/v1/linehauls/LNH-20261230-001', handler)

    const { getLinehaulByCode } = useLinehaulService()
    const res = await getLinehaulByCode('LNH-20261230-001')

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.data).toEqual(sampleLinehaul)
  })

  test('updateLinehaul sends PUT request with partial payload', async () => {
    let receivedBody: unknown
    const handler = vi.fn(async (event) => {
      receivedBody = await readBody(event)
      return {
        message: 'Linehaul updated successfully.',
        data: { ...sampleLinehaul, status: 'InTransit' },
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/linehauls/LNH-20261230-001', {
      method: 'PUT',
      handler,
    })

    const { updateLinehaul } = useLinehaulService()
    const res = await updateLinehaul('LNH-20261230-001', {
      status: 'InTransit',
      totalWeightGrams: 45000,
    })

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedBody).toEqual({
      status: 'InTransit',
      totalWeightGrams: 45000,
    })
    expect(res.data.status).toBe('InTransit')
  })

  test('deleteLinehaul sends DELETE request to /linehauls/:code', async () => {
    const handler = vi.fn(() => ({
      message: 'Linehaul deleted successfully.',
    }))

    registerEndpoint('http://localhost:8001/api/v1/linehauls/LNH-20261230-001', {
      method: 'DELETE',
      handler,
    })

    const { deleteLinehaul } = useLinehaulService()
    const res = await deleteLinehaul('LNH-20261230-001')

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.message).toBe('Linehaul deleted successfully.')
  })

  test('propagates API errors when request fails', async () => {
    registerEndpoint('http://localhost:8001/api/v1/linehauls/INVALID-CODE', (event) => {
      setResponseStatus(event, 404)
      return { message: 'Linehaul not found.' }
    })

    const { getLinehaulByCode } = useLinehaulService()

    await expect(getLinehaulByCode('INVALID-CODE')).rejects.toThrow()
  })
})
