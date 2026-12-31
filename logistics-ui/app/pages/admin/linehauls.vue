<script setup lang="ts">
import { ref, onMounted, reactive, resolveComponent, h, nextTick, computed, watch } from 'vue'
import { getPaginationRowModel } from '@tanstack/vue-table'
import * as maplibregl from 'maplibre-gl'
import { CalendarDate } from '@internationalized/date'

const { getLinehauls, createLinehaul, getLinehaulAllocateOptions, getLinehaulByCode, updateLinehaul, deleteLinehaul } = useLinehaulService()
const toast = useToast()

const linehauls = ref<any[]>([])
const loading = ref(false)
const searchQuery = ref('')
const selectedStatus = ref<string | undefined>(undefined)

// Allocation & Create Options State
const availableConnectedFacilities = ref<any[]>([])
const availableVehicles = ref<any[]>([])
const availableCouriers = ref<any[]>([])
const loadingOptions = ref(false)

// Table ref & pagination state
const table = ref()
const pagination = ref({
  pageIndex: 0,
  pageSize: 10
})
const sorting = ref([{ id: 'id', desc: true }])

// Modal State
const isModalOpen = ref(false)
const isAllocateModalOpen = ref(false)
const isConfirmCreateModalOpen = ref(false)
const isDeleteModalOpen = ref(false)
const editingLinehaul = ref<any>(null)
const deletingLinehaul = ref<any>(null)
const saving = ref(false)

const isViewModalOpen = ref(false)
const viewingLinehaul = ref<any>(null)
const loadingDetails = ref(false)

const allocationForm = reactive({
  connectedToFacilityId: undefined as number | undefined,
  vehicleId: undefined as number | undefined,
  courierId: undefined as number | undefined,
  scheduledTime: new Date().toISOString(),
  selectedBarcodeIds: [] as number[]
})

const finalLinehaulForm = reactive({
  connectedToFacilityId: 0,
  vehicleId: 0,
  courierId: null as number | null,
  scheduledTime: new Date().toISOString(),
  containerBarcodeIds: [] as number[]
})

const availableContainerBarcodes = computed(() => {
  if (!allocationForm.connectedToFacilityId) return []
  const matchedFacility = availableConnectedFacilities.value.find(
    (cf: any) => cf.id === allocationForm.connectedToFacilityId
  )
  const barcodes = matchedFacility?.containerBarcodes || []
  // Only show sealed container barcodes available for linehaul
  return barcodes.filter((b: any) => b.status === 'Sealed')
})

watch(
  () => allocationForm.connectedToFacilityId,
  () => {
    allocationForm.selectedBarcodeIds = []
  }
)

let mapInstance: maplibregl.Map | null = null

