import { describe, test, expect, vi, beforeEach } from 'vitest'
import { registerEndpoint, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { readBody, getHeader, setResponseStatus } from 'h3'
import {
  useSortingBatchService,
  type SortationBatch,
} from '~/composables/useSortingBatchService'

const mockToken = ref<string | null>('mock-token')

mockNuxtImport('useAuthService', () => () => ({
  userToken: mockToken,
}))

const sampleBatch: SortationBatch = {
  id: 1,
  code: 'SRT-20261230-001',
  startTime: '2026-12-30T06:00:00.000Z',
  endTime: '2026-12-30T14:00:00.000Z',
  cutOffTime: '2026-12-30T13:30:00.000Z',
  facilityId: 1,
  status: 'Active',
  _count: { masterBags: 4, looseParcels: 18 },
  createdAt: '2026-12-30T05:30:00.000Z',
  updatedAt: '2026-12-30T06:00:00.000Z',
}

describe('useSortingBatchService Composable', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockToken.value = 'mock-token'
  })

  test('getSortingBatches sends GET request with Authorization header', async () => {
    let authHeader: string | undefined
    const handler = vi.fn((event) => {
      authHeader = getHeader(event, 'authorization')
      return {
        message: 'Sorting batches retrieved successfully.',
        data: [sampleBatch],
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/sorting-batches', handler)

    const { getSortingBatches } = useSortingBatchService()
    const res = await getSortingBatches()

    expect(handler).toHaveBeenCalledTimes(1)
    expect(authHeader).toBe('Bearer mock-token')
    expect(res.data).toEqual([sampleBatch])
  })

  test('getSortingBatchById sends GET request to /sorting-batches/:id', async () => {
    const handler = vi.fn(() => ({
      message: 'Sorting batch retrieved successfully.',
      data: sampleBatch,
    }))

    registerEndpoint('http://localhost:8001/api/v1/sorting-batches/1', handler)

    const { getSortingBatchById } = useSortingBatchService()
    const res = await getSortingBatchById(1)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.data).toEqual(sampleBatch)
  })

  test('createSortingBatch sends POST request with payload and returns 201', async () => {
    let receivedBody: unknown
    const handler = vi.fn(async (event) => {
      receivedBody = await readBody(event)
      setResponseStatus(event, 201)
      return {
        message: 'Sorting batch created successfully.',
        data: sampleBatch,
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/sorting-batches', {
      method: 'POST',
      handler,
    })

    const payload = {
      cutOffTime: '2026-12-30T13:30:00.000Z',
      facilityId: 1,
      status: 'Scheduled' as const,
    }

    const { createSortingBatch } = useSortingBatchService()
    const res = await createSortingBatch(payload)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedBody).toEqual(payload)
    expect(res.data.code).toBe('SRT-20261230-001')
  })

  test('updateSortingBatch sends PUT request with partial payload', async () => {
    let receivedBody: unknown
    const handler = vi.fn(async (event) => {
      receivedBody = await readBody(event)
      return {
        message: 'Sorting batch updated successfully.',
        data: { ...sampleBatch, status: 'Active' },
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/sorting-batches/1', {
      method: 'PUT',
      handler,
    })

    const { updateSortingBatch } = useSortingBatchService()
    const res = await updateSortingBatch(1, { status: 'Active' })

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedBody).toEqual({ status: 'Active' })
    expect(res.data.status).toBe('Active')
  })

  test('deleteSortingBatch sends DELETE request to /sorting-batches/:id', async () => {
    const handler = vi.fn(() => ({
      message: 'Sorting batch deleted successfully.',
    }))

    registerEndpoint('http://localhost:8001/api/v1/sorting-batches/1', {
      method: 'DELETE',
      handler,
    })

    const { deleteSortingBatch } = useSortingBatchService()
    const res = await deleteSortingBatch(1)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.message).toBe('Sorting batch deleted successfully.')
  })

  test('tunnelScan sends POST request to /sorting-batches/:trackingNumber/tunnel-scan', async () => {
    const handler = vi.fn(() => ({
      message: 'Parcel scanned successfully.',
      data: { trackingNumber: 'TRK-20261230-001', destinationHub: 'FAC-MNL' },
    }))

    registerEndpoint(
      'http://localhost:8001/api/v1/sorting-batches/TRK-20261230-001/tunnel-scan',
      {
        method: 'POST',
        handler,
      }
    )

    const { tunnelScan } = useSortingBatchService()
    const res = await tunnelScan('TRK-20261230-001')

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.data.trackingNumber).toBe('TRK-20261230-001')
  })

  test('completeSortingBatch sends PUT request with Completed status and completedAt timestamp', async () => {
    let receivedBody: any
    const handler = vi.fn(async (event) => {
      receivedBody = await readBody(event)
      return {
        message: 'Sorting batch completed successfully.',
        data: {
          ...sampleBatch,
          status: 'Completed',
          completedAt: receivedBody.completedAt,
        },
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/sorting-batches/1', {
      method: 'PUT',
      handler,
    })

    const { completeSortingBatch } = useSortingBatchService()
    const res = await completeSortingBatch(1)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedBody.status).toBe('Completed')
    expect(typeof receivedBody.completedAt).toBe('string')
    expect(Number.isNaN(Date.parse(receivedBody.completedAt))).toBe(false)
    expect(res.data.status).toBe('Completed')
  })

  test('propagates API errors when request fails', async () => {
    registerEndpoint('http://localhost:8001/api/v1/sorting-batches/999', (event) => {
      setResponseStatus(event, 404)
      return { message: 'Sorting batch not found.' }
    })

    const { getSortingBatchById } = useSortingBatchService()

    await expect(getSortingBatchById(999)).rejects.toThrow()
  })
})
