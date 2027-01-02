export type PhysicalVehicleStatus = 'Available' | 'In Use' | 'Maintenance' | 'Inactive'

export interface PhysicalVehiclePayload {
  plateNumber: string
  vin?: string
  vehicleProfileId: number
  status: PhysicalVehicleStatus
  currentMileage?: number
}

export interface PhysicalVehicle extends PhysicalVehiclePayload {
  id: number
  createdAt?: string
  updatedAt?: string
}

export const usePhysicalVehiclesService = () => {
  const { $logisticsApi } = useNuxtApp()
  const endpoint = '/physical-vehicles'

  const getPhysicalVehicles = () =>
    $logisticsApi<ApiResponse<PhysicalVehicle[]>>(endpoint)

  const getPhysicalVehicleById = (id: number | string) =>
    $logisticsApi<ApiResponse<PhysicalVehicle>>(`${endpoint}/${id}`)

  const createPhysicalVehicle = (payload: PhysicalVehiclePayload) =>
    $logisticsApi<ApiResponse<PhysicalVehicle>>(endpoint, {
      method: 'POST',
      body: payload,
    })

  const updatePhysicalVehicle = (
    id: number | string,
    payload: Partial<PhysicalVehiclePayload>
  ) =>
    $logisticsApi<ApiResponse<PhysicalVehicle>>(`${endpoint}/${id}`, {
      method: 'PUT',
      body: payload,
    })

  const deletePhysicalVehicle = (id: number | string) =>
    $logisticsApi<{ message: string }>(`${endpoint}/${id}`, {
      method: 'DELETE',
    })

  return {
    getPhysicalVehicles,
    getPhysicalVehicleById,
    createPhysicalVehicle,
    updatePhysicalVehicle,
    deletePhysicalVehicle,
  }
}

export const usePhysicalVehicleService = usePhysicalVehiclesService
