<script setup lang="ts">
import { ref, onMounted, resolveComponent, h } from 'vue'
import { getPaginationRowModel } from '@tanstack/vue-table'

const { getBackhauls, getBackhaulById } = useBackhaulService()
const toast = useToast()

const backhauls = ref<any[]>([])
const loading = ref(false)
const searchQuery = ref('')
const selectedStatus = ref<string | undefined>(undefined)

// Computed filtered backhauls based on search query and status filter
const filteredBackhauls = computed(() => {
  return backhauls.value.filter((item: any) => {
    // Search filter (by ID)
    const matchesSearch = !searchQuery.value || String(item.id).includes(searchQuery.value)

    // Status filter
    if (!selectedStatus.value) return matchesSearch

    const isReturned = item.scheduledAt && item.dispatchedAt && item.returnedAt
    const isInTransit = item.scheduledAt && item.dispatchedAt && !item.returnedAt
    const isScheduled = item.scheduledAt && !item.dispatchedAt

    let itemStatus = 'Unknown'
    if (isReturned) itemStatus = 'Returned'
    else if (isInTransit) itemStatus = 'InTransit'
    else if (isScheduled) itemStatus = 'Scheduled'

    const matchesStatus = itemStatus === selectedStatus.value

    return matchesSearch && matchesStatus
  })
})

// Table ref & pagination state
const table = ref()
const pagination = ref({
  pageIndex: 0,
  pageSize: 10
})
const sorting = ref([{ id: 'id', desc: true }])

const isViewModalOpen = ref(false)
const viewingBackhaul = ref<any>(null)
const loadingDetails = ref(false)

const openViewModal = async (id: string) => {
  isViewModalOpen.value = true
  loadingDetails.value = true
  try {
    const res: any = await getBackhaulById(id)
    viewingBackhaul.value = res.data || res
  } catch {
  } finally {
    loadingDetails.value = false
  }
}

const statusOptions = ['Scheduled', 'InTransit', 'Returned', 'Cancelled']

const loadBackhauls = async () => {
  loading.value = true
  try {
    const res: any = await getBackhauls()
    const responseData = res.data || res
    backhauls.value = responseData?.backhauls || responseData || []
  } catch (err: any) {
    toast.add({ title: 'Loading Lists Failed', description: err?.data?.message, color: 'error' })
  } finally {
    loading.value = false
  }
}

const handleSearchInput = (val: string) => {
  searchQuery.value = val
  pagination.value.pageIndex = 0
}

const handleStatusFilterStatus = (val: any) => {
  selectedStatus.value = val || undefined
  pagination.value.pageIndex = 0
}

const clearAllFilters = () => {
  searchQuery.value = ''
  selectedStatus.value = undefined
  pagination.value.pageIndex = 0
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
  {
    accessorKey: 'scheduledAt',
    header: 'Scheduled At',
    cell: ({ row }: { row: any }) => {
      const val = row.getValue('scheduledAt')
      return val ? new Date(val).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : 'N/A'
    }
  },
  {
    accessorKey: 'dispatchedAt',
    header: 'Dispatched At',
    cell: ({ row }: { row: any }) => {
      const val = row.getValue('dispatchedAt')
      return val ? new Date(val).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : 'N/A'
    }
  },
  {
    accessorKey: 'returnedAt',
    header: 'Returned At',
    cell: ({ row }: { row: any }) => {
      const val = row.getValue('returnedAt')
      return val ? new Date(val).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : 'N/A'
    }
  },
  { accessorKey: 'status', header: 'Status' },
  { accessorKey: 'actions', header: 'Actions' }
]

onMounted(() => {
  loadBackhauls()
})

definePageMeta({
  title: 'Backhaul Management'
})

const headerActions = useState('headerActions')
headerActions.value = null
</script>

