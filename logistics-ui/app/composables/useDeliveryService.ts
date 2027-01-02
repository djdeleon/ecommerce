export type DeliveryStatus = 'Scheduled' | 'Distributing' | 'Completed' | 'Cancelled'

export interface Delivery {
  id: number
  sectorId: number
  fleetTransportId: number
  code: string
  status: DeliveryStatus
  totalWeightGrams: number
  totalVolumeCbm: number
  createdAt: string
  updatedAt: string
}

export interface CreateDeliveryPayload {
  sectorId: number
  courierId?: number
  vehicleId: number
  scheduledTime: string
}

export interface UpdateDeliveryPayload {
  sectorId?: number
  status?: DeliveryStatus
  totalWeightGrams?: number
  totalVolumeCbm?: number
}

export interface CancelDeliveryPayload {
  reason?: string
}

export interface AllocateDeliveryPayload {
  sectorId: number
  vehicleId: number
}

export const useDeliveryService = () => {
  const { $logisticsApi } = useNuxtApp()
  const endpoint = '/deliveries'

  const getDeliveries = () =>
    $logisticsApi<ApiResponse<any>>(endpoint)

  const getDeliveryCreateOptions = () =>
    $logisticsApi<ApiResponse<any>>(`${endpoint}/create`)

  const createDelivery = (payload: CreateDeliveryPayload) =>
    $logisticsApi<ApiResponse<Delivery>>(endpoint, {
      method: 'POST',
      body: payload,
    })

  const getDeliveryByCode = (code: string) =>
    $logisticsApi<ApiResponse<Delivery>>(`${endpoint}/${code}`)

  const updateDelivery = (code: string, payload: UpdateDeliveryPayload) =>
    $logisticsApi<ApiResponse<Delivery>>(`${endpoint}/${code}`, {
      method: 'PUT',
      body: payload,
    })

  const deleteDelivery = (code: string) =>
    $logisticsApi<{ message: string }>(`${endpoint}/${code}`, {
      method: 'DELETE',
    })

  const distributeDelivery = (code: string) =>
    $logisticsApi<ApiResponse<Delivery>>(`${endpoint}/${code}/distribute`, {
      method: 'PATCH',
    })

  const completeDelivery = (code: string) =>
    $logisticsApi<ApiResponse<Delivery>>(`${endpoint}/${code}/complete`, {
      method: 'PATCH',
    })

  const cancelDelivery = (code: string, payload?: CancelDeliveryPayload) =>
    $logisticsApi<ApiResponse<Delivery>>(`${endpoint}/${code}/cancel`, {
      method: 'PATCH',
      body: payload,
    })

  const allocateDelivery = (payload: AllocateDeliveryPayload) =>
    $logisticsApi<ApiResponse<any>>(`${endpoint}/allocate`, {
      method: 'POST',
      body: payload,
    })

  return {
    getDeliveries,
    getDeliveryCreateOptions,
    createDelivery,
    getDeliveryByCode,
    updateDelivery,
    deleteDelivery,
    distributeDelivery,
    completeDelivery,
    cancelDelivery,
    allocateDelivery,
  }
}
