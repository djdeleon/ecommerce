<script setup lang="ts">
import type { DropdownMenuItem, NavigationMenuItem } from '@nuxt/ui'

const { user, loadUser, logout } = useAuthService()

loadUser()

const userButtonProps = computed(() => ({
  name: user.value ? `${user.value.firstName} ${user.value.lastName}` : 'Guest',
  avatar: {
    src: 'https://github.com/benjamincanac.png',
    alt: user.value?.firstName || 'User'
  }
}))

const open = ref(true)

const colorMode = useColorMode()

const headerActions = useState('headerActions', () => null)
const route = useRoute()
const pageTitle = computed(() => (route.meta.title as string) || 'Dashboard')

const teams = ref([
  {
    label: 'Nuxt',
    avatar: {
      src: 'https://github.com/nuxt.png',
      alt: 'Nuxt'
    }
  },
  {
    label: 'Vue',
    avatar: {
      src: 'https://github.com/vuejs.png',
      alt: 'Vue'
    }
  },
  {
    label: 'UnJS',
    avatar: {
      src: 'https://github.com/unjs.png',
      alt: 'UnJS'
    }
  }
])
const selectedTeam = ref(teams.value[0])

const teamsItems = computed<DropdownMenuItem[][]>(() => {
  return [
    teams.value.map((team, index) => ({
      ...team,
      kbds: ['meta', String(index + 1)],
      onSelect() {
        selectedTeam.value = team
      }
    })),
    [
      {
        label: 'Create team',
        icon: 'i-lucide-circle-plus'
      }
    ]
  ]
})

