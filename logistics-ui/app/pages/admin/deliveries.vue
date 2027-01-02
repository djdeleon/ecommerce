<script setup lang="ts">
import { ref, onMounted, reactive, resolveComponent, h, nextTick, watch } from 'vue'
import { getPaginationRowModel } from '@tanstack/vue-table'
import * as maplibregl from 'maplibre-gl'
import { CalendarDate } from '@internationalized/date'

const { getDeliveries, getDeliveryCreateOptions, allocateDelivery, createDelivery, getDeliveryByCode, updateDelivery, deleteDelivery } = useDeliveryService()
const toast = useToast()

const deliveries = ref<any[]>([])
const loading = ref(false)
const searchQuery = ref('')
const selectedStatus = ref<string | undefined>(undefined)

// Allocation & Create Options State
const availableSectors = ref<any[]>([])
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
const editingDelivery = ref<any>(null)
const deletingDelivery = ref<any>(null)
const saving = ref(false)

const isViewModalOpen = ref(false)
const viewingDelivery = ref<any>(null)
const loadingDetails = ref(false)

const allocationResult = ref<any>(null)

const allocationForm = reactive({
  sectorId: undefined as number | undefined,
  vehicleId: undefined as number | undefined,
  courierId: undefined as number | undefined,
  scheduledTime: new Date().toISOString()
})

const finalDeliveryForm = reactive({
  sectorId: 0,
  vehicleId: 0,
  courierId: null as number | null,
  scheduledTime: new Date().toISOString()
})

watch(
  () => [allocationForm.sectorId, allocationForm.vehicleId],
  () => {
    allocationResult.value = null
  }
)

let mapInstance: maplibregl.Map | null = null

const initMap = (facilityData: any) => {
  const currentFacility = facilityData?.facility || {}
  const currentSectors = facilityData?.sectors || []
  const centerCoords = currentFacility.location?.coordinates || [121.08, 14.60]

  if (mapInstance) {
    mapInstance.remove()
    mapInstance = null
  }

  const map = new (maplibregl.Map as any)({
    container: 'delivery-map-container',
    style: 'https://tiles.openfreemap.org/styles/bright',
    center: centerCoords,
    zoom: 11
  })

  mapInstance = map

  map.on('load', () => {
    // SECTORS (Emerald Theme)
    const sectorFeatures = currentSectors.map((sector: any) => ({
      type: 'Feature' as const,
      geometry: sector.zone,
      properties: { name: sector.sectorCode }
    }))

    if (sectorFeatures.length > 0) {
      map.addSource('sectors-source', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: sectorFeatures }
      })
      map.addLayer({
        id: 'sector-fills',
        type: 'fill',
        source: 'sectors-source',
        paint: { 'fill-color': '#10b981', 'fill-opacity': 0.25 }
      })
      map.addLayer({
        id: 'sector-borders',
        type: 'line',
        source: 'sectors-source',
        paint: { 'line-color': '#059669', 'line-width': 2 }
      })
    }

    // FACILITY POINT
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

    // PARCELS (Extracted from Sectors -> Parcels)
    const allParcels = currentSectors.flatMap((sector: any) => sector.parcels || [])

    const parcelFeatures = allParcels.map((parcel: any) => {
      let coords = null
      const loc = parcel.location

      if (loc) {
        if (Array.isArray(loc)) {
          coords = loc
        } else if (loc.coordinates && Array.isArray(loc.coordinates)) {
          coords = loc.coordinates
        } else if (typeof loc === 'string') {
          try {
            const parsed = JSON.parse(loc)
            coords = parsed.coordinates || parsed
          } catch { }
        }
      }

      if (!coords || !Array.isArray(coords) || coords.length < 2) return null

      return {
        type: 'Feature' as const,
        geometry: { type: 'Point' as const, coordinates: coords },
        properties: {
          id: parcel.id,
          trackingNumber: parcel.trackingNumber,
          status: parcel.status
        }
      }
    }).filter((f: any) => f !== null)

    if (parcelFeatures.length > 0) {
      map.addSource('parcels-source', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: parcelFeatures }
      })
      map.addLayer({
        id: 'parcel-points',
        type: 'circle',
        source: 'parcels-source',
        paint: {
          'circle-radius': 7,
          'circle-color': '#f59e0b', // Amber for Delivery Parcels
          'circle-stroke-width': 2,
          'circle-stroke-color': '#ffffff'
        }
      })

      map.on('click', 'parcel-points', (e: any) => {
        if (!e.features || !e.features[0]) return
        const props = e.features[0].properties
        new (maplibregl.Popup as any)()
          .setLngLat(e.lngLat)
          .setHTML(`
            <div class="p-2 text-gray-900 space-y-1">
              <p class="font-bold border-b pb-1">Delivery Parcel: ${props.trackingNumber}</p>
              <p class="text-xs"><b>Status:</b> <span class="uppercase">${props.status}</span></p>
            </div>
          `)
          .addTo(map)
      })

      map.on('mouseenter', 'parcel-points', () => {
        map.getCanvas().style.cursor = 'pointer'
      })
      map.on('mouseleave', 'parcel-points', () => {
        map.getCanvas().style.cursor = ''
      })
    }
  })
}