const initMap = (facilityData: any) => {
  const currentFacility = facilityData?.facility || {}
  const connectedFacilities = facilityData?.connectedFacilities || []
  const networkLegs = facilityData?.networkLegs || []
  const centerCoords = currentFacility.location?.coordinates || [121.08, 14.60]

  if (mapInstance) {
    mapInstance.remove()
    mapInstance = null
  }

  const map = new (maplibregl.Map as any)({
    container: 'linehaul-map-container',
    style: 'https://tiles.openfreemap.org/styles/bright',
    center: centerCoords,
    zoom: 9
  })

  mapInstance = map

  map.on('load', () => {
    // NETWORK LEGS (LineStrings)
    const legFeatures = networkLegs.map((leg: any) => ({
      type: 'Feature' as const,
      geometry: leg.route,
      properties: { laneCode: leg.laneCode, distance: leg.distanceMtr }
    }))

    if (legFeatures.length > 0) {
      map.addSource('legs-source', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: legFeatures }
      })
      map.addLayer({
        id: 'leg-lines',
        type: 'line',
        source: 'legs-source',
        paint: { 'line-color': '#6366f1', 'line-width': 3, 'line-dasharray': [2, 2] }
      })
    }

    // FACILITY POINT (Origin)
    if (currentFacility.location) {
      map.addSource('facility-source', {
        type: 'geojson',
        data: {
          type: 'Feature',
          geometry: currentFacility.location,
          properties: { name: currentFacility.name, type: currentFacility.type }
        }
      })
      map.addLayer({
        id: 'facility-point',
        type: 'circle',
        source: 'facility-source',
        paint: {
          'circle-radius': 10,
          'circle-color': '#059669',
          'circle-stroke-width': 2,
          'circle-stroke-color': '#ffffff'
        }
      })
    }

    // CONNECTED FACILITIES
    const connectedFeatures = connectedFacilities.map((cf: any) => {
      const facilityObj = cf.connectedToFacility || cf
      const loc = facilityObj.location
      if (!loc || !loc.coordinates) return null
      return {
        type: 'Feature' as const,
        geometry: loc,
        properties: { id: facilityObj.id, name: facilityObj.name, type: facilityObj.type }
      }
    }).filter(Boolean)

    if (connectedFeatures.length > 0) {
      map.addSource('connected-facilities-source', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: connectedFeatures }
      })
      map.addLayer({
        id: 'connected-facility-points',
        type: 'circle',
        source: 'connected-facilities-source',
        paint: {
          'circle-radius': 8,
          'circle-color': '#f59e0b',
          'circle-stroke-width': 2,
          'circle-stroke-color': '#ffffff'
        }
      })

      map.on('click', 'connected-facility-points', (e: any) => {
        if (!e.features || !e.features[0]) return
        const props = e.features[0].properties
        new (maplibregl.Popup as any)()
          .setLngLat(e.lngLat)
          .setHTML(`
            <div class="p-2 text-gray-900">
              <p class="font-bold border-b mb-1">${props.name}</p>
              <p class="text-xs"><b>Type:</b> ${props.type}</p>
            </div>
          `)
          .addTo(map)
      })
    }
  })
}

// Computed Capacity & Metrics based on selected Container Barcodes
const selectedBarcodesData = computed(() => {
  return availableContainerBarcodes.value.filter((b: any) => allocationForm.selectedBarcodeIds.includes(b.id))
})

const totalAllocatedWeight = computed(() => {
  return selectedBarcodesData.value.reduce((sum, b) => sum + (b.totalWeightGrams || 0), 0)
})

const totalAllocatedVolume = computed(() => {
  return selectedBarcodesData.value.reduce((sum, b) => sum + (b.totalVolumeCbm || 0), 0)
})

const selectedVehicleObj = computed(() => {
  return availableVehicles.value.find((v: any) => v.id === allocationForm.vehicleId)
})

const maxWeightCapacity = computed(() => {
  return selectedVehicleObj.value?.vehicleProfile?.maxWeightCapacityG || 1000000
})

const maxVolumeCapacity = computed(() => {
  return selectedVehicleObj.value?.vehicleProfile?.maxUsableVolumeCbm || 10
})

const weightUtilization = computed(() => {
  return Math.min(100, Math.round((totalAllocatedWeight.value / maxWeightCapacity.value) * 100))
})

const volumeUtilization = computed(() => {
  return Math.min(100, Math.round((totalAllocatedVolume.value / maxVolumeCapacity.value) * 100))
})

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

const statusOptions = ['Scheduled', 'InTransit', 'Completed', 'Cancelled']