function getItems(state: 'collapsed' | 'expanded') {
  if (user.value?.role === 'Manager') {
    const assignedFacilityId = user.value.assignedFacilityId

    return [
      {
        label: 'Dashboard',
        icon: 'i-lucide-layout-dashboard',
        to: '/manager/dashboard',
      },
      {
        label: 'Parcels',
        icon: 'i-lucide-package',
        defaultOpen: true,
        children:
          state === 'expanded'
            ? [
              {
                label: 'Manifests',
                icon: 'i-lucide-file-text',
                to: '/manager/parcels/manifests'
              },
              {
                label: 'Deliveries',
                icon: 'i-lucide-truck',
                to: '/manager/parcels/deliveries'
              },
              {
                label: 'Journey & Map',
                icon: 'i-lucide-map-pinned',
                to: '/manager/parcels/journey'
              }
            ]
            : []
      },
      {
        label: 'Couriers',
        icon: 'i-lucide-users',
        defaultOpen: true,
        children:
          state === 'expanded'
            ? [
              {
                label: 'Schedules',
                icon: 'i-lucide-calendar-days',
                to: '/manager/couriers/schedules'
              }
            ]
            : []
      },
      {
        label: 'Sortation Hub',
        icon: 'i-lucide-boxes',
        defaultOpen: true,
        children:
          state === 'expanded'
            ? [
              {
                label: 'Conveyor & Tunnel Scan',
                icon: 'i-lucide-scan',
                to: '/manager/sortation'
              }
            ]
            : []
      },
    ] satisfies NavigationMenuItem[]
  }

  if (user.value?.role === 'Customer') {
    return [
      {
        label: 'Dashboard',
        icon: 'i-lucide-layout-dashboard',
        to: '/',
      },
      {
        label: 'Parcels',
        icon: 'i-lucide-package',
        to: '/parcels',
      },
    ]
  }

  return [
    {
      label: 'Dashboard',
      icon: 'i-lucide-layout-dashboard',
      to: '/admin/dashboard',
    },
    {
      label: 'Users',
      icon: 'i-lucide-users',
      to: '/admin/users',
    },
    {
      label: 'Clients',
      icon: 'i-lucide-shield-check',
      to: '/admin/clients',
    },
    {
      label: 'Fleet Transports',
      icon: 'i-lucide-navigation',
      to: '/admin/fleet-transports'
    },
    {
      label: 'Manifests',
      icon: 'i-lucide-file-text',
      to: '/admin/manifests'
    },
    {
      label: 'Linehauls',
      icon: 'i-lucide-milestone',
      to: '/admin/linehauls'
    },
    {
      label: 'Backhauls',
      icon: 'i-lucide-milestone',
      to: '/admin/backhauls'
    },
    {
      label: 'Deliveries',
      icon: 'i-lucide-truck',
      to: '/admin/deliveries'
    },
    {
      label: 'Managers',
      icon: 'i-lucide-user-cog',
      to: '/admin/managers',
    },
    {
      label: 'Network Infrastructures',
      icon: 'i-lucide-network',
      defaultOpen: true,
      children:
        state === 'expanded'
          ? [
            {
              label: 'Facilities',
              icon: 'i-lucide-warehouse',
              to: '/admin/network-infrastructures/facilities'
            },
            {
              label: 'Sectors',
              icon: 'i-lucide-map',
              to: '/admin/network-infrastructures/sectors'
            },
            {
              label: 'Network Legs',
              icon: 'i-lucide-git-commit-horizontal',
              to: '/admin/network-infrastructures/network-legs'
            }
          ]
          : []
    },
    {
      label: 'Fulfillment & Sortation',
      icon: 'i-lucide-boxes',
      defaultOpen: true,
      children:
        state === 'expanded'
          ? [
            {
              label: 'Sortation Batches',
              icon: 'i-lucide-layers',
              to: '/admin/fulfillment-sortation/sorting-batches'
            },
            {
              label: 'Conveyor & Tunnel Scan',
              icon: 'i-lucide-scan',
              to: '/admin/fulfillment-sortation/conveyor'
            },
            {
              label: 'Manual Sort & Bagging',
              icon: 'i-lucide-package-plus',
              to: '/admin/fulfillment-sortation/manual-sort'
            }
          ]
          : []
    },
    {
      label: 'Utilities',
      icon: 'i-lucide-wrench',
      defaultOpen: true,
      children:
        state === 'expanded'
          ? [
            {
              label: 'Container Profiles',
              icon: 'i-lucide-box-select',
              to: '/admin/utilities/container-profiles'
            },
            {
              label: 'Containers',
              icon: 'i-lucide-package-2',
              to: '/admin/utilities/containers'
            },
            {
              label: 'Container Barcodes',
              icon: 'i-lucide-scan-barcode',
              to: '/admin/utilities/container-barcodes'
            }
          ]
          : []
    },
    {
      label: 'Tracking Numbers',
      icon: 'i-lucide-barcode',
      to: '/admin/tracking-numbers',
    },
    {
      label: 'Parcels',
      icon: 'i-lucide-package',
      to: '/admin/parcels'
    },
    {
      label: 'Vehicles',
      icon: 'i-lucide-car',
      defaultOpen: true,
      children:
        state === 'expanded'
          ? [
            {
              label: 'Vehicle Profiles',
              icon: 'i-lucide-file-cog',
              to: '/admin/vehicles/vehicle-profiles'
            },
            {
              label: 'Physical Vehicles',
              icon: 'i-lucide-truck',
              to: '/admin/vehicles/physical-vehicles'
            }
          ]
          : []
    },
    {
      label: 'Settings',
      icon: 'i-lucide-settings',
      defaultOpen: true,
      children:
        state === 'expanded'
          ? [
            {
              label: 'General',
              icon: 'i-lucide-sliders',
              to: '/admin/settings/general'
            },
            {
              label: 'Team',
              icon: 'i-lucide-users-2',
              to: '/admin/settings/team'
            },
            {
              label: 'Billing',
              icon: 'i-lucide-credit-card',
              to: '/admin/settings/billing'
            }
          ]
          : []
    }
  ] satisfies NavigationMenuItem[]
}

