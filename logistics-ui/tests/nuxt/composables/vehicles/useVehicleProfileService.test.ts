import { describe, test, expect, vi, beforeEach } from 'vitest'
import { registerEndpoint, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { readBody, getHeader, getQuery, setResponseStatus } from 'h3'
import {
  useVehicleProfilesService,
  type VehicleProfile,
  type VehicleProfilePayload,
} from '~/composables/useVehicleProfileService'

const mockToken = ref<string | null>('mock-token')

mockNuxtImport('useAuthService', () => () => ({
  userToken: mockToken,
}))

const sampleVehicleProfile: VehicleProfile = {
  id: 1,
  brand: 'Honda',
  modelName: 'TMX 125 Alpha',
  variant: 'Standard',
  maxWeightCapacityG: 150000,
  maxUsableVolumeCbm: 0.45,
  allocationVolumeTarget: 0.38,
  lengthMm: 1900,
  widthMm: 750,
  heightMm: 1050,
  type: 'Motorcycle',
  createdAt: '2026-12-30T08:00:00.000Z',
  updatedAt: '2026-12-30T08:00:00.000Z',
}

describe('useVehicleProfilesService Composable', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockToken.value = 'mock-token'
  })

  test('getVehicleProfiles sends GET request with Authorization header and optional query params', async () => {
    let authHeader: string | undefined
    let receivedQuery: Record<string, any> = {}

    const handler = vi.fn((event) => {
      authHeader = getHeader(event, 'authorization')
      receivedQuery = getQuery(event)
      return {
        message: 'Vehicle profiles retrieved successfully.',
        data: [sampleVehicleProfile],
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/vehicle-profiles', handler)

    const { getVehicleProfiles } = useVehicleProfilesService()
    const res = await getVehicleProfiles({
      search: 'Honda',
      q: 'TMX',
      status: 'Active',
    })

    expect(handler).toHaveBeenCalledTimes(1)
    expect(authHeader).toBe('Bearer mock-token')
    expect(receivedQuery).toEqual({
      search: 'Honda',
      q: 'TMX',
      status: 'Active',
    })
    expect(res.data).toEqual([sampleVehicleProfile])
  })

  test('getVehicleProfileById sends GET request to /vehicle-profiles/:id', async () => {
    const handler = vi.fn(() => ({
      message: 'Vehicle profile retrieved successfully.',
      data: sampleVehicleProfile,
    }))

    registerEndpoint('http://localhost:8001/api/v1/vehicle-profiles/1', handler)

    const { getVehicleProfileById } = useVehicleProfilesService()
    const res = await getVehicleProfileById(1)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.data).toEqual(sampleVehicleProfile)
  })

  test('createVehicleProfile sends POST request with payload and returns 201', async () => {
    let receivedBody: unknown
    const handler = vi.fn(async (event) => {
      receivedBody = await readBody(event)
      setResponseStatus(event, 201)
      return {
        message: 'Vehicle profile created successfully.',
        data: sampleVehicleProfile,
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/vehicle-profiles', {
      method: 'POST',
      handler,
    })

    const payload: VehicleProfilePayload = {
      brand: 'Honda',
      modelName: 'TMX 125 Alpha',
      variant: 'Standard',
      maxWeightCapacityG: 150000,
      maxUsableVolumeCbm: 0.45,
      allocationVolumeTarget: 0.38,
      lengthMm: 1900,
      widthMm: 750,
      heightMm: 1050,
      type: 'Motorcycle',
    }

    const { createVehicleProfile } = useVehicleProfilesService()
    const res = await createVehicleProfile(payload)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedBody).toEqual(payload)
    expect(res.data.modelName).toBe('TMX 125 Alpha')
  })

  test('updateVehicleProfile sends PUT request with partial payload', async () => {
    let receivedBody: unknown
    const handler = vi.fn(async (event) => {
      receivedBody = await readBody(event)
      return {
        message: 'Vehicle profile updated successfully.',
        data: { ...sampleVehicleProfile, maxWeightCapacityG: 165000 },
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/vehicle-profiles/1', {
      method: 'PUT',
      handler,
    })

    const { updateVehicleProfile } = useVehicleProfilesService()
    const res = await updateVehicleProfile(1, { maxWeightCapacityG: 165000 })

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedBody).toEqual({ maxWeightCapacityG: 165000 })
    expect(res.data.maxWeightCapacityG).toBe(165000)
  })

  test('deleteVehicleProfile sends DELETE request to /vehicle-profiles/:id', async () => {
    const handler = vi.fn(() => ({
      message: 'Vehicle profile deleted successfully.',
    }))

    registerEndpoint('http://localhost:8001/api/v1/vehicle-profiles/1', {
      method: 'DELETE',
      handler,
    })

    const { deleteVehicleProfile } = useVehicleProfilesService()
    const res = await deleteVehicleProfile(1)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.message).toBe('Vehicle profile deleted successfully.')
  })

  test('propagates API errors when request fails', async () => {
    registerEndpoint('http://localhost:8001/api/v1/vehicle-profiles/999', (event) => {
      setResponseStatus(event, 404)
      return { message: 'Vehicle profile not found.' }
    })

    const { getVehicleProfileById } = useVehicleProfilesService()

    await expect(getVehicleProfileById(999)).rejects.toThrow()
  })
})
