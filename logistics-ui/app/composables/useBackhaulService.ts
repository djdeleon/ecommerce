export type BackhaulStatus = 'Scheduled' | 'InTransit' | 'Returned' | 'Cancelled'

export interface Backhaul {
  id: number
  fleetTransportId: number
  status: BackhaulStatus
  createdAt: string
  updatedAt: string
}

export const useBackhaulService = () => {
  const { $logisticsApi } = useNuxtApp()
  const endpoint = '/backhauls'

  const getBackhauls = () =>
    $logisticsApi<ApiResponse<Backhaul[]>>(endpoint)

  const getBackhaulById = (id: string) =>
    $logisticsApi<ApiResponse<Backhaul>>(`${endpoint}/${id}`)

  return {
    getBackhauls,
    getBackhaulById
  }
}