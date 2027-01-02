<script setup lang="ts">
import { ref, reactive, computed, onMounted, resolveComponent, h } from 'vue'
import { getPaginationRowModel } from '@tanstack/vue-table'
import type {
  Container,
  CreateContainerPayload,
  FacilitySummary,
} from '~/composables/useContainerService'
import type { ContainerProfile } from '~/composables/useContainerProfileService'

const {
  getContainers,
  createContainer,
  getContainerById,
  updateContainer,
  deleteContainer,
} = useContainerService()
const { getContainerProfiles } = useContainerProfileService()
const { getFacilities } = useFacilityService()
const toast = useToast()

// Table & Filter State
const containers = ref<Container[]>([])
const availableProfiles = ref<ContainerProfile[]>([])
const availableFacilities = ref<FacilitySummary[]>([])
const loading = ref(false)
const loadingOptions = ref(false)
const searchQuery = ref('')
const selectedProfileId = ref<number | undefined>(undefined)

const table = ref()
const pagination = ref({
  pageIndex: 0,
  pageSize: 10,
})
const sorting = ref([{ id: 'id', desc: true }])

const profileFilterOptions = computed(() =>
  availableProfiles.value.map((p) => ({
    label: `${p.brand} - ${p.type} (${p.variant})`,
    value: p.id,
  }))
)

const facilityOptions = computed(() =>
  availableFacilities.value.map((f) => ({
    label: `${f.name} (${f.code})`,
    value: f.id,
  }))
)

// Modal State
const isFormModalOpen = ref(false)
const isViewModalOpen = ref(false)
const isDeleteModalOpen = ref(false)

const isEditing = ref(false)
const editingId = ref<number | null>(null)
const viewingContainer = ref<Container | null>(null)
const deletingContainer = ref<Container | null>(null)

const saving = ref(false)
const loadingDetails = ref(false)

const formState = reactive<{
  profileId: number | undefined
  currentFacilityId: number | undefined
  nextFacilityId: number | undefined
}>({
  profileId: undefined,
  currentFacilityId: undefined,
  nextFacilityId: undefined,
})

const resetForm = () => {
  formState.profileId = undefined
  formState.currentFacilityId = undefined
  formState.nextFacilityId = undefined
}

// Data Loading
const loadContainers = async () => {
  loading.value = true
  try {
    const res = await getContainers()
    containers.value = res.data || []
  } catch {
    // Handled globally by $logisticsApi onResponseError
  } finally {
    loading.value = false
  }
}

const loadDropdownOptions = async () => {
  loadingOptions.value = true
  try {
    const [profilesRes, facilitiesRes] = await Promise.all([
      getContainerProfiles(),
      getFacilities(),
    ])
    availableProfiles.value = profilesRes.data || []
    availableFacilities.value = facilitiesRes.data || []
  } catch {
    // Handled globally by $logisticsApi onResponseError
  } finally {
    loadingOptions.value = false
  }
}

// Filters
const handleSearchInput = (val: string) => {
  searchQuery.value = val
  pagination.value.pageIndex = 0
  table.value?.tableApi?.getColumn('id')?.setFilterValue(val || undefined)
}

const handleProfileFilterChange = (val: number | undefined) => {
  selectedProfileId.value = val || undefined
  pagination.value.pageIndex = 0
  table.value?.tableApi?.getColumn('profileId')?.setFilterValue(val || undefined)
}

const clearAllFilters = () => {
  searchQuery.value = ''
  selectedProfileId.value = undefined
  pagination.value.pageIndex = 0
  table.value?.tableApi?.getColumn('id')?.setFilterValue(undefined)
  table.value?.tableApi?.getColumn('profileId')?.setFilterValue(undefined)
}

// Table Columns
const UButton = resolveComponent('UButton')