const loadLinehauls = async () => {
  loading.value = true
  try {
    const res: any = await getLinehauls()
    const responseData = res.data || res

    // Extract linehauls from facility response object
    linehauls.value = responseData?.linehauls || []

    // Initialize Map with facility, connectedFacilities & networkLegs data
    if (responseData) {
      await nextTick()
      initMap({
        facility: responseData,
        connectedFacilities: responseData.connectedFacilities || [],
        networkLegs: (responseData.connectedFacilities || []).map((cf: any) => cf.networkLeg).filter(Boolean)
      })
    }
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

const openAllocateModal = async () => {
  allocationForm.connectedToFacilityId = undefined
  allocationForm.vehicleId = undefined
  allocationForm.courierId = undefined
  allocationForm.scheduledTime = new Date().toISOString()
  allocationForm.selectedBarcodeIds = []
  isAllocateModalOpen.value = true

  loadingOptions.value = true
  try {
    const res: any = await getLinehaulAllocateOptions()
    const data = res.data || res

    availableConnectedFacilities.value = data.connectedFacilities || []
    availableVehicles.value = data.availableVehicles || []
    availableCouriers.value = data.availableCouriers || []

    // Pre-select first connected facility, vehicle, and courier by default
    if (availableConnectedFacilities.value.length > 0) {
      allocationForm.connectedToFacilityId = availableConnectedFacilities.value[0].id
    }
    if (availableVehicles.value.length > 0) {
      allocationForm.vehicleId = availableVehicles.value[0].id
    }
    if (availableCouriers.value.length > 0) {
      allocationForm.courierId = availableCouriers.value[0].id
    }
  } catch (err: any) {
    toast.add({ title: 'Failed to Load Options', description: err?.data?.message, color: 'error' })
  } finally {
    loadingOptions.value = false
  }
}

const calendarValue = ref(new CalendarDate(
  new Date().getFullYear(),
  new Date().getMonth() + 1,
  new Date().getDate()
))

const selectedTime = ref('08:00')

const updateScheduledTime = () => {
  if (calendarValue.value) {
    const [hours, minutes] = selectedTime.value.split(':')
    const date = new Date(calendarValue.value.year, calendarValue.value.month - 1, calendarValue.value.day, Number(hours), Number(minutes))
    finalLinehaulForm.scheduledTime = date.toISOString()
  }
}

watch([calendarValue, selectedTime], () => {
  updateScheduledTime()
})

const openEditModal = (linehaul: any) => {
  editingLinehaul.value = { ...linehaul }
  isModalOpen.value = true
}

const openDeleteModal = (linehaul: any) => {
  deletingLinehaul.value = linehaul
  isDeleteModalOpen.value = true
}

const proceedToConfirmModal = () => {
  if (!allocationForm.connectedToFacilityId || !allocationForm.vehicleId || allocationForm.selectedBarcodeIds.length === 0) {
    toast.add({ title: 'Validation Error', description: 'Please select a connected facility, vehicle, and at least one container barcode.', color: 'warning' })
    return
  }

  finalLinehaulForm.connectedToFacilityId = Number(allocationForm.connectedToFacilityId)
  finalLinehaulForm.vehicleId = Number(allocationForm.vehicleId)
  finalLinehaulForm.courierId = allocationForm.courierId ? Number(allocationForm.courierId) : null
  finalLinehaulForm.scheduledTime = allocationForm.scheduledTime
  finalLinehaulForm.containerBarcodeIds = [...allocationForm.selectedBarcodeIds]

  isAllocateModalOpen.value = false
  isConfirmCreateModalOpen.value = true
}

const handleStoreLinehaul = async () => {
  saving.value = true
  try {
    const res: any = await createLinehaul(finalLinehaulForm)

    isConfirmCreateModalOpen.value = false
    toast.add({ title: 'Linehaul Created', description: res.message || 'Linehaul successfully stored and routed.', color: 'success' })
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
  icon: 'i-lucide-boxes',
  label: 'Allocate Containers',
  color: 'primary',
  size: 'sm',
  class: 'sm:size-md text-xs sm:text-sm sm:px-3.5 sm:py-2',
  onClick: openAllocateModal
})
</script>

<template>
  <div class="space-y-6">
    <!-- BLOCK 1: Interactive LibreMap Connected Facilities & Network Leg View -->
    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <template #header>
        <div class="flex items-center justify-between">
          <h3 class="text-base font-semibold">Connected Facilities & Transit Network Map</h3>
          <span class="text-xs text-gray-400">Real-time facility network legs & routes</span>
        </div>
      </template>
      <div class="h-[400px] w-full">
        <div id="linehaul-map-container" class="h-full w-full" />
      </div>
    </UCard>

    <!-- BLOCK 2: Filters & Search Bar -->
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
        <UTable ref="table" v-model:pagination="pagination" v-model:sorting="sorting" :data="linehauls"
          :columns="columns" :loading="loading" :pagination-options="{
            getPaginationRowModel: getPaginationRowModel()
          }" class="w-full min-w-[700px]">
          <template #status-cell="{ row }">
            <UBadge
              :color="row.original.status === 'Completed' ? 'success' : row.original.status === 'InTransit' ? 'info' : row.original.status === 'Scheduled' ? 'warning' : 'error'"
              variant="subtle">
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

    <!-- STEP 1: Allocate Containers Modal -->
    <UModal v-model:open="isAllocateModalOpen">
      <template #content>
        <div class="p-6 space-y-6 max-h-[85vh] overflow-y-auto">
          <div class="flex justify-between items-center border-b border-gray-800 pb-4">
            <h3 class="text-lg font-semibold">Allocate Container Barcodes to Linehaul</h3>
            <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="sm" @click="isAllocateModalOpen = false" />
          </div>

          <div v-if="loadingOptions" class="flex justify-center py-8">
            <UIcon name="i-lucide-loader-2" class="w-8 h-8 animate-spin text-primary" />
          </div>

          <div v-else class="space-y-4">
            <div>
              <label class="block text-xs font-medium text-gray-400 mb-1">Connected Facility *</label>
              <USelect v-model="allocationForm.connectedToFacilityId"
                :items="availableConnectedFacilities.map((cf: any) => ({ label: `${cf.name} (${cf.type})`, value: cf.id }))"
                value-attribute="value" placeholder="Choose Connected Facility..." class="w-full" />
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-medium text-gray-400 mb-1">Assigned Vehicle *</label>
                <USelect v-model="allocationForm.vehicleId"
                  :items="availableVehicles.map((v: any) => ({ label: `${v.plateNumber} (${v.vehicleProfile?.modelName || 'Truck/Van'})`, value: v.id }))"
                  value-attribute="value" placeholder="Choose Vehicle..." class="w-full" />
              </div>

              <div>
                <label class="block text-xs font-medium text-gray-400 mb-1">Assigned Courier (Optional)</label>
                <USelect v-model="allocationForm.courierId"
                  :items="availableCouriers.map((c: any) => ({ label: `${c.firstName} ${c.lastName}`, value: c.id }))"
                  value-attribute="value" placeholder="Choose Courier..." clearable class="w-full" />
              </div>
            </div>

            <!-- Container Barcode Selector & Threshold Metrics -->
            <div class="space-y-3 pt-2 border-t border-gray-800">
              <label class="block text-xs font-medium text-gray-400">Select Sealed Container Barcodes *</label>

              <div class="max-h-48 overflow-y-auto space-y-2 p-3 bg-gray-900 rounded-lg border border-gray-800">
                <div v-for="barcode in availableContainerBarcodes" :key="barcode.id"
                  class="flex items-center justify-between text-xs">
                  <label class="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" :value="barcode.id" v-model="allocationForm.selectedBarcodeIds"
                      class="rounded border-gray-700 bg-gray-800 text-primary focus:ring-primary" />
                    <span class="font-mono text-white font-semibold">{{ barcode.code }}</span>
                    <span class="text-gray-400">({{ barcode.totalParcels }} parcels,
                      {{ barcode.totalWeightGrams }}g)</span>
                  </label>
                  <UBadge size="xs" variant="subtle" color="info">{{ barcode.status }}</UBadge>
                </div>
                <p v-if="availableContainerBarcodes.length === 0" class="text-xs text-gray-500 text-center py-2">No
                  container barcodes available.</p>
              </div>

              <!-- Threshold Capacity Bars -->
              <div class="space-y-3 bg-gray-800/40 p-3 rounded-lg border border-gray-800">
                <div class="space-y-1">
                  <div class="flex justify-between text-xs">
                    <span class="text-gray-400">Weight Capacity Utilization</span>
                    <span class="font-medium text-white">{{ totalAllocatedWeight }}g / {{ maxWeightCapacity }}g
                      ({{ weightUtilization }}%)</span>
                  </div>
                  <UProgress :model-value="weightUtilization" :max="100" size="md"
                    :color="weightUtilization > 100 ? 'error' : 'primary'" />
                </div>

                <div class="space-y-1">
                  <div class="flex justify-between text-xs">
                    <span class="text-gray-400">Volume Capacity Utilization</span>
                    <span class="font-medium text-white">{{ totalAllocatedVolume.toFixed(2) }} CBM /
                      {{ maxVolumeCapacity }} CBM ({{ volumeUtilization }}%)</span>
                  </div>
                  <UProgress :model-value="volumeUtilization" :max="100" size="md"
                    :color="volumeUtilization > 100 ? 'error' : 'primary'" />
                </div>
              </div>
            </div>
          </div>

          <div class="flex justify-end gap-3 border-t border-gray-800 pt-4">
            <UButton label="Cancel" color="neutral" variant="subtle" @click="isAllocateModalOpen = false" />
            <UButton label="Proceed to Create" color="success" icon="i-lucide-arrow-right"
              :disabled="allocationForm.selectedBarcodeIds.length === 0" @click="proceedToConfirmModal" />
          </div>
        </div>
      </template>
    </UModal>

    <!-- STEP 2: Confirm & Store Linehaul Modal -->
    <UModal v-model:open="isConfirmCreateModalOpen">
      <template #content>
        <div class="p-6 space-y-6">
          <div class="flex justify-between items-center border-b border-gray-800 pb-4">
            <h3 class="text-lg font-semibold">Finalize Linehaul Creation</h3>
            <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="sm"
              @click="isConfirmCreateModalOpen = false" />
          </div>

          <div class="space-y-4 text-xs">
            <div class="p-3 bg-gray-900 rounded-lg border border-gray-800 space-y-2">
              <p><span class="text-gray-400">Connected Facility ID:</span> <span
                  class="font-mono text-white">{{ finalLinehaulForm.connectedToFacilityId }}</span></p>
              <p><span class="text-gray-400">Vehicle ID:</span> <span
                  class="font-mono text-white">{{ finalLinehaulForm.vehicleId }}</span></p>
              <p><span class="text-gray-400">Assigned Container Barcodes Count:</span> <span
                  class="font-mono text-primary font-bold">{{ finalLinehaulForm.containerBarcodeIds.length }}</span></p>
            </div>

            <div>
              <label class="block text-xs font-medium text-gray-400 mb-1">Scheduled Date & Time *</label>
              <UPopover>
                <UButton icon="i-lucide-calendar" color="neutral" variant="subtle"
                  class="w-full justify-between text-white bg-gray-900 border border-gray-800">
                  {{ finalLinehaulForm.scheduledTime ? new Date(finalLinehaulForm.scheduledTime).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : 'Select date & time' }}
                  <UIcon name="i-lucide-chevron-down" class="w-4 h-4 text-gray-400" />
                </UButton>

                <template #content>
                  <UCard class="bg-gray-900 border border-gray-800 shadow-2xl p-3 space-y-3">
                    <UCalendar v-model="calendarValue as any" class="p-1" />
                    <div class="pt-2 border-t border-gray-800 flex items-center justify-between">
                      <span class="text-xs text-gray-400">Time:</span>
                      <UInput v-model="selectedTime" type="time" size="sm" class="bg-gray-800 text-white" />
                    </div>
                  </UCard>
                </template>
              </UPopover>
            </div>
          </div>

          <div class="flex justify-end gap-3 border-t border-gray-800 pt-4">
            <UButton label="Back" color="neutral" variant="subtle"
              @click="isConfirmCreateModalOpen = false; isAllocateModalOpen = true;" />
            <UButton label="Create Linehaul" color="primary" :loading="saving" @click="handleStoreLinehaul" />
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
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Total Weight
                  (g)</label>
                <p class="text-sm text-white">{{ viewingLinehaul.totalWeightGrams }}g</p>
              </div>
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Total Volume
                  (CBM)</label>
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
              <p class="text-sm text-gray-400">Are you sure you want to delete linehaul <span
                  class="text-white font-medium">{{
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