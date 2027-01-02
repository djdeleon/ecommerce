<script setup lang="ts">
import { ref, reactive, computed, watch, onMounted, resolveComponent, h } from 'vue'
import { getPaginationRowModel } from '@tanstack/vue-table'
import type {
  ContainerProfile,
  CreateContainerProfilePayload,
} from '~/composables/useContainerProfileService'

const {
  getContainerProfiles,
  createContainerProfile,
  getContainerProfileById,
  updateContainerProfile,
  deleteContainerProfile,
} = useContainerProfileService()
const toast = useToast()

// Table & Filter State
const profiles = ref<ContainerProfile[]>([])
const loading = ref(false)
const searchQuery = ref('')
const selectedType = ref<string | undefined>(undefined)

const table = ref()
const pagination = ref({
  pageIndex: 0,
  pageSize: 10,
})
const sorting = ref([{ id: 'id', desc: true }])

// Dynamically derive unique container types for the filter dropdown
const typeOptions = computed(() => {
  const uniqueTypes = new Set(profiles.value.map((p) => p.type).filter(Boolean))
  return Array.from(uniqueTypes)
})

// Modal State
const isFormModalOpen = ref(false)
const isViewModalOpen = ref(false)
const isDeleteModalOpen = ref(false)

const isEditing = ref(false)
const editingId = ref<number | null>(null)
const viewingProfile = ref<ContainerProfile | null>(null)
const deletingProfile = ref<ContainerProfile | null>(null)

const saving = ref(false)
const loadingDetails = ref(false)

const formState = reactive<CreateContainerProfilePayload>({
  brand: '',
  type: '',
  variant: '',
  maxWeightGrams: 10000,
  maxVolumeCbm: 0.05,
  lengthCm: 40,
  widthCm: 30,
  heightCm: 30,
})

// Auto-calculate volume in CBM when dimensions change (L * W * H / 1,000,000)
watch(
  () => [formState.lengthCm, formState.widthCm, formState.heightCm],
  ([l, w, h]) => {
    if (l && w && h && l > 0 && w > 0 && h > 0) {
      const calculatedCbm = Number(((l * w * h) / 1_000_000).toFixed(4))
      formState.maxVolumeCbm = calculatedCbm >= 0.01 ? calculatedCbm : 0.01
    }
  }
)

const resetForm = () => {
  formState.brand = ''
  formState.type = ''
  formState.variant = ''
  formState.maxWeightGrams = 10000
  formState.maxVolumeCbm = 0.05
  formState.lengthCm = 40
  formState.widthCm = 30
  formState.heightCm = 30
}

// Data Loading
const loadProfiles = async () => {
  loading.value = true
  try {
    const res = await getContainerProfiles()
    profiles.value = res.data || []
  } catch {
    // Handled globally by $logisticsApi onResponseError
  } finally {
    loading.value = false
  }
}

// Filters
const handleSearchInput = (val: string) => {
  searchQuery.value = val
  pagination.value.pageIndex = 0
  table.value?.tableApi?.getColumn('brand')?.setFilterValue(val || undefined)
}

const handleTypeFilterChange = (val: string | undefined) => {
  selectedType.value = val || undefined
  pagination.value.pageIndex = 0
  table.value?.tableApi?.getColumn('type')?.setFilterValue(val || undefined)
}

const clearAllFilters = () => {
  searchQuery.value = ''
  selectedType.value = undefined
  pagination.value.pageIndex = 0
  table.value?.tableApi?.getColumn('brand')?.setFilterValue(undefined)
  table.value?.tableApi?.getColumn('type')?.setFilterValue(undefined)
}

// Table Columns
const UButton = resolveComponent('UButton')

