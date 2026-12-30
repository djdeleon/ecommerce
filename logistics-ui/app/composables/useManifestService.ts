export const useManifestService = () => {
  const config = useRuntimeConfig()
  const baseUrl = config.public.logisticsApi ?? 'http://localhost:8001'
  const apiBase = `${baseUrl}/api/v1`
  const module = 'manifests'
  const apiBaseUrl = `${apiBase}/${module}`
  const { userToken } = useAuthService()

  const getHeaders = () => ({
    ...(userToken?.value ? { Authorization: `Bearer ${userToken.value}` } : {})
  })

  const getManifests = async () => {
    return await $fetch(apiBaseUrl, {
      method: 'GET',
      headers: getHeaders()
    })
  }

  const getManifestCreateOptions = async () => {
    return await $fetch(`${apiBaseUrl}/create`, {
      method: 'GET',
      headers: getHeaders()
    })
  }

const createManifest = async (payload: {
    sectorId: number
    vehicleId: number
    courierId?: number | null
    scheduledTime: string
    parcelIds: number[]
  }) => {
    return await $fetch(apiBaseUrl, {
      method: 'POST',
      headers: getHeaders(),
      body: payload
    })
  }

  const getManifestByCode = async (code: string) => {
    return await $fetch(`${apiBaseUrl}/${code}`, {
      method: 'GET',
      headers: getHeaders(),
    })
  }

  const updateManifest = async (
    code: string,
    payload: {
      status?: string
      totalWeightGrams?: number
      totalVolumeCbm?: number
      totalDeclaredValue?: number
      totalParcels?: number
    }
  ) => {
    return await $fetch(`${apiBaseUrl}/${code}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: payload
    })
  }

  const deleteManifest = async (code: string) => {
    return await $fetch(`${apiBaseUrl}/${code}`, {
      method: 'DELETE',
      headers: getHeaders(),
    })
  }

  const accumulateManifest = async (code: string) => {
    return await $fetch(`${apiBaseUrl}/${code}/accumulate`, {
      method: 'PATCH',
      headers: getHeaders(),
    })
  }

  const completeManifest = async (code: string) => {
    return await $fetch(`${apiBaseUrl}/${code}/complete`, {
      method: 'PATCH',
      headers: getHeaders(),
    })
  }

  const cancelManifest = async (code: string) => {
    return await $fetch(`${apiBaseUrl}/${code}/cancel`, {
      method: 'PATCH',
      headers: getHeaders(),
    })
  }

  const allocateManifest = async (payload: {
    sectorId: number
    vehicleId: number
  }) => {
    return await $fetch(`${apiBaseUrl}/allocate`, {
      method: 'POST',
      headers: getHeaders(),
      body: payload
    })
  }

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