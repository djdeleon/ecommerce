<script setup lang="ts">
import { ref, onMounted, reactive, resolveComponent, h } from 'vue'
import { getPaginationRowModel } from '@tanstack/vue-table'

const { getLinehauls, createLinehaul, getLinehaulByCode, updateLinehaul, deleteLinehaul } = useLinehaulService()
const toast = useToast()

const linehauls = ref<any[]>([])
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

// Modal State
const isModalOpen = ref(false)
const isCreateModalOpen = ref(false)
const isDeleteModalOpen = ref(false)
const editingLinehaul = ref<any>(null)
const deletingLinehaul = ref<any>(null)
const saving = ref(false)

const isViewModalOpen = ref(false)
const viewingLinehaul = ref<any>(null)
const loadingDetails = ref(false)

const openViewModal = async (code: string) => {
  isViewModalOpen.value = true
  loadingDetails.value = true
  try {
    const res: any = await getLinehaulByCode(code)
    viewingLinehaul.value = res.data || res
  } catch (err: any) {
    toast.add({ title: 'Viewing Failed', description: err?.data?.message, color: 'error' })
    isViewModalOpen.value = false
  } finally {
    loadingDetails.value = false
  }
}

const newLinehaul = reactive({
  connectedToFacilityId: 1,
  vehicleId: 1,
  courierId: null as number | null,
  scheduledTime: new Date().toISOString(),
  containerBarcodeIds: [] as number[]
})

const statusOptions = ['Scheduled', 'InTransit', 'Completed', 'Cancelled']

const loadLinehauls = async () => {
  loading.value = true
  try {
    const res: any = await getLinehauls()
    // Backend returns { ...facilityRaw, linehauls }
    linehauls.value = res.data?.linehauls || res.linehauls || res.data || []
  } catch (err: any) {
    toast.add({ title: 'Loading Lists Failed', description: err?.data?.message, color: 'error' })
  } finally {
    loading.value = false
  }
}

const handleSearchInput = (val: string) => {
  searchQuery.value = val
  pagination.value.pageIndex = 0
  table.value?.tableApi?.getColumn('code')?.setFilterValue(val || undefined)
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
  table.value?.tableApi?.getColumn('code')?.setFilterValue(undefined)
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
  { accessorKey: 'code', header: 'Linehaul Code' },
  { accessorKey: 'totalBarcodes', header: 'Barcodes' },
  { accessorKey: 'totalParcels', header: 'Parcels' },
  { accessorKey: 'totalWeightGrams', header: 'Weight (g)' },
  { accessorKey: 'status', header: 'Status' },
  { accessorKey: 'actions', header: 'Actions' }
]

const openCreateModal = () => {
  newLinehaul.connectedToFacilityId = 1
  newLinehaul.vehicleId = 1
  newLinehaul.courierId = null
  newLinehaul.scheduledTime = new Date().toISOString()
  newLinehaul.containerBarcodeIds = []
  isCreateModalOpen.value = true
}

const openEditModal = (linehaul: any) => {
  editingLinehaul.value = { ...linehaul }
  isModalOpen.value = true
}

const openDeleteModal = (linehaul: any) => {
  deletingLinehaul.value = linehaul
  isDeleteModalOpen.value = true
}

const handleCreateLinehaul = async () => {
  saving.value = true
  try {
    const res: any = await createLinehaul(newLinehaul)

    isCreateModalOpen.value = false
    toast.add({ title: 'Created', description: res.message || 'Linehaul created successfully', color: 'success' })

    searchQuery.value = ''
    selectedStatus.value = undefined
    pagination.value.pageIndex = 0

    await loadLinehauls()
  } catch (err: any) {
    toast.add({ title: 'Creation Failed', description: err?.data?.message, color: 'error' })
  } finally {
    saving.value = false
  }
}

const handleSaveLinehaul = async () => {
  if (!editingLinehaul.value) return
  saving.value = true
  try {
    const res: any = await updateLinehaul(editingLinehaul.value.code, {
      status: editingLinehaul.value.status,
      totalWeightGrams: editingLinehaul.value.totalWeightGrams,
      totalVolumeCbm: editingLinehaul.value.totalVolumeCbm,
    })
    isModalOpen.value = false
    toast.add({ title: 'Updated', description: res.message || 'Linehaul updated successfully', color: 'success' })
    await loadLinehauls()
  } catch (err: any) {
    toast.add({ title: 'Update Failed', description: err?.data?.message, color: 'error' })
  } finally {
    saving.value = false
  }
}

