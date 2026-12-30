export interface AuthUser {
  id: number
  firstName: string
  lastName: string
  email: string
  role: string
  assignedFacilityId?: number | null
}

export interface RegisterPayload {
  firstName: string
  lastName: string
  email: string
  password: string
  role?: string
  assignedFacilityId?: number | null
}

export interface LoginPayload {
  email: string
  password: string
}

export interface LoginResponse {
  token: string
  user: AuthUser
}

export const useAuthService = () => {
  const { $logisticsApi } = useNuxtApp()

  const user = useState<AuthUser | null>('auth_user', () => {
    if (import.meta.client) {
      const storedUser = localStorage.getItem('user')
      return storedUser ? JSON.parse(storedUser) : null
    }
    return null
  })

  const userToken = useState<string | null>('auth_token', () => {
    if (import.meta.client) {
      return localStorage.getItem('token')
    }
    return null
  })

  const registerUser = (payload: RegisterPayload) =>
    $logisticsApi('/users/register', {
      method: 'POST',
      body: payload,
    })

  const loginUser = (payload: LoginPayload) =>
    $logisticsApi<LoginResponse>('/users/login', {
      method: 'POST',
      body: payload,
    })

  const setUser = (data: LoginResponse) => {
    const token = data?.token
    const loggedInUser = data?.user

    if (!token || !loggedInUser) {
      throw new Error('Invalid response structure from server.')
    }

    if (import.meta.client) {
      localStorage.setItem('token', token)
      localStorage.setItem('user', JSON.stringify(loggedInUser))
    }

    user.value = loggedInUser
    userToken.value = token
  }

  const loadUser = () => {
    if (import.meta.client && !user.value && !userToken.value) {
      const storedUser = localStorage.getItem('user')
      const storedToken = localStorage.getItem('token')
      if (storedUser && storedToken) {
        user.value = JSON.parse(storedUser)
        userToken.value = storedToken
      }
    }
  }

  const logout = () => {
    user.value = null
    userToken.value = null
    if (import.meta.client) {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
    }
    navigateTo('/admin/login')
  }

  return {
    registerUser,
    loginUser,
    user,
    userToken,
    setUser,
    loadUser,
    logout,
  }
}