const columns = [
  {
    accessorKey: 'id',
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
    cell: ({ row }: { row: any }) => row.getValue('id'),
  },
  { accessorKey: 'brand', header: 'Brand' },
  { accessorKey: 'type', header: 'Type' },
  { accessorKey: 'variant', header: 'Variant' },
  { accessorKey: 'dimensions', header: 'Dimensions (cm)' },
  { accessorKey: 'maxWeightGrams', header: 'Max Weight (g)' },
  { accessorKey: 'maxVolumeCbm', header: 'Max Volume (CBM)' },
  { accessorKey: 'actions', header: 'Actions' },
]

// Modal Openers
const openCreateModal = () => {
  isEditing.value = false
  editingId.value = null
  resetForm()
  isFormModalOpen.value = true
}

const openEditModal = (profile: ContainerProfile) => {
  isEditing.value = true
  editingId.value = profile.id
  formState.brand = profile.brand
  formState.type = profile.type
  formState.variant = profile.variant
  formState.maxWeightGrams = profile.maxWeightGrams
  formState.maxVolumeCbm = profile.maxVolumeCbm
  formState.lengthCm = profile.lengthCm
  formState.widthCm = profile.widthCm
  formState.heightCm = profile.heightCm
  isFormModalOpen.value = true
}

const openViewModal = async (id: number) => {
  isViewModalOpen.value = true
  loadingDetails.value = true
  try {
    const res = await getContainerProfileById(id)
    viewingProfile.value = res.data
  } catch {
    isViewModalOpen.value = false
  } finally {
    loadingDetails.value = false
  }
}

const openDeleteModal = (profile: ContainerProfile) => {
  deletingProfile.value = profile
  isDeleteModalOpen.value = true
}

// Form Validation (Matches TypeBox constraints)
const validateForm = (): boolean => {
  if (!formState.brand.trim() || !formState.type.trim() || !formState.variant.trim()) {
    toast.add({
      title: 'Validation Error',
      description: 'Brand, type, and variant are required.',
      color: 'warning',
    })
    return false
  }

  if (
    formState.brand.length > 50 ||
    formState.type.length > 50 ||
    formState.variant.length > 50
  ) {
    toast.add({
      title: 'Validation Error',
      description: 'Brand, type, and variant must be 50 characters or fewer.',
      color: 'warning',
    })
    return false
  }

  if (
    formState.maxWeightGrams < 1 ||
    formState.maxVolumeCbm < 0.01 ||
    formState.lengthCm < 0.01 ||
    formState.widthCm < 0.01 ||
    formState.heightCm < 0.01
  ) {
    toast.add({
      title: 'Validation Error',
      description: 'Weight, volume, and dimensions must be positive numbers.',
      color: 'warning',
    })
    return false
  }

  return true
}

// CRUD Submit Handlers
const handleSaveProfile = async () => {
  if (!validateForm()) return

  const payload: CreateContainerProfilePayload = {
    brand: formState.brand.trim(),
    type: formState.type.trim(),
    variant: formState.variant.trim(),
    maxWeightGrams: Math.round(Number(formState.maxWeightGrams)),
    maxVolumeCbm: Number(formState.maxVolumeCbm),
    lengthCm: Number(formState.lengthCm),
    widthCm: Number(formState.widthCm),
    heightCm: Number(formState.heightCm),
  }

  saving.value = true
  try {
    if (isEditing.value && editingId.value !== null) {
      const res = await updateContainerProfile(editingId.value, payload)
      isFormModalOpen.value = false
      toast.add({
        title: 'Updated',
        description: res.message || 'Container profile updated successfully.',
        color: 'success',
      })
    } else {
      const res = await createContainerProfile(payload)
      isFormModalOpen.value = false
      toast.add({
        title: 'Created',
        description: res.message || 'Container profile created successfully.',
        color: 'success',
      })
    }
    await loadProfiles()
  } catch {
    // Handled globally by $logisticsApi onResponseError
  } finally {
    saving.value = false
  }
}