const handleConfirmDelete = async () => {
  if (!deletingLinehaul.value) return
  saving.value = true
  try {
    const res: any = await deleteLinehaul(deletingLinehaul.value.code)
    isDeleteModalOpen.value = false
    toast.add({ title: 'Deleted', description: res.message || 'Linehaul deleted successfully', color: 'success' })
    await loadLinehauls()
  } catch (err: any) {
    toast.add({ title: 'Deletion Failed', description: err?.data?.message, color: 'error' })
    isDeleteModalOpen.value = false
  } finally {
    saving.value = false
    deletingLinehaul.value = null
  }
}

const copyToClipboard = (text: string) => {
  navigator.clipboard.writeText(text)
  toast.add({ title: 'Copied', description: 'Value copied to clipboard.', color: 'success' })
}

onMounted(() => {
  loadLinehauls()
})

definePageMeta({
  title: 'Linehaul Management'
})

const headerActions = useState('headerActions')

headerActions.value = h(UButton, {
  icon: 'i-lucide-plus',
  label: 'New Linehaul',
  color: 'primary',
  size: 'sm',
  class: 'sm:size-md text-xs sm:text-sm sm:px-3.5 sm:py-2',
  onClick: openCreateModal
})
</script>

<template>
  <div class="space-y-6">
    <!-- Filters & Search Bar -->
    <div
      class="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between bg-gray-800/40 p-4 rounded-xl border border-gray-800">
      <div class="flex flex-col sm:flex-row gap-3 items-stretch flex-1 w-full max-w-xl">
        <UInput :model-value="searchQuery" placeholder="Search linehaul code..." icon="i-lucide-search" class="w-full"
          @update:model-value="handleSearchInput" />

        <div class="flex gap-2 items-center w-full sm:w-auto">
          <USelect :model-value="selectedStatus" :items="statusOptions" placeholder="Filter by Status"
            icon="i-lucide-filter" clearable class="w-full sm:w-48" @update:model-value="handleStatusFilterChange" />

          <UButton v-if="searchQuery || selectedStatus" label="Clear Filter" color="neutral" variant="subtle" size="sm"
            icon="i-lucide-x" @click="clearAllFilters" />
        </div>
      </div>
    </div>

    <!-- Linehauls Table -->
    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <div class="overflow-x-auto">
        <UTable ref="table" v-model:pagination="pagination" v-model:sorting="sorting" :data="linehauls" :columns="columns"
          :loading="loading" :pagination-options="{
            getPaginationRowModel: getPaginationRowModel()
          }" class="w-full min-w-[700px]">
          <template #status-cell="{ row }">
            <UBadge :color="row.original.status === 'Completed' ? 'success' : row.original.status === 'InTransit' ? 'info' : row.original.status === 'Scheduled' ? 'warning' : 'error'" variant="subtle">
              {{ row.original.status }}
            </UBadge>
          </template>

          <template #actions-cell="{ row }">
            <div class="flex items-center gap-2">
              <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-eye"
                @click="openViewModal(row.original.code)" />
              <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-pencil"
                @click="openEditModal(row.original)" />
              <UButton size="xs" color="error" variant="ghost" icon="i-lucide-trash-2"
                @click="openDeleteModal(row.original)" />
            </div>
          </template>
        </UTable>
      </div>

      <!-- Pagination Footer -->
      <div v-if="linehauls.length > 0"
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

    <!-- Create Linehaul Modal -->
    <UModal v-model:open="isCreateModalOpen">
      <template #content>
        <div class="p-6 space-y-6">
          <div class="flex justify-between items-center border-b border-gray-800 pb-4">
            <h3 class="text-lg font-semibold">Create New Linehaul</h3>
            <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="sm" @click="isCreateModalOpen = false" />
          </div>

          <div class="space-y-4">
            <div>
              <label class="block text-xs font-medium text-gray-400 mb-1">Connected To Facility ID *</label>
              <UInput v-model.number="newLinehaul.connectedToFacilityId" type="number" class="w-full" placeholder="2" />
            </div>
            <div>
              <label class="block text-xs font-medium text-gray-400 mb-1">Vehicle ID *</label>
              <UInput v-model.number="newLinehaul.vehicleId" type="number" class="w-full" placeholder="1" />
            </div>
            <div>
              <label class="block text-xs font-medium text-gray-400 mb-1">Courier ID (Optional)</label>
              <UInput v-model.number="newLinehaul.courierId" type="number" class="w-full" placeholder="Leave empty if none" />
            </div>
            <div>
              <label class="block text-xs font-medium text-gray-400 mb-1">Container Barcode IDs (Comma separated)</label>
              <UInput v-model="newLinehaul.containerBarcodeIds" class="w-full" placeholder="101, 102" @update:model-value="(val: string) => newLinehaul.containerBarcodeIds = val.split(',').map(n => Number(n.trim())).filter(n => !isNaN(n))" />
            </div>
          </div>

          <div class="flex justify-end gap-3 border-t border-gray-800 pt-4">
            <UButton label="Cancel" color="neutral" variant="subtle" @click="isCreateModalOpen = false" />
            <UButton label="Create Linehaul" color="primary" :loading="saving" @click="handleCreateLinehaul" />
          </div>
        </div>
      </template>
    </UModal>

    <!-- Edit Linehaul Modal -->
    <UModal v-model:open="isModalOpen">
      <template #content>
        <div class="p-6 space-y-6">
          <div class="flex justify-between items-center border-b border-gray-800 pb-4">
            <h3 class="text-lg font-semibold">Edit Linehaul</h3>
            <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="sm" @click="isModalOpen = false" />
          </div>

          <div v-if="editingLinehaul" class="space-y-4">
            <div>
              <label class="block text-xs font-medium text-gray-400 mb-1">Linehaul Code</label>
              <UInput v-model="editingLinehaul.code" disabled class="w-full" />
            </div>
            <div>
              <label class="block text-xs font-medium text-gray-400 mb-1">Status</label>
              <USelect v-model="editingLinehaul.status" :items="statusOptions" class="w-full" />
            </div>
          </div>

          <div class="flex justify-end gap-3 border-t border-gray-800 pt-4">
            <UButton label="Cancel" color="neutral" variant="subtle" @click="isModalOpen = false" />
            <UButton label="Save Changes" color="primary" :loading="saving" @click="handleSaveLinehaul" />
          </div>
        </div>
      </template>
    </UModal>

    <!-- View Linehaul Details Modal -->
    <UModal v-model:open="isViewModalOpen">
      <template #content>
        <div class="p-6 space-y-6">
          <div class="flex justify-between items-center border-b border-gray-800 pb-4">
            <h3 class="text-lg font-semibold">Linehaul Details</h3>
            <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="sm" @click="isViewModalOpen = false" />
          </div>

          <div v-if="loadingDetails" class="flex justify-center py-8">
            <UIcon name="i-lucide-loader-2" class="w-8 h-8 animate-spin text-primary" />
          </div>

          <div v-else-if="viewingLinehaul" class="space-y-4">
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Linehaul ID</label>
                <p class="text-sm font-mono">#{{ viewingLinehaul.id }}</p>
              </div>
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Status</label>
                <UBadge :color="viewingLinehaul.status === 'Completed' ? 'success' : 'info'" variant="subtle" size="sm">
                  {{ viewingLinehaul.status }}
                </UBadge>
              </div>
            </div>

            <div>
              <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Linehaul Code</label>
              <div class="flex items-center gap-2 bg-gray-900 p-2 rounded border border-gray-800 mt-1">
                <code class="text-xs flex-1 truncate text-primary">{{ viewingLinehaul.code }}</code>
                <UButton icon="i-lucide-copy" variant="ghost" color="neutral" size="xs"
                  @click="copyToClipboard(viewingLinehaul.code)" />
              </div>
            </div>

            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Total Barcodes</label>
                <p class="text-sm text-white">{{ viewingLinehaul.totalBarcodes }}</p>
              </div>
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Total Parcels</label>
                <p class="text-sm text-white">{{ viewingLinehaul.totalParcels }}</p>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Total Weight (g)</label>
                <p class="text-sm text-white">{{ viewingLinehaul.totalWeightGrams }}g</p>
              </div>
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Total Volume (CBM)</label>
                <p class="text-sm text-white">{{ viewingLinehaul.totalVolumeCbm }}</p>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-4 pt-2">
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Created At</label>
                <p class="text-[11px] text-gray-400">{{ new Date(viewingLinehaul.createdAt).toLocaleString() }}</p>
              </div>
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Updated At</label>
                <p class="text-[11px] text-gray-400">{{ new Date(viewingLinehaul.updatedAt).toLocaleString() }}</p>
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
              <h3 class="text-lg font-semibold">Delete Linehaul</h3>
              <p class="text-sm text-gray-400">Are you sure you want to delete linehaul <span class="text-white font-medium">{{
                deletingLinehaul?.code }}</span>? This action cannot be undone.</p>
            </div>
          </div>

          <div class="flex justify-end gap-3 border-t border-gray-800 pt-4">
            <UButton label="Cancel" color="neutral" variant="subtle" @click="isDeleteModalOpen = false" />
            <UButton label="Delete Linehaul" color="error" :loading="saving" @click="handleConfirmDelete" />
          </div>
        </div>
      </template>
    </UModal>
  </div>
</template>