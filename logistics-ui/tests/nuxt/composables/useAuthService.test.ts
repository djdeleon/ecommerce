import { describe, test, expect, vi, beforeEach } from 'vitest'
import { registerEndpoint, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { readBody, setResponseStatus } from 'h3'
import {
  useAuthService,
  type AuthUser,
  type LoginResponse,
} from '~/composables/useAuthService'

const { mockNavigateTo } = vi.hoisted(() => ({
  mockNavigateTo: vi.fn(),
}))

mockNuxtImport('navigateTo', () => mockNavigateTo)

const sampleUser: AuthUser = {
  id: 1,
  firstName: 'Juan',
  lastName: 'Dela Cruz',
  email: 'juan@logistics.ph',
  role: 'ADMIN',
  assignedFacilityId: 1,
}

describe('useAuthService Composable', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()

    const { user, userToken } = useAuthService()
    user.value = null
    userToken.value = null
  })

  test('registerUser sends POST request to /users/register with payload', async () => {
    let receivedBody: unknown
    const handler = vi.fn(async (event) => {
      receivedBody = await readBody(event)
      setResponseStatus(event, 201)
      return {
        message: 'User registered successfully.',
        data: sampleUser,
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/users/register', {
      method: 'POST',
      handler,
    })

    const payload = {
      firstName: 'Juan',
      lastName: 'Dela Cruz',
      email: 'juan@logistics.ph',
      password: 'SecurePassword123!',
      role: 'ADMIN',
      assignedFacilityId: 1,
    }

    const { registerUser } = useAuthService()
    const res = await registerUser(payload)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedBody).toEqual(payload)
    expect(res).toEqual({
      message: 'User registered successfully.',
      data: sampleUser,
    })
  })

  test('loginUser sends POST request to /users/login and returns token and user', async () => {
    let receivedBody: unknown
    const mockResponse: LoginResponse = {
      token: 'jwt-access-token-123',
      user: sampleUser,
    }

    const handler = vi.fn(async (event) => {
      receivedBody = await readBody(event)
      return mockResponse
    })

    registerEndpoint('http://localhost:8001/api/v1/users/login', {
      method: 'POST',
      handler,
    })

    const { loginUser } = useAuthService()
    const res = await loginUser({
      email: 'juan@logistics.ph',
      password: 'SecurePassword123!',
    })

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedBody).toEqual({
      email: 'juan@logistics.ph',
      password: 'SecurePassword123!',
    })
    expect(res).toEqual(mockResponse)
  })

  test('setUser stores token and user in useState and localStorage', () => {
    const { setUser, user, userToken } = useAuthService()

    setUser({
      token: 'jwt-access-token-123',
      user: sampleUser,
    })

    expect(user.value).toEqual(sampleUser)
    expect(userToken.value).toBe('jwt-access-token-123')
    expect(localStorage.getItem('token')).toBe('jwt-access-token-123')
    expect(JSON.parse(localStorage.getItem('user') || '{}')).toEqual(sampleUser)
  })

  test('setUser throws an error when token or user is missing', () => {
    const { setUser } = useAuthService()

    expect(() => setUser({} as any)).toThrow('Invalid response structure from server.')
    expect(() => setUser({ token: 'only-token' } as any)).toThrow(
      'Invalid response structure from server.'
    )
  })

  test('loadUser restores user and token from localStorage into useState', () => {
    localStorage.setItem('token', 'persisted-token')
    localStorage.setItem('user', JSON.stringify(sampleUser))

    const { loadUser, user, userToken } = useAuthService()
    expect(user.value).toBeNull()
    expect(userToken.value).toBeNull()

    loadUser()

    expect(userToken.value).toBe('persisted-token')
    expect(user.value).toEqual(sampleUser)
  })

  test('logout clears state, removes localStorage keys, and redirects to /admin/login', () => {
    const { setUser, logout, user, userToken } = useAuthService()

    setUser({
      token: 'jwt-access-token-123',
      user: sampleUser,
    })

    logout()

    expect(user.value).toBeNull()
    expect(userToken.value).toBeNull()
    expect(localStorage.getItem('token')).toBeNull()
    expect(localStorage.getItem('user')).toBeNull()
    expect(mockNavigateTo).toHaveBeenCalledWith('/admin/login')
  })
})
