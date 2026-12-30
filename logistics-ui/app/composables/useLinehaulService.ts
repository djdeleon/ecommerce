export const useLinehaulService = () => {
  const config = useRuntimeConfig()
  const baseUrl = config.public.logisticsApi ?? 'http://localhost:8001'
  const apiBase = `${baseUrl}/api/v1`
  const module = 'linehauls'
  const apiBaseUrl = `${apiBase}/${module}`
  const { userToken } = useAuthService()

  const getHeaders = () => ({
    ...(userToken?.value ? { Authorization: `Bearer ${userToken.value}` } : {})
  })

  const getLinehauls = async () => {
    return await $fetch(apiBaseUrl, {
      method: 'GET',
      headers: getHeaders()
    })
  }

  const getLinehaulAllocateOptions = async () => {
    return await $fetch(`${apiBaseUrl}/allocate`, {
      method: 'GET',
      headers: getHeaders()
    })
  }

  const createLinehaul = async (payload: {
    connectedToFacilityId: number
    courierId?: number | null
    vehicleId: number
    scheduledTime: string
    containerBarcodeIds: number[]
  }) => {
    return await $fetch(apiBaseUrl, {
      method: 'POST',
      headers: getHeaders(),
      body: payload
    })
  }

  const getLinehaulByCode = async (code: string) => {
    return await $fetch(`${apiBaseUrl}/${code}`, {
      method: 'GET',
      headers: getHeaders()
    })
  }

  const updateLinehaul = async (
    code: string,
    payload: {
      networkLegId?: number
      status?: 'Scheduled' | 'InTransit' | 'Completed' | 'Cancelled'
      totalWeightGrams?: number
      totalVolumeCbm?: number
    }
  ) => {
    return await $fetch(`${apiBaseUrl}/${code}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: payload
    })
  }

  const deleteLinehaul = async (code: string) => {
    return await $fetch(`${apiBaseUrl}/${code}`, {
      method: 'DELETE',
      headers: getHeaders()
    })
  }

  return {
    getLinehauls,
    getLinehaulAllocateOptions,
    createLinehaul,
    getLinehaulByCode,
    updateLinehaul,
    deleteLinehaul
  }
}