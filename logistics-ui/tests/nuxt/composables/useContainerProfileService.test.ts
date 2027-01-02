import { describe, test, expect, vi, beforeEach } from 'vitest'
import { registerEndpoint, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { readBody, getHeader, setResponseStatus } from 'h3'
import {
  useContainerProfileService,
  type ContainerProfile,
  type CreateContainerProfilePayload,
} from '~/composables/useContainerProfileService'

const mockToken = ref<string | null>('mock-token')

mockNuxtImport('useAuthService', () => () => ({
  userToken: mockToken,
}))

const sampleProfile: ContainerProfile = {
  id: 1,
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
}

describe('useContainerProfileService Composable', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockToken.value = 'mock-token'
  })

  test('getContainerProfiles sends GET request with Authorization header', async () => {
    let authHeader: string | undefined
    const handler = vi.fn((event) => {
      authHeader = getHeader(event, 'authorization')
      return {
        message: 'Container Profiles retrieved successfully.',
        data: [sampleProfile],
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/container-profiles', handler)

    const { getContainerProfiles } = useContainerProfileService()
    const res = await getContainerProfiles()

    expect(handler).toHaveBeenCalledTimes(1)
    expect(authHeader).toBe('Bearer mock-token')
    expect(res.data).toEqual([sampleProfile])
  })

  test('createContainerProfile sends POST request with valid payload', async () => {
    let receivedBody: unknown
    const handler = vi.fn(async (event) => {
      receivedBody = await readBody(event)
      setResponseStatus(event, 201)
      return {
        message: 'Container Profile created successfully.',
        data: sampleProfile,
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/container-profiles', {
      method: 'POST',
      handler,
    })

    const payload: CreateContainerProfilePayload = {
      brand: 'EcoBox',
      type: 'Tote',
      variant: 'Standard',
      maxWeightGrams: 15000,
      maxVolumeCbm: 0.08,
      lengthCm: 50,
      widthCm: 40,
      heightCm: 40,
    }

    const { createContainerProfile } = useContainerProfileService()
    const res = await createContainerProfile(payload)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedBody).toEqual(payload)
    expect(res.data.id).toBe(1)
  })

  test('getContainerProfileById sends GET request to /container-profiles/:id', async () => {
    const handler = vi.fn(() => ({
      message: 'Container Profile retrieved successfully.',
      data: sampleProfile,
    }))

    registerEndpoint('http://localhost:8001/api/v1/container-profiles/1', handler)

    const { getContainerProfileById } = useContainerProfileService()
    const res = await getContainerProfileById(1)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.data).toEqual(sampleProfile)
  })

  test('updateContainerProfile sends PUT request with partial payload', async () => {
    let receivedBody: unknown
    const handler = vi.fn(async (event) => {
      receivedBody = await readBody(event)
      return {
        message: 'Container Profile updated successfully.',
        data: { ...sampleProfile, maxWeightGrams: 20000 },
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/container-profiles/1', {
      method: 'PUT',
      handler,
    })

    const { updateContainerProfile } = useContainerProfileService()
    const res = await updateContainerProfile(1, { maxWeightGrams: 20000 })

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedBody).toEqual({ maxWeightGrams: 20000 })
    expect(res.data.maxWeightGrams).toBe(20000)
  })

  test('deleteContainerProfile sends DELETE request to /container-profiles/:id', async () => {
    const handler = vi.fn(() => ({
      message: 'Container Profile deleted successfully.',
      data: sampleProfile,
    }))

    registerEndpoint('http://localhost:8001/api/v1/container-profiles/1', {
      method: 'DELETE',
      handler,
    })

    const { deleteContainerProfile } = useContainerProfileService()
    const res = await deleteContainerProfile(1)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.message).toBe('Container Profile deleted successfully.')
  })

  test('propagates API errors when request fails', async () => {
    registerEndpoint('http://localhost:8001/api/v1/container-profiles/999', (event) => {
      setResponseStatus(event, 404)
      return { message: 'Container Profile not found.' }
    })

    const { getContainerProfileById } = useContainerProfileService()

    await expect(getContainerProfileById(999)).rejects.toThrow()
  })
})
