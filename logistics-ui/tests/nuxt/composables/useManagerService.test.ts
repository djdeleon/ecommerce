import { describe, test, expect, vi, beforeEach } from 'vitest'
import { registerEndpoint, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { getHeader, setResponseStatus } from 'h3'
import {
  useManagerService,
  type Manager,
} from '~/composables/useManagerService'

const mockToken = ref<string | null>('mock-token')

mockNuxtImport('useAuthService', () => () => ({
  userToken: mockToken,
}))

const sampleManagers: Manager[] = [
  {
    id: 1,
    firstName: 'Maria',
    lastName: 'Santos',
    email: 'maria.santos@logistics.ph',
    role: 'MANAGER',
    assignedFacilityId: 1,
  },
  {
    id: 2,
    firstName: 'Jose',
    lastName: 'Rizal',
    email: 'jose.rizal@logistics.ph',
    role: 'MANAGER',
    assignedFacilityId: 2,
  },
]

describe('useManagersService Composable', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockToken.value = 'mock-token'
  })

  test('getManagers sends GET request with Authorization header and returns managers', async () => {
    let authHeader: string | undefined
    const handler = vi.fn((event) => {
      authHeader = getHeader(event, 'authorization')
      return {
        message: 'Managers retrieved successfully.',
        data: sampleManagers,
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/managers', handler)

    const { getManagers } = useManagerService()
    const res = await getManagers()

    expect(handler).toHaveBeenCalledTimes(1)
    expect(authHeader).toBe('Bearer mock-token')
    expect(res.data).toEqual(sampleManagers)
  })

  test('propagates API errors when request fails', async () => {
    registerEndpoint('http://localhost:8001/api/v1/managers', (event) => {
      setResponseStatus(event, 403)
      return { message: 'Forbidden: Insufficient permissions.' }
    })

    const { getManagers } = useManagerService()

    await expect(getManagers()).rejects.toThrow()
  })
})
