export interface GetVehicleProfilesParams {
  search?: string
  q?: string
  status?: string
}

export interface VehicleProfilePayload {
  brand: string
  modelName: string
  variant?: string
  maxWeightCapacityG: number
  maxUsableVolumeCbm: number
  allocationVolumeTarget?: number
  lengthMm?: number
  widthMm?: number
  heightMm?: number
  type?: string
}

export interface VehicleProfile extends VehicleProfilePayload {
  id: number
  createdAt?: string
  updatedAt?: string
}

export const useVehicleProfilesService = () => {
  const { $logisticsApi } = useNuxtApp()
  const endpoint = '/vehicle-profiles'

  const getVehicleProfiles = (params?: GetVehicleProfilesParams) =>
    $logisticsApi<ApiResponse<VehicleProfile[]>>(endpoint, {
      params,
    })

  const getVehicleProfileById = (id: number | string) =>
    $logisticsApi<ApiResponse<VehicleProfile>>(`${endpoint}/${id}`)

  const createVehicleProfile = (payload: VehicleProfilePayload) =>
    $logisticsApi<ApiResponse<VehicleProfile>>(endpoint, {
      method: 'POST',
      body: payload,
    })

  const updateVehicleProfile = (
    id: number | string,
    payload: Partial<VehicleProfilePayload>
  ) =>
    $logisticsApi<ApiResponse<VehicleProfile>>(`${endpoint}/${id}`, {
      method: 'PUT',
      body: payload,
    })

  const deleteVehicleProfile = (id: number | string) =>
    $logisticsApi<{ message: string }>(`${endpoint}/${id}`, {
      method: 'DELETE',
    })

  return {
    getVehicleProfiles,
    getVehicleProfileById,
    createVehicleProfile,
    updateVehicleProfile,
    deleteVehicleProfile,
  }
}

export const useVehicleProfileService = useVehicleProfilesService
