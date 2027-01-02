export type ParcelStatus =
  | 'ReadyForPickup'
  | 'PickedUp'
  | 'DroppedAtOriginHub'
  | 'DepartedFromOriginHub'
  | 'ArrivedAtOriginHub'
  | 'ArrivedAtHub'
  | 'Offloaded'
  | 'Bagged'
  | 'InCargo'
  | 'DepartedFromHub'
  | 'ArrivedAtDestinationHub'
  | 'OutForDelivery'
  | 'Delivered'
  | 'FailedDelivery'
  | 'Rejected'

export type HandoffType = 'SenderDropoff' | 'CourierPickup'
export type ShippingServiceType = 'E' | 'R'

export interface Parcel {
  id: number
  trackingNumber: string
  customerId: number
  status: ParcelStatus
  weightGrams: number
  lengthCm: number
  widthCm: number
  heightCm: number
  declaredValue: number
  shippingServiceType: ShippingServiceType
  handoffType: HandoffType
  recipientName: string
  recipientPhone: string
  recipientAddress: string
  recipientBarangayId: number
  originFacilityId?: number
  createdAt?: string
  updatedAt?: string
}

export interface CreateParcelPayload {
  customerId: number
  weightGrams: number
  lengthCm: number
  widthCm: number
  heightCm: number
  declaredValue: number
  shippingServiceType: ShippingServiceType
  recipientName: string
  recipientPhone: string
  recipientAddress: string
  recipientBarangayId: number
  recipientCoordinates?: [number, number]
  handoffType: HandoffType
  originFacilityId: number
}

export interface ParcelReasonPayload {
  reason: string
}

export const useParcelService = () => {
  const { $logisticsApi } = useNuxtApp()
  const endpoint = '/parcels'

  const getLooseParcels = () =>
    $logisticsApi<ApiResponse<Parcel[]>>(`${endpoint}/loose`)

  const getParcelsByCustomerId = (customerId: string | number) =>
    $logisticsApi<ApiResponse<Parcel[]>>(`${endpoint}/${customerId}`)

  const createParcel = (payload: CreateParcelPayload) =>
    $logisticsApi<ApiResponse<Parcel>>(endpoint, {
      method: 'POST',
      body: payload,
    })

  const markAsReadyForPickup = (trackingNumber: string) =>
    $logisticsApi<ApiResponse<Parcel>>(`${endpoint}/${trackingNumber}/ready-for-pickup`, {
      method: 'PATCH',
    })

  const markAsPickedUp = (trackingNumber: string) =>
    $logisticsApi<ApiResponse<Parcel>>(`${endpoint}/${trackingNumber}/pick-up`, {
      method: 'PATCH',
    })

  const markAsDroppedAtOriginHub = (trackingNumber: string) =>
    $logisticsApi<ApiResponse<Parcel>>(`${endpoint}/${trackingNumber}/dropped-at-origin-hub`, {
      method: 'PATCH',
    })

  const markAsDepartedFromOriginHub = (trackingNumber: string) =>
    $logisticsApi<ApiResponse<Parcel>>(`${endpoint}/${trackingNumber}/departed-from-origin-hub`, {
      method: 'PATCH',
    })

  const markAsArrivedAtHub = (trackingNumber: string) =>
    $logisticsApi<ApiResponse<Parcel>>(`${endpoint}/${trackingNumber}/arrived-at-hub`, {
      method: 'PATCH',
    })

  const markAsOffloaded = (trackingNumber: string) =>
    $logisticsApi<ApiResponse<Parcel>>(`${endpoint}/${trackingNumber}/offload`, {
      method: 'PATCH',
    })

  const markAsBagged = (trackingNumber: string) =>
    $logisticsApi<ApiResponse<Parcel>>(`${endpoint}/${trackingNumber}/bagged`, {
      method: 'PATCH',
    })

  const markAsInCargo = (trackingNumber: string) =>
    $logisticsApi<ApiResponse<Parcel>>(`${endpoint}/${trackingNumber}/in-cargo`, {
      method: 'PATCH',
    })

  const markAsDepartedFromHub = (trackingNumber: string) =>
    $logisticsApi<ApiResponse<Parcel>>(`${endpoint}/${trackingNumber}/departed-from-hub`, {
      method: 'PATCH',
    })

  const markAsArrivedAtDestinationHub = (trackingNumber: string) =>
    $logisticsApi<ApiResponse<Parcel>>(`${endpoint}/${trackingNumber}/arrived-at-destination-hub`, {
      method: 'PATCH',
    })

  const markAsOutForDelivery = (trackingNumber: string) =>
    $logisticsApi<ApiResponse<Parcel>>(`${endpoint}/${trackingNumber}/out-for-delivery`, {
      method: 'PATCH',
    })

  const markAsDelivered = (trackingNumber: string) =>
    $logisticsApi<ApiResponse<Parcel>>(`${endpoint}/${trackingNumber}/deliver`, {
      method: 'PATCH',
    })

  const markAsFailedDelivery = (trackingNumber: string, payload: ParcelReasonPayload) =>
    $logisticsApi<ApiResponse<Parcel>>(`${endpoint}/${trackingNumber}/failed-delivery`, {
      method: 'PATCH',
      body: payload,
    })

  const markAsRejected = (trackingNumber: string, payload: ParcelReasonPayload) =>
    $logisticsApi<ApiResponse<Parcel>>(`${endpoint}/${trackingNumber}/rejected`, {
      method: 'PATCH',
      body: payload,
    })

  const assignParcelToBag = (trackingNumber: string, containerBarcodeId: string | number) =>
    $logisticsApi<ApiResponse<Parcel>>(`${endpoint}/${trackingNumber}/bag/${containerBarcodeId}`, {
      method: 'PATCH',
    })

  const assignParcelToDelivery = (trackingNumber: string, deliveryId: string | number) =>
    $logisticsApi<ApiResponse<Parcel>>(`${endpoint}/${trackingNumber}/delivery/${deliveryId}`, {
      method: 'PATCH',
    })

  return {
    getLooseParcels,
    getParcelsByCustomerId,
    createParcel,
    markAsReadyForPickup,
    markAsPickedUp,
    markAsDroppedAtOriginHub,
    markAsDepartedFromOriginHub,
    markAsArrivedAtHub,
    markAsOffloaded,
    markAsBagged,
    markAsInCargo,
    markAsDepartedFromHub,
    markAsArrivedAtDestinationHub,
    markAsOutForDelivery,
    markAsDelivered,
    markAsFailedDelivery,
    markAsRejected,
    assignParcelToBag,
    assignParcelToDelivery,
  }
}
