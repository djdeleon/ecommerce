export const useFleetTransportService = () => {
  const config = useRuntimeConfig()
  const baseUrl = config.public.logisticsApi ?? 'http://localhost:8001'
  const apiBase = `${baseUrl}/api/v1`
  const module = 'fleet-transports'
  const apiBaseUrl = `${apiBase}/${module}`
  const { userToken } = useAuthService()

  const getHeaders = () => ({
    ...(userToken?.value ? { Authorization: `Bearer ${userToken.value}` } : {})
  })

  const getFleetTransports = async () => {
    return await $fetch(apiBaseUrl, {
      method: 'GET',
      headers: getHeaders()
    })
  }

  const getFleetTransportCreateOptions = async (facilityId?: number) => {
    return await $fetch(`${apiBaseUrl}/create`, {
      method: 'GET',
      headers: getHeaders(),
      params: facilityId ? { facilityId } : undefined
    })
  }

  const getCourierTasks = async () => {
    return await $fetch(`${apiBaseUrl}/tasks`, {
      method: 'GET',
      headers: getHeaders()
    })
  }

  const getFacilitySchedules = async () => {
    return await $fetch(`${apiBaseUrl}/schedules`, {
      method: 'GET',
      headers: getHeaders()
    })
  }

  const createFleetTransport = async (payload: {
    courierId?: number | null
    vehicleId: number
    networkLegId?: number | null
    scheduledFor?: 'Manifest' | 'Linehaul' | 'Delivery'
    scheduledTime: string
    masterBagIds?: number[]
  }) => {
    return await $fetch(apiBaseUrl, {
      method: 'POST',
      headers: getHeaders(),
      body: payload
    })
  }

  const getFleetTransportById = async (id: number) => {
    return await $fetch(`${apiBaseUrl}/${id}`, {
      method: 'GET',
      headers: getHeaders()
    })
  }

  // PUT /api/v1/fleet-transports/:id
  const updateFleetTransport = async (
    id: number,
    payload: {
      courierId?: number | null
      vehicleId?: number
      networkLegId?: number | null
      scheduledTime?: string
      scheduledFor?: 'Manifest' | 'Linehaul' | 'Delivery'
    }
  ) => {
    return await $fetch(`${apiBaseUrl}/${id}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: payload
    })
  }

  const deleteFleetTransport = async (id: number) => {
    return await $fetch(`${apiBaseUrl}/${id}`, {
      method: 'DELETE',
      headers: getHeaders()
    })
  }

  const departFleetTransport = async (id: number) => {
    return await $fetch(`${apiBaseUrl}/${id}/depart`, {
      method: 'PATCH',
      headers: getHeaders()
    })
  }

  const dispatchFleetTransport = async (id: number) => {
    return await $fetch(`${apiBaseUrl}/${id}/dispatch`, {
      method: 'PATCH',
      headers: getHeaders()
    })
  }

  const arriveFleetTransport = async (id: number) => {
    return await $fetch(`${apiBaseUrl}/${id}/arrive`, {
      method: 'PATCH',
      headers: getHeaders()
    })
  }

  const returnFleetTransport = async (id: number) => {
    return await $fetch(`${apiBaseUrl}/${id}/return`, {
      method: 'PATCH',
      headers: getHeaders()
    })
  }

  const offloadFleetTransport = async (id: number) => {
    return await $fetch(`${apiBaseUrl}/${id}/offload`, {
      method: 'PATCH',
      headers: getHeaders()
    })
  }

  const storeTelemetry = async (
    id: number,
    payload: {
      longitude: number
      latitude: number
      speed?: number
      heading?: number
    }
  ) => {
    return await $fetch(`${apiBaseUrl}/${id}/telemetry`, {
      method: 'POST',
      headers: getHeaders(),
      body: payload
    })
  }

  return {
    getFleetTransports,
    getFleetTransportCreateOptions,
    getCourierTasks,
    getFacilitySchedules,
    createFleetTransport,
    getFleetTransportById,
    updateFleetTransport,
    deleteFleetTransport,
    departFleetTransport,
    dispatchFleetTransport,
    arriveFleetTransport,
    returnFleetTransport,
    offloadFleetTransport,
    storeTelemetry
  }
}