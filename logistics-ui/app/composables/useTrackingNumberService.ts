export interface TrackingNumber {
  id: number
  trackingNumber: string
  isUsed?: boolean
  clientId?: number | null
  createdAt?: string
  updatedAt?: string
}

export interface GenerateTrackingNumbersPayload {
  size: number
}

export const useTrackingNumberService = () => {
  const { $logisticsApi } = useNuxtApp()
  const endpoint = '/tracking-numbers'

  const getTrackingNumbers = () =>
    $logisticsApi<ApiResponse<TrackingNumber[]>>(endpoint)

  const getTrackingNumberByNumber = (number: string) =>
    $logisticsApi<ApiResponse<TrackingNumber>>(`${endpoint}/${number}`)

  const generateTrackingNumbers = (
    payload: GenerateTrackingNumbersPayload,
    apiKey?: string
  ) =>
    $logisticsApi<ApiResponse<TrackingNumber[]>>(endpoint, {
      method: 'POST',
      body: payload,
      headers: apiKey ? { 'x-api-key': apiKey } : undefined,
    })

  return {
    getTrackingNumbers,
    getTrackingNumberByNumber,
    generateTrackingNumbers,
  }
}
