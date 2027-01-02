import { describe, test, expect, vi, beforeEach } from 'vitest'
import { registerEndpoint, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { readBody, getHeader, getQuery, setResponseStatus } from 'h3'
import {
  useSectorsService,
  type Sector,
  type CreateSectorPayload,
} from '~/composables/useSectorService'

const mockToken = ref<string | null>('mock-token')

mockNuxtImport('useAuthService', () => () => ({
  userToken: mockToken,
}))

const sampleSector: Sector = {
  id: 1,
  code: 'SEC-SJDM-MUZON',
  localBranchId: 2,
  zone: {
    type: 'Polygon',
    coordinates: [
      [
        [121.035, 14.795],
        [121.055, 14.795],
        [121.055, 14.815],
        [121.035, 14.815],
        [121.035, 14.795],
      ],
    ],
  },
  barangayIds: ['031420015', '031420016'],
  createdAt: '2026-12-30T08:00:00.000Z',
  updatedAt: '2026-12-30T08:00:00.000Z',
}

describe('useSectorsService Composable', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockToken.value = 'mock-token'
  })

  test('getSectors sends GET request with Authorization header and optional localBranchId query', async () => {
    let authHeader: string | undefined
    let receivedQuery: Record<string, any> = {}

    const handler = vi.fn((event) => {
      authHeader = getHeader(event, 'authorization')
      receivedQuery = getQuery(event)
      return {
        message: 'Sectors retrieved successfully.',
        data: [sampleSector],
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/sectors', handler)

    const { getSectors } = useSectorsService()
    const res = await getSectors({ localBranchId: 2 })

    expect(handler).toHaveBeenCalledTimes(1)
    expect(authHeader).toBe('Bearer mock-token')
    expect(receivedQuery).toEqual({ localBranchId: '2' })
    expect(res.data).toEqual([sampleSector])
  })

  test('getSectorById sends GET request to /sectors/:id', async () => {
    const handler = vi.fn(() => ({
      message: 'Sector retrieved successfully.',
      data: sampleSector,
    }))

    registerEndpoint('http://localhost:8001/api/v1/sectors/1', handler)

    const { getSectorById } = useSectorsService()
    const res = await getSectorById(1)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.data).toEqual(sampleSector)
  })

  test('createSector sends POST request with GeoJSON Polygon payload and returns 201', async () => {
    let receivedBody: unknown
    const handler = vi.fn(async (event) => {
      receivedBody = await readBody(event)
      setResponseStatus(event, 201)
      return {
        message: 'Sector created successfully.',
        data: sampleSector,
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/sectors', {
      method: 'POST',
      handler,
    })

    const payload: CreateSectorPayload = {
      code: 'SEC-SJDM-MUZON',
      localBranchId: 2,
      zone: sampleSector.zone,
      barangayIds: ['031420015', '031420016'],
    }

    const { createSector } = useSectorsService()
    const res = await createSector(payload)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedBody).toEqual(payload)
    expect(res.data.code).toBe('SEC-SJDM-MUZON')
  })

  test('updateSector sends PUT request with partial payload', async () => {
    let receivedBody: unknown
    const handler = vi.fn(async (event) => {
      receivedBody = await readBody(event)
      return {
        message: 'Sector updated successfully.',
        data: { ...sampleSector, code: 'SEC-SJDM-NORTH' },
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/sectors/1', {
      method: 'PUT',
      handler,
    })

    const { updateSector } = useSectorsService()
    const res = await updateSector(1, {
      code: 'SEC-SJDM-NORTH',
      barangayIds: ['031420015'],
    })

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedBody).toEqual({
      code: 'SEC-SJDM-NORTH',
      barangayIds: ['031420015'],
    })
    expect(res.data.code).toBe('SEC-SJDM-NORTH')
  })

  test('deleteSector sends DELETE request to /sectors/:id', async () => {
    const handler = vi.fn(() => ({
      message: 'Sector deleted successfully.',
    }))

    registerEndpoint('http://localhost:8001/api/v1/sectors/1', {
      method: 'DELETE',
      handler,
    })

    const { deleteSector } = useSectorsService()
    const res = await deleteSector(1)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.message).toBe('Sector deleted successfully.')
  })

  test('propagates API errors when request fails', async () => {
    registerEndpoint('http://localhost:8001/api/v1/sectors/999', (event) => {
      setResponseStatus(event, 404)
      return { message: 'Sector not found.' }
    })

    const { getSectorById } = useSectorsService()

    await expect(getSectorById(999)).rejects.toThrow()
  })
})
