<script setup lang="ts">
import { ref, reactive, computed, onMounted, resolveComponent, h } from 'vue'
import { getPaginationRowModel } from '@tanstack/vue-table'
import type {
  ContainerBarcode,
  ContainerBarcodeStatus,
  CreateContainerBarcodePayload,
} from '~/composables/useContainerBarcodeService'
import type { Container } from '~/composables/useContainerService'
import type { SortationBatch } from '~/composables/useSortingBatchService'
import type { FleetTransport } from '~/composables/useFleetTransportService'

const {
  getContainerBarcodes,
  createContainerBarcode,
  getContainerBarcodeById,
  updateContainerBarcode,
  deleteContainerBarcode,
  markContainerBarcodeFull,
  sealContainerBarcode,
  loadContainerBarcodeInCargo,
  deliverContainerBarcode,
  unbagContainerBarcode,
  getContainerBarcodeLabel,
} = useContainerBarcodeService()
const { getContainers } = useContainerService()
const { getSortingBatches } = useSortingBatchService()
const { getFleetTransports } = useFleetTransportService()
const { getParcelByTracking, assignParcelToBag } = useParcelService()
const toast = useToast()

// Table & Filter State
const barcodes = ref<ContainerBarcode[]>([])
const availableContainers = ref<Container[]>([])
const availableBatches = ref<SortationBatch[]>([])
const availableTransports = ref<FleetTransport[]>([])

const loading = ref(false)
const loadingOptions = ref(false)
const searchQuery = ref('')
const selectedStatus = ref<ContainerBarcodeStatus | undefined>(undefined)

const statusOptions: ContainerBarcodeStatus[] = [
  'Open',
  'Full',
  'Sealed',
  'InCargo',
  'Delivered',
  'Unbagged',
]

const table = ref()
const pagination = ref({
  pageIndex: 0,
  pageSize: 10,
})
const sorting = ref([{ id: 'id', desc: true }])

const containerOptions = computed(() =>
  availableContainers.value.map((c) => ({
    label: c.profile
      ? `Container #${c.id} (${c.profile.brand} - ${c.profile.type})`
      : `Container #${c.id}`,
    value: c.id,
  }))
)

const batchOptions = computed(() =>
  availableBatches.value.map((b) => ({
    label: `${b.code} (${b.status})`,
    value: b.id,
  }))
)

const transportOptions = computed(() =>
  availableTransports.value.map((t) => ({
    label: `Transport #${t.id} (${t.scheduledFor || 'General'})`,
    value: t.id,
  }))
)

// Modal State
const isFormModalOpen = ref(false)
const isViewModalOpen = ref(false)
const isDeleteModalOpen = ref(false)
const isScanBagModalOpen = ref(false)

const isEditing = ref(false)
const editingId = ref<number | null>(null)
const viewingBarcode = ref<ContainerBarcode | null>(null)
const deletingBarcode = ref<ContainerBarcode | null>(null)
const scanningBarcode = ref<ContainerBarcode | null>(null)

const saving = ref(false)
const transitioning = ref(false)
const printingId = ref<number | null>(null)
const loadingDetails = ref(false)
const baggingParcel = ref(false)

// Scan & Bag Form State
const scanMode = ref<'scanner' | 'manual'>('manual')
const scanInput = ref('')
const scannedParcelResult = ref<any>(null)

const formState = reactive<{
  code: string
  containerId: number | undefined
  sortingBatchId: number | undefined
  fleetTransportId: number | undefined
  status: ContainerBarcodeStatus
  totalWeightGrams: number
  totalVolumeCbm: number
  totalDeclaredValue: number
  totalParcels: number
}>({
  code: '',
  containerId: undefined,
  sortingBatchId: undefined,
  fleetTransportId: undefined,
  status: 'Open',
  totalWeightGrams: 0,
  totalVolumeCbm: 0,
  totalDeclaredValue: 0,
  totalParcels: 0,
})

const resetForm = () => {
  formState.code = ''
  formState.containerId = undefined
  formState.sortingBatchId = undefined
  formState.fleetTransportId = undefined
  formState.status = 'Open'
  formState.totalWeightGrams = 0
  formState.totalVolumeCbm = 0
  formState.totalDeclaredValue = 0
  formState.totalParcels = 0
}

