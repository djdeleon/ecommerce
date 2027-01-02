export interface Facility {
  id: number
  code: string
  name: string
  type: string
  address: string
  longitude: number
  latitude: number
  parentId?: number | null
  createdAt?: string
  updatedAt?: string
}

export interface CreateFacilityPayload {
  name: string
  type: string
  address: string
  longitude: number
  latitude: number
  parentId?: number | null
}

export type UpdateFacilityPayload = Partial<CreateFacilityPayload>

export const useFacilityService = () => {
  const { $logisticsApi } = useNuxtApp()
  const endpoint = '/facilities'

  const getFacilities = () =>
    $logisticsApi<ApiResponse<Facility[]>>(endpoint)

  const getFacilityById = (id: number) =>
    $logisticsApi<ApiResponse<Facility>>(`${endpoint}/${id}`)

  const createFacility = (payload: CreateFacilityPayload) =>
    $logisticsApi<ApiResponse<Facility>>(endpoint, {
      method: 'POST',
      body: payload,
    })

  const updateFacility = (id: number, payload: UpdateFacilityPayload) =>
    $logisticsApi<ApiResponse<Facility>>(`${endpoint}/${id}`, {
      method: 'PUT',
      body: payload,
    })

  const deleteFacility = (id: number) =>
    $logisticsApi<{ message: string }>(`${endpoint}/${id}`, {
      method: 'DELETE',
    })

  const assignCourier = (facilityId: number, userId: number) =>
    $logisticsApi<ApiResponse<any>>(`${endpoint}/${facilityId}/assign-courier`, {
      method: 'PATCH',
      body: { userId },
    })

  const getFacilityCouriers = () =>
    $logisticsApi<ApiResponse<any[]>>(`${endpoint}/couriers`)

  return {
    getFacilities,
    getFacilityById,
    createFacility,
    updateFacility,
    deleteFacility,
    assignCourier,
    getFacilityCouriers,
  }
}