const openViewModal = async (code: string) => {
  isViewModalOpen.value = true
  loadingDetails.value = true
  try {
    const res: any = await getDeliveryByCode(code)
    viewingDelivery.value = res.data || res
  } catch {
    isViewModalOpen.value = false
  } finally {
    loadingDetails.value = false
  }
}

const statusOptions = ['Scheduled', 'Distributing', 'Completed', 'Cancelled']

const loadDeliveries = async () => {
  loading.value = true
  try {
    const res: any = await getDeliveries()
    const responseData = res.data || res
    deliveries.value = responseData?.deliveries || []

    if (responseData?.facility) {
      await nextTick()
      initMap(responseData.facility)
    }
  } catch {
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
  { accessorKey: 'code', header: 'Delivery Code' },
  { accessorKey: 'totalParcels', header: 'Parcels' },
  { accessorKey: 'totalWeightGrams', header: 'Weight (g)' },
  { accessorKey: 'totalVolumeCbm', header: 'CBM' },
  { accessorKey: 'status', header: 'Status' },
  { accessorKey: 'actions', header: 'Actions' }
]

const openAllocateModal = async () => {
  allocationForm.sectorId = undefined
  allocationForm.vehicleId = undefined
  allocationForm.courierId = undefined
  allocationForm.scheduledTime = new Date().toISOString()
  allocationResult.value = null
  isAllocateModalOpen.value = true

  loadingOptions.value = true
  try {
    const res: any = await getDeliveryCreateOptions()
    const optionsData = res.data || res
    availableSectors.value = optionsData.sectors || []
    availableVehicles.value = optionsData.availableMotorcycles || []
    availableCouriers.value = optionsData.availableCouriers || []
  } catch {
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
    finalDeliveryForm.scheduledTime = date.toISOString()
  }
}

watch([calendarValue, selectedTime], () => {
  updateScheduledTime()
})

const openEditModal = (delivery: any) => {
  editingDelivery.value = { ...delivery }
  isModalOpen.value = true
}

const openDeleteModal = (delivery: any) => {
  deletingDelivery.value = delivery
  isDeleteModalOpen.value = true
}

const handleAllocateParcels = async () => {
  if (!allocationForm.sectorId || !allocationForm.vehicleId) {
    toast.add({ title: 'Validation Error', description: 'Please select a sector and vehicle.', color: 'warning' })
    return
  }

  saving.value = true
  try {
    const res: any = await allocateDelivery({
      sectorId: Number(allocationForm.sectorId),
      vehicleId: Number(allocationForm.vehicleId)
    })
    allocationResult.value = res.data || res
    toast.add({ title: 'Allocation Successful', description: 'Parcels successfully calculated for vehicle capacity.', color: 'success' })
  } catch {
  } finally {
    saving.value = false
  }
}

const proceedToConfirmModal = () => {
  if (!allocationResult.value || !allocationResult.value.parcels) return

  finalDeliveryForm.sectorId = Number(allocationForm.sectorId)
  finalDeliveryForm.vehicleId = Number(allocationForm.vehicleId)
  finalDeliveryForm.courierId = allocationForm.courierId !== undefined ? Number(allocationForm.courierId) : null
  finalDeliveryForm.scheduledTime = allocationForm.scheduledTime

  isAllocateModalOpen.value = false
  isConfirmCreateModalOpen.value = true
}

const handleStoreDelivery = async () => {
  if (!finalDeliveryForm.courierId) {
    toast.add({ title: 'Validation Error', description: 'Please assign a courier before generating the delivery run.', color: 'warning' })
    return
  }

  saving.value = true
  try {
    const res: any = await createDelivery(finalDeliveryForm)

    isConfirmCreateModalOpen.value = false
    toast.add({ title: 'Delivery Created', description: res.message || 'Delivery successfully stored and routed.', color: 'success' })
    await loadDeliveries()
  } catch {
  } finally {
    saving.value = false
  }
}

const handleSaveDelivery = async () => {
  if (!editingDelivery.value) return
  saving.value = true
  try {
    const res: any = await updateDelivery(editingDelivery.value.code, {
      status: editingDelivery.value.status,
      totalWeightGrams: editingDelivery.value.totalWeightGrams,
      totalVolumeCbm: editingDelivery.value.totalVolumeCbm,
    })
    isModalOpen.value = false
    toast.add({ title: 'Updated', description: res.message || 'Delivery updated successfully', color: 'success' })
    await loadDeliveries()
  } catch {
  } finally {
    saving.value = false
  }
}

const handleConfirmDelete = async () => {
  if (!deletingDelivery.value) return
  saving.value = true
  try {
    const res: any = await deleteDelivery(deletingDelivery.value.code)
    isDeleteModalOpen.value = false
    toast.add({ title: 'Deleted', description: res.message || 'Delivery deleted successfully', color: 'success' })
    await loadDeliveries()
  } catch {
    isDeleteModalOpen.value = false
  } finally {
    saving.value = false
    deletingDelivery.value = null
  }
}

const copyToClipboard = (text: string) => {
  navigator.clipboard.writeText(text)
  toast.add({ title: 'Copied', description: 'Value copied to clipboard.', color: 'success' })
}

onMounted(() => {
  loadDeliveries()
})

definePageMeta({
  title: 'Delivery Management'
})

const headerActions = useState('headerActions')

headerActions.value = h(UButton, {
  icon: 'i-lucide-truck',
  label: 'Allocate Delivery',
  color: 'primary',
  size: 'sm',
  class: 'sm:size-md text-xs sm:text-sm sm:px-3.5 sm:py-2',
  onClick: openAllocateModal
})
</script>

<template>
  <div class="space-y-6">
    <!-- BLOCK 1: Interactive LibreMap Facility & Sector View -->
    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <template #header>
        <div class="flex items-center justify-between">
          <h3 class="text-base font-semibold">Facility & Sector Delivery Map Overview</h3>
          <span class="text-xs text-gray-400">Real-time spatial zones & delivery parcel points</span>
        </div>
      </template>
      <div class="h-[400px] w-full">
        <div id="delivery-map-container" class="h-full w-full" />
      </div>
    </UCard>

    <!-- BLOCK 2: Filters & Search Bar -->
    <div
      class="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between bg-gray-800/40 p-4 rounded-xl border border-gray-800">
      <div class="flex flex-col sm:flex-row gap-3 items-stretch flex-1 w-full max-w-xl">
        <UInput :model-value="searchQuery" placeholder="Search delivery code..." icon="i-lucide-search" class="w-full"
          @update:model-value="handleSearchInput" />

        <div class="flex gap-2 items-center w-full sm:w-auto">
          <USelect :model-value="selectedStatus" :items="statusOptions" placeholder="Filter by Status"
            icon="i-lucide-filter" clearable class="w-full sm:w-48" @update:model-value="handleStatusFilterChange" />

          <UButton v-if="searchQuery || selectedStatus" label="Clear Filter" color="neutral" variant="subtle" size="sm"
            icon="i-lucide-x" @click="clearAllFilters" />
        </div>
      </div>
    </div>

    <!-- Deliveries Table -->
    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <div class="overflow-x-auto">
        <UTable ref="table" v-model:pagination="pagination" v-model:sorting="sorting" :data="deliveries"
          :columns="columns" :loading="loading" :pagination-options="{
            getPaginationRowModel: getPaginationRowModel()
          }" class="w-full min-w-[700px]">
          <template #status-cell="{ row }">
            <UBadge
              :color="row.original.status === 'Completed' ? 'success' : row.original.status === 'Distributing' ? 'info' : row.original.status === 'Scheduled' ? 'warning' : 'error'"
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
      <div v-if="deliveries.length > 0"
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

    <!-- STEP 1: Allocate Delivery Modal -->
    <UModal v-model:open="isAllocateModalOpen">
      <template #content>
        <div class="p-6 space-y-6 max-h-[85vh] overflow-y-auto">
          <div class="flex justify-between items-center border-b border-gray-800 pb-4">
            <h3 class="text-lg font-semibold">Allocate Parcels to Delivery Run</h3>
            <div class="flex items-center gap-3">
              <UBadge v-if="allocationResult" :color="allocationResult.status === 'FULL' ? 'error' : 'warning'"
                variant="subtle">
                {{ allocationResult.status }}
              </UBadge>
              <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="sm"
                @click="isAllocateModalOpen = false" />
            </div>
          </div>

          <div v-if="loadingOptions" class="flex justify-center py-8">
            <UIcon name="i-lucide-loader-2" class="w-8 h-8 animate-spin text-primary" />
          </div>

          <!-- SECTION 1: FORM INPUTS -->
          <div v-else class="space-y-4">
            <div>
              <label class="block text-xs font-medium text-gray-400 mb-1">Select Sector *</label>
              <USelect v-model="allocationForm.sectorId"
                :items="availableSectors.map((s: any) => ({ label: `${s.code} (ID: ${s.id})`, value: s.id }))"
                value-attribute="value" placeholder="Choose Sector..." class="w-full" />
            </div>

            <div>
              <label class="block text-xs font-medium text-gray-400 mb-1">Select Available Vehicle *</label>
              <USelect v-model="allocationForm.vehicleId"
                :items="availableVehicles.map((v: any) => ({ label: `${v.plateNumber} (${v.vehicleProfile?.modelName || 'Vehicle'})`, value: v.id }))"
                value-attribute="value" placeholder="Choose Vehicle..." class="w-full" />
            </div>

            <div v-if="!allocationResult" class="pt-2">
              <UButton label="Run Allocation" color="primary" block :loading="saving" @click="handleAllocateParcels" />
            </div>
          </div>

          <!-- SECTION 2: ALLOCATION RESULTS & METRICS -->
          <div v-if="allocationResult" class="mt-6 pt-4 border-t border-gray-800 space-y-4">
            <div class="text-xs bg-gray-800/40 p-3 rounded-lg border border-gray-800 space-y-1">
              <p><span class="font-semibold text-gray-400">Sector:</span> {{ allocationResult.sector?.code }}</p>
              <p><span class="font-semibold text-gray-400">Total Parcels:</span> {{ allocationResult.totalParcels }}</p>
              <p><span class="font-semibold text-gray-400">Total Declared Value:</span>
                ${{ allocationResult.totalDeclaredValue }}</p>
            </div>

            <div class="space-y-1.5">
              <div class="flex justify-between text-xs">
                <span class="text-gray-400">Vehicle Capacity Utilization</span>
                <span class="font-medium text-white">{{ allocationResult.displayBar }}</span>
              </div>
              <UProgress :model-value="allocationResult.metrics?.utilizationPercentage || 0" :max="100" size="md"
                :color="allocationResult.status === 'FULL' ? 'error' : 'primary'" />
            </div>

            <div v-if="allocationResult.parcels && allocationResult.parcels.length > 0">
              <h4 class="text-xs font-semibold text-gray-400 mb-2">Allocated Parcels</h4>
              <div class="max-h-48 overflow-y-auto rounded-lg border border-gray-800">
                <UTable :data="allocationResult.parcels" :columns="[
                  { accessorKey: 'trackingNumber', header: 'Tracking No.' },
                  { accessorKey: 'weightGrams', header: 'Weight (g)' },
                  { accessorKey: 'status', header: 'Status' }
                ]" />
              </div>
            </div>
          </div>

          <!-- FOOTER ACTIONS -->
          <div class="flex justify-end gap-3 border-t border-gray-800 pt-4">
            <UButton label="Cancel" color="neutral" variant="subtle" @click="isAllocateModalOpen = false" />
            <UButton v-if="allocationResult && allocationResult.parcels.length > 0" label="Confirm & Create Delivery"
              color="success" icon="i-lucide-arrow-right" :loading="saving" @click="proceedToConfirmModal" />
          </div>
        </div>
      </template>
    </UModal>

    <!-- STEP 2: Confirm & Store Delivery Modal -->
    <UModal v-model:open="isConfirmCreateModalOpen">
      <template #content>
        <div class="p-6 space-y-6">
          <div class="flex justify-between items-center border-b border-gray-800 pb-4">
            <h3 class="text-lg font-semibold">Finalize Delivery Creation</h3>
            <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="sm"
              @click="isConfirmCreateModalOpen = false" />
          </div>

          <div class="space-y-4 text-xs">
            <div class="p-3 bg-gray-900 rounded-lg border border-gray-800 space-y-2">
              <p><span class="text-gray-400">Sector ID:</span> <span
                  class="font-mono text-white">{{ finalDeliveryForm.sectorId }}</span></p>
              <p><span class="text-gray-400">Vehicle ID:</span> <span
                  class="font-mono text-white">{{ finalDeliveryForm.vehicleId }}</span></p>
              <p><span class="text-gray-400">Assigned Parcels Count:</span> <span
                  class="font-mono text-primary font-bold">{{ allocationResult?.parcels?.length || 0 }}</span></p>
            </div>

            <div>
              <label class="block text-xs font-medium text-gray-400 mb-1">Scheduled Date & Time *</label>
              <UPopover>
                <UButton icon="i-lucide-calendar" color="neutral" variant="subtle"
                  class="w-full justify-between text-white bg-gray-900 border border-gray-800">
                  {{ finalDeliveryForm.scheduledTime ? new Date(finalDeliveryForm.scheduledTime).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : 'Select date & time' }}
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

            <div>
              <label class="block text-xs font-medium text-gray-400 mb-1">Assigned Courier *</label>
              <USelect v-model="finalDeliveryForm.courierId"
                :items="availableCouriers.map((c: any) => ({ label: `${c.firstName} ${c.lastName}`, value: c.courier.id }))"
                value-attribute="value" placeholder="Choose Courier..." clearable class="w-full" />
            </div>
          </div>

          <div class="flex justify-end gap-3 border-t border-gray-800 pt-4">
            <UButton label="Back" color="neutral" variant="subtle"
              @click="isConfirmCreateModalOpen = false; isAllocateModalOpen = true;" />
            <UButton label="Store & Generate Delivery" color="primary" :loading="saving" @click="handleStoreDelivery" />
          </div>
        </div>
      </template>
    </UModal>

    <!-- Edit Delivery Modal -->
    <UModal v-model:open="isModalOpen">
      <template #content>
        <div class="p-6 space-y-6">
          <div class="flex justify-between items-center border-b border-gray-800 pb-4">
            <h3 class="text-lg font-semibold">Edit Delivery</h3>
            <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="sm" @click="isModalOpen = false" />
          </div>

          <div v-if="editingDelivery" class="space-y-4">
            <div>
              <label class="block text-xs font-medium text-gray-400 mb-1">Delivery Code</label>
              <UInput v-model="editingDelivery.code" disabled class="w-full" />
            </div>
            <div>
              <label class="block text-xs font-medium text-gray-400 mb-1">Status</label>
              <USelect v-model="editingDelivery.status" :items="statusOptions" class="w-full" />
            </div>
          </div>

          <div class="flex justify-end gap-3 border-t border-gray-800 pt-4">
            <UButton label="Cancel" color="neutral" variant="subtle" @click="isModalOpen = false" />
            <UButton label="Save Changes" color="primary" :loading="saving" @click="handleSaveDelivery" />
          </div>
        </div>
      </template>
    </UModal>

    <!-- View Delivery Details Modal -->
    <UModal v-model:open="isViewModalOpen">
      <template #content>
        <div class="p-6 space-y-6">
          <div class="flex justify-between items-center border-b border-gray-800 pb-4">
            <h3 class="text-lg font-semibold">Delivery Details</h3>
            <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="sm" @click="isViewModalOpen = false" />
          </div>

          <div v-if="loadingDetails" class="flex justify-center py-8">
            <UIcon name="i-lucide-loader-2" class="w-8 h-8 animate-spin text-primary" />
          </div>

          <div v-else-if="viewingDelivery" class="space-y-4">
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Delivery ID</label>
                <p class="text-sm font-mono">#{{ viewingDelivery.id }}</p>
              </div>
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Status</label>
                <UBadge :color="viewingDelivery.status === 'Completed' ? 'success' : 'info'" variant="subtle" size="sm">
                  {{ viewingDelivery.status }}
                </UBadge>
              </div>
            </div>

            <div>
              <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Delivery Code</label>
              <div class="flex items-center gap-2 bg-gray-900 p-2 rounded border border-gray-800 mt-1">
                <code class="text-xs flex-1 truncate text-primary">{{ viewingDelivery.code }}</code>
                <UButton icon="i-lucide-copy" variant="ghost" color="neutral" size="xs"
                  @click="copyToClipboard(viewingDelivery.code)" />
              </div>
            </div>

            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Total Parcels</label>
                <p class="text-sm text-white">{{ viewingDelivery.totalParcels }}</p>
              </div>
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Total Weight
                  (g)</label>
                <p class="text-sm text-white">{{ viewingDelivery.totalWeightGrams }}g</p>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-4 pt-2">
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Created At</label>
                <p class="text-[11px] text-gray-400">{{ new Date(viewingDelivery.createdAt).toLocaleString() }}</p>
              </div>
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Updated At</label>
                <p class="text-[11px] text-gray-400">{{ new Date(viewingDelivery.updatedAt).toLocaleString() }}</p>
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
              <h3 class="text-lg font-semibold">Delete Delivery</h3>
              <p class="text-sm text-gray-400">Are you sure you want to delete delivery <span
                  class="text-white font-medium">{{ deletingDelivery?.code }}</span>? This action cannot be undone.</p>
            </div>
          </div>

          <div class="flex justify-end gap-3 border-t border-gray-800 pt-4">
            <UButton label="Cancel" color="neutral" variant="subtle" @click="isDeleteModalOpen = false" />
            <UButton label="Delete Delivery" color="error" :loading="saving" @click="handleConfirmDelete" />
          </div>
        </div>
      </template>
    </UModal>
  </div>
</template>