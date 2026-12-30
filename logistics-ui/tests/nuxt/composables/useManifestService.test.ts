import { describe, test, expect, vi, beforeEach } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { useManifestService } from '~/composables/useManifestService'

const { mockFetch } = vi.hoisted(() => ({
  mockFetch: vi.fn(),
}))

const mockToken = ref<string | null>('mock-token')

mockNuxtImport('$fetch', () => mockFetch)
mockNuxtImport('useAuthService', () => () => ({
  userToken: mockToken,
}))

describe('useManifestService Composable', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockToken.value = 'mock-token'
  })

  test('getManifests sends GET request with auth header', async () => {
    mockFetch.mockResolvedValue({ data: [] })
    const { getManifests } = useManifestService()
    await getManifests()

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/manifests'),
      expect.objectContaining({
        method: 'GET',
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('getManifestCreateOptions sends GET request to create options endpoint', async () => {
    mockFetch.mockResolvedValue({ data: { sectors: [], availableMotorcycles: [], availableCouriers: [] } })
    const { getManifestCreateOptions } = useManifestService()
    await getManifestCreateOptions()

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/manifests/create'),
      expect.objectContaining({
        method: 'GET',
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('createManifest sends POST request with payload', async () => {
    mockFetch.mockResolvedValue({ message: 'Success' })
    const { createManifest } = useManifestService()
    const payload = {
      sectorId: 1,
      vehicleId: 2,
      courierId: 3,
      scheduledTime: '2026-03-30T10:00:00Z',
      parcelIds: [101, 102]
    }
    await createManifest(payload)

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/manifests'),
      expect.objectContaining({
        method: 'POST',
        body: payload,
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('getManifestByCode sends GET request with specific manifest code', async () => {
    mockFetch.mockResolvedValue({ data: { code: 'MNF-20260330-001' } })
    const { getManifestByCode } = useManifestService()
    await getManifestByCode('MNF-20260330-001')

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/manifests/MNF-20260330-001'),
      expect.objectContaining({
        method: 'GET',
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('updateManifest sends PUT request with partial payload', async () => {
    mockFetch.mockResolvedValue({ message: 'Updated' })
    const { updateManifest } = useManifestService()
    const payload = { status: 'Accumulating' }
    await updateManifest('MNF-20260330-001', payload)

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/manifests/MNF-20260330-001'),
      expect.objectContaining({
        method: 'PUT',
        body: payload,
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('deleteManifest sends DELETE request with code', async () => {
    mockFetch.mockResolvedValue({ message: 'Deleted' })
    const { deleteManifest } = useManifestService()
    await deleteManifest('MNF-20260330-001')

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/manifests/MNF-20260330-001'),
      expect.objectContaining({
        method: 'DELETE',
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('accumulateManifest sends PATCH request to accumulate endpoint', async () => {
    mockFetch.mockResolvedValue({ message: 'Accumulating' })
    const { accumulateManifest } = useManifestService()
    await accumulateManifest('MNF-20260330-001')

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/manifests/MNF-20260330-001/accumulate'),
      expect.objectContaining({
        method: 'PATCH',
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('completeManifest sends PATCH request to complete endpoint', async () => {
    mockFetch.mockResolvedValue({ message: 'Completed' })
    const { completeManifest } = useManifestService()
    await completeManifest('MNF-20260330-001')

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/manifests/MNF-20260330-001/complete'),
      expect.objectContaining({
        method: 'PATCH',
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('cancelManifest sends PATCH request to cancel endpoint', async () => {
    mockFetch.mockResolvedValue({ message: 'Cancelled' })
    const { cancelManifest } = useManifestService()
    await cancelManifest('MNF-20260330-001')

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/manifests/MNF-20260330-001/cancel'),
      expect.objectContaining({
        method: 'PATCH',
        headers: { Authorization: 'Bearer mock-token' }
      })
    )
  })

  test('allocateManifest sends POST request with sector and vehicle payload', async () => {
    mockFetch.mockResolvedValue({ status: 'FULL' })
    const { allocateManifest } = useManifestService()
    const payload = { sectorId: 1, vehicleId: 2 }
    await allocateManifest(payload)

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/manifests/allocate'),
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
    
    const { getManifests } = useManifestService()
    await getManifests()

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

    const { getManifestByCode } = useManifestService()
    
    await expect(getManifestByCode('INVALID-CODE')).rejects.toEqual(errorResponse)
  })
})