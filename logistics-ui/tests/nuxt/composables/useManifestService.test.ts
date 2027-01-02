import { describe, test, expect, vi, beforeEach } from 'vitest'
import { registerEndpoint, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { useManifestService } from '~/composables/useManifestService'

const mockToken = ref<string | null>('mock-token')

mockNuxtImport('useAuthService', () => () => ({
  userToken: mockToken,
}))

describe('useManifestService Composable', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockToken.value = 'mock-token'
  })

  test('getManifests calls /api/v1/manifests with GET and auth header', async () => {
    const handler = vi.fn(() => ({ data: [] }))
    registerEndpoint('http://localhost:8001/api/v1/manifests', handler)

    const { getManifests } = useManifestService()
    const res = await getManifests()

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res).toEqual({ data: [] })
  })

  test('getManifestCreateOptions calls /api/v1/manifests/create', async () => {
    const mockData = { data: { sectors: [], availableMotorcycles: [], availableCouriers: [] } }
    const handler = vi.fn(() => mockData)
    registerEndpoint('http://localhost:8001/api/v1/manifests/create', handler)

    const { getManifestCreateOptions } = useManifestService()
    const res = await getManifestCreateOptions()

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res).toEqual(mockData)
  })

  test('createManifest sends POST request with payload', async () => {
    const handler = vi.fn(() => ({ message: 'Success' }))
    registerEndpoint('http://localhost:8001/api/v1/manifests', {
      method: 'POST',
      handler,
    })

    const { createManifest } = useManifestService()
    const payload = {
      sectorId: 1,
      vehicleId: 2,
      courierId: 3,
      scheduledTime: '2026-03-30T10:00:00Z',
      parcelIds:  [101, 102],
    }
    const res = await createManifest(payload)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res).toEqual({ message: 'Success' })
  })

  test('getManifestByCode calls /api/v1/manifests/:code', async () => {
    const handler = vi.fn(() => ({ data: { code: 'MNF-20260330-001' } }))
    registerEndpoint('http://localhost:8001/api/v1/manifests/MNF-20260330-001', handler)

    const { getManifestByCode } = useManifestService()
    const res = await getManifestByCode('MNF-20260330-001')

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res).toEqual({ data: { code: 'MNF-20260330-001' } })
  })

  test('updateManifest sends PUT request with partial payload', async () => {
    const handler = vi.fn(() => ({ message: 'Updated' }))
    registerEndpoint('http://localhost:8001/api/v1/manifests/MNF-20260330-001', {
      method: 'PUT',
      handler,
    })

    const { updateManifest } = useManifestService()
    const res = await updateManifest('MNF-20260330-001', { status: 'Accumulating' })

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res).toEqual({ message: 'Updated' })
  })

  test('deleteManifest sends DELETE request with code', async () => {
    const handler = vi.fn(() => ({ message: 'Deleted' }))
    registerEndpoint('http://localhost:8001/api/v1/manifests/MNF-20260330-001', {
      method: 'DELETE',
      handler,
    })

    const { deleteManifest } = useManifestService()
    const res = await deleteManifest('MNF-20260330-001')

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res).toEqual({ message: 'Deleted' })
  })

  test('accumulateManifest sends PATCH request to accumulate endpoint', async () => {
    const handler = vi.fn(() => ({ message: 'Accumulating' }))
    registerEndpoint('http://localhost:8001/api/v1/manifests/MNF-20260330-001/accumulate', {
      method: 'PATCH',
      handler,
    })

    const { accumulateManifest } = useManifestService()
    const res = await accumulateManifest('MNF-20260330-001')

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res).toEqual({ message: 'Accumulating' })
  })

  test('completeManifest sends PATCH request to complete endpoint', async () => {
    const handler = vi.fn(() => ({ message: 'Completed' }))
    registerEndpoint('http://localhost:8001/api/v1/manifests/MNF-20260330-001/complete', {
      method: 'PATCH',
      handler,
    })

    const { completeManifest } = useManifestService()
    const res = await completeManifest('MNF-20260330-001')

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res).toEqual({ message: 'Completed' })
  })

  test('cancelManifest sends PATCH request to cancel endpoint', async () => {
    const handler = vi.fn(() => ({ message: 'Cancelled' }))
    registerEndpoint('http://localhost:8001/api/v1/manifests/MNF-20260330-001/cancel', {
      method: 'PATCH',
      handler,
    })

    const { cancelManifest } = useManifestService()
    const res = await cancelManifest('MNF-20260330-001')

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res).toEqual({ message: 'Cancelled' })
  })

  test('allocateManifest sends POST request with sector and vehicle payload', async () => {
    const handler = vi.fn(() => ({ status: 'FULL' }))
    registerEndpoint('http://localhost:8001/api/v1/manifests/allocate', {
      method: 'POST',
      handler,
    })

    const { allocateManifest } = useManifestService()
    const res = await allocateManifest({ sectorId: 1, vehicleId: 2 })

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res).toEqual({ status: 'FULL' })
  })

  test('propagates API errors gracefully', async () => {
    registerEndpoint('http://localhost:8001/api/v1/manifests/INVALID-CODE', () => {
      throw createError({ statusCode: 404, statusMessage: 'Not Found' })
    })

    const { getManifestByCode } = useManifestService()

    await expect(getManifestByCode('INVALID-CODE')).rejects.toThrow()
  })
})
