export interface Manager {
  id: number
  firstName: string
  lastName: string
  email: string
  role: string
  assignedFacilityId?: number | null
}

export const useManagerService = () => {
  const { $logisticsApi } = useNuxtApp()
  const endpoint = '/managers'

  const getManagers = () =>
    $logisticsApi<ApiResponse<Manager[]>>(endpoint)

  return {
    getManagers,
  }
}
