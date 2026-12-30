export const useDeliveryService = () => {
  const config = useRuntimeConfig()
  const baseUrl = config.public.logisticsApi ?? 'http://localhost:8001'
  const apiBase = `${baseUrl}/api/v1`
  const module = 'deliveries'
  const apiBaseUrl = `${apiBase}/${module}`
  const { userToken } = useAuthService()

  const getHeaders = () => ({
    ...(userToken?.value ? { Authorization: `Bearer ${userToken.value}` } : {})
  })

  const getDeliveries = async () => {
    return await $fetch(apiBaseUrl, {
      method: 'GET',
      headers: getHeaders()
    })
  }

  const getDeliveryCreateOptions = async () => {
    return await $fetch(`${apiBaseUrl}/create`, {
      method: 'GET',
      headers: getHeaders()
    })
  }

  const createDelivery = async (payload: {
    sectorId: number
    courierId?: number | null
    vehicleId: number
    scheduledTime: string
  }) => {
    return await $fetch(apiBaseUrl, {
      method: 'POST',
      headers: getHeaders(),
      body: payload
    })
  }

  const getDeliveryByCode = async (code: string) => {
    return await $fetch(`${apiBaseUrl}/${code}`, {
      method: 'GET',
      headers: getHeaders()
    })
  }

  const updateDelivery = async (
    code: string,
    payload: {
      sectorId?: number
      status?: 'Scheduled' | 'Distributing' | 'Completed' | 'Cancelled'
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

  const deleteDelivery = async (code: string) => {
    return await $fetch(`${apiBaseUrl}/${code}`, {
      method: 'DELETE',
      headers: getHeaders()
    })
  }

  const distributeDelivery = async (code: string) => {
    return await $fetch(`${apiBaseUrl}/${code}/distribute`, {
      method: 'PATCH',
      headers: getHeaders()
    })
  }

  const completeDelivery = async (code: string) => {
    return await $fetch(`${apiBaseUrl}/${code}/complete`, {
      method: 'PATCH',
      headers: getHeaders()
    })
  }

  const cancelDelivery = async (code: string, payload?: { reason?: string }) => {
    return await $fetch(`${apiBaseUrl}/${code}/cancel`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: payload
    })
  }

  const allocateDelivery = async (payload: {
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
    getDeliveries,
    getDeliveryCreateOptions,
    createDelivery,
    getDeliveryByCode,
    updateDelivery,
    deleteDelivery,
    distributeDelivery,
    completeDelivery,
    cancelDelivery,
    allocateDelivery
  }
}