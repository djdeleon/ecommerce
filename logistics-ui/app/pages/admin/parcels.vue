<script setup lang="ts">
import { ref, onMounted, reactive, resolveComponent, h, nextTick } from 'vue'
import { getPaginationRowModel } from '@tanstack/vue-table'

const { getLooseParcels, getParcelByTracking, updateParcelStatus, deleteParcel } = useParcelService()
const toast = useToast()

const parcels = ref<any[]>([])
const loading = ref(false)
const searchQuery = ref('')
const selectedStatus = ref<string | undefined>(undefined)

// Table ref & pagination state
const table = ref()
const pagination = ref({
  pageIndex: 0,
  pageSize: 10
})
const sorting = ref([{ id: 'id', desc: true }])

// Modal States
const isViewModalOpen = ref(false)
const isEditModalOpen = ref(false)
const isDeleteModalOpen = ref(false)
const viewingParcel = ref<any>(null)
const editingParcel = ref<any>(null)
const deletingParcel = ref<any>(null)
const saving = ref(false)

const statusOptions = ['Offloaded', 'OutForDelivery', 'Delivered', 'Failed']

const loadParcels = async () => {
  loading.value = true
  try {
    const res: any = await getLooseParcels()
    const responseData = res.data || res
    parcels.value = Array.isArray(responseData) ? responseData : (responseData?.parcels || [])
  } catch (err: any) {
    toast.add({ title: 'Loading Parcels Failed', description: err?.data?.message, color: 'error' })
  } finally {
    loading.value = false
  }
}

const handleSearchInput = (val: string) => {
  searchQuery.value = val
  pagination.value.pageIndex = 0
  table.value?.tableApi?.getColumn('trackingNumber')?.setFilterValue(val || undefined)
}

const handleStatusFilterChange = (val: any) => {
  selectedStatus.value = val || undefined
  pagination.value.pageIndex = 0
  table.value?.tableApi?.getColumn('status')?.setFilterValue(val || undefined)
}

const clearAllFilters = () => {
  searchQuery.value = ''
  selectedStatus.value = undefined
  pagination.value.pageIndex = 0
  table.value?.tableApi?.getColumn('trackingNumber')?.setFilterValue(undefined)
  table.value?.tableApi?.getColumn('status')?.setFilterValue(undefined)
}

const UButton = resolveComponent('UButton')

const columns = [
  {
    accessorKey: 'id',
    header: ({ column }: { column: any }) => {
      return h(UButton, {
        color: 'neutral',
        variant: 'ghost',
        label: 'ID',
        icon: column.getIsSorted() === 'asc' ? 'i-lucide-arrow-up' : column.getIsSorted() === 'desc' ? 'i-lucide-arrow-down' : 'i-lucide-arrow-up-down',
        class: '-p-2 font-semibold',
        onClick: () => column.toggleSorting(column.getIsSorted() === 'asc')
      })
    },
    cell: ({ row }: { row: any }) => row.getValue('id')
  },
  { accessorKey: 'trackingNumber', header: 'Tracking Number' },
  { accessorKey: 'weightGrams', header: 'Weight (g)' },
  { accessorKey: 'declaredValue', header: 'Value ($)' },
  { accessorKey: 'status', header: 'Status' },
  { accessorKey: 'actions', header: 'Actions' }
]

const openViewModal = async (trackingNumber: string) => {
  isViewModalOpen.value = true
  try {
    const res: any = await getParcelByTracking(trackingNumber)
    viewingParcel.value = res.data || res
  } catch (err: any) {
    toast.add({ title: 'Fetch Failed', description: err?.data?.message, color: 'error' })
    isViewModalOpen.value = false
  }
}

const openEditModal = (parcel: any) => {
  editingParcel.value = { ...parcel }
  isEditModalOpen.value = true
}

const openDeleteModal = (parcel: any) => {
  deletingParcel.value = parcel
  isDeleteModalOpen.value = true
}

