import { describe, test, expect, vi, beforeEach } from 'vitest'
import { registerEndpoint, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { readBody, getHeader, getQuery, setResponseStatus } from 'h3'
import {
  useFleetTransportService,
  type FleetTransport,
  type CreateFleetTransportPayload,
  type StoreTelemetryPayload,
} from '~/composables/useFleetTransportService'

const mockToken = ref<string | null>('mock-token')

mockNuxtImport('useAuthService', () => () => ({
  userToken: mockToken,
}))

const sampleTransport: FleetTransport = {
  id: 1,
  courierId: 3,
  vehicleId: 5,
  networkLegId: 2,
  scheduledFor: 'Linehaul',
  scheduledTime: '2026-12-30T10:00:00.000Z',
  status: 'Scheduled',
  createdAt: '2026-12-30T08:00:00.000Z',
  updatedAt: '2026-12-30T08:00:00.000Z',
}

describe('useFleetTransportService Composable', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockToken.value = 'mock-token'
  })

  test('getFleetTransports sends GET request with Authorization header', async () => {
    let authHeader: string | undefined
    const handler = vi.fn((event) => {
      authHeader = getHeader(event, 'authorization')
      return {
        message: 'Fleet transports retrieved successfully.',
        data: [sampleTransport],
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/fleet-transports', handler)

    const { getFleetTransports } = useFleetTransportService()
    const res = await getFleetTransports()

    expect(handler).toHaveBeenCalledTimes(1)
    expect(authHeader).toBe('Bearer mock-token')
    expect(res.data).toEqual([sampleTransport])
  })

  test('getFleetTransportCreateOptions sends GET request with optional facilityId query', async () => {
    let receivedQuery: Record<string, any> = {}
    const handler = vi.fn((event) => {
      receivedQuery = getQuery(event)
      return {
        message: 'Options retrieved.',
        data: { vehicles: [], couriers: [] },
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/fleet-transports/create', handler)

    const { getFleetTransportCreateOptions } = useFleetTransportService()
    await getFleetTransportCreateOptions(4)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedQuery).toEqual({ facilityId: '4' })
  })

  test('getCourierTasks sends GET request to /fleet-transports/tasks', async () => {
    const handler = vi.fn(() => ({
      message: 'Tasks retrieved.',
      data: [sampleTransport],
    }))

    registerEndpoint('http://localhost:8001/api/v1/fleet-transports/tasks', handler)

    const { getCourierTasks } = useFleetTransportService()
    const res = await getCourierTasks()

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.data).toEqual([sampleTransport])
  })

  test('getFacilitySchedules sends GET request to /fleet-transports/schedules', async () => {
    const handler = vi.fn(() => ({
      message: 'Schedules retrieved.',
      data: [sampleTransport],
    }))

    registerEndpoint('http://localhost:8001/api/v1/fleet-transports/schedules', handler)

    const { getFacilitySchedules } = useFleetTransportService()
    const res = await getFacilitySchedules()

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.data).toEqual([sampleTransport])
  })

  test('createFleetTransport sends POST request with payload and returns 201', async () => {
    let receivedBody: unknown
    const handler = vi.fn(async (event) => {
      receivedBody = await readBody(event)
      setResponseStatus(event, 201)
      return {
        message: 'Fleet transport created successfully.',
        data: sampleTransport,
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/fleet-transports', {
      method: 'POST',
      handler,
    })

    const payload: CreateFleetTransportPayload = {
      courierId: 3,
      vehicleId: 5,
      networkLegId: 2,
      scheduledFor: 'Linehaul',
      scheduledTime: '2026-12-30T10:00:00.000Z',
      containerBarcodeIds: [101, 102],
    }

    const { createFleetTransport } = useFleetTransportService()
    const res = await createFleetTransport(payload)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedBody).toEqual(payload)
    expect(res.data.id).toBe(1)
  })

  test('getFleetTransportById sends GET request to /fleet-transports/:id', async () => {
    const handler = vi.fn(() => ({
      message: 'Fleet transport retrieved.',
      data: sampleTransport,
    }))

    registerEndpoint('http://localhost:8001/api/v1/fleet-transports/1', handler)

    const { getFleetTransportById } = useFleetTransportService()
    const res = await getFleetTransportById(1)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.data).toEqual(sampleTransport)
  })

  test('updateFleetTransport sends PUT request with partial payload', async () => {
    let receivedBody: unknown
    const handler = vi.fn(async (event) => {
      receivedBody = await readBody(event)
      return {
        message: 'Fleet transport updated.',
        data: { ...sampleTransport, courierId: 9 },
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/fleet-transports/1', {
      method: 'PUT',
      handler,
    })

    const { updateFleetTransport } = useFleetTransportService()
    const res = await updateFleetTransport(1, { courierId: 9 })

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedBody).toEqual({ courierId: 9 })
    expect(res.data.courierId).toBe(9)
  })

  test('deleteFleetTransport sends DELETE request to /fleet-transports/:id', async () => {
    const handler = vi.fn(() => ({
      message: 'Fleet transport deleted.',
    }))

    registerEndpoint('http://localhost:8001/api/v1/fleet-transports/1', {
      method: 'DELETE',
      handler,
    })

    const { deleteFleetTransport } = useFleetTransportService()
    const res = await deleteFleetTransport(1)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.message).toBe('Fleet transport deleted.')
  })

  test('departFleetTransport sends PATCH request to /fleet-transports/:id/depart', async () => {
    const handler = vi.fn(() => ({
      message: 'Departed.',
      data: { ...sampleTransport, status: 'Departed' },
    }))

    registerEndpoint('http://localhost:8001/api/v1/fleet-transports/1/depart', {
      method: 'PATCH',
      handler,
    })

    const { departFleetTransport } = useFleetTransportService()
    const res = await departFleetTransport(1)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.data.status).toBe('Departed')
  })

  test('dispatchFleetTransport sends PATCH request to /fleet-transports/:id/dispatch', async () => {
    const handler = vi.fn(() => ({
      message: 'Dispatched.',
      data: { ...sampleTransport, status: 'Dispatched' },
    }))

    registerEndpoint('http://localhost:8001/api/v1/fleet-transports/1/dispatch', {
      method: 'PATCH',
      handler,
    })

    const { dispatchFleetTransport } = useFleetTransportService()
    const res = await dispatchFleetTransport(1)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.data.status).toBe('Dispatched')
  })

  test('arriveFleetTransport sends PATCH request to /fleet-transports/:id/arrive', async () => {
    const handler = vi.fn(() => ({
      message: 'Arrived.',
      data: { ...sampleTransport, status: 'Arrived' },
    }))

    registerEndpoint('http://localhost:8001/api/v1/fleet-transports/1/arrive', {
      method: 'PATCH',
      handler,
    })

    const { arriveFleetTransport } = useFleetTransportService()
    const res = await arriveFleetTransport(1)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.data.status).toBe('Arrived')
  })

  test('returnFleetTransport sends PATCH request to /fleet-transports/:id/return', async () => {
    const handler = vi.fn(() => ({
      message: 'Returned.',
      data: { ...sampleTransport, status: 'Returned' },
    }))

    registerEndpoint('http://localhost:8001/api/v1/fleet-transports/1/return', {
      method: 'PATCH',
      handler,
    })

    const { returnFleetTransport } = useFleetTransportService()
    const res = await returnFleetTransport(1)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.data.status).toBe('Returned')
  })

  test('offloadFleetTransport sends PATCH request to /fleet-transports/:id/offload', async () => {
    const handler = vi.fn(() => ({
      message: 'Offloaded.',
      data: { ...sampleTransport, status: 'Offloaded' },
    }))

    registerEndpoint('http://localhost:8001/api/v1/fleet-transports/1/offload', {
      method: 'PATCH',
      handler,
    })

    const { offloadFleetTransport } = useFleetTransportService()
    const res = await offloadFleetTransport(1)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.data.status).toBe('Offloaded')
  })

  test('storeTelemetry sends POST request to /fleet-transports/:id/telemetry', async () => {
    let receivedBody: unknown
    const handler = vi.fn(async (event) => {
      receivedBody = await readBody(event)
      setResponseStatus(event, 201)
      return {
        message: 'Telemetry recorded.',
        data: { id: 99 },
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/fleet-transports/1/telemetry', {
      method: 'POST',
      handler,
    })

    const telemetry: StoreTelemetryPayload = {
      longitude: 121.0772,
      latitude: 14.8015,
      speed: 45.5,
      heading: 180,
    }

    const { storeTelemetry } = useFleetTransportService()
    const res = await storeTelemetry(1, telemetry)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedBody).toEqual(telemetry)
    expect(res.data.id).toBe(99)
  })

  test('propagates API errors when request fails', async () => {
    registerEndpoint('http://localhost:8001/api/v1/fleet-transports/999', (event) => {
      setResponseStatus(event, 404)
      return { message: 'Fleet transport not found.' }
    })

    const { getFleetTransportById } = useFleetTransportService()

    await expect(getFleetTransportById(999)).rejects.toThrow()
  })
})