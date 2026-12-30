<script setup lang="ts">
import { ref, onMounted, reactive, resolveComponent, h, nextTick } from 'vue'
import { getPaginationRowModel } from '@tanstack/vue-table'
import * as maplibregl from 'maplibre-gl'
import { CalendarDate } from '@internationalized/date'

const { getManifests, getManifestCreateOptions, allocateManifest, createManifest, getManifestByCode, updateManifest, deleteManifest } = useManifestService()
const toast = useToast()

const manifests = ref<any[]>([])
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
const editingManifest = ref<any>(null)
const deletingManifest = ref<any>(null)
const saving = ref(false)

const isViewModalOpen = ref(false)
const viewingManifest = ref<any>(null)
const loadingDetails = ref(false)

const allocationResult = ref<any>(null)

const allocationForm = reactive({
  sectorId: undefined as number | undefined,
  vehicleId: undefined as number | undefined,
  courierId: undefined as number | undefined,
  scheduledTime: new Date().toISOString()
})

const finalManifestForm = reactive({
  sectorId: 0,
  vehicleId: 0,
  courierId: null as number | null,
  scheduledTime: new Date().toISOString(),
  parcelIds: [] as number[]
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
    container: 'manifest-map-container',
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
      properties: { name: sector.code }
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

    // // STORES (Extracted from Sectors -> Barangays -> Stores)
    // const allStores = currentSectors.flatMap((sector: any) =>
    //   (sector.barangays || []).flatMap((barangay: any) => barangay.stores || [])
    // )
    // const storeFeatures = allStores.map((store: any) => {
    //   let coords = null
    //   const loc = store.location

    //   if (loc) {
    //     if (Array.isArray(loc)) {
    //       coords = loc
    //     } else if (loc.coordinates && Array.isArray(loc.coordinates)) {
    //       coords = loc.coordinates
    //     } else if (typeof loc === 'string') {
    //       try {
    //         const parsed = JSON.parse(loc)
    //         coords = parsed.coordinates || parsed
    //       } catch {}
    //     }
    //   }

    //   if (!coords || !Array.isArray(coords) || coords.length < 2) return null

    //   return {
    //     type: 'Feature' as const,
    //     geometry: { type: 'Point' as const, coordinates: coords },
    //     properties: {
    //       id: store.id,
    //       name: store.name
    //     }
    //   }
    // }).filter((f: any) => f !== null)
    // if (storeFeatures.length > 0) {
    //   map.addSource('stores-source', {
    //     type: 'geojson',
    //     data: { type: 'FeatureCollection', features: storeFeatures }
    //   })
    //   map.addLayer({
    //     id: 'store-points',
    //     type: 'circle',
    //     source: 'stores-source',
    //     paint: {
    //       'circle-radius': 7,
    //       'circle-color': '#6366f1', // Indigo theme for pickup stores
    //       'circle-stroke-width': 2,
    //       'circle-stroke-color': '#ffffff'
    //     }
    //   })

    //   map.on('click', 'store-points', (e: any) => {
    //     if (!e.features || !e.features[0]) return
    //     const props = e.features[0].properties
    //     new (maplibregl.Popup as any)()
    //       .setLngLat(e.lngLat)
    //       .setHTML(`
    //         <div class="p-2 text-gray-900">
    //           <p class="font-bold border-b mb-1">Store: ${props.name}</p>
    //           <p class="text-xs"><b>ID:</b> #${props.id}</p>
    //         </div>
    //       `)
    //       .addTo(map)
    //   })

    //   map.on('mouseenter', 'store-points', () => {
    //     map.getCanvas().style.cursor = 'pointer'
    //   })
    //   map.on('mouseleave', 'store-points', () => {
    //     map.getCanvas().style.cursor = ''
    //   })
    // }

    // // CUSTOMERS (Extracted from Sectors -> Barangays -> Customers)
    // const allCustomers = currentSectors.flatMap((sector: any) =>
    //   (sector.barangays || []).flatMap((barangay: any) => barangay.customers || [])
    // )
    // const customerFeatures = allCustomers.map((customer: any) => {
    //   let coords = null
    //   const loc = customer.location

    //   if (loc) {
    //     if (Array.isArray(loc)) {
    //       coords = loc
    //     } else if (loc.coordinates && Array.isArray(loc.coordinates)) {
    //       coords = loc.coordinates
    //     } else if (typeof loc === 'string') {
    //       try {
    //         const parsed = JSON.parse(loc)
    //         coords = parsed.coordinates || parsed
    //       } catch {}
    //     }
    //   }

    //   if (!coords || !Array.isArray(coords) || coords.length < 2) return null

    //   return {
    //     type: 'Feature' as const,
    //     geometry: { type: 'Point' as const, coordinates: coords },
    //     properties: {
    //       id: customer.id,
    //       contactNumber: customer.contactNumber,
    //       type: 'Customer'
    //     }
    //   }
    // }).filter((f: any) => f !== null)
    // if (customerFeatures.length > 0) {
    //   map.addSource('customers-source', {
    //     type: 'geojson',
    //     data: { type: 'FeatureCollection', features: customerFeatures }
    //   })
    //   map.addLayer({
    //     id: 'customer-points',
    //     type: 'circle',
    //     source: 'customers-source',
    //     paint: {
    //       'circle-radius': 6,
    //       'circle-color': '#f59e0b', // Amber for Customers
    //       'circle-stroke-width': 2,
    //       'circle-stroke-color': '#ffffff'
    //     }
    //   })

    //   map.on('click', 'customer-points', (e: any) => {
    //     if (!e.features || !e.features[0]) return
    //     const props = e.features[0].properties
    //     new (maplibregl.Popup as any)()
    //       .setLngLat(e.lngLat)
    //       .setHTML(`
    //         <div class="p-2 text-gray-900">
    //           <p class="font-bold border-b mb-1">Customer #${props.id}</p>
    //           <p class="text-xs"><b>Contact:</b> ${props.contactNumber}</p>
    //         </div>
    //       `)
    //       .addTo(map)
    //   })

    //   map.on('mouseenter', 'customer-points', () => {
    //     map.getCanvas().style.cursor = 'pointer'
    //   })
    //   map.on('mouseleave', 'customer-points', () => {
    //     map.getCanvas().style.cursor = ''
    //   })
    // }

    // PARCELS (Extracted from Sectors -> Barangays -> Stores/Customers -> Parcels using originLocation)
    const allParcels = currentSectors.flatMap((sector: any) =>
      (sector.barangays || []).flatMap((barangay: any) => {
        const storeParcels = (barangay.stores || []).flatMap((store: any) => store.parcels || [])
        const customerParcels = (barangay.customers || []).flatMap((customer: any) => customer.parcels || [])
        return [...storeParcels, ...customerParcels]
      })
    )

    const parcelFeatures = allParcels.map((parcel: any) => {
      let coords = null
      const loc = parcel.originLocation

      if (loc) {
        if (Array.isArray(loc)) {
          coords = loc
        } else if (loc.coordinates && Array.isArray(loc.coordinates)) {
          coords = loc.coordinates
        } else if (typeof loc === 'string') {
          try {
            const parsed = JSON.parse(loc)
            coords = parsed.coordinates || parsed
          } catch {}
        }
      }

      if (!coords || !Array.isArray(coords) || coords.length < 2) return null

      return {
        type: 'Feature' as const,
        geometry: { type: 'Point' as const, coordinates: coords },
        properties: {
          id: parcel.id,
          trackingNumber: parcel.trackingNumber,
          status: parcel.status,
          weightGrams: parcel.weightGrams,
          declaredValue: parcel.declaredValue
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
          'circle-color': '#6366f1', // Indigo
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
              <p class="font-bold border-b pb-1">Pickup: ${props.trackingNumber}</p>
              <p class="text-xs"><b>Status:</b> <span class="uppercase">${props.status}</span></p>
              <p class="text-xs"><b>Weight:</b> ${props.weightGrams}g</p>
              <p class="text-xs"><b>Value:</b> $${props.declaredValue}</p>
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
    const res: any = await getManifestByCode(code)
    viewingManifest.value = res.data || res
  } catch (err: any) {
    toast.add({ title: 'Viewing Failed', description: err?.data?.message, color: 'error' })
    isViewModalOpen.value = false
  } finally {
    loadingDetails.value = false
  }
}

const statusOptions = ['Scheduled', 'Accumulating', 'Completed', 'Cancelled']

const loadManifests = async () => {
  loading.value = true
  try {
    const res: any = await getManifests()
    const responseData = res.data || res
    manifests.value = responseData?.manifests || []

    // Initialize Map with facility & sector data
    if (responseData?.facility) {
      await nextTick()
      initMap(responseData.facility)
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
  { accessorKey: 'code', header: 'Manifest Code' },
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
    const res: any = await getManifestCreateOptions()
    const optionsData = res.data || res
    availableSectors.value = optionsData.sectors || []
    availableVehicles.value = optionsData.availableMotorcycles || []
    availableCouriers.value = optionsData.availableCouriers || []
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
    finalManifestForm.scheduledTime = date.toISOString()
  }
}

watch([calendarValue, selectedTime], () => {
  updateScheduledTime()
})

const openEditModal = (manifest: any) => {
  editingManifest.value = { ...manifest }
  isModalOpen.value = true
}

const openDeleteModal = (manifest: any) => {
  deletingManifest.value = manifest
  isDeleteModalOpen.value = true
}

const handleAllocateParcels = async () => {
  if (!allocationForm.sectorId || !allocationForm.vehicleId) {
    toast.add({ title: 'Validation Error', description: 'Please select a sector and vehicle.', color: 'warning' })
    return
  }

  saving.value = true
  try {
    const res: any = await allocateManifest({
      sectorId: Number(allocationForm.sectorId),
      vehicleId: Number(allocationForm.vehicleId)
    })
    allocationResult.value = res.data || res
    toast.add({ title: 'Allocation Successful', description: 'Parcels successfully calculated for vehicle capacity.', color: 'success' })
  } catch (err: any) {
    toast.add({ title: 'Allocation Failed', description: err?.data?.message, color: 'error' })
  } finally {
    saving.value = false
  }
}

const proceedToConfirmModal = () => {
  if (!allocationResult.value || !allocationResult.value.parcels) return

  // Pre-populate Step 2 form
  finalManifestForm.sectorId = Number(allocationForm.sectorId)
  finalManifestForm.vehicleId = Number(allocationForm.vehicleId)
  finalManifestForm.courierId = allocationForm.courierId !== undefined ? Number(allocationForm.courierId) : null
  finalManifestForm.scheduledTime = allocationForm.scheduledTime
  finalManifestForm.parcelIds = allocationResult.value.parcels.map((p: any) => p.id)

  isAllocateModalOpen.value = false
  isConfirmCreateModalOpen.value = true
}

const handleCreateManifestFromAllocation = async () => {
  if (!allocationResult.value || !allocationResult.value.parcels) return

  saving.value = true
  try {
    const parcelIds = allocationResult.value.parcels.map((p: any) => p.id)
    const res: any = await createManifest({
      sectorId: Number(allocationForm.sectorId),
      vehicleId: Number(allocationForm.vehicleId),
      courierId: allocationForm.courierId ? Number(allocationForm.courierId) : null,
      scheduledTime: allocationForm.scheduledTime,
      parcelIds
    })

    isAllocateModalOpen.value = false
    toast.add({ title: 'Manifest Created', description: res.message || 'Manifest successfully stored and routed.', color: 'success' })
    await loadManifests()
  } catch (err: any) {
    toast.add({ title: 'Creation Failed', description: err?.data?.message, color: 'error' })
  } finally {
    saving.value = false
  }
}

const handleStoreManifest = async () => {
  if (!finalManifestForm.courierId) {
    toast.add({ title: 'Validation Error', description: 'Please assign a courier before generating the manifest.', color: 'warning' })
    return
  }

  saving.value = true
  try {
    const res: any = await createManifest(finalManifestForm)

    isConfirmCreateModalOpen.value = false
    toast.add({ title: 'Manifest Created', description: res.message || 'Manifest successfully stored and routed.', color: 'success' })
    await loadManifests()
  } catch (err: any) {
    toast.add({ title: 'Creation Failed', description: err?.data?.message, color: 'error' })
  } finally {
    saving.value = false
  }
}
const handleSaveManifest = async () => {
  if (!editingManifest.value) return
  saving.value = true
  try {
    const res: any = await updateManifest(editingManifest.value.code, {
      status: editingManifest.value.status,
      totalWeightGrams: editingManifest.value.totalWeightGrams,
      totalVolumeCbm: editingManifest.value.totalVolumeCbm,
      totalDeclaredValue: editingManifest.value.totalDeclaredValue,
      totalParcels: editingManifest.value.totalParcels,
    })
    isModalOpen.value = false
    toast.add({ title: 'Updated', description: res.message || 'Manifest updated successfully', color: 'success' })
    await loadManifests()
  } catch (err: any) {
    toast.add({ title: 'Update Failed', description: err?.data?.message, color: 'error' })
  } finally {
    saving.value = false
  }
}

const handleConfirmDelete = async () => {
  if (!deletingManifest.value) return
  saving.value = true
  try {
    const res: any = await deleteManifest(deletingManifest.value.code)
    isDeleteModalOpen.value = false
    toast.add({ title: 'Deleted', description: res.message || 'Manifest deleted successfully', color: 'success' })
    await loadManifests()
  } catch (err: any) {
    toast.add({ title: 'Deletion Failed', description: err?.data?.message, color: 'error' })
    isDeleteModalOpen.value = false
  } finally {
    saving.value = false
    deletingManifest.value = null
  }
}

const copyToClipboard = (text: string) => {
  navigator.clipboard.writeText(text)
  toast.add({ title: 'Copied', description: 'Value copied to clipboard.', color: 'success' })
}

onMounted(() => {
  loadManifests()
})

definePageMeta({
  title: 'Manifest Management'
})

const headerActions = useState('headerActions')

headerActions.value = h(UButton, {
  icon: 'i-lucide-boxes',
  label: 'Allocate Parcels',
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
          <h3 class="text-base font-semibold">Facility & Sector Map Overview</h3>
          <span class="text-xs text-gray-400">Real-time spatial zones & parcel points</span>
        </div>
      </template>
      <div class="h-[400px] w-full">
        <div id="manifest-map-container" class="h-full w-full" />
      </div>
    </UCard>

    <!-- BLOCK 2: Filters & Search Bar -->
    <div
      class="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between bg-gray-800/40 p-4 rounded-xl border border-gray-800">
      <div class="flex flex-col sm:flex-row gap-3 items-stretch flex-1 w-full max-w-xl">
        <UInput :model-value="searchQuery" placeholder="Search manifest code..." icon="i-lucide-search" class="w-full"
          @update:model-value="handleSearchInput" />

        <div class="flex gap-2 items-center w-full sm:w-auto">
          <USelect :model-value="selectedStatus" :items="statusOptions" placeholder="Filter by Status"
            icon="i-lucide-filter" clearable class="w-full sm:w-48" @update:model-value="handleStatusFilterChange" />

          <UButton v-if="searchQuery || selectedStatus" label="Clear Filter" color="neutral" variant="subtle" size="sm"
            icon="i-lucide-x" @click="clearAllFilters" />
        </div>
      </div>
    </div>

    <!-- Manifests Table -->
    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <div class="overflow-x-auto">
        <UTable ref="table" v-model:pagination="pagination" v-model:sorting="sorting" :data="manifests" :columns="columns"
          :loading="loading" :pagination-options="{
            getPaginationRowModel: getPaginationRowModel()
          }" class="w-full min-w-[700px]">
          <template #status-cell="{ row }">
            <UBadge :color="row.original.status === 'Completed' ? 'success' : row.original.status === 'Dispatched' ? 'info' : row.original.status === 'Scheduled' ? 'warning' : 'error'" variant="subtle">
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
      <div v-if="manifests.length > 0"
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

    <!-- STEP 1: Allocate Parcels Modal -->
    <UModal v-model:open="isAllocateModalOpen">
      <template #content>
        <div class="p-6 space-y-6 max-h-[85vh] overflow-y-auto">
          <div class="flex justify-between items-center border-b border-gray-800 pb-4">
            <h3 class="text-lg font-semibold">Allocate Parcels to Vehicle</h3>
            <div class="flex items-center gap-3">
              <UBadge v-if="allocationResult" :color="allocationResult.status === 'FULL' ? 'error' : 'warning'" variant="subtle">
                {{ allocationResult.status }}
              </UBadge>
              <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="sm" @click="isAllocateModalOpen = false" />
            </div>
          </div>

          <div v-if="loadingOptions" class="flex justify-center py-8">
            <UIcon name="i-lucide-loader-2" class="w-8 h-8 animate-spin text-primary" />
          </div>

          <!-- SECTION 1: FORM INPUTS -->
          <div v-else class="space-y-4">
            <div>
              <label class="block text-xs font-medium text-gray-400 mb-1">Select Sector *</label>
              <USelect
                v-model="allocationForm.sectorId"
                :items="availableSectors.map((s: any) => ({ label: `${s.code} (ID: ${s.id})`, value: s.id }))"
                value-attribute="value"
                placeholder="Choose Sector..."
                class="w-full"
              />
            </div>

            <div>
              <label class="block text-xs font-medium text-gray-400 mb-1">Select Available Motorcycle *</label>
              <USelect
                v-model="allocationForm.vehicleId"
                :items="availableVehicles.map((v: any) => ({ label: `${v.plateNumber} (${v.vehicleProfile?.modelName || 'Motorcycle'})`, value: v.id }))"
                value-attribute="value"
                placeholder="Choose Vehicle..."
                class="w-full"
              />
            </div>

            <div v-if="!allocationResult" class="pt-2">
              <UButton label="Run Allocation" color="primary" block :loading="saving" @click="handleAllocateParcels" />
            </div>
          </div>

          <!-- SECTION 2: ALLOCATION RESULTS & METRICS -->
          <div v-if="allocationResult" class="mt-6 pt-4 border-t border-gray-800 space-y-4">
            
            <!-- Sector Summary Info -->
            <div class="text-xs bg-gray-800/40 p-3 rounded-lg border border-gray-800 space-y-1">
              <p><span class="font-semibold text-gray-400">Sector:</span> {{ allocationResult.sector?.code }}</p>
              <p><span class="font-semibold text-gray-400">Total Parcels:</span> {{ allocationResult.totalParcels }}</p>
              <p><span class="font-semibold text-gray-400">Total Declared Value:</span> ${{ allocationResult.totalDeclaredValue }}</p>
            </div>

            <!-- Capacity Progress Bar -->
            <div class="space-y-1.5">
              <div class="flex justify-between text-xs">
                <span class="text-gray-400">Vehicle Capacity Utilization</span>
                <span class="font-medium text-white">{{ allocationResult.displayBar }}</span>
              </div>
              <UProgress 
                :model-value="allocationResult.metrics?.utilizationPercentage || 0" 
                :max="100" 
                size="md"
                :color="allocationResult.status === 'FULL' ? 'error' : 'primary'" 
              />
            </div>

            <!-- SECTION 3: ALLOCATED PARCELS TABLE -->
            <div v-if="allocationResult.parcels && allocationResult.parcels.length > 0">
              <h4 class="text-xs font-semibold text-gray-400 mb-2">Allocated Parcels</h4>
              <div class="max-h-48 overflow-y-auto rounded-lg border border-gray-800">
                <UTable 
                  :data="allocationResult.parcels" 
                  :columns="[
                    { accessorKey: 'trackingNumber', header: 'Tracking No.' },
                    { accessorKey: 'weightGrams', header: 'Weight (g)' },
                    { accessorKey: 'status', header: 'Status' }
                  ]" 
                />
              </div>
            </div>
          </div>

          <!-- FOOTER ACTIONS -->
          <div class="flex justify-end gap-3 border-t border-gray-800 pt-4">
            <UButton label="Cancel" color="neutral" variant="subtle" @click="isAllocateModalOpen = false" />
            <UButton 
              v-if="allocationResult && allocationResult.parcels.length > 0" 
              label="Confirm & Create Manifest" 
              color="success" 
              icon="i-lucide-arrow-right"
              :loading="saving" 
              @click="proceedToConfirmModal" 
            />
          </div>
        </div>
      </template>
    </UModal>

    <!-- STEP 2: Confirm & Store Manifest Modal -->
    <UModal v-model:open="isConfirmCreateModalOpen">
      <template #content>
        <div class="p-6 space-y-6">
          <div class="flex justify-between items-center border-b border-gray-800 pb-4">
            <h3 class="text-lg font-semibold">Finalize Manifest Creation</h3>
            <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="sm" @click="isConfirmCreateModalOpen = false" />
          </div>

          <div class="space-y-4 text-xs">
            <div class="p-3 bg-gray-900 rounded-lg border border-gray-800 space-y-2">
              <p><span class="text-gray-400">Sector ID:</span> <span class="font-mono text-white">{{ finalManifestForm.sectorId }}</span></p>
              <p><span class="text-gray-400">Vehicle ID:</span> <span class="font-mono text-white">{{ finalManifestForm.vehicleId }}</span></p>
              <p><span class="text-gray-400">Assigned Parcels Count:</span> <span class="font-mono text-primary font-bold">{{ finalManifestForm.parcelIds.length }}</span></p>
            </div>

            <div>
              <label class="block text-xs font-medium text-gray-400 mb-1">Scheduled Date & Time *</label>
              <UPopover>
                <UButton icon="i-lucide-calendar" color="neutral" variant="subtle" class="w-full justify-between text-white bg-gray-900 border border-gray-800">
                  {{ finalManifestForm.scheduledTime ? new Date(finalManifestForm.scheduledTime).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : 'Select date & time' }}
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
              <USelect
                v-model="finalManifestForm.courierId"
                :items="availableCouriers.map((c: any) => ({ label: `${c.firstName} ${c.lastName}`, value: c.courier.id }))"
                value-attribute="value"
                placeholder="Choose Courier..."
                clearable
                class="w-full"
              />
            </div>
          </div>

          <div class="flex justify-end gap-3 border-t border-gray-800 pt-4">
            <UButton label="Back" color="neutral" variant="subtle" @click="isConfirmCreateModalOpen = false; isAllocateModalOpen = true;" />
            <UButton label="Store & Generate Manifest" color="primary" :loading="saving" @click="handleStoreManifest" />
          </div>
        </div>
      </template>
    </UModal>

    <!-- Edit Manifest Modal -->
    <UModal v-model:open="isModalOpen">
      <template #content>
        <div class="p-6 space-y-6">
          <div class="flex justify-between items-center border-b border-gray-800 pb-4">
            <h3 class="text-lg font-semibold">Edit Manifest</h3>
            <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="sm" @click="isModalOpen = false" />
          </div>

          <div v-if="editingManifest" class="space-y-4">
            <div>
              <label class="block text-xs font-medium text-gray-400 mb-1">Manifest Code</label>
              <UInput v-model="editingManifest.code" disabled class="w-full" />
            </div>
            <div>
              <label class="block text-xs font-medium text-gray-400 mb-1">Total Parcels</label>
              <UInput v-model.number="editingManifest.totalParcels" type="number" class="w-full" />
            </div>
            <div>
              <label class="block text-xs font-medium text-gray-400 mb-1">Status</label>
              <USelect v-model="editingManifest.status" :items="statusOptions" class="w-full" />
            </div>
          </div>

          <div class="flex justify-end gap-3 border-t border-gray-800 pt-4">
            <UButton label="Cancel" color="neutral" variant="subtle" @click="isModalOpen = false" />
            <UButton label="Save Changes" color="primary" :loading="saving" @click="handleSaveManifest" />
          </div>
        </div>
      </template>
    </UModal>

    <!-- View Manifest Details Modal -->
    <UModal v-model:open="isViewModalOpen">
      <template #content>
        <div class="p-6 space-y-6">
          <div class="flex justify-between items-center border-b border-gray-800 pb-4">
            <h3 class="text-lg font-semibold">Manifest Details</h3>
            <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="sm" @click="isViewModalOpen = false" />
          </div>

          <div v-if="loadingDetails" class="flex justify-center py-8">
            <UIcon name="i-lucide-loader-2" class="w-8 h-8 animate-spin text-primary" />
          </div>

          <div v-else-if="viewingManifest" class="space-y-4">
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Manifest ID</label>
                <p class="text-sm font-mono">#{{ viewingManifest.id }}</p>
              </div>
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Status</label>
                <UBadge :color="viewingManifest.status === 'Completed' ? 'success' : 'info'" variant="subtle" size="sm">
                  {{ viewingManifest.status }}
                </UBadge>
              </div>
            </div>

            <div>
              <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Manifest Code</label>
              <div class="flex items-center gap-2 bg-gray-900 p-2 rounded border border-gray-800 mt-1">
                <code class="text-xs flex-1 truncate text-primary">{{ viewingManifest.code }}</code>
                <UButton icon="i-lucide-copy" variant="ghost" color="neutral" size="xs"
                  @click="copyToClipboard(viewingManifest.code)" />
              </div>
            </div>

            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Total Parcels</label>
                <p class="text-sm text-white">{{ viewingManifest.totalParcels }}</p>
              </div>
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Total Weight (g)</label>
                <p class="text-sm text-white">{{ viewingManifest.totalWeightGrams }}g</p>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Total Volume (CBM)</label>
                <p class="text-sm text-white">{{ viewingManifest.totalVolumeCbm }}</p>
              </div>
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Total Declared Value</label>
                <p class="text-sm text-white">${{ viewingManifest.totalDeclaredValue }}</p>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-4 pt-2">
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Created At</label>
                <p class="text-[11px] text-gray-400">{{ new Date(viewingManifest.createdAt).toLocaleString() }}</p>
              </div>
              <div>
                <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-500">Updated At</label>
                <p class="text-[11px] text-gray-400">{{ new Date(viewingManifest.updatedAt).toLocaleString() }}</p>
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
              <h3 class="text-lg font-semibold">Delete Manifest</h3>
              <p class="text-sm text-gray-400">Are you sure you want to delete manifest <span class="text-white font-medium">{{
                deletingManifest?.code }}</span>? This action cannot be undone.</p>
            </div>
          </div>

          <div class="flex justify-end gap-3 border-t border-gray-800 pt-4">
            <UButton label="Cancel" color="neutral" variant="subtle" @click="isDeleteModalOpen = false" />
            <UButton label="Delete Manifest" color="error" :loading="saving" @click="handleConfirmDelete" />
          </div>
        </div>
      </template>
    </UModal>
  </div>
</template>