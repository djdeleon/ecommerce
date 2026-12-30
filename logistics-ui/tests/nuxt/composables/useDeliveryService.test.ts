import { describe, test, expect, vi, beforeEach } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { useDeliveryService } from '~/composables/useDeliveryService'

const { mockFetch } = vi.hoisted(() => ({
  mockFetch: vi.fn(),
}))

const mockToken = ref<string | null>('mock-token')

mockNuxtImport('$fetch', () => mockFetch)
mockNuxtImport('useAuthService', () => () => ({
  userToken: mockToken,
}))

describe('useDeliveryService Composable', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockToken.value = 'mock-token'
  })

  test('getDeliveries sends GET request with auth header', async () => {
    mockFetch.mockResolvedValue({ data: [] })
    const { getDeliveries } = useDeliveryService()
    await getDeliveries()

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/deliveries'),
      expect.objectContaining({
        method: 'GET',
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('getDeliveryCreateOptions sends GET request to create options endpoint', async () => {
    mockFetch.mockResolvedValue({ data: { sectors: [], availableMotorcycles: [], availableCouriers: [] } })
    const { getDeliveryCreateOptions } = useDeliveryService()
    await getDeliveryCreateOptions()

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/deliveries/create'),
      expect.objectContaining({
        method: 'GET',
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('createDelivery sends POST request with payload', async () => {
    mockFetch.mockResolvedValue({ message: 'Success' })
    const { createDelivery } = useDeliveryService()
    const payload = {
      sectorId: 1,
      vehicleId: 2,
      courierId: 3,
      scheduledTime: '2026-03-30T10:00:00Z'
    }
    await createDelivery(payload)

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/deliveries'),
      expect.objectContaining({
        method: 'POST',
        body: payload,
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('getDeliveryByCode sends GET request with specific delivery code', async () => {
    mockFetch.mockResolvedValue({ data: { code: 'DLV-20260330-001' } })
    const { getDeliveryByCode } = useDeliveryService()
    await getDeliveryByCode('DLV-20260330-001')

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/deliveries/DLV-20260330-001'),
      expect.objectContaining({
        method: 'GET',
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('updateDelivery sends PUT request with partial payload', async () => {
    mockFetch.mockResolvedValue({ message: 'Updated' })
    const { updateDelivery } = useDeliveryService()
    const payload = { status: 'Distributing' as const }
    await updateDelivery('DLV-20260330-001', payload)

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/deliveries/DLV-20260330-001'),
      expect.objectContaining({
        method: 'PUT',
        body: payload,
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('deleteDelivery sends DELETE request with code', async () => {
    mockFetch.mockResolvedValue({ message: 'Deleted' })
    const { deleteDelivery } = useDeliveryService()
    await deleteDelivery('DLV-20260330-001')

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/deliveries/DLV-20260330-001'),
      expect.objectContaining({
        method: 'DELETE',
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('distributeDelivery sends PATCH request to distribute endpoint', async () => {
    mockFetch.mockResolvedValue({ message: 'Distributing' })
    const { distributeDelivery } = useDeliveryService()
    await distributeDelivery('DLV-20260330-001')

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/deliveries/DLV-20260330-001/distribute'),
      expect.objectContaining({
        method: 'PATCH',
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('completeDelivery sends PATCH request to complete endpoint', async () => {
    mockFetch.mockResolvedValue({ message: 'Completed' })
    const { completeDelivery } = useDeliveryService()
    await completeDelivery('DLV-20260330-001')

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/deliveries/DLV-20260330-001/complete'),
      expect.objectContaining({
        method: 'PATCH',
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('cancelDelivery sends PATCH request to cancel endpoint with optional reason', async () => {
    mockFetch.mockResolvedValue({ message: 'Cancelled' })
    const { cancelDelivery } = useDeliveryService()
    const payload = { reason: 'Customer unavailable' }
    await cancelDelivery('DLV-20260330-001', payload)

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/deliveries/DLV-20260330-001/cancel'),
      expect.objectContaining({
        method: 'PATCH',
        body: payload,
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('allocateDelivery sends POST request with sector and vehicle payload', async () => {
    mockFetch.mockResolvedValue({ status: 'FULL' })
    const { allocateDelivery } = useDeliveryService()
    const payload = { sectorId: 1, vehicleId: 2 }
    await allocateDelivery(payload)

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/deliveries/allocate'),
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
    
    const { getDeliveries } = useDeliveryService()
    await getDeliveries()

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

    const { getDeliveryByCode } = useDeliveryService()
    
    await expect(getDeliveryByCode('INVALID-CODE')).rejects.toEqual(errorResponse)
  })
})