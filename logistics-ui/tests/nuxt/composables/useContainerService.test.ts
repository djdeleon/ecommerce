import { describe, test, expect, vi, beforeEach } from 'vitest'
import { registerEndpoint, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { readBody, getHeader, setResponseStatus } from 'h3'
import {
  useContainerService,
  type Container,
  type CreateContainerPayload,
} from '~/composables/useContainerService'

const mockToken = ref<string | null>('mock-token')

mockNuxtImport('useAuthService', () => () => ({
  userToken: mockToken,
}))

const sampleContainer: Container = {
  id: 1,
  profileId: 10,
  profile: {
    id: 10,
    brand: 'EcoBox',
    type: 'Tote',
    variant: 'Standard',
    maxWeightGrams: 15000,
    maxVolumeCbm: 0.08,
    lengthCm: 50,
    widthCm: 40,
    heightCm: 40,
    createdAt: '2026-12-30T08:00:00.000Z',
    updatedAt: '2026-12-30T08:00:00.000Z',
  },
  currentFacilityId: 1,
  currentFacility: { id: 1, name: 'SJDM Main Hub', code: 'FAC-SJDM' },
  nextFacilityId: 2,
  nextFacility: { id: 2, name: 'Manila Sortation Center', code: 'FAC-MNL' },
  createdAt: '2026-12-30T08:00:00.000Z',
  updatedAt: '2026-12-30T08:00:00.000Z',
}

describe('useContainerService Composable', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockToken.value = 'mock-token'
  })

  test('getContainers sends GET request with Authorization header', async () => {
    let authHeader: string | undefined
    const handler = vi.fn((event) => {
      authHeader = getHeader(event, 'authorization')
      return {
        message: 'Containers retrieved successfully.',
        data: [sampleContainer],
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/containers', handler)

    const { getContainers } = useContainerService()
    const res = await getContainers()

    expect(handler).toHaveBeenCalledTimes(1)
    expect(authHeader).toBe('Bearer mock-token')
    expect(res.data).toEqual([sampleContainer])
  })

  test('createContainer sends POST request with valid payload', async () => {
    let receivedBody: unknown
    const handler = vi.fn(async (event) => {
      receivedBody = await readBody(event)
      setResponseStatus(event, 201)
      return {
        message: 'Container created successfully.',
        data: sampleContainer,
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/containers', {
      method: 'POST',
      handler,
    })

    const payload: CreateContainerPayload = {
      profileId: 10,
      currentFacilityId: 1,
      nextFacilityId: 2,
    }

    const { createContainer } = useContainerService()
    const res = await createContainer(payload)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedBody).toEqual(payload)
    expect(res.data.id).toBe(1)
  })

  test('getContainerById sends GET request to /containers/:id', async () => {
    const handler = vi.fn(() => ({
      message: 'Container retrieved successfully.',
      data: sampleContainer,
    }))

    registerEndpoint('http://localhost:8001/api/v1/containers/1', handler)

    const { getContainerById } = useContainerService()
    const res = await getContainerById(1)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.data).toEqual(sampleContainer)
  })

  test('updateContainer sends PUT request with partial payload', async () => {
    let receivedBody: unknown
    const handler = vi.fn(async (event) => {
      receivedBody = await readBody(event)
      return {
        message: 'Container updated successfully.',
        data: { ...sampleContainer, nextFacilityId: 3 },
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/containers/1', {
      method: 'PUT',
      handler,
    })

    const { updateContainer } = useContainerService()
    const res = await updateContainer(1, { nextFacilityId: 3 })

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedBody).toEqual({ nextFacilityId: 3 })
    expect(res.data.nextFacilityId).toBe(3)
  })

  test('deleteContainer sends DELETE request to /containers/:id', async () => {
    const handler = vi.fn(() => ({
      message: 'Container deleted successfully.',
      data: sampleContainer,
    }))

    registerEndpoint('http://localhost:8001/api/v1/containers/1', {
      method: 'DELETE',
      handler,
    })

    const { deleteContainer } = useContainerService()
    const res = await deleteContainer(1)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.message).toBe('Container deleted successfully.')
  })

  test('propagates API errors when request fails', async () => {
    registerEndpoint('http://localhost:8001/api/v1/containers/999', (event) => {
      setResponseStatus(event, 404)
      return { message: 'Container not found.' }
    })

    const { getContainerById } = useContainerService()

    await expect(getContainerById(999)).rejects.toThrow()
  })
})
