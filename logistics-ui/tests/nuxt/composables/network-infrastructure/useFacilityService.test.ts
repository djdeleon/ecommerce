import { describe, test, expect, vi, beforeEach } from 'vitest'
import { registerEndpoint, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { readBody, getHeader, setResponseStatus } from 'h3'
import {
  useFacilityService,
  type Facility,
  type CreateFacilityPayload,
} from '~/composables/useFacilityService'

const mockToken = ref<string | null>('mock-token')

mockNuxtImport('useAuthService', () => () => ({
  userToken: mockToken,
}))

const sampleFacility: Facility = {
  id: 1,
  code: 'FAC-SJDM-01',
  name: 'SJDM Main Distribution Hub',
  type: 'HUB',
  address: 'Tungkong Mangga, San Jose del Monte, Bulacan',
  longitude: 121.0772,
  latitude: 14.8015,
  parentId: null,
  createdAt: '2026-12-30T08:00:00.000Z',
  updatedAt: '2026-12-30T08:00:00.000Z',
}

describe('useFacilityService Composable', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockToken.value = 'mock-token'
  })

  test('getFacilities sends GET request with Authorization header', async () => {
    let authHeader: string | undefined
    const handler = vi.fn((event) => {
      authHeader = getHeader(event, 'authorization')
      return {
        message: 'Facilities retrieved successfully.',
        data: [sampleFacility],
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/facilities', handler)

    const { getFacilities } = useFacilityService()
    const res = await getFacilities()

    expect(handler).toHaveBeenCalledTimes(1)
    expect(authHeader).toBe('Bearer mock-token')
    expect(res.data).toEqual([sampleFacility])
  })

  test('getFacilityById sends GET request to /facilities/:id', async () => {
    const handler = vi.fn(() => ({
      message: 'Facility retrieved successfully.',
      data: sampleFacility,
    }))

    registerEndpoint('http://localhost:8001/api/v1/facilities/1', handler)

    const { getFacilityById } = useFacilityService()
    const res = await getFacilityById(1)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.data).toEqual(sampleFacility)
  })

  test('createFacility sends POST request with payload and returns 201', async () => {
    let receivedBody: unknown
    const handler = vi.fn(async (event) => {
      receivedBody = await readBody(event)
      setResponseStatus(event, 201)
      return {
        message: 'Facility created successfully.',
        data: sampleFacility,
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/facilities', {
      method: 'POST',
      handler,
    })

    const payload: CreateFacilityPayload = {
      name: 'SJDM Main Distribution Hub',
      type: 'HUB',
      address: 'Tungkong Mangga, San Jose del Monte, Bulacan',
      longitude: 121.0772,
      latitude: 14.8015,
      parentId: null,
    }

    const { createFacility } = useFacilityService()
    const res = await createFacility(payload)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedBody).toEqual(payload)
    expect(res.data.code).toBe('FAC-SJDM-01')
  })

  test('updateFacility sends PUT request with partial payload', async () => {
    let receivedBody: unknown
    const handler = vi.fn(async (event) => {
      receivedBody = await readBody(event)
      return {
        message: 'Facility updated successfully.',
        data: { ...sampleFacility, name: 'SJDM North Hub' },
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/facilities/1', {
      method: 'PUT',
      handler,
    })

    const { updateFacility } = useFacilityService()
    const res = await updateFacility(1, { name: 'SJDM North Hub' })

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedBody).toEqual({ name: 'SJDM North Hub' })
    expect(res.data.name).toBe('SJDM North Hub')
  })

  test('deleteFacility sends DELETE request to /facilities/:id', async () => {
    const handler = vi.fn(() => ({
      message: 'Facility deleted successfully.',
    }))

    registerEndpoint('http://localhost:8001/api/v1/facilities/1', {
      method: 'DELETE',
      handler,
    })

    const { deleteFacility } = useFacilityService()
    const res = await deleteFacility(1)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.message).toBe('Facility deleted successfully.')
  })

  test('assignCourier sends PATCH request to /facilities/:facilityId/assign-courier', async () => {
    let receivedBody: unknown
    const handler = vi.fn(async (event) => {
      receivedBody = await readBody(event)
      return {
        message: 'Courier assigned successfully.',
        data: { facilityId: 1, userId: 7 },
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/facilities/1/assign-courier', {
      method: 'PATCH',
      handler,
    })

    const { assignCourier } = useFacilityService()
    const res = await assignCourier(1, 7)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedBody).toEqual({ userId: 7 })
    expect(res.data).toEqual({ facilityId: 1, userId: 7 })
  })

  test('getFacilityCouriers sends GET request to /facilities/couriers', async () => {
    const mockCouriers = [{ id: 7, firstName: 'Pedro', lastName: 'Penduko' }]
    const handler = vi.fn(() => ({
      message: 'Facility couriers retrieved successfully.',
      data: mockCouriers,
    }))

    registerEndpoint('http://localhost:8001/api/v1/facilities/couriers', handler)

    const { getFacilityCouriers } = useFacilityService()
    const res = await getFacilityCouriers()

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.data).toEqual(mockCouriers)
  })

  test('propagates API errors when request fails', async () => {
    registerEndpoint('http://localhost:8001/api/v1/facilities/999', (event) => {
      setResponseStatus(event, 404)
      return { message: 'Facility not found.' }
    })

    const { getFacilityById } = useFacilityService()

    await expect(getFacilityById(999)).rejects.toThrow()
  })
})
