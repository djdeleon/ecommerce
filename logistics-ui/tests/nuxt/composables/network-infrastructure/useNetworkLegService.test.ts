import { describe, test, expect, vi, beforeEach } from 'vitest'
import { registerEndpoint, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { readBody, getHeader, setResponseStatus } from 'h3'
import {
  useNetworkLegService,
  type NetworkLeg,
  type CreateNetworkLegPayload,
} from '~/composables/useNetworkLegService'

const mockToken = ref<string | null>('mock-token')

mockNuxtImport('useAuthService', () => () => ({
  userToken: mockToken,
}))

const sampleNetworkLeg: NetworkLeg = {
  id: 1,
  sourceFacilityId: 1,
  destinationFacilityId: 2,
  laneCode: 'LANE-SJDM-MNL-01',
  route: {
    type: 'LineString',
    coordinates: [
      [121.0772, 14.8015],
      [120.9842, 14.5995],
    ],
  },
  distanceMtr: 28500,
  vehicleProfile: 'BOX_TRUCK_6W',
  baseTransitDuration: 3600,
  mode: 'ROAD',
  cutOffTime: '18:00',
  createdAt: '2026-12-30T08:00:00.000Z',
  updatedAt: '2026-12-30T08:00:00.000Z',
}

describe('useNetworkLegService Composable', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockToken.value = 'mock-token'
  })

  test('getNetworkLegs sends GET request with Authorization header', async () => {
    let authHeader: string | undefined
    const handler = vi.fn((event) => {
      authHeader = getHeader(event, 'authorization')
      return {
        message: 'Network legs retrieved successfully.',
        data: [sampleNetworkLeg],
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/network-legs', handler)

    const { getNetworkLegs } = useNetworkLegService()
    const res = await getNetworkLegs()

    expect(handler).toHaveBeenCalledTimes(1)
    expect(authHeader).toBe('Bearer mock-token')
    expect(res.data).toEqual([sampleNetworkLeg])
  })

  test('getNetworkLegById sends GET request to /network-legs/:id', async () => {
    const handler = vi.fn(() => ({
      message: 'Network leg retrieved successfully.',
      data: sampleNetworkLeg,
    }))

    registerEndpoint('http://localhost:8001/api/v1/network-legs/1', handler)

    const { getNetworkLegById } = useNetworkLegService()
    const res = await getNetworkLegById(1)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.data).toEqual(sampleNetworkLeg)
  })

  test('createNetworkLeg sends POST request with GeoJSON LineString payload and returns 201', async () => {
    let receivedBody: unknown
    const handler = vi.fn(async (event) => {
      receivedBody = await readBody(event)
      setResponseStatus(event, 201)
      return {
        message: 'Network leg created successfully.',
        data: sampleNetworkLeg,
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/network-legs', {
      method: 'POST',
      handler,
    })

    const payload: CreateNetworkLegPayload = {
      sourceFacilityId: 1,
      destinationFacilityId: 2,
      laneCode: 'LANE-SJDM-MNL-01',
      route: {
        type: 'LineString',
        coordinates: [
          [121.0772, 14.8015],
          [120.9842, 14.5995],
        ],
      },
      distanceMtr: 28500,
      vehicleProfile: 'BOX_TRUCK_6W',
      baseTransitDuration: 3600,
      mode: 'ROAD',
      cutOffTime: '18:00',
    }

    const { createNetworkLeg } = useNetworkLegService()
    const res = await createNetworkLeg(payload)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedBody).toEqual(payload)
    expect(res.data.laneCode).toBe('LANE-SJDM-MNL-01')
  })

  test('updateNetworkLeg sends PUT request with partial payload', async () => {
    let receivedBody: unknown
    const handler = vi.fn(async (event) => {
      receivedBody = await readBody(event)
      return {
        message: 'Network leg updated successfully.',
        data: { ...sampleNetworkLeg, cutOffTime: '20:00', distanceMtr: 29000 },
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/network-legs/1', {
      method: 'PUT',
      handler,
    })

    const { updateNetworkLeg } = useNetworkLegService()
    const res = await updateNetworkLeg(1, {
      cutOffTime: '20:00',
      distanceMtr: 29000,
    })

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedBody).toEqual({
      cutOffTime: '20:00',
      distanceMtr: 29000,
    })
    expect(res.data.cutOffTime).toBe('20:00')
  })

  test('deleteNetworkLeg sends DELETE request to /network-legs/:id', async () => {
    const handler = vi.fn(() => ({
      message: 'Network leg deleted successfully.',
    }))

    registerEndpoint('http://localhost:8001/api/v1/network-legs/1', {
      method: 'DELETE',
      handler,
    })

    const { deleteNetworkLeg } = useNetworkLegService()
    const res = await deleteNetworkLeg(1)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.message).toBe('Network leg deleted successfully.')
  })

  test('propagates API errors when request fails', async () => {
    registerEndpoint('http://localhost:8001/api/v1/network-legs/999', (event) => {
      setResponseStatus(event, 404)
      return { message: 'Network leg not found.' }
    })

    const { getNetworkLegById } = useNetworkLegService()

    await expect(getNetworkLegById(999)).rejects.toThrow()
  })
})