const columns = [
  {
    accessorKey: 'id',
    filterFn: (row: any, _columnId: string, filterValue: string) => {
      if (!filterValue) return true
      const q = filterValue.toLowerCase()
      const c: Container = row.original
      return (
        String(c.id).includes(q) ||
        c.profile?.brand?.toLowerCase().includes(q) ||
        c.currentFacility?.name?.toLowerCase().includes(q) ||
        c.currentFacility?.code?.toLowerCase().includes(q) ||
        c.nextFacility?.name?.toLowerCase().includes(q) ||
        c.nextFacility?.code?.toLowerCase().includes(q) ||
        false
      )
    },
    header: ({ column }: { column: any }) => {
      return h(UButton, {
        color: 'neutral',
        variant: 'ghost',
        label: 'ID',
        icon:
          column.getIsSorted() === 'asc'
            ? 'i-lucide-arrow-up'
            : column.getIsSorted() === 'desc'
              ? 'i-lucide-arrow-down'
              : 'i-lucide-arrow-up-down',
        class: '-p-2 font-semibold',
        onClick: () => column.toggleSorting(column.getIsSorted() === 'asc'),
      })
    },
    cell: ({ row }: { row: any }) => `#${row.getValue('id')}`,
  },
  { accessorKey: 'profileId', header: 'Container Profile' },
  { accessorKey: 'currentFacilityId', header: 'Current Facility' },
  { accessorKey: 'nextFacilityId', header: 'Next Facility' },
  { accessorKey: 'actions', header: 'Actions' },
]

// Modal Openers
const openCreateModal = async () => {
  isEditing.value = false
  editingId.value = null
  resetForm()
  isFormModalOpen.value = true
  await loadDropdownOptions()
}

const openEditModal = async (container: Container) => {
  isEditing.value = true
  editingId.value = container.id
  formState.profileId = container.profileId
  formState.currentFacilityId = container.currentFacilityId
  formState.nextFacilityId = container.nextFacilityId
  isFormModalOpen.value = true
  await loadDropdownOptions()
}

const openViewModal = async (id: number) => {
  isViewModalOpen.value = true
  loadingDetails.value = true
  try {
    const res = await getContainerById(id)
    viewingContainer.value = res.data
  } catch {
    isViewModalOpen.value = false
  } finally {
    loadingDetails.value = false
  }
}

const openDeleteModal = (container: Container) => {
  deletingContainer.value = container
  isDeleteModalOpen.value = true
}

// Form Validation (Matches TypeBox StoreContainerBodySchema)
const validateForm = (): boolean => {
  if (!formState.profileId || !formState.currentFacilityId || !formState.nextFacilityId) {
    toast.add({
      title: 'Validation Error',
      description: 'Container profile, current facility, and next facility are required.',
      color: 'warning',
    })
    return false
  }

  if (formState.currentFacilityId === formState.nextFacilityId) {
    toast.add({
      title: 'Validation Error',
      description: 'Current facility and next facility must be different.',
      color: 'warning',
    })
    return false
  }

  return true
}

// CRUD Submit Handlers
const handleSaveContainer = async () => {
  if (!validateForm()) return

  const payload: CreateContainerPayload = {
    profileId: Number(formState.profileId),
    currentFacilityId: Number(formState.currentFacilityId),
    nextFacilityId: Number(formState.nextFacilityId),
  }

  saving.value = true
  try {
    if (isEditing.value && editingId.value !== null) {
      const res = await updateContainer(editingId.value, payload)
      isFormModalOpen.value = false
      toast.add({
        title: 'Updated',
        description: res.message || 'Container updated successfully.',
        color: 'success',
      })
    } else {
      const res = await createContainer(payload)
      isFormModalOpen.value = false
      toast.add({
        title: 'Created',
        description: res.message || 'Container created successfully.',
        color: 'success',
      })
    }
    await loadContainers()
  } catch {
    // Handled globally by $logisticsApi onResponseError
  } finally {
    saving.value = false
  }
}

const handleConfirmDelete = async () => {
  if (!deletingContainer.value) return
  saving.value = true
  try {
    const res = await deleteContainer(deletingContainer.value.id)
    isDeleteModalOpen.value = false
    toast.add({
      title: 'Deleted',
      description: res.message || 'Container deleted successfully.',
      color: 'success',
    })
    await loadContainers()
  } catch {
    isDeleteModalOpen.value = false
  } finally {
    saving.value = false
    deletingContainer.value = null
  }
}

onMounted(async () => {
  await Promise.all([loadContainers(), loadDropdownOptions()])
})

definePageMeta({
  title: 'Containers',
})

const headerActions = useState('headerActions')

headerActions.value = h(UButton, {
  icon: 'i-lucide-plus',
  label: 'New Container',
  color: 'primary',
  size: 'sm',
  class: 'sm:size-md text-xs sm:text-sm sm:px-3.5 sm:py-2',
  onClick: openCreateModal,
})
</script>

