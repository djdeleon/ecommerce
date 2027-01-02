<script setup>
const isDev = import.meta.dev
const { loginUser, setUser } = useAuthService()
const router = useRouter()
const toast = useToast()

const switching = ref(false)

const devAccounts = [
  { label: 'Admin Marikina', email: 'admin-mar@example.com', password: 'secretPassword123' },
  { label: 'Courier Marikina', email: 'crr-mar-motor1@example.com', password: 'secretPassword123' },
  { label: 'Admin Manila', email: 'admin-mnl@example.com', password: 'secretPassword123' },
  { label: 'Courier Manila', email: 'crr-mnl-van1@example.com', password: 'secretPassword123' }
]

const switchAccount = async (account) => {
  if (switching.value) return
  switching.value = true

  try {
    const response = await loginUser({
      email: account.email,
      password: account.password
    })

    setUser(response.data)

    const user = response.data.user
    toast.add({
      title: `Switched to ${account.label}`,
      description: `${user.email} (${user.role})`,
      color: 'success'
    })

    if (user.role === 'Courier') {
      await router.push('/courier')
    } else if (user.role === 'Customer') {
      await router.push('/')
    } else if (user.role === 'Manager') {
      await router.push('/manager/dashboard')
    } else {
      await router.push('/admin/dashboard')
    }
  } catch (error) {
    toast.add({
      title: 'Switch Failed',
      description: error.data?.message || 'Could not switch account.',
      color: 'error'
    })
  } finally {
    switching.value = false
  }
}
</script>

<template>
  <div v-if="isDev" class="fixed bottom-4 right-4 z-50">
    <UDropdownMenu :items="[
      devAccounts.map((acc) => ({
        label: acc.label,
        icon: 'i-lucide-user-check',
        onSelect: () => switchAccount(acc)
      }))
    ]">
      <UButton color="neutral" variant="subtle" size="xs" icon="i-lucide-arrow-left-right" :loading="switching"
        class="shadow-lg">
        Switch Account
      </UButton>
    </UDropdownMenu>
  </div>
</template>