const handleSaveParcel = async () => {
  if (!editingParcel.value) return
  saving.value = true
  try {
    const res: any = await updateParcelStatus(editingParcel.value.trackingNumber, {
      status: editingParcel.value.status
    })
    isEditModalOpen.value = false
    toast.add({ title: 'Updated', description: res.message || 'Parcel status updated successfully', color: 'success' })
    await loadParcels()
  } catch (err: any) {
    toast.add({ title: 'Update Failed', description: err?.data?.message, color: 'error' })
  } finally {
    saving.value = false
  }
}

const handleConfirmDelete = async () => {
  if (!deletingParcel.value) return
  saving.value = true
  try {
    const res: any = await deleteParcel(deletingParcel.value.trackingNumber)
    isDeleteModalOpen.value = false
    toast.add({ title: 'Deleted', description: res.message || 'Parcel deleted successfully', color: 'success' })
    await loadParcels()
  } catch (err: any) {
    toast.add({ title: 'Deletion Failed', description: err?.data?.message, color: 'error' })
  } finally {
    saving.value = false
    deletingParcel.value = null
  }
}

const copyToClipboard = (text: string) => {
  navigator.clipboard.writeText(text)
  toast.add({ title: 'Copied', description: 'Value copied to clipboard.', color: 'success' })
}

onMounted(() => {
  loadParcels()
})

definePageMeta({
  title: 'Parcel Management'
})

const headerActions = useState('headerActions')

headerActions.value = h(UButton, {
  icon: 'i-lucide-plus',
  label: 'Generate Tracking Number',
  color: 'primary',
  size: 'sm',
  class: 'sm:size-md text-xs sm:text-sm sm:px-3.5 sm:py-2',
  onClick: () => toast.add({ title: 'Action', description: 'Tracking number generator triggered.', color: 'info' })
})
</script>

