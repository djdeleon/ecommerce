import { describe, test, expect, vi, beforeEach } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { useFleetTransportService } from '~/composables/useFleetTransportService'

const { mockFetch } = vi.hoisted(() => ({
  mockFetch: vi.fn(),
}))

const mockToken = ref<string | null>('mock-token')

mockNuxtImport('$fetch', () => mockFetch)
mockNuxtImport('useAuthService', () => () => ({
  userToken: mockToken,
}))

describe('useFleetTransportService Composable', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockToken.value = 'mock-token'
  })

  test('getFleetTransports sends GET request with auth header', async () => {
    mockFetch.mockResolvedValue({ data: [] })
    const { getFleetTransports } = useFleetTransportService()
    await getFleetTransports()

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/fleet-transports'),
      expect.objectContaining({
        method: 'GET',
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('getFleetTransportCreateOptions sends GET request with optional facilityId param', async () => {
    mockFetch.mockResolvedValue({ data: { vehicles: [], couriers: [] } })
    const { getFleetTransportCreateOptions } = useFleetTransportService()
    await getFleetTransportCreateOptions(1)

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/fleet-transports/create'),
      expect.objectContaining({
        method: 'GET',
        params: { facilityId: 1 },
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('getCourierTasks sends GET request to tasks endpoint', async () => {
    mockFetch.mockResolvedValue({ data: [] })
    const { getCourierTasks } = useFleetTransportService()
    await getCourierTasks()

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/fleet-transports/tasks'),
      expect.objectContaining({
        method: 'GET',
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('getFacilitySchedules sends GET request to schedules endpoint', async () => {
    mockFetch.mockResolvedValue({ data: [] })
    const { getFacilitySchedules } = useFleetTransportService()
    await getFacilitySchedules()

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/fleet-transports/schedules'),
      expect.objectContaining({
        method: 'GET',
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('createFleetTransport sends POST request with payload', async () => {
    mockFetch.mockResolvedValue({ message: 'Success' })
    const { createFleetTransport } = useFleetTransportService()
    const payload = {
      vehicleId: 1,
      scheduledTime: '2026-03-30T10:00:00Z',
      scheduledFor: 'Manifest' as const
    }
    await createFleetTransport(payload)

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/fleet-transports'),
      expect.objectContaining({
        method: 'POST',
        body: payload,
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('getFleetTransportById sends GET request with specific ID', async () => {
    mockFetch.mockResolvedValue({ data: { id: 42, scheduledFor: 'Manifest' } })
    const { getFleetTransportById } = useFleetTransportService()
    await getFleetTransportById(42)

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/fleet-transports/42'),
      expect.objectContaining({
        method: 'GET',
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('updateFleetTransport sends PUT request with payload', async () => {
    mockFetch.mockResolvedValue({ message: 'Updated' })
    const { updateFleetTransport } = useFleetTransportService()
    const payload = { vehicleId: 2 }
    await updateFleetTransport(42, payload)

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/fleet-transports/42'),
      expect.objectContaining({
        method: 'PUT',
        body: payload,
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('deleteFleetTransport sends DELETE request', async () => {
    mockFetch.mockResolvedValue({ message: 'Deleted' })
    const { deleteFleetTransport } = useFleetTransportService()
    await deleteFleetTransport(10)

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/fleet-transports/10'),
      expect.objectContaining({
        method: 'DELETE',
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('departFleetTransport sends PATCH request to depart endpoint', async () => {
    mockFetch.mockResolvedValue({ message: 'Departed' })
    const { departFleetTransport } = useFleetTransportService()
    await departFleetTransport(5)

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/fleet-transports/5/depart'),
      expect.objectContaining({
        method: 'PATCH',
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('dispatchFleetTransport sends PATCH request to dispatch endpoint', async () => {
    mockFetch.mockResolvedValue({ message: 'Dispatched' })
    const { dispatchFleetTransport } = useFleetTransportService()
    await dispatchFleetTransport(5)

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/fleet-transports/5/dispatch'),
      expect.objectContaining({
        method: 'PATCH',
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('arriveFleetTransport sends PATCH request to arrive endpoint', async () => {
    mockFetch.mockResolvedValue({ message: 'Arrived' })
    const { arriveFleetTransport } = useFleetTransportService()
    await arriveFleetTransport(5)

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/fleet-transports/5/arrive'),
      expect.objectContaining({
        method: 'PATCH',
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('returnFleetTransport sends PATCH request to return endpoint', async () => {
    mockFetch.mockResolvedValue({ message: 'Returned' })
    const { returnFleetTransport } = useFleetTransportService()
    await returnFleetTransport(5)

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/fleet-transports/5/return'),
      expect.objectContaining({
        method: 'PATCH',
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('offloadFleetTransport sends PATCH request to offload endpoint', async () => {
    mockFetch.mockResolvedValue({ message: 'Offloaded' })
    const { offloadFleetTransport } = useFleetTransportService()
    await offloadFleetTransport(5)

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/fleet-transports/5/offload'),
      expect.objectContaining({
        method: 'PATCH',
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('storeTelemetry sends POST request with telemetry payload', async () => {
    mockFetch.mockResolvedValue({ message: 'Telemetry stored' })
    const { storeTelemetry } = useFleetTransportService()
    const payload = { longitude: 121.04, latitude: 14.5, speed: 45, heading: 180 }
    await storeTelemetry(5, payload)

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/fleet-transports/5/telemetry'),
      expect.objectContaining({
        method: 'POST',
        body: payload,
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('omits Authorization header if userToken is missing', async () => {
    mockToken.value = null
    mockFetch.mockResolvedValue({ data: [] })
    
    const { getFleetTransports } = useFleetTransportService()
    await getFleetTransports()

    expect(mockFetch).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        headers: {}
      })
    )
  })

  test('handles API errors gracefully', async () => {
    const errorResponse = { data: { error: 'Not Found' } }
    mockFetch.mockRejectedValue(errorResponse)

    const { getFleetTransportById } = useFleetTransportService()
    
    await expect(getFleetTransportById(999)).rejects.toEqual(errorResponse)
  })
})