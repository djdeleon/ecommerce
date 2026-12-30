export interface ContainerProfile {
  id: number
  brand: string
  type: string
  variant: string
  maxWeightGrams: number
  maxVolumeCbm: number
  lengthCm: number
  widthCm: number
  heightCm: number
  createdAt: string
  updatedAt: string
}

export interface CreateContainerProfilePayload {
  brand: string
  type: string
  variant: string
  maxWeightGrams: number
  maxVolumeCbm: number
  lengthCm: number
  widthCm: number
  heightCm: number
}

export type UpdateContainerProfilePayload = Partial<CreateContainerProfilePayload>

export const useContainerProfileService = () => {
  const { $logisticsApi } = useNuxtApp()
  const endpoint = '/container-profiles'

  const getContainerProfiles = () =>
    $logisticsApi<ApiResponse<ContainerProfile[]>>(endpoint)

  const createContainerProfile = (payload: CreateContainerProfilePayload) =>
    $logisticsApi<ApiResponse<ContainerProfile>>(endpoint, {
      method: 'POST',
      body: payload,
    })

  const getContainerProfileById = (id: number) =>
    $logisticsApi<ApiResponse<ContainerProfile>>(`${endpoint}/${id}`)

  const updateContainerProfile = (id: number, payload: UpdateContainerProfilePayload) =>
    $logisticsApi<ApiResponse<ContainerProfile>>(`${endpoint}/${id}`, {
      method: 'PUT',
      body: payload,
    })

  const deleteContainerProfile = (id: number) =>
    $logisticsApi<ApiResponse<ContainerProfile>>(`${endpoint}/${id}`, {
      method: 'DELETE',
    })

  return {
    getContainerProfiles,
    createContainerProfile,
    getContainerProfileById,
    updateContainerProfile,
    deleteContainerProfile,
  }
}