// Data Loading
const loadBarcodes = async () => {
  loading.value = true
  try {
    const res = await getContainerBarcodes()
    barcodes.value = res.data || []
  } catch {
    // Handled globally by $logisticsApi onResponseError
  } finally {
    loading.value = false
  }
}

const loadDropdownOptions = async () => {
  loadingOptions.value = true
  try {
    const [containersRes, batchesRes, transportsRes] = await Promise.allSettled([
      getContainers(),
      getSortingBatches(),
      getFleetTransports(),
    ])

    if (containersRes.status === 'fulfilled') {
      availableContainers.value = containersRes.value.data || []
    }
    if (batchesRes.status === 'fulfilled') {
      availableBatches.value = batchesRes.value.data || []
    }
    if (transportsRes.status === 'fulfilled') {
      availableTransports.value = transportsRes.value.data || []
    }
  } finally {
    loadingOptions.value = false
  }
}

// Filters
const handleSearchInput = (val: string) => {
  searchQuery.value = val
  pagination.value.pageIndex = 0
  table.value?.tableApi?.getColumn('code')?.setFilterValue(val || undefined)
}

const handleStatusFilterChange = (val: ContainerBarcodeStatus | undefined) => {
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

const getStatusBadgeColor = (status: ContainerBarcodeStatus) => {
  switch (status) {
    case 'Open':
      return 'primary'
    case 'Full':
      return 'warning'
    case 'Sealed':
      return 'info'
    case 'InCargo':
      return 'secondary'
    case 'Delivered':
      return 'success'
    case 'Unbagged':
      return 'neutral'
    default:
      return 'neutral'
  }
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
    cell: ({ row }: { row: any }) => `#${row.getValue('id')}`,
  },
  { accessorKey: 'code', header: 'Barcode' },
  { accessorKey: 'containerId', header: 'Container' },
  { accessorKey: 'totalParcels', header: 'Parcels' },
  { accessorKey: 'totalWeightGrams', header: 'Weight (g)' },
  { accessorKey: 'totalVolumeCbm', header: 'Volume (CBM)' },
  { accessorKey: 'status', header: 'Status' },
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

const openEditModal = async (barcode: ContainerBarcode) => {
  isEditing.value = true
  editingId.value = barcode.id
  formState.code = barcode.code
  formState.containerId = barcode.containerId
  formState.sortingBatchId = barcode.sortingBatchId
  formState.fleetTransportId = barcode.fleetTransportId
  formState.status = barcode.status
  formState.totalWeightGrams = barcode.totalWeightGrams
  formState.totalVolumeCbm = barcode.totalVolumeCbm
  formState.totalDeclaredValue = barcode.totalDeclaredValue
  formState.totalParcels = barcode.totalParcels
  isFormModalOpen.value = true
  await loadDropdownOptions()
}

const openViewModal = async (id: number) => {
  isViewModalOpen.value = true
  loadingDetails.value = true
  try {
    const res = await getContainerBarcodeById(id)
    viewingBarcode.value = res.data
  } catch {
    isViewModalOpen.value = false
  } finally {
    loadingDetails.value = false
  }
}

const openDeleteModal = (barcode: ContainerBarcode) => {
  deletingBarcode.value = barcode
  isDeleteModalOpen.value = true
}

const handleSealBarcode = async (barcode: ContainerBarcode) => {
  transitioning.value = true
  try {
    const res: any = await sealContainerBarcode(barcode.id)
    toast.add({
      title: 'Container Sealed! 🔒',
      description: res.message || `Barcode ${barcode.code} successfully sealed.`,
      color: 'success'
    })
    await loadBarcodes()
  } catch (err: any) {
    toast.add({
      title: 'Sealing Failed',
      description: err?.data?.message || 'Could not seal container barcode.',
      color: 'error'
    })
  } finally {
    transitioning.value = false
  }
}

const handleUnbagBarcode = async (barcode: ContainerBarcode) => {
  transitioning.value = true
  try {
    const res: any = await unbagContainerBarcode(barcode.id)
    toast.add({
      title: 'Container Unbagged! 📦',
      description: res.message || `Barcode ${barcode.code} status updated to Unbagged.`,
      color: 'success'
    })
    await loadBarcodes()
  } catch (err: any) {
    toast.add({
      title: 'Unbag Failed',
      description: err?.data?.message || 'Could not unbag container barcode.',
      color: 'error'
    })
  } finally {
    transitioning.value = false
  }
}

const openScanBagModal = (barcode: ContainerBarcode) => {
  scanningBarcode.value = barcode
  scanInput.value = ''
  scannedParcelResult.value = null
  scanMode.value = 'manual'
  isScanBagModalOpen.value = true
}

const handleBagParcel = async () => {
  console.log(scanInput.value.trim())
  if (!scanInput.value.trim() || !scanningBarcode.value) return
  baggingParcel.value = true
  try {
    const trackingNumber = scanInput.value.trim()

    const bagRes: any = await assignParcelToBag(trackingNumber, scanningBarcode.value.id)

    toast.add({
      title: 'Parcel Bagged Successfully! 📦',
      description: bagRes.message || `Parcel ${trackingNumber} added to barcode ${scanningBarcode.value.code}.`,
      color: 'success'
    })

    scanInput.value = ''
    await loadBarcodes()
  } catch {
  } finally {
    baggingParcel.value = false
  }
}


const handleConfirmBagParcel = async () => {
  if (!scanningBarcode.value || !scannedParcelResult.value) return
  baggingParcel.value = true
  try {
    const res: any = await bagParcel({
      trackingNumber: scannedParcelResult.value.trackingNumber,
      containerBarcodeId: scanningBarcode.value.id
    })
    toast.add({ title: 'Parcel Bagged Successfully!', description: res.message || 'Parcel added to container barcode.', color: 'success' })
    isScanBagModalOpen.value = false
    await loadBarcodes()
  } catch (err: any) {
    toast.add({ title: 'Bagging Failed', description: err?.data?.message || 'Could not bag parcel.', color: 'error' })
  } finally {
    baggingParcel.value = false
  }
}

// Validation (Matches TypeBox StoreContainerBarcodeBodySchema)
const validateForm = (): boolean => {
  if (!formState.code.trim()) {
    toast.add({
      title: 'Validation Error',
      description: 'Barcode code is required.',
      color: 'warning',
    })
    return false
  }

  if (formState.code.trim().length > 50) {
    toast.add({
      title: 'Validation Error',
      description: 'Barcode code must be 50 characters or fewer.',
      color: 'warning',
    })
    return false
  }

  if (!formState.containerId || formState.containerId < 1) {
    toast.add({
      title: 'Validation Error',
      description: 'Please select a valid container.',
      color: 'warning',
    })
    return false
  }

  if (
    formState.totalWeightGrams < 0 ||
    formState.totalVolumeCbm < 0 ||
    formState.totalDeclaredValue < 0 ||
    formState.totalParcels < 0
  ) {
    toast.add({
      title: 'Validation Error',
      description: 'Weight, volume, declared value, and parcel count cannot be negative.',
      color: 'warning',
    })
    return false
  }

  return true
}

// CRUD Submit Handlers
const handleSaveBarcode = async () => {
  if (!validateForm()) return

  const payload: CreateContainerBarcodePayload = {
    code: formState.code.trim(),
    containerId: Number(formState.containerId),
    ...(formState.sortingBatchId ? { sortingBatchId: Number(formState.sortingBatchId) } : {}),
    ...(formState.fleetTransportId ? { fleetTransportId: Number(formState.fleetTransportId) } : {}),
    status: formState.status,
    totalWeightGrams: Math.round(Number(formState.totalWeightGrams)),
    totalVolumeCbm: Number(formState.totalVolumeCbm),
    totalDeclaredValue: Number(formState.totalDeclaredValue),
    totalParcels: Math.round(Number(formState.totalParcels)),
  }

  saving.value = true
  try {
    if (isEditing.value && editingId.value !== null) {
      const res = await updateContainerBarcode(editingId.value, payload)
      isFormModalOpen.value = false
      toast.add({
        title: 'Updated',
        description: res.message || 'Container barcode updated successfully.',
        color: 'success',
      })
    } else {
      const res = await createContainerBarcode(payload)
      isFormModalOpen.value = false
      toast.add({
        title: 'Created',
        description: res.message || 'Container barcode created successfully.',
        color: 'success',
      })
    }
    await loadBarcodes()
  } catch {
    // Handled globally by $logisticsApi onResponseError
  } finally {
    saving.value = false
  }
}
const handleConfirmDelete = async () => {
  if (!deletingBarcode.value) return
  saving.value = true
  try {
    const res = await deleteContainerBarcode(deletingBarcode.value.id)
    isDeleteModalOpen.value = false
    toast.add({
      title: 'Deleted',
      description: res.message || 'Container barcode deleted successfully.',
      color: 'success',
    })
    await loadBarcodes()
  } catch {
    isDeleteModalOpen.value = false
  } finally {
    saving.value = false
    deletingBarcode.value = null
  }
}
// Lifecycle Status Transitions
const handleStatusTransition = async (
  action: 'full' | 'seal' | 'in-cargo' | 'deliver' | 'unbag'
) => {
  if (!viewingBarcode.value) return
  transitioning.value = true
  try {
    const id = viewingBarcode.value.id
    let res
    if (action === 'full') res = await markContainerBarcodeFull(id)
    else if (action === 'seal') res = await sealContainerBarcode(id)
    else if (action === 'in-cargo') res = await loadContainerBarcodeInCargo(id)
    else if (action === 'deliver') res = await deliverContainerBarcode(id)
    else res = await unbagContainerBarcode(id)
    viewingBarcode.value = res.data
    toast.add({
      title: 'Status Updated',
      description: res.message || 'Container barcode status updated.',
      color: 'success',
    })
    await loadBarcodes()
  } catch {
    // Handled globally by $logisticsApi onResponseError
  } finally {
    transitioning.value = false
  }
}
// Printable Label Handler
const handlePrintLabel = async (id: number) => {
  printingId.value = id
  try {
    const html = await getContainerBarcodeLabel(id)
    const printWindow = window.open('', '_blank', 'width=600,height=800')
    if (printWindow) {
      printWindow.document.open()
      printWindow.document.write(html)
      printWindow.document.close()
      printWindow.focus()
      printWindow.print()
    }
  } catch {
    // Handled globally by $logisticsApi onResponseError
  } finally {
    printingId.value = null
  }
}
const copyToClipboard = (text: string) => {
  navigator.clipboard.writeText(text)
  toast.add({
    title: 'Copied',
    description: 'Barcode copied to clipboard.',
    color: 'success',
  })
}

onMounted(async () => {
  await Promise.all([loadBarcodes(), loadDropdownOptions()])
})
definePageMeta({
  title: 'Container Barcodes',
})
const headerActions = useState('headerActions')
headerActions.value = h(UButton, {
  icon: 'i-lucide-plus',
  label: 'New Container Barcode',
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
        <UInput :model-value="searchQuery" placeholder="Search barcode..." icon="i-lucide-search" class="w-full"
          @update:model-value="handleSearchInput" />

        <div class="flex gap-2 items-center w-full sm:w-auto">
          <USelect :model-value="selectedStatus" :items="statusOptions" placeholder="Filter by Status"
            icon="i-lucide-filter" clearable class="w-full sm:w-48" @update:model-value="handleStatusFilterChange" />

          <UButton v-if="searchQuery || selectedStatus" label="Clear Filter" color="neutral" variant="subtle" size="sm"
            icon="i-lucide-x" @click="clearAllFilters" />
        </div>
      </div>
    </div>

    <!-- Container Barcodes Table -->
    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <div class="overflow-x-auto">
        <UTable ref="table" v-model:pagination="pagination" v-model:sorting="sorting" :data="barcodes"
          :columns="columns" :loading="loading" :pagination-options="{
            getPaginationRowModel: getPaginationRowModel()
          }" class="w-full min-w-[800px]">
          <template #code-cell="{ row }">
            <span class="font-mono text-xs font-semibold text-primary">
              {{ row.original.code }}
            </span>
          </template>

          <template #containerId-cell="{ row }">
            <span v-if="row.original.container?.profile" class="text-xs text-gray-200">
              #{{ row.original.containerId }} ({{ row.original.container.profile.brand }} -
              {{ row.original.container.profile.type }})
            </span>
            <span v-else class="font-mono text-xs text-gray-400">
              Container #{{ row.original.containerId }}
            </span>
          </template>

          <template #totalWeightGrams-cell="{ row }">
            {{ row.original.totalWeightGrams.toLocaleString() }}g
          </template>

          <template #status-cell="{ row }">
            <UBadge :color="getStatusBadgeColor(row.original.status)" variant="subtle">
              {{ row.original.status }}
            </UBadge>
          </template>

          <template #actions-cell="{ row }">
            <div class="flex items-center gap-1.5">
              <!-- Scan & Bag Button (Appears only if Open) -->
              <UButton v-if="row.original.status === 'Open'" size="xs" color="primary" variant="ghost"
                icon="i-lucide-scan-line" title="Scan & Bag Parcel" @click="openScanBagModal(row.original)" />

              <!-- Seal Button (Appears if Open or Full) -->
              <UButton v-if="row.original.status === 'Open' || row.original.status === 'Full'" size="xs" color="warning"
                variant="ghost" icon="i-lucide-lock" title="Seal Container Barcode" :loading="transitioning"
                @click="handleSealBarcode(row.original)" />

              <!-- Unbag Button (Appears only if Delivered) -->
              <UButton v-if="row.original.status === 'Delivered'" size="xs" color="info" variant="ghost"
                icon="i-lucide-package-open" title="Unbag Container Barcode" :loading="transitioning"
                @click="handleUnbagBarcode(row.original)" />

              <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-printer"
                :loading="printingId === row.original.id" @click="handlePrintLabel(row.original.id)" />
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
      <div v-if="barcodes.length > 0"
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

    <!-- Create / Edit Container Barcode Modal -->
    <UModal v-model:open="isFormModalOpen">
      <template #content>
        <div class="p-6 space-y-6 max-h-[85vh] overflow-y-auto">
          <div class="flex justify-between items-center border-b border-gray-800 pb-4">
            <h3 class="text-lg font-semibold">
              {{ isEditing ? 'Edit Container Barcode' : 'New Container Barcode' }}
            </h3>
            <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="sm" @click="isFormModalOpen = false" />
          </div>

          <div v-if="loadingOptions" class="flex justify-center py-8">
            <UIcon name="i-lucide-loader-2" class="w-8 h-8 animate-spin text-primary" />
          </div>

          <div v-else class="space-y-4">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-medium text-gray-400 mb-1">Barcode Code *</label>
                <UInput v-model="formState.code" placeholder="e.g. CB-20261230-001" class="w-full" />
              </div>

              <div>
                <label class="block text-xs font-medium text-gray-400 mb-1">Status *</label>
                <USelect v-model="formState.status" :items="statusOptions" class="w-full" />
              </div>
            </div>

            <div>
              <label class="block text-xs font-medium text-gray-400 mb-1">Container *</label>
              <USelect v-model="formState.containerId" :items="containerOptions" value-attribute="value"
                placeholder="Choose Container..." class="w-full" />
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-medium text-gray-400 mb-1">Sorting Batch (Optional)</label>
                <USelect v-model="formState.sortingBatchId" :items="batchOptions" value-attribute="value"
                  placeholder="None" clearable class="w-full" />
              </div>

              <div>
                <label class="block text-xs font-medium text-gray-400 mb-1">Fleet Transport (Optional)</label>
                <USelect v-model="formState.fleetTransportId" :items="transportOptions" value-attribute="value"
                  placeholder="None" clearable class="w-full" />
              </div>
            </div>

            <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label class="block text-xs font-medium text-gray-400 mb-1">Parcels</label>
                <UInput v-model.number="formState.totalParcels" type="number" min="0" step="1" class="w-full" />
              </div>

              <div>
                <label class="block text-xs font-medium text-gray-400 mb-1">Weight (g)</label>
                <UInput v-model.number="formState.totalWeightGrams" type="number" min="0" step="1" class="w-full" />
              </div>

              <div>
                <label class="block text-xs font-medium text-gray-400 mb-1">Volume (CBM)</label>
                <UInput v-model.number="formState.totalVolumeCbm" type="number" min="0" step="0.01" class="w-full" />
              </div>

              <div>
                <label class="block text-xs font-medium text-gray-400 mb-1">Declared Value</label>
                <UInput v-model.number="formState.totalDeclaredValue" type="number" min="0" step="0.01"
                  class="w-full" />
              </div>
            </div>
          </div>

          <div class="flex justify-end gap-3 border-t border-gray-800 pt-4">
            <UButton label="Cancel" color="neutral" variant="subtle" @click="isFormModalOpen = false" />
            <UButton :label="isEditing ? 'Save Changes' : 'Create Barcode'" color="primary" :loading="saving"
              @click="handleSaveBarcode" />
          </div>
        </div>
      </template>
    </UModal>

    <!-- View Container Barcode Details & Lifecycle Modal -->
    <UModal v-model:open="isViewModalOpen">
      <template #content>
        <div class="p-6 space-y-6">
          <div class="flex justify-between items-center border-b border-gray-800 pb-4">
            <h3 class="text-lg font-semibold">Container Barcode Details</h3>
            <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="sm" @click="isViewModalOpen = false" />
          </div>

          <div v-if="loadingDetails" class="flex justify-center py-8">
            <UIcon name="i-lucide-loader-2" class="w-8 h-8 animate-spin text-primary" />
          </div>

          <div v-else-if="viewingBarcode" class="space-y-4">
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Barcode ID</label>
                <p class="text-sm font-mono">#{{ viewingBarcode.id }}</p>
              </div>
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Status</label>
                <UBadge :color="getStatusBadgeColor(viewingBarcode.status)" variant="subtle" size="sm">
                  {{ viewingBarcode.status }}
                </UBadge>
              </div>
            </div>

            <div>
              <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Barcode</label>
              <div class="flex items-center gap-2 bg-gray-900 p-2 rounded border border-gray-800 mt-1">
                <code class="text-xs flex-1 truncate text-primary">{{ viewingBarcode.code }}</code>
                <UButton icon="i-lucide-copy" variant="ghost" color="neutral" size="xs"
                  @click="copyToClipboard(viewingBarcode.code)" />
                <UButton icon="i-lucide-printer" variant="ghost" color="neutral" size="xs"
                  :loading="printingId === viewingBarcode.id" @click="handlePrintLabel(viewingBarcode.id)" />
              </div>
            </div>

            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Total Parcels</label>
                <p class="text-sm text-white">{{ viewingBarcode.totalParcels }}</p>
              </div>
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Total Weight</label>
                <p class="text-sm text-white">{{ viewingBarcode.totalWeightGrams.toLocaleString() }}g</p>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Total Volume</label>
                <p class="text-sm text-white">{{ viewingBarcode.totalVolumeCbm }} CBM</p>
              </div>
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Declared Value</label>
                <p class="text-sm text-white">${{ Number(viewingBarcode.totalDeclaredValue).toFixed(2) }}</p>
              </div>
            </div>

            <!-- Lifecycle Status Actions -->
            <div class="pt-3 border-t border-gray-800">
              <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500 mb-2">
                Lifecycle Actions
              </label>
              <div class="flex flex-wrap gap-2">
                <UButton v-if="viewingBarcode.status === 'Open'" label="Mark Full" size="xs" color="warning"
                  variant="subtle" :loading="transitioning" @click="handleStatusTransition('full')" />
                <UButton v-if="viewingBarcode.status === 'Full' || viewingBarcode.status === 'Open'" label="Seal Bag"
                  size="xs" color="info" variant="subtle" :loading="transitioning"
                  @click="handleStatusTransition('seal')" />
                <UButton v-if="viewingBarcode.status === 'Sealed'" label="Load In Cargo" size="xs" color="secondary"
                  variant="subtle" :loading="transitioning" @click="handleStatusTransition('in-cargo')" />
                <UButton v-if="viewingBarcode.status === 'InCargo' || viewingBarcode.status === 'Sealed'"
                  label="Mark Delivered" size="xs" color="success" variant="subtle" :loading="transitioning"
                  @click="handleStatusTransition('deliver')" />
                <UButton v-if="viewingBarcode.status === 'Delivered'" label="Unbag" size="xs" color="neutral"
                  variant="subtle" :loading="transitioning" @click="handleStatusTransition('unbag')" />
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
              <h3 class="text-lg font-semibold">Delete Container Barcode</h3>
              <p class="text-sm text-gray-400">
                Are you sure you want to delete barcode
                <span class="text-white font-medium">{{ deletingBarcode?.code }}</span>?
                This action cannot be undone.
              </p>
            </div>
          </div>

          <div class="flex justify-end gap-3 border-t border-gray-800 pt-4">
            <UButton label="Cancel" color="neutral" variant="subtle" @click="isDeleteModalOpen = false" />
            <UButton label="Delete Barcode" color="error" :loading="saving" @click="handleConfirmDelete" />
          </div>
        </div>
      </template>
    </UModal>

    <!-- Scan & Bag Parcel Modal -->
    <UModal v-model:open="isScanBagModalOpen">
      <template #content>
        <div class="p-6 space-y-6">
          <div class="flex justify-between items-center border-b border-gray-800 pb-4">
            <div>
              <h3 class="text-lg font-semibold">Scan & Bag Parcel</h3>
              <p class="text-xs text-gray-400">Target Container Barcode: <span
                  class="font-mono text-primary font-bold">{{ scanningBarcode?.code }}</span></p>
            </div>
            <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="sm" @click="isScanBagModalOpen = false" />
          </div>

          <div class="space-y-4">
            <!-- Mode Switcher Tabs -->
            <div class="flex bg-gray-900 p-1 rounded-lg border border-gray-800">
              <button class="flex-1 py-1.5 text-xs font-semibold rounded-md transition"
                :class="scanMode === 'manual' ? 'bg-primary text-white shadow' : 'text-gray-400 hover:text-white'"
                @click="scanMode = 'manual'">
                ⌨️ Manual Input
              </button>
              <button class="flex-1 py-1.5 text-xs font-semibold rounded-md transition"
                :class="scanMode === 'scanner' ? 'bg-primary text-white shadow' : 'text-gray-400 hover:text-white'"
                @click="scanMode = 'scanner'">
                📷 Hardware Barcode Scanner
              </button>
            </div>

            <!-- Input Section -->
            <div class="space-y-2">
              <label class="block text-xs font-medium text-gray-400">
                {{ scanMode === 'manual' ? 'Enter Tracking Number *' : 'Scan Barcode into Field *' }}
              </label>
              <div class="flex gap-2">
                <UInput v-model="scanInput"
                  :placeholder="scanMode === 'manual' ? 'TRK-20261005-XXXX' : 'Awaiting barcode scanner input...'"
                  icon="i-lucide-barcode" class="flex-1" autofocus @keyup.enter="handleBagParcel" />
                <UButton label="Bag Parcel" color="success" icon="i-lucide-package-plus" :loading="baggingParcel"
                  @click="handleBagParcel" />
              </div>
            </div>

            <!-- Scanned Parcel Details Preview -->
            <div v-if="scannedParcelResult" class="p-4 bg-gray-900 rounded-xl border border-gray-800 space-y-2 text-xs">
              <div class="flex justify-between items-center border-b border-gray-800 pb-2">
                <span class="text-gray-400 font-semibold">PARCEL MATCHED</span>
                <UBadge color="success" variant="subtle">{{ scannedParcelResult.status }}</UBadge>
              </div>
              <p><span class="text-gray-400">Tracking:</span> <span
                  class="font-mono text-primary font-bold">{{ scannedParcelResult.trackingNumber }}</span></p>
              <p><span class="text-gray-400">Weight:</span> {{ scannedParcelResult.weightGrams }}g | <span
                  class="text-gray-400">Declared Value:</span> ${{ scannedParcelResult.declaredValue }}</p>
            </div>
          </div>

          <div class="flex justify-end gap-3 border-t border-gray-800 pt-4">
            <UButton label="Cancel" color="neutral" variant="subtle" @click="isScanBagModalOpen = false" />
          </div>
        </div>
      </template>
    </UModal>
  </div>
</template>