<template>
  <div class="space-y-6">
    <!-- BLOCK: Filters & Search Bar -->
    <div
      class="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between bg-gray-800/40 p-4 rounded-xl border border-gray-800">
      <div class="flex flex-col sm:flex-row gap-3 items-stretch flex-1 w-full max-w-xl">
        <UInput :model-value="searchQuery" placeholder="Search tracking number..." icon="i-lucide-search" class="w-full"
          @update:model-value="handleSearchInput" />

        <div class="flex gap-2 items-center w-full sm:w-auto">
          <USelect :model-value="selectedStatus" :items="statusOptions" placeholder="Filter by Status"
            icon="i-lucide-filter" clearable class="w-full sm:w-48" @update:model-value="handleStatusFilterChange" />

          <UButton v-if="searchQuery || selectedStatus" label="Clear Filter" color="neutral" variant="subtle" size="sm"
            icon="i-lucide-x" @click="clearAllFilters" />
        </div>
      </div>
    </div>

    <!-- Parcels Table -->
    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <div class="overflow-x-auto">
        <UTable ref="table" v-model:pagination="pagination" v-model:sorting="sorting" :data="parcels" :columns="columns"
          :loading="loading" :pagination-options="{
            getPaginationRowModel: getPaginationRowModel()
          }" class="w-full min-w-[700px]">
          <template #status-cell="{ row }">
            <UBadge :color="row.original.status === 'Delivered' ? 'success' : row.original.status === 'Manifested' ? 'info' : row.original.status === 'Registered' ? 'warning' : 'neutral'" variant="subtle">
              {{ row.original.status }}
            </UBadge>
          </template>

          <template #actions-cell="{ row }">
            <div class="flex items-center gap-2">
              <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-eye"
                @click="openViewModal(row.original.trackingNumber)" />
              <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-pencil"
                @click="openEditModal(row.original)" />
              <UButton size="xs" color="error" variant="ghost" icon="i-lucide-trash-2"
                @click="openDeleteModal(row.original)" />
            </div>
          </template>
        </UTable>
      </div>

      <!-- Pagination Footer -->
      <div v-if="parcels.length > 0"
        class="flex flex-col sm:flex-row justify-between items-center gap-3 p-4 border-t border-gray-800 text-center sm:text-left">
        <span class="text-xs text-gray-400">
          Showing page {{ (table?.tableApi?.getState().pagination.pageIndex || 0) + 1 }} of {{
            table?.tableApi?.getPageCount()
            || 1 }} (Total: {{ table?.tableApi?.getFilteredRowModel().rows.length || 0 }})
        </span>
        <UPagination :page="(table?.tableApi?.getState().pagination.pageIndex || 0) + 1"
          :items-per-page="table?.tableApi?.getState().pagination.pageSize"
          :total="table?.tableApi?.getFilteredRowModel().rows.length"
          @update:page="(p) => table?.tableApi?.setPageIndex(p - 1)" />
      </div>
    </UCard>

    <!-- Edit Parcel Modal -->
    <UModal v-model:open="isEditModalOpen">
      <template #content>
        <div class="p-6 space-y-6">
          <div class="flex justify-between items-center border-b border-gray-800 pb-4">
            <h3 class="text-lg font-semibold">Edit Parcel Status</h3>
            <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="sm" @click="isEditModalOpen = false" />
          </div>

          <div v-if="editingParcel" class="space-y-4">
            <div>
              <label class="block text-xs font-medium text-gray-400 mb-1">Tracking Number</label>
              <UInput v-model="editingParcel.trackingNumber" disabled class="w-full" />
            </div>
            <div>
              <label class="block text-xs font-medium text-gray-400 mb-1">Status</label>
              <USelect v-model="editingParcel.status" :items="statusOptions" class="w-full" />
            </div>
          </div>

          <div class="flex justify-end gap-3 border-t border-gray-800 pt-4">
            <UButton label="Cancel" color="neutral" variant="subtle" @click="isEditModalOpen = false" />
            <UButton label="Save Changes" color="primary" :loading="saving" @click="handleSaveParcel" />
          </div>
        </div>
      </template>
    </UModal>

    <!-- View Parcel Details Modal -->
    <UModal v-model:open="isViewModalOpen">
      <template #content>
        <div class="p-6 space-y-6">
          <div class="flex justify-between items-center border-b border-gray-800 pb-4">
            <h3 class="text-lg font-semibold">Parcel Details</h3>
            <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="sm" @click="isViewModalOpen = false" />
          </div>

          <div v-if="viewingParcel" class="space-y-4">
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Parcel ID</label>
                <p class="text-sm font-mono">#{{ viewingParcel.id }}</p>
              </div>
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Status</label>
                <UBadge color="info" variant="subtle" size="sm">
                  {{ viewingParcel.status }}
                </UBadge>
              </div>
            </div>

            <div>
              <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Tracking Number</label>
              <div class="flex items-center gap-2 bg-gray-900 p-2 rounded border border-gray-800 mt-1">
                <code class="text-xs flex-1 truncate text-primary">{{ viewingParcel.trackingNumber }}</code>
                <UButton icon="i-lucide-copy" variant="ghost" color="neutral" size="xs"
                  @click="copyToClipboard(viewingParcel.trackingNumber)" />
              </div>
            </div>

            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Weight</label>
                <p class="text-sm text-white">{{ viewingParcel.weightGrams }}g</p>
              </div>
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Declared Value</label>
                <p class="text-sm text-white">${{ viewingParcel.declaredValue }}</p>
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
              <h3 class="text-lg font-semibold">Delete Parcel</h3>
              <p class="text-sm text-gray-400">Are you sure you want to delete parcel <span class="text-white font-medium">{{
                deletingParcel?.trackingNumber }}</span>? This action cannot be undone.</p>
            </div>
          </div>

          <div class="flex justify-end gap-3 border-t border-gray-800 pt-4">
            <UButton label="Cancel" color="neutral" variant="subtle" @click="isDeleteModalOpen = false" />
            <UButton label="Delete Parcel" color="error" :loading="saving" @click="handleConfirmDelete" />
          </div>
        </div>
      </template>
    </UModal>
  </div>
</template>