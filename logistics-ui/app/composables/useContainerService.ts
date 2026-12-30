import type { ContainerProfile } from '~/composables/useContainerProfileService'

export interface FacilitySummary {
  id: number
  name: string
  code: string
}

export interface Container {
  id: number
  profileId: number
  profile?: ContainerProfile
  currentFacilityId: number
  currentFacility?: FacilitySummary
  nextFacilityId: number
  nextFacility?: FacilitySummary
  createdAt: string
  updatedAt: string
}

export interface CreateContainerPayload {
  profileId: number
  currentFacilityId: number
  nextFacilityId: number
}

export type UpdateContainerPayload = Partial<CreateContainerPayload>

export const useContainerService = () => {
  const { $logisticsApi } = useNuxtApp()
  const endpoint = '/containers'

  const getContainers = () =>
    $logisticsApi<ApiResponse<Container[]>>(endpoint)

  const createContainer = (payload: CreateContainerPayload) =>
    $logisticsApi<ApiResponse<Container>>(endpoint, {
      method: 'POST',
      body: payload,
    })

  const getContainerById = (id: number) =>
    $logisticsApi<ApiResponse<Container>>(`${endpoint}/${id}`)

  const updateContainer = (id: number, payload: UpdateContainerPayload) =>
    $logisticsApi<ApiResponse<Container>>(`${endpoint}/${id}`, {
      method: 'PUT',
      body: payload,
    })

  const deleteContainer = (id: number) =>
    $logisticsApi<ApiResponse<Container>>(`${endpoint}/${id}`, {
      method: 'DELETE',
    })

  return {
    getContainers,
    createContainer,
    getContainerById,
    updateContainer,
    deleteContainer,
  }
}
