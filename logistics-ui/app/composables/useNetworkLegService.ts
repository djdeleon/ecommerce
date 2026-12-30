export interface GeoJsonLineString {
  type: 'LineString'
  coordinates: number[][]
}

export interface NetworkLeg {
  id: number
  sourceFacilityId: number
  destinationFacilityId: number
  laneCode: string
  route: GeoJsonLineString
  distanceMtr: number
  vehicleProfile: string
  baseTransitDuration: number
  mode: string
  cutOffTime: string
  createdAt?: string
  updatedAt?: string
}

export interface CreateNetworkLegPayload {
  sourceFacilityId: number
  destinationFacilityId: number
  laneCode: string
  route: GeoJsonLineString
  distanceMtr: number
  vehicleProfile: string
  baseTransitDuration: number
  mode: string
  cutOffTime: string
}

export type UpdateNetworkLegPayload = Partial<CreateNetworkLegPayload>

export const useNetworkLegService = () => {
  const { $logisticsApi } = useNuxtApp()
  const endpoint = '/network-legs'

  const getNetworkLegs = () =>
    $logisticsApi<ApiResponse<NetworkLeg[]>>(endpoint)

  const getNetworkLegById = (id: number) =>
    $logisticsApi<ApiResponse<NetworkLeg>>(`${endpoint}/${id}`)

  const createNetworkLeg = (payload: CreateNetworkLegPayload) =>
    $logisticsApi<ApiResponse<NetworkLeg>>(endpoint, {
      method: 'POST',
      body: payload,
    })

  const updateNetworkLeg = (id: number, payload: UpdateNetworkLegPayload) =>
    $logisticsApi<ApiResponse<NetworkLeg>>(`${endpoint}/${id}`, {
      method: 'PUT',
      body: payload,
    })

  const deleteNetworkLeg = (id: number) =>
    $logisticsApi<{ message: string }>(`${endpoint}/${id}`, {
      method: 'DELETE',
    })

  return {
    getNetworkLegs,
    getNetworkLegById,
    createNetworkLeg,
    updateNetworkLeg,
    deleteNetworkLeg,
  }
}
