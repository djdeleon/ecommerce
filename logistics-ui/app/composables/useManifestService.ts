export interface CreateManifestPayload {
  sectorId: number
  vehicleId: number
  courierId?: number | null
  scheduledTime: string
  parcelIds: number[]
}

export interface UpdateManifestPayload {
  status?: string
  totalWeightGrams?: number
  totalVolumeCbm?: number
  totalDeclaredValue?: number
  totalParcels?: number
}

export interface AllocateManifestPayload {
  sectorId: number
  vehicleId: number
}

export const useManifestService = () => {
  const { $logisticsApi } = useNuxtApp()
  const endpoint = '/manifests'

  const getManifests = () => 
    $logisticsApi(endpoint)

  const getManifestCreateOptions = () => 
    $logisticsApi(`${endpoint}/create`)

  const createManifest = (payload: CreateManifestPayload) => 
    $logisticsApi(endpoint, { method: 'POST', body: payload })

  const getManifestByCode = (code: string) => 
    $logisticsApi(`${endpoint}/${code}`)

  const updateManifest = (code: string, payload: UpdateManifestPayload) => 
    $logisticsApi(`${endpoint}/${code}`, { method: 'PUT', body: payload })

  const deleteManifest = (code: string) => 
    $logisticsApi(`${endpoint}/${code}`, { method: 'DELETE' })

  const accumulateManifest = (code: string) => 
    $logisticsApi(`${endpoint}/${code}/accumulate`, { method: 'PATCH' })

  const completeManifest = (code: string) => 
    $logisticsApi(`${endpoint}/${code}/complete`, { method: 'PATCH' })

  const cancelManifest = (code: string) => 
    $logisticsApi(`${endpoint}/${code}/cancel`, { method: 'PATCH' })

  const allocateManifest = (payload: AllocateManifestPayload) => 
    $logisticsApi(`${endpoint}/allocate`, { method: 'POST', body: payload })

  return {
    getManifests,
    getManifestCreateOptions,
    createManifest,
    getManifestByCode,
    updateManifest,
    deleteManifest,
    accumulateManifest,
    completeManifest,
    cancelManifest,
    allocateManifest
  }
}
