import type { Container } from '~/composables/useContainerService'

export type ContainerBarcodeStatus =
  | 'Open'
  | 'Full'
  | 'Sealed'
  | 'InCargo'
  | 'Delivered'
  | 'Unbagged'

export interface ContainerBarcode {
  id: number
  code: string
  containerId: number
  container?: Container
  sortingBatchId?: number
  fleetTransportId?: number
  status: ContainerBarcodeStatus
  totalWeightGrams: number
  totalVolumeCbm: number
  totalDeclaredValue: number
  totalParcels: number
  createdAt: string
  updatedAt: string
}

export interface CreateContainerBarcodePayload {
  code: string
  containerId: number
  sortingBatchId?: number
  fleetTransportId?: number
  status: ContainerBarcodeStatus
  totalWeightGrams: number
  totalVolumeCbm: number
  totalDeclaredValue: number
  totalParcels: number
}

export type UpdateContainerBarcodePayload = Partial<CreateContainerBarcodePayload>

export const useContainerBarcodeService = () => {
  const { $logisticsApi } = useNuxtApp()
  const endpoint = '/container-barcodes'

  const getContainerBarcodes = () =>
    $logisticsApi<ApiResponse<ContainerBarcode[]>>(endpoint)

  const createContainerBarcode = (payload: CreateContainerBarcodePayload) =>
    $logisticsApi<ApiResponse<ContainerBarcode>>(endpoint, {
      method: 'POST',
      body: payload,
    })

  const getContainerBarcodeById = (id: number) =>
    $logisticsApi<ApiResponse<ContainerBarcode>>(`${endpoint}/${id}`)

  const updateContainerBarcode = (
    id: number,
    payload: UpdateContainerBarcodePayload
  ) =>
    $logisticsApi<ApiResponse<ContainerBarcode>>(`${endpoint}/${id}`, {
      method: 'PUT',
      body: payload,
    })

  const deleteContainerBarcode = (id: number) =>
    $logisticsApi<ApiResponse<ContainerBarcode>>(`${endpoint}/${id}`, {
      method: 'DELETE',
    })

  const markContainerBarcodeFull = (id: number) =>
    $logisticsApi<ApiResponse<ContainerBarcode>>(`${endpoint}/${id}/full`, {
      method: 'PATCH',
    })

  const sealContainerBarcode = (id: number) =>
    $logisticsApi<ApiResponse<ContainerBarcode>>(`${endpoint}/${id}/seal`, {
      method: 'PATCH',
    })

  const loadContainerBarcodeInCargo = (id: number) =>
    $logisticsApi<ApiResponse<ContainerBarcode>>(`${endpoint}/${id}/in-cargo`, {
      method: 'PATCH',
    })

  const deliverContainerBarcode = (id: number) =>
    $logisticsApi<ApiResponse<ContainerBarcode>>(`${endpoint}/${id}/deliver`, {
      method: 'PATCH',
    })

  const unbagContainerBarcode = (id: number) =>
    $logisticsApi<ApiResponse<ContainerBarcode>>(`${endpoint}/${id}/unbag`, {
      method: 'PATCH',
    })

  const getContainerBarcodeLabel = (id: number) =>
    $logisticsApi<string>(`${endpoint}/${id}/label`, {
      responseType: 'text',
    })

  return {
    getContainerBarcodes,
    createContainerBarcode,
    getContainerBarcodeById,
    updateContainerBarcode,
    deleteContainerBarcode,
    markContainerBarcodeFull,
    sealContainerBarcode,
    loadContainerBarcodeInCargo,
    deliverContainerBarcode,
    unbagContainerBarcode,
    getContainerBarcodeLabel,
  }
}