const userItems = computed<DropdownMenuItem[][]>(() => [
  [
    {
      label: 'Profile',
      icon: 'i-lucide-user'
    },
    {
      label: 'Billing',
      icon: 'i-lucide-credit-card'
    },
    {
      label: 'Settings',
      icon: 'i-lucide-settings',
      to: '/settings'
    }
  ],
  [
    {
      label: 'Appearance',
      icon: 'i-lucide-sun-moon',
      children: [
        {
          label: 'Light',
          icon: 'i-lucide-sun',
          type: 'checkbox',
          checked: colorMode.value === 'light',
          onUpdateChecked(checked: boolean) {
            if (checked) {
              colorMode.preference = 'light'
            }
          },
          onSelect(e: Event) {
            e.preventDefault()
          }
        },
        {
          label: 'Dark',
          icon: 'i-lucide-moon',
          type: 'checkbox',
          checked: colorMode.value === 'dark',
          onUpdateChecked(checked: boolean) {
            if (checked) {
              colorMode.preference = 'dark'
            }
          },
          onSelect(e: Event) {
            e.preventDefault()
          }
        }
      ]
    }
  ],
  [
    {
      label: 'GitHub',
      icon: 'i-simple-icons-github',
      to: 'https://github.com/nuxt/ui',
      target: '_blank'
    },
    {
      label: 'Log out',
      icon: 'i-lucide-log-out',
      onSelect: logout
    }
  ]
])

defineShortcuts(extractShortcuts(teamsItems.value))
</script>

<template>
  <div class="flex min-h-screen w-full bg-gray-900 text-gray-100">
    <USidebar v-model:open="open" mode="modal" collapsible="icon" rail :title="pageTitle" :ui="{
      container: 'h-full',
      inner: 'bg-elevated/25 divide-transparent',
      body: 'py-0'
    }">
      <!-- <template #header>
        <UDropdownMenu :items="teamsItems" :content="{ align: 'start', collisionPadding: 12 }"
          :ui="{ content: 'w-(--reka-dropdown-menu-trigger-width) min-w-48' }">
          <UButton v-bind="selectedTeam" trailing-icon="i-lucide-chevrons-up-down" color="neutral" variant="ghost"
            square class="w-full data-[state=open]:bg-elevated overflow-hidden" :ui="{
              trailingIcon: 'text-dimmed ms-auto'
            }" />
        </UDropdownMenu>
      </template> -->

      <template #default="{ state }">
        <UNavigationMenu :key="state" :items="getItems(state)" orientation="vertical"
          :ui="{ link: 'p-1.5 overflow-hidden' }" />
      </template>

      <template #footer>
        <UDropdownMenu :items="userItems" :content="{ align: 'center', collisionPadding: 12 }"
          :ui="{ content: 'w-(--reka-dropdown-menu-trigger-width) min-w-48' }">
          <UButton v-bind="userButtonProps" :label="userButtonProps.name" trailing-icon="i-lucide-chevrons-up-down"
            color="neutral" variant="ghost" square class="w-full data-[state=open]:bg-elevated overflow-hidden" :ui="{
              trailingIcon: 'text-dimmed ms-auto'
            }" />
        </UDropdownMenu>
      </template>
    </USidebar>

    <div class="flex-1 flex flex-col min-w-0">
      <UHeader :ui="{
        container: 'max-w-none',
        toggle: 'hidden'
      }">
        <template #left>
          <div class="flex items-center">
            <UButton :icon="open ? 'i-lucide-panel-left-close' : 'i-lucide-panel-right-close'" color="neutral"
              variant="ghost" aria-label="Toggle sidebar" @click="open = !open" :ui="{
                leadingIcon: 'scale-115'
              }" />
            <h1 class="text-base sm:text-lg font-semibold text-gray-100 truncate">{{ pageTitle }}</h1>
          </div>
        </template>

        <template #right>
          <component :is="headerActions" v-if="headerActions" />
        </template>

      </UHeader>

      <div class="flex-1 p-4">
        <main class="flex-1 overflow-y-auto p-6">
          <NuxtPage />
        </main>
      </div>
    </div>
  </div>
</template>