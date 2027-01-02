import type { ApiResponse } from '~/composables/useContainerProfileService'

export interface Client {
  id: number
  name: string
  webhookUrl?: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface ClientQueryParams {
  search?: string
  isActive?: boolean
}

export interface CreateClientPayload {
  name: string
}

export interface UpdateClientPayload {
  name?: string
  webhookUrl?: string
  isActive?: boolean
}

export const useClientService = () => {
  const { $logisticsApi } = useNuxtApp()
  const endpoint = '/clients'

  const getClients = (params?: ClientQueryParams) =>
    $logisticsApi<ApiResponse<Client[]>>(endpoint, {
      params,
    })

  const getClientById = (id: number) =>
    $logisticsApi<ApiResponse<Client>>(`${endpoint}/${id}`)

  const createClient = (payload: CreateClientPayload) =>
    $logisticsApi<ApiResponse<Client>>(endpoint, {
      method: 'POST',
      body: payload,
    })

  const updateClient = (id: number, payload: UpdateClientPayload) =>
    $logisticsApi<ApiResponse<Client>>(`${endpoint}/${id}`, {
      method: 'PUT',
      body: payload,
    })

  const deleteClient = (id: number) =>
    $logisticsApi<ApiResponse<Client>>(`${endpoint}/${id}`, {
      method: 'DELETE',
    })

  return {
    getClients,
    getClientById,
    createClient,
    updateClient,
    deleteClient,
  }
}