<template>
  <div class="space-y-6">
    <!-- BLOCK 1: Filters & Search Bar -->
    <div
      class="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between bg-gray-800/40 p-4 rounded-xl border border-gray-800">
      <div class="flex flex-col sm:flex-row gap-3 items-stretch flex-1 w-full max-w-xl">
        <UInput :model-value="searchQuery" placeholder="Search backhaul code..." icon="i-lucide-search" class="w-full"
          @update:model-value="handleSearchInput" />

        <div class="flex gap-2 items-center w-full sm:w-auto">
          <USelect :model-value="selectedStatus" :items="statusOptions" placeholder="Filter by Status"
            icon="i-lucide-filter" clearable class="w-full sm:w-48" @update:model-value="handleStatusFilterStatus" />

          <UButton v-if="searchQuery || selectedStatus" label="Clear Filter" color="neutral" variant="subtle" size="sm"
            icon="i-lucide-x" @click="clearAllFilters" />
        </div>
      </div>
    </div>

    <!-- Backhauls Table -->
    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <div class="overflow-x-auto">
        <UTable ref="table" v-model:pagination="pagination" v-model:sorting="sorting" :data="filteredBackhauls"
          :columns="columns" :loading="loading" :pagination-options="{
            getPaginationRowModel: getPaginationRowModel()
          }" class="w-full min-w-[700px]">
          <template #status-cell="{ row }">
            <UBadge :color="
                row.original.scheduledAt && row.original.dispatchedAt && row.original.returnedAt ? 'success' :
                row.original.scheduledAt && row.original.dispatchedAt ? 'info' :
                  row.original.scheduledAt ? 'warning' : 'neutral'
              " variant="subtle">
              {{
                row.original.scheduledAt && row.original.dispatchedAt && row.original.returnedAt ? 'Returned' :
                  row.original.scheduledAt && row.original.dispatchedAt ? 'In Transit' :
                    row.original.scheduledAt ? 'Scheduled' : 'Unknown'
              }}
            </UBadge>
          </template>

          <template #actions-cell="{ row }">
            <div class="flex items-center gap-2">
              <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-eye"
                @click="openViewModal(row.original.id)" />
            </div>
          </template>
        </UTable>
      </div>

      <!-- Pagination Footer -->
      <div v-if="backhauls.length > 0"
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

    <!-- View Backhaul Details Modal -->
    <UModal v-model:open="isViewModalOpen">
      <template #content>
        <div class="p-6 space-y-6">
          <div class="flex justify-between items-center border-b border-gray-800 pb-4">
            <h3 class="text-lg font-semibold">Backhaul Details</h3>
            <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="sm" @click="isViewModalOpen = false" />
          </div>

          <div v-if="loadingDetails" class="flex justify-center py-8">
            <UIcon name="i-lucide-loader-2" class="w-8 h-8 animate-spin text-primary" />
          </div>

          <div v-else-if="viewingBackhaul" class="space-y-4">
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Backhaul ID</label>
                <p class="text-sm font-mono">#{{ viewingBackhaul.id }}</p>
              </div>
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Status</label>
                <UBadge :color="
                    viewingBackhaul.scheduledAt && viewingBackhaul.dispatchedAt && viewingBackhaul.returnedAt ? 'success' :
                    viewingBackhaul.scheduledAt && viewingBackhaul.dispatchedAt ? 'info' :
                      viewingBackhaul.scheduledAt ? 'warning' : 'neutral'
                  " variant="subtle" size="sm">
                  {{
                    viewingBackhaul.scheduledAt && viewingBackhaul.dispatchedAt && viewingBackhaul.returnedAt ? 'Returned' :
                      viewingBackhaul.scheduledAt && viewingBackhaul.dispatchedAt ? 'In Transit' :
                        viewingBackhaul.scheduledAt ? 'Scheduled' : 'Unknown'
                  }}
                </UBadge>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-4 pt-2">
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Scheduled At</label>
                <p class="text-[11px] text-gray-400">
                  {{ viewingBackhaul.scheduledAt ? new Date(viewingBackhaul.scheduledAt).toLocaleString() : 'N/A' }}</p>
              </div>
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Dispatched At</label>
                <p class="text-[11px] text-gray-400">
                  {{ viewingBackhaul.dispatchedAt ? new Date(viewingBackhaul.dispatchedAt).toLocaleString() : 'N/A' }}
                </p>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-4 pt-2">
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Returned At</label>
                <p class="text-[11px] text-gray-400">
                  {{ viewingBackhaul.returnedAt ? new Date(viewingBackhaul.returnedAt).toLocaleString() : 'N/A' }}</p>
              </div>
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Updated At</label>
                <p class="text-[11px] text-gray-400">
                  {{ viewingBackhaul.updatedAt ? new Date(viewingBackhaul.updatedAt).toLocaleString() : 'N/A' }}</p>
              </div>
            </div>
          </div>

          <div class="flex justify-end border-t border-gray-800 pt-4">
            <UButton label="Close" color="neutral" variant="subtle" @click="isViewModalOpen = false" />
          </div>
        </div>
      </template>
    </UModal>
  </div>
</template>