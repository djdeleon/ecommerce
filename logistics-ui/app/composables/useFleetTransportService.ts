export type FleetTransportPurpose = 'Manifest' | 'Linehaul' | 'Backhaul' | 'Delivery'

export interface FleetTransport {
  id: number
  courierId?: number | null
  vehicleId: number
  networkLegId?: number | null
  scheduledFor?: FleetTransportPurpose
  scheduledTime: string
  status?: string
  createdAt?: string
  updatedAt?: string
}

export interface CreateFleetTransportPayload {
  courierId?: number | null
  vehicleId: number
  networkLegId?: number | null
  scheduledFor?: FleetTransportPurpose
  scheduledTime: string
  containerBarcodeIds?: number[]
}

export interface UpdateFleetTransportPayload {
  courierId?: number | null
  vehicleId?: number
  networkLegId?: number | null
  scheduledTime?: string
  scheduledFor?: FleetTransportPurpose
}

export interface StoreTelemetryPayload {
  longitude: number
  latitude: number
  speed?: number
  heading?: number
}

export const useFleetTransportService = () => {
  const { $logisticsApi } = useNuxtApp()
  const endpoint = '/fleet-transports'

  const getFleetTransports = () =>
    $logisticsApi<ApiResponse<FleetTransport[]>>(endpoint)

  const getFleetTransportCreateOptions = (facilityId?: number) =>
    $logisticsApi<ApiResponse<any>>(`${endpoint}/create`, {
      params: facilityId ? { facilityId } : undefined,
    })

  const getCourierTasks = () =>
    $logisticsApi<ApiResponse<any[]>>(`${endpoint}/tasks`)

  const getFacilitySchedules = () =>
    $logisticsApi<ApiResponse<any[]>>(`${endpoint}/schedules`)

  const createFleetTransport = (payload: CreateFleetTransportPayload) =>
    $logisticsApi<ApiResponse<FleetTransport>>(endpoint, {
      method: 'POST',
      body: payload,
    })

  const getFleetTransportById = (id: number) =>
    $logisticsApi<ApiResponse<FleetTransport>>(`${endpoint}/${id}`)

  const updateFleetTransport = (id: number, payload: UpdateFleetTransportPayload) =>
    $logisticsApi<ApiResponse<FleetTransport>>(`${endpoint}/${id}`, {
      method: 'PUT',
      body: payload,
    })

  const deleteFleetTransport = (id: number) =>
    $logisticsApi<{ message: string }>(`${endpoint}/${id}`, {
      method: 'DELETE',
    })

  const departFleetTransport = (id: number) =>
    $logisticsApi<ApiResponse<FleetTransport>>(`${endpoint}/${id}/depart`, {
      method: 'PATCH',
    })

  const dispatchFleetTransport = (id: number) =>
    $logisticsApi<ApiResponse<FleetTransport>>(`${endpoint}/${id}/dispatch`, {
      method: 'PATCH',
    })

  const arriveFleetTransport = (id: number) =>
    $logisticsApi<ApiResponse<FleetTransport>>(`${endpoint}/${id}/arrive`, {
      method: 'PATCH',
    })

  const returnFleetTransport = (id: number) =>
    $logisticsApi<ApiResponse<FleetTransport>>(`${endpoint}/${id}/return`, {
      method: 'PATCH',
    })

  const offloadFleetTransport = (id: number) =>
    $logisticsApi<ApiResponse<FleetTransport>>(`${endpoint}/${id}/offload`, {
      method: 'PATCH',
    })

  const storeTelemetry = (id: number, payload: StoreTelemetryPayload) =>
    $logisticsApi<ApiResponse<any>>(`${endpoint}/${id}/telemetry`, {
      method: 'POST',
      body: payload,
    })

  return {
    getFleetTransports,
    getFleetTransportCreateOptions,
    getCourierTasks,
    getFacilitySchedules,
    createFleetTransport,
    getFleetTransportById,
    updateFleetTransport,
    deleteFleetTransport,
    departFleetTransport,
    dispatchFleetTransport,
    arriveFleetTransport,
    returnFleetTransport,
    offloadFleetTransport,
    storeTelemetry,
  }
}
