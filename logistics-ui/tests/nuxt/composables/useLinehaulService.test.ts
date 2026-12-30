import { describe, test, expect, vi, beforeEach } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { useLinehaulService } from '~/composables/useLinehaulService'

const { mockFetch } = vi.hoisted(() => ({
  mockFetch: vi.fn(),
}))

const mockToken = ref<string | null>('mock-token')

mockNuxtImport('$fetch', () => mockFetch)
mockNuxtImport('useAuthService', () => () => ({
  userToken: mockToken,
}))

describe('useLinehaulService Composable', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockToken.value = 'mock-token'
  })

  test('getLinehauls sends GET request with auth header', async () => {
    mockFetch.mockResolvedValue({ data: [] })
    const { getLinehauls } = useLinehaulService()
    await getLinehauls()

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/linehauls'),
      expect.objectContaining({
        method: 'GET',
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('getLinehaulAllocateOptions sends GET request to allocate endpoint', async () => {
    mockFetch.mockResolvedValue({ data: { connectedFacilities: [], availableVehicles: [], availableCouriers: [] } })
    const { getLinehaulAllocateOptions } = useLinehaulService()
    await getLinehaulAllocateOptions()

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/linehauls/allocate'),
      expect.objectContaining({
        method: 'GET',
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('createLinehaul sends POST request with payload', async () => {
    mockFetch.mockResolvedValue({ message: 'Success' })
    const { createLinehaul } = useLinehaulService()
    const payload = {
      connectedToFacilityId: 2,
      courierId: 3,
      vehicleId: 1,
      scheduledTime: '2026-03-30T10:00:00Z',
      containerBarcodeIds: [101, 102]
    }
    await createLinehaul(payload)

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/linehauls'),
      expect.objectContaining({
        method: 'POST',
        body: payload,
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('getLinehaulByCode sends GET request with specific linehaul code', async () => {
    mockFetch.mockResolvedValue({ data: { code: 'LNH-20260330-001' } })
    const { getLinehaulByCode } = useLinehaulService()
    await getLinehaulByCode('LNH-20260330-001')

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/linehauls/LNH-20260330-001'),
      expect.objectContaining({
        method: 'GET',
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('updateLinehaul sends PUT request with partial payload', async () => {
    mockFetch.mockResolvedValue({ message: 'Updated' })
    const { updateLinehaul } = useLinehaulService()
    const payload = { status: 'InTransit' as const }
    await updateLinehaul('LNH-20260330-001', payload)

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/linehauls/LNH-20260330-001'),
      expect.objectContaining({
        method: 'PUT',
        body: payload,
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('deleteLinehaul sends DELETE request with code', async () => {
    mockFetch.mockResolvedValue({ message: 'Deleted' })
    const { deleteLinehaul } = useLinehaulService()
    await deleteLinehaul('LNH-20260330-001')

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/linehauls/LNH-20260330-001'),
      expect.objectContaining({
        method: 'DELETE',
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('omits Authorization header if userToken is missing', async () => {
    mockToken.value = null
    mockFetch.mockResolvedValue({ data: [] })
    
    const { getLinehauls } = useLinehaulService()
    await getLinehauls()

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

    const { getLinehaulByCode } = useLinehaulService()
    
    await expect(getLinehaulByCode('INVALID-CODE')).rejects.toEqual(errorResponse)
  })
})