<template>
  <div class="space-y-6">
    <!-- Filters & Search Bar -->
    <div
      class="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between bg-gray-800/40 p-4 rounded-xl border border-gray-800">
      <div class="flex flex-col sm:flex-row gap-3 items-stretch flex-1 w-full max-w-xl">
        <UInput :model-value="searchQuery" placeholder="Search ID, brand, or facility..." icon="i-lucide-search"
          class="w-full" @update:model-value="handleSearchInput" />

        <div class="flex gap-2 items-center w-full sm:w-auto">
          <USelect :model-value="selectedProfileId" :items="profileFilterOptions" value-attribute="value"
            placeholder="Filter by Profile" icon="i-lucide-filter" clearable class="w-full sm:w-56"
            @update:model-value="handleProfileFilterChange" />

          <UButton v-if="searchQuery || selectedProfileId" label="Clear Filter" color="neutral" variant="subtle"
            size="sm" icon="i-lucide-x" @click="clearAllFilters" />
        </div>
      </div>
    </div>

    <!-- Containers Table -->
    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <div class="overflow-x-auto">
        <UTable ref="table" v-model:pagination="pagination" v-model:sorting="sorting" :data="containers"
          :columns="columns" :loading="loading" :pagination-options="{
            getPaginationRowModel: getPaginationRowModel()
          }" class="w-full min-w-[750px]">
          <template #profileId-cell="{ row }">
            <div v-if="row.original.profile" class="flex flex-col">
              <span class="font-medium text-white">{{ row.original.profile.brand }} -
                {{ row.original.profile.type }}</span>
              <span class="text-xs text-gray-400">{{ row.original.profile.variant }}
                ({{ row.original.profile.maxWeightGrams.toLocaleString() }}g)</span>
            </div>
            <span v-else class="font-mono text-xs text-gray-400">Profile #{{ row.original.profileId }}</span>
          </template>

          <template #currentFacilityId-cell="{ row }">
            <UBadge v-if="row.original.currentFacility" color="primary" variant="subtle">
              {{ row.original.currentFacility.name }} ({{ row.original.currentFacility.code }})
            </UBadge>
            <span v-else class="font-mono text-xs text-gray-400">Facility #{{ row.original.currentFacilityId }}</span>
          </template>

          <template #nextFacilityId-cell="{ row }">
            <UBadge v-if="row.original.nextFacility" color="info" variant="subtle">
              {{ row.original.nextFacility.name }} ({{ row.original.nextFacility.code }})
            </UBadge>
            <span v-else class="font-mono text-xs text-gray-400">Facility #{{ row.original.nextFacilityId }}</span>
          </template>

          <template #actions-cell="{ row }">
            <div class="flex items-center gap-2">
              <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-eye"
                @click="openViewModal(row.original.id)" />
              <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-pencil"
                @click="openEditModal(row.original)" />
              <UButton size="xs" color="error" variant="ghost" icon="i-lucide-trash-2"
                @click="openDeleteModal(row.original)" />
            </div>
          </template>
        </UTable>
      </div>

      <!-- Pagination Footer -->
      <div v-if="containers.length > 0"
        class="flex flex-col sm:flex-row justify-between items-center gap-3 p-4 border-t border-gray-800 text-center sm:text-left">
        <span class="text-xs text-gray-400">
          Showing page {{ (table?.tableApi?.getState().pagination.pageIndex || 0) + 1 }} of {{
            table?.tableApi?.getPageCount() || 1 }} (Total: {{ table?.tableApi?.getFilteredRowModel().rows.length || 0 }})
        </span>
        <UPagination :page="(table?.tableApi?.getState().pagination.pageIndex || 0) + 1"
          :items-per-page="table?.tableApi?.getState().pagination.pageSize"
          :total="table?.tableApi?.getFilteredRowModel().rows.length"
          @update:page="(p) => table?.tableApi?.setPageIndex(p - 1)" />
      </div>
    </UCard>

    <!-- Create / Edit Container Modal -->
    <UModal v-model:open="isFormModalOpen">
      <template #content>
        <div class="p-6 space-y-6 max-h-[85vh] overflow-y-auto">
          <div class="flex justify-between items-center border-b border-gray-800 pb-4">
            <h3 class="text-lg font-semibold">
              {{ isEditing ? 'Edit Container' : 'New Container' }}
            </h3>
            <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="sm" @click="isFormModalOpen = false" />
          </div>

          <div v-if="loadingOptions" class="flex justify-center py-8">
            <UIcon name="i-lucide-loader-2" class="w-8 h-8 animate-spin text-primary" />
          </div>

          <div v-else class="space-y-4">
            <div>
              <label class="block text-xs font-medium text-gray-400 mb-1">Container Profile *</label>
              <USelect v-model="formState.profileId" :items="profileFilterOptions" value-attribute="value"
                placeholder="Choose Container Profile..." class="w-full" />
            </div>

            <div>
              <label class="block text-xs font-medium text-gray-400 mb-1">Current Facility *</label>
              <USelect v-model="formState.currentFacilityId" :items="facilityOptions" value-attribute="value"
                placeholder="Choose Current Facility..." class="w-full" />
            </div>

            <div>
              <label class="block text-xs font-medium text-gray-400 mb-1">Next Facility *</label>
              <USelect v-model="formState.nextFacilityId" :items="facilityOptions" value-attribute="value"
                placeholder="Choose Next Facility..." class="w-full" />
            </div>
          </div>

          <div class="flex justify-end gap-3 border-t border-gray-800 pt-4">
            <UButton label="Cancel" color="neutral" variant="subtle" @click="isFormModalOpen = false" />
            <UButton :label="isEditing ? 'Save Changes' : 'Create Container'" color="primary" :loading="saving"
              @click="handleSaveContainer" />
          </div>
        </div>
      </template>
    </UModal>

    <!-- View Container Details Modal -->
    <UModal v-model:open="isViewModalOpen">
      <template #content>
        <div class="p-6 space-y-6">
          <div class="flex justify-between items-center border-b border-gray-800 pb-4">
            <h3 class="text-lg font-semibold">Container Details</h3>
            <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="sm" @click="isViewModalOpen = false" />
          </div>

          <div v-if="loadingDetails" class="flex justify-center py-8">
            <UIcon name="i-lucide-loader-2" class="w-8 h-8 animate-spin text-primary" />
          </div>

          <div v-else-if="viewingContainer" class="space-y-4">
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Container ID</label>
                <p class="text-sm font-mono">#{{ viewingContainer.id }}</p>
              </div>
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Profile</label>
                <p class="text-sm text-white">
                  {{ viewingContainer.profile ? `${viewingContainer.profile.brand} - ${viewingContainer.profile.type} (${viewingContainer.profile.variant})` : `#${viewingContainer.profileId}` }}
                </p>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Current
                  Facility</label>
                <UBadge color="primary" variant="subtle" size="sm">
                  {{ viewingContainer.currentFacility ? `${viewingContainer.currentFacility.name} (${viewingContainer.currentFacility.code})` : `Facility #${viewingContainer.currentFacilityId}` }}
                </UBadge>
              </div>
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Next Facility</label>
                <UBadge color="info" variant="subtle" size="sm">
                  {{ viewingContainer.nextFacility ? `${viewingContainer.nextFacility.name} (${viewingContainer.nextFacility.code})` : `Facility #${viewingContainer.nextFacilityId}` }}
                </UBadge>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-4 pt-2">
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Created At</label>
                <p class="text-[11px] text-gray-400">{{ new Date(viewingContainer.createdAt).toLocaleString() }}</p>
              </div>
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Updated At</label>
                <p class="text-[11px] text-gray-400">{{ new Date(viewingContainer.updatedAt).toLocaleString() }}</p>
              </div>
            </div>
          </div>

          <div class="flex justify-end border-t border-gray-800 pt-4">
            <UButton label="Close" color="neutral" variant="subtle" @click="isViewModalOpen = false" />
          </div>
        </div>
      </template>
    </UModal>

    <!-- Delete Confirmation Modal -->
    <UModal v-model:open="isDeleteModalOpen">
      <template #content>
        <div class="p-6 space-y-6">
          <div class="flex items-center gap-4">
            <div class="p-3 bg-red-500/10 text-red-500 rounded-full">
              <UIcon name="i-lucide-alert-triangle" class="w-6 h-6" />
            </div>
            <div>
              <h3 class="text-lg font-semibold">Delete Container</h3>
              <p class="text-sm text-gray-400">
                Are you sure you want to delete container
                <span class="text-white font-medium">#{{ deletingContainer?.id }}</span>?
                This action cannot be undone.
              </p>
            </div>
          </div>

          <div class="flex justify-end gap-3 border-t border-gray-800 pt-4">
            <UButton label="Cancel" color="neutral" variant="subtle" @click="isDeleteModalOpen = false" />
            <UButton label="Delete Container" color="error" :loading="saving" @click="handleConfirmDelete" />
          </div>
        </div>
      </template>
    </UModal>
  </div>
</template>
