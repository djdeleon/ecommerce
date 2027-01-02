export type UserRole = 'Admin' | 'Manager' | 'Clerk' | 'Courier'

export interface User {
  id: number
  firstName: string
  lastName: string
  email: string
  role: UserRole
  assignedFacilityId?: number | null
  createdAt?: string
  updatedAt?: string
}

export interface GetUsersParams {
  role?: UserRole
  assignedFacilityId?: string | number
  search?: string
}

export interface UpdateUserPayload {
  firstName?: string
  lastName?: string
  email?: string
  assignedFacilityId?: number | null
  role?: UserRole
}

export const useUsersService = () => {
  const { $logisticsApi } = useNuxtApp()
  const endpoint = '/users'

  const fetchUsers = (params?: GetUsersParams) =>
    $logisticsApi<ApiResponse<User[]>>(endpoint, {
      params,
    })

  const fetchRoles = () =>
    $logisticsApi<ApiResponse<UserRole[]>>(`${endpoint}/roles`)

  const fetchUserById = (id: number | string) =>
    $logisticsApi<ApiResponse<User>>(`${endpoint}/${id}`)

  const updateUser = (id: number | string, payload: UpdateUserPayload) =>
    $logisticsApi<ApiResponse<User>>(`${endpoint}/${id}`, {
      method: 'PUT',
      body: payload,
    })

  const deleteUser = (id: number | string) =>
    $logisticsApi<{ message: string }>(`${endpoint}/${id}`, {
      method: 'DELETE',
    })

  return {
    fetchUsers,
    fetchRoles,
    fetchUserById,
    updateUser,
    deleteUser,
  }
}

export const useUserService = useUsersService

