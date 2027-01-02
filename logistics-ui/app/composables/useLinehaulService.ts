export type LinehaulStatus = 'Scheduled' | 'InTransit' | 'Completed' | 'Cancelled'

export interface Linehaul {
  id: number
  networkLegId: number
  fleetTransportId: number
  code: string
  status: LinehaulStatus
  createdAt: string
  updatedAt: string
}

export interface CreateLinehaulPayload {
  connectedToFacilityId: number
  courierId?: number
  vehicleId: number
  scheduledTime: string
  containerBarcodeIds: number[]
}

export interface UpdateLinehaulPayload {
  networkLegId?: number
  status?: LinehaulStatus
  totalWeightGrams?: number
  totalVolumeCbm?: number
}

export const useLinehaulService = () => {
  const { $logisticsApi } = useNuxtApp()
  const endpoint = '/linehauls'

  const getLinehauls = () =>
    $logisticsApi<ApiResponse<Linehaul[]>>(endpoint)

  const getLinehaulAllocateOptions = () =>
    $logisticsApi<ApiResponse<any>>(`${endpoint}/allocate`)

  const createLinehaul = (payload: CreateLinehaulPayload) =>
    $logisticsApi<ApiResponse<Linehaul>>(endpoint, {
      method: 'POST',
      body: payload,
    })

  const getLinehaulByCode = (code: string) =>
    $logisticsApi<ApiResponse<Linehaul>>(`${endpoint}/${code}`)

  const updateLinehaul = (code: string, payload: UpdateLinehaulPayload) =>
    $logisticsApi<ApiResponse<Linehaul>>(`${endpoint}/${code}`, {
      method: 'PUT',
      body: payload,
    })

  const deleteLinehaul = (code: string) =>
    $logisticsApi<{ message: string }>(`${endpoint}/${code}`, {
      method: 'DELETE',
    })

  return {
    getLinehauls,
    getLinehaulAllocateOptions,
    createLinehaul,
    getLinehaulByCode,
    updateLinehaul,
    deleteLinehaul,
  }
}
