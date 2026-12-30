export const useParcelService = () => {
  const config = useRuntimeConfig()
  const baseUrl = config.public.logisticsApi ?? 'http://localhost:8001'
  const apiBase = `${baseUrl}/api/v1`
  const module = 'parcels'
  const apiBaseUrl = `${apiBase}/${module}`
  const { userToken } = useAuthService()

  const getHeaders = () => ({
    ...(userToken?.value ? { Authorization: `Bearer ${userToken.value}` } : {})
  })

  const getParcelsByCustomerId = async (customerId: string) => {
    return await $fetch(`${apiBaseUrl}/${customerId}`, {
      method: 'GET',
      headers: getHeaders()
    })
  }

  const getLooseParcels = async () => {
    return await $fetch(`${apiBase}/parcels/loose`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${userToken.value}`
      }
    })
  }

  const markAsReadyForPickup = async (trackingNumber: string) => {
    return await $fetch(`${apiBaseUrl}/${trackingNumber}/ready-for-pickup`, {
      method: 'PATCH',
      headers: getHeaders()
    })
  }

  const markAsPickedUp = async (trackingNumber: string) => {
    return await $fetch(`${apiBaseUrl}/${trackingNumber}/pick-up`, {
      method: 'PATCH',
      headers: getHeaders()
    })
  }

  const markAsDelivered = async (trackingNumber: string) => {
    return await $fetch(`${apiBaseUrl}/${trackingNumber}/delivered`, {
      method: 'PATCH',
    })
  }

  return { getParcelsByCustomerId, getLooseParcels, markAsReadyForPickup, markAsPickedUp, markAsDelivered }
}