const handleConfirmDelete = async () => {
  if (!deletingProfile.value) return
  saving.value = true
  try {
    const res = await deleteContainerProfile(deletingProfile.value.id)
    isDeleteModalOpen.value = false
    toast.add({
      title: 'Deleted',
      description: res.message || 'Container profile deleted successfully.',
      color: 'success',
    })
    await loadProfiles()
  } catch {
    isDeleteModalOpen.value = false
  } finally {
    saving.value = false
    deletingProfile.value = null
  }
}

onMounted(() => {
  loadProfiles()
})

definePageMeta({
  title: 'Container Profiles',
})

const headerActions = useState('headerActions')

headerActions.value = h(UButton, {
  icon: 'i-lucide-plus',
  label: 'New Container Profile',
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
        <UInput :model-value="searchQuery" placeholder="Search brand..." icon="i-lucide-search" class="w-full"
          @update:model-value="handleSearchInput" />

        <div class="flex gap-2 items-center w-full sm:w-auto">
          <USelect :model-value="selectedType" :items="typeOptions" placeholder="Filter by Type" icon="i-lucide-filter"
            clearable class="w-full sm:w-48" @update:model-value="handleTypeFilterChange" />

          <UButton v-if="searchQuery || selectedType" label="Clear Filter" color="neutral" variant="subtle" size="sm"
            icon="i-lucide-x" @click="clearAllFilters" />
        </div>
      </div>
    </div>

    <!-- Container Profiles Table -->
    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <div class="overflow-x-auto">
        <UTable ref="table" v-model:pagination="pagination" v-model:sorting="sorting" :data="profiles"
          :columns="columns" :loading="loading" :pagination-options="{
            getPaginationRowModel: getPaginationRowModel()
          }" class="w-full min-w-[750px]">
          <template #type-cell="{ row }">
            <UBadge color="primary" variant="subtle">
              {{ row.original.type }}
            </UBadge>
          </template>

          <template #dimensions-cell="{ row }">
            <span class="font-mono text-xs">
              {{ row.original.lengthCm }} × {{ row.original.widthCm }} × {{ row.original.heightCm }}
            </span>
          </template>

          <template #maxWeightGrams-cell="{ row }">
            {{ row.original.maxWeightGrams.toLocaleString() }}g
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
      <div v-if="profiles.length > 0"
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

    <!-- Create / Edit Container Profile Modal -->
    <UModal v-model:open="isFormModalOpen">
      <template #content>
        <div class="p-6 space-y-6 max-h-[85vh] overflow-y-auto">
          <div class="flex justify-between items-center border-b border-gray-800 pb-4">
            <h3 class="text-lg font-semibold">
              {{ isEditing ? 'Edit Container Profile' : 'New Container Profile' }}
            </h3>
            <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="sm" @click="isFormModalOpen = false" />
          </div>

          <div class="space-y-4">
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label class="block text-xs font-medium text-gray-400 mb-1">Brand *</label>
                <UInput v-model="formState.brand" placeholder="e.g. EcoBox" class="w-full" />
              </div>

              <div>
                <label class="block text-xs font-medium text-gray-400 mb-1">Type *</label>
                <UInput v-model="formState.type" placeholder="e.g. Tote" class="w-full" />
              </div>

              <div>
                <label class="block text-xs font-medium text-gray-400 mb-1">Variant *</label>
                <UInput v-model="formState.variant" placeholder="e.g. Standard" class="w-full" />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label class="block text-xs font-medium text-gray-400 mb-1">Length (cm) *</label>
                <UInput v-model.number="formState.lengthCm" type="number" step="0.01" min="0.01" class="w-full" />
              </div>

              <div>
                <label class="block text-xs font-medium text-gray-400 mb-1">Width (cm) *</label>
                <UInput v-model.number="formState.widthCm" type="number" step="0.01" min="0.01" class="w-full" />
              </div>

              <div>
                <label class="block text-xs font-medium text-gray-400 mb-1">Height (cm) *</label>
                <UInput v-model.number="formState.heightCm" type="number" step="0.01" min="0.01" class="w-full" />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-medium text-gray-400 mb-1">Max Weight (grams) *</label>
                <UInput v-model.number="formState.maxWeightGrams" type="number" step="1" min="1" class="w-full" />
              </div>

              <div>
                <label class="block text-xs font-medium text-gray-400 mb-1">Max Volume (CBM) *</label>
                <UInput v-model.number="formState.maxVolumeCbm" type="number" step="0.0001" min="0.01" class="w-full" />
              </div>
            </div>
          </div>

          <div class="flex justify-end gap-3 border-t border-gray-800 pt-4">
            <UButton label="Cancel" color="neutral" variant="subtle" @click="isFormModalOpen = false" />
            <UButton :label="isEditing ? 'Save Changes' : 'Create Profile'" color="primary" :loading="saving"
              @click="handleSaveProfile" />
          </div>
        </div>
      </template>
    </UModal>

    <!-- View Container Profile Details Modal -->
    <UModal v-model:open="isViewModalOpen">
      <template #content>
        <div class="p-6 space-y-6">
          <div class="flex justify-between items-center border-b border-gray-800 pb-4">
            <h3 class="text-lg font-semibold">Container Profile Details</h3>
            <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="sm" @click="isViewModalOpen = false" />
          </div>

          <div v-if="loadingDetails" class="flex justify-center py-8">
            <UIcon name="i-lucide-loader-2" class="w-8 h-8 animate-spin text-primary" />
          </div>

          <div v-else-if="viewingProfile" class="space-y-4">
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Profile ID</label>
                <p class="text-sm font-mono">#{{ viewingProfile.id }}</p>
              </div>
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Type</label>
                <UBadge color="primary" variant="subtle" size="sm">
                  {{ viewingProfile.type }}
                </UBadge>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Brand</label>
                <p class="text-sm text-white">{{ viewingProfile.brand }}</p>
              </div>
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Variant</label>
                <p class="text-sm text-white">{{ viewingProfile.variant }}</p>
              </div>
            </div>

            <div class="grid grid-cols-3 gap-4">
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Length</label>
                <p class="text-sm text-white">{{ viewingProfile.lengthCm }} cm</p>
              </div>
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Width</label>
                <p class="text-sm text-white">{{ viewingProfile.widthCm }} cm</p>
              </div>
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Height</label>
                <p class="text-sm text-white">{{ viewingProfile.heightCm }} cm</p>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Max Weight</label>
                <p class="text-sm text-white">{{ viewingProfile.maxWeightGrams.toLocaleString() }}g</p>
              </div>
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Max Volume</label>
                <p class="text-sm text-white">{{ viewingProfile.maxVolumeCbm }} CBM</p>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-4 pt-2">
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Created At</label>
                <p class="text-[11px] text-gray-400">{{ new Date(viewingProfile.createdAt).toLocaleString() }}</p>
              </div>
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Updated At</label>
                <p class="text-[11px] text-gray-400">{{ new Date(viewingProfile.updatedAt).toLocaleString() }}</p>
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
              <h3 class="text-lg font-semibold">Delete Container Profile</h3>
              <p class="text-sm text-gray-400">
                Are you sure you want to delete
                <span class="text-white font-medium">
                  {{ deletingProfile?.brand }} - {{ deletingProfile?.type }} ({{ deletingProfile?.variant }})
                </span>? This action cannot be undone.
              </p>
            </div>
          </div>

          <div class="flex justify-end gap-3 border-t border-gray-800 pt-4">
            <UButton label="Cancel" color="neutral" variant="subtle" @click="isDeleteModalOpen = false" />
            <UButton label="Delete Profile" color="error" :loading="saving" @click="handleConfirmDelete" />
          </div>
        </div>
      </template>
    </UModal>
  </div>
</template>
