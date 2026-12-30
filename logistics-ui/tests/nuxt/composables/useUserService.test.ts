import { describe, test, expect, vi, beforeEach } from 'vitest'
import { registerEndpoint, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { readBody, getHeader, getQuery, setResponseStatus } from 'h3'
import {
  useUsersService,
  type User,
} from '~/composables/useUserService'

const mockToken = ref<string | null>('mock-token')

mockNuxtImport('useAuthService', () => () => ({
  userToken: mockToken,
}))

const sampleUser: User = {
  id: 1,
  firstName: 'Juan',
  lastName: 'Dela Cruz',
  email: 'juan.delacruz@logistics.ph',
  role: 'Manager',
  assignedFacilityId: 2,
  createdAt: '2026-12-30T08:00:00.000Z',
  updatedAt: '2026-12-30T08:00:00.000Z',
}

describe('useUsersService Composable', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockToken.value = 'mock-token'
  })

  test('fetchUsers sends GET request with Authorization header and optional query params', async () => {
    let authHeader: string | undefined
    let receivedQuery: Record<string, any> = {}

    const handler = vi.fn((event) => {
      authHeader = getHeader(event, 'authorization')
      receivedQuery = getQuery(event)
      return {
        message: 'Users retrieved successfully.',
        data: [sampleUser],
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/users', handler)

    const { fetchUsers } = useUsersService()
    const res = await fetchUsers({
      role: 'Manager',
      assignedFacilityId: 2,
      search: 'Juan',
    })

    expect(handler).toHaveBeenCalledTimes(1)
    expect(authHeader).toBe('Bearer mock-token')
    expect(receivedQuery).toEqual({
      role: 'Manager',
      assignedFacilityId: '2',
      search: 'Juan',
    })
    expect(res.data).toEqual([sampleUser])
  })

  test('fetchRoles sends GET request to /users/roles', async () => {
    const handler = vi.fn(() => ({
      message: 'Roles retrieved successfully.',
      data: ['Admin', 'Manager', 'Clerk', 'Courier'],
    }))

    registerEndpoint('http://localhost:8001/api/v1/users/roles', handler)

    const { fetchRoles } = useUsersService()
    const res = await fetchRoles()

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.data).toEqual(['Admin', 'Manager', 'Clerk', 'Courier'])
  })

  test('fetchUserById sends GET request to /users/:id', async () => {
    const handler = vi.fn(() => ({
      message: 'User retrieved successfully.',
      data: sampleUser,
    }))

    registerEndpoint('http://localhost:8001/api/v1/users/1', handler)

    const { fetchUserById } = useUsersService()
    const res = await fetchUserById(1)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.data).toEqual(sampleUser)
  })

  test('updateUser sends PUT request with partial payload', async () => {
    let receivedBody: unknown
    const handler = vi.fn(async (event) => {
      receivedBody = await readBody(event)
      return {
        message: 'User updated successfully.',
        data: { ...sampleUser, role: 'Admin', assignedFacilityId: null },
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/users/1', {
      method: 'PUT',
      handler,
    })

    const { updateUser } = useUsersService()
    const res = await updateUser(1, {
      role: 'Admin',
      assignedFacilityId: null,
    })

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedBody).toEqual({
      role: 'Admin',
      assignedFacilityId: null,
    })
    expect(res.data.role).toBe('Admin')
  })

  test('deleteUser sends DELETE request to /users/:id', async () => {
    const handler = vi.fn(() => ({
      message: 'User deleted successfully.',
    }))

    registerEndpoint('http://localhost:8001/api/v1/users/1', {
      method: 'DELETE',
      handler,
    })

    const { deleteUser } = useUsersService()
    const res = await deleteUser(1)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.message).toBe('User deleted successfully.')
  })

  test('propagates API errors when request fails', async () => {
    registerEndpoint('http://localhost:8001/api/v1/users/999', (event) => {
      setResponseStatus(event, 404)
      return { message: 'User not found.' }
    })

    const { fetchUserById } = useUsersService()

    await expect(fetchUserById(999)).rejects.toThrow()
  })
})
