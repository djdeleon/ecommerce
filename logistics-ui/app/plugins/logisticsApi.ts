export default defineNuxtPlugin(() => {
  const config = useRuntimeConfig()
  const { userToken } = useAuthService()

  const baseUrl = config.public.logisticsApi ?? 'http://localhost:8001'

  const logisticsApi = $fetch.create({
    baseURL: `${baseUrl}/api/v1`,
    onRequest({ options }) {
      if (userToken?.value) {
        options.headers.set('Authorization', `Bearer ${userToken.value}`)
      }
    },
    onResponseError({ response, options }) {
      if ((options as any).skipErrorToast) return

      const toast = useToast()

      const message =
        response._data?.message ||
        response._data?.error ||
        response.statusText ||
        'An unexpected error occurred.'

      if (response.status === 401 && !response.url.includes('/users/login')) {
        const { logout } = useAuthService()
        toast.add({
          title: 'Session Expired',
          description: 'Please log in again to continue.',
          color: 'error',
          icon: 'i-lucide-lock',
        })
        logout()
        return
      }

      if (response.status === 422) {
        toast.add({
          title: 'Validation Error',
          description: message,
          color: 'warning',
          icon: 'i-lucide-alert-triangle',
        })
        return
      }

      toast.add({
        title: `Request Failed (${response.status})`,
        description: message,
        color: 'error',
        icon: 'i-lucide-circle-x',
      })
    },
  })

  return {
    provide: {
      logisticsApi,
    },
  }
})
