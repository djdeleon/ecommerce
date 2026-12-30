import { describe, test, expect, vi, beforeEach } from 'vitest'
import { registerEndpoint, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { setResponseStatus } from 'h3'

const { mockToastAdd, mockNavigateTo } = vi.hoisted(() => ({
  mockToastAdd: vi.fn(),
  mockNavigateTo: vi.fn(),
}))

const mockToken = ref<string | null>('test-token')

mockNuxtImport('useAuthService', () => () => ({
  userToken: mockToken,
}))

mockNuxtImport('useToast', () => () => ({
  add: mockToastAdd,
}))

mockNuxtImport('navigateTo', () => mockNavigateTo)

describe('logisticsApi Plugin', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockToken.value = 'test-token'
  })

  test('shows error toast with backend message on 400/500 failure', async () => {
    registerEndpoint('http://localhost:8001/api/v1/test-error', (event) => {
      setResponseStatus(event, 400)
      return { message: 'Vehicle capacity exceeded' }
    })

    const { $logisticsApi } = useNuxtApp()

    await expect($logisticsApi('/test-error')).rejects.toThrow()

    expect(mockToastAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Request Failed (400)',
        description: 'Vehicle capacity exceeded',
        color: 'error',
      })
    )
  })

  test('shows validation warning toast on 422 status', async () => {
    registerEndpoint('http://localhost:8001/api/v1/test-validation', (event) => {
      setResponseStatus(event, 422)
      return { message: 'The sectorId field is required.' }
    })

    const { $logisticsApi } = useNuxtApp()

    await expect($logisticsApi('/test-validation')).rejects.toThrow()

    expect(mockToastAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Validation Error',
        description: 'The sectorId field is required.',
        color: 'warning',
      })
    )
  })

  test('redirects to /login and shows session expired toast on 401', async () => {
    registerEndpoint('http://localhost:8001/api/v1/test-unauthorized', (event) => {
      setResponseStatus(event, 401)
      return { message: 'Unauthorized' }
    })

    const { $logisticsApi } = useNuxtApp()

    await expect($logisticsApi('/test-unauthorized')).rejects.toThrow()

    expect(mockToastAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Session Expired',
        color: 'error',
      })
    )
    expect(mockNavigateTo).toHaveBeenCalledWith('/login')
  })

  test('skips global toast when skipErrorToast is true', async () => {
    registerEndpoint('http://localhost:8001/api/v1/test-silent', (event) => {
      setResponseStatus(event, 500)
      return { message: 'Silent fail' }
    })

    const { $logisticsApi } = useNuxtApp()

    await expect(
      ($logisticsApi as any)('/test-silent', { skipErrorToast: true })
    ).rejects.toThrow()

    expect(mockToastAdd).not.toHaveBeenCalled()
  })
})
