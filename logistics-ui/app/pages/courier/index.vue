<script setup lang="ts">
import * as maplibregl from 'maplibre-gl'

const { user, userToken, loadUser } = useAuthService()
const { getFleetTransports, getCourierTasks, departSchedule, storeTelemetry, dispatchFleetTransport, returnFleetTransport } = useFleetTransportService()
const { markAsPickedUp, markAsDelivered } = useParcelService()
const { dispatchManifest, completeManifest, arriveManifest } = useManifestService()
const { dispatchDelivery, completedDelivery, arrivedDelivery } = useDeliveryService()
const { dispatchMasterBag, deliverMasterBag } = useMasterBagService()
const toast = useToast()

const router = useRouter()
const departingId = ref<number | null>(null)
const activeRoutes = ref<Record<number, any>>({})
const activeStatuses = ref<Record<number, string>>({})
const activeScheduleType = ref<string>('Accumulation')
const maps = ref<Record<number, any>>({})
const markers = ref<Record<number, any>>({})
const simulatingId = ref<number | null>(null)
const simulatingLineHaulId = ref<number | null>(null)

const isModalOpen = ref(false)
const isRouteModalOpen = ref(false)
const viewingRouteScheduleId = ref<number | null>(null)
  const viewingRouteSchedule = computed(() => {
    if (!viewingRouteScheduleId.value) return null
    return schedules.value.find((s: any) => s.id === viewingRouteScheduleId.value)
  })
let routeMapInstance: maplibregl.Map | null = null

const activeScheduleId = ref<number | null>(null)
const activeParcel = ref<any | null>(null)
const activeStoreName = ref('')
const activeSegmentIndex = ref(0)
const activeProgress = ref(0)
const activeCoords = ref<[number, number][]>([])

const schedules = ref<any[]>([])
const pending = ref(false)
const error = ref<any>(null)

async function fetchTasks() {
  if (!userToken.value) return
  
  pending.value = true
  error.value = null
  try {
    const res: any = await getCourierTasks()
    schedules.value = res.data || res || []
  } catch (e: any) {
    error.value = e
    console.error('Failed to load tasks:', e)
  } finally {
    pending.value = false
  }
}

async function refresh() {
  await fetchTasks()
}

onMounted(async () => {
  loadUser()

  if (!userToken.value) {
    router.push('/admin/login')
    return
  }

  await fetchTasks()

  await nextTick()

  schedules.value.forEach((schedule: any) => {
    if (schedule.manifestStatus === 'Accumulating' && schedule.route) {
      initMap(schedule, schedule.route)
    }
  })
})

definePageMeta({
  layout: 'courier'
})

// Haversine formula to calculate distance in meters between two [lng, lat] points
function getDistanceFromLatLonInMeters(coord1: [number, number], coord2: [number, number]) {
  const R = 6371000 // Radius of the earth in meters
  const dLat = deg2rad(coord2[1] - coord1[1])
  const dLon = deg2rad(coord2[0] - coord1[0])
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(deg2rad(coord1[1])) * Math.cos(deg2rad(coord2[1])) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return R * c
}

function deg2rad(deg: number) {
  return deg * (Math.PI / 180)
}

async function handleDispatchAndAllocate(schedule: any) {
  try {
    const res: any = await dispatchFleetTransport(schedule.id)
    toast.add({
      title: 'Dispatched Successfully',
      description: res.message || 'Fleet transport mission dispatched and locked.',
      color: 'success',
      icon: 'i-lucide-check-circle'
    })
    
    await refresh()

    // Automatically open the View Route map modal right after dispatch
    const updatedSchedule = schedules.value.find((s: any) => s.id === schedule.id) || schedule
    openRouteModal(updatedSchedule)
  } catch (err: any) {
    toast.add({
      title: 'Dispatch Failed',
      description: err?.data?.message || err.message || 'Could not dispatch transport.',
      color: 'error',
      icon: 'i-lucide-x-circle'
    })
  }
}

async function openRouteModal(schedule: any) {
  viewingRouteScheduleId.value = schedule.id
  isRouteModalOpen.value = true

  await nextTick()
  initRouteMap(schedule)
}

function initRouteMap(schedule: any, routeGeoJson: any = null, containerId = 'route-modal-map-container') {
  if (!document.getElementById(containerId)) return

  if (routeMapInstance) {
    routeMapInstance.remove()
    routeMapInstance = null
  }

  const geoJson = routeGeoJson || schedule.route
  const centerCoords = geoJson?.coordinates?.[0] || [121.08, 14.60]

  const map = new (maplibregl.Map as any)({
    container: containerId,
    style: 'https://tiles.openfreemap.org/styles/bright',
    center: centerCoords,
    zoom: 13
  })

  routeMapInstance = map

  map.on('load', () => {
    if (geoJson && geoJson.coordinates) {
      map.addSource('modal-route-source', {
        type: 'geojson',
        data: {
          type: 'Feature',
          properties: {},
          geometry: geoJson
        }
      })

      map.addLayer({
        id: 'modal-route-line',
        type: 'line',
        source: 'modal-route-source',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#10b981', 'line-width': 5 }
      })

      const bounds = new maplibregl.LngLatBounds()
      geoJson.coordinates.forEach((coord: [number, number]) => bounds.extend(coord))
      map.fitBounds(bounds, { padding: 50 })

      // 1. Plot Facility / Vehicle Starting Marker at coordinate [0]
      const startEl = document.createElement('div')
      startEl.className = 'w-8 h-8 bg-indigo-600 rounded-full border-2 border-white shadow-2xl flex items-center justify-center text-white'
      startEl.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M10 17h4V5H10v12z"/><path d="M4 17h2v-3H4v3z"/><path d="M18 17h2v-3h-2v3z"/></svg>`

      const vehicleMarker = new maplibregl.Marker({ element: startEl })
        .setLngLat(geoJson.coordinates[0])
        .setPopup(new maplibregl.Popup().setHTML('<div class="p-1 text-gray-900 font-bold text-xs">Vehicle at Facility Hub</div>'))
        .addTo(map)

      markers.value[schedule.id] = vehicleMarker

      // 2. Plot Pickup Stops (P1, P2...)
      const parcelsList = schedule.manifest?.parcels || schedule.parcels || []
      if (parcelsList.length > 0) {
        parcelsList.forEach((parcel: any, index: number) => {
          const originLoc = parcel.store?.location || parcel.customer?.location
          const coords = originLoc?.coordinates
          const titleName = parcel.store?.name || 'Sender Warehouse'

          if (coords && Array.isArray(coords) && coords.length >= 2) {
            const el = document.createElement('div')
            el.className = 'w-7 h-7 bg-amber-500 rounded-full border-2 border-white shadow-lg flex items-center justify-center text-white text-xs font-bold'
            el.innerHTML = `<span>S${index + 1}</span>`

            new maplibregl.Marker({ element: el })
              .setLngLat(coords)
              .setPopup(new maplibregl.Popup().setHTML(`<div class="p-1 text-gray-900 font-bold text-xs">Pickup S${index + 1}: ${titleName}</div>`))
              .addTo(map)
          }
        })
      }
    }
  })
}

const formatDateTime = (dateStr: string) => {
  return new Date(dateStr).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

function initMap(schedule: any, routeGeoJson: any) {
  const scheduleId = schedule.id
  const containerId = `map-${scheduleId}`
  console.log({ containerId })
  if (document.getElementById(containerId) && !maps.value[scheduleId]) {
    const map = new maplibregl.Map({
      container: containerId,
      style: 'https://tiles.openfreemap.org/styles/bright',
      center: [120.99, 14.50], // Default center around Parañaque
      zoom: 13
    })

    map.on('load', () => {
      if (routeGeoJson) {
        map.addSource(`route-${scheduleId}`, {
          type: 'geojson',
          data: {
            type: 'Feature',
            properties: {},
            geometry: routeGeoJson
          }
        })

        map.addLayer({
          id: `route-line-${scheduleId}`,
          type: 'line',
          source: `route-${scheduleId}`,
          layout: {
            'line-join': 'round',
            'line-cap': 'round'
          },
          paint: {
            'line-color': '#10b981',
            'line-width': 5
          }
        })

        // Fit bounds to route
        const coordinates = routeGeoJson.coordinates
        if (coordinates && coordinates.length > 0) {
          const bounds = new maplibregl.LngLatBounds()
          coordinates.forEach((coord: [number, number]) => bounds.extend(coord))
          map.fitBounds(bounds, { padding: 50 })

          console.log({ schedule })

          if (schedule?.parcels) {
            schedule.parcels.forEach((parcel: any, index: number) => {
              const locationCoord = schedule.scheduledFor === 'Delivery' ? parcel.customerLocation?.coordinates : parcel.store?.location?.coordinates
              const titleName = schedule.scheduledFor === 'Delivery' ? (parcel.customerName || 'Customer') : (parcel.store?.name || 'Seller')

              if (locationCoord) {
                const el = document.createElement('div')
                el.className = 'w-7 h-7 bg-amber-500 rounded-full border-2 border-white shadow-lg flex items-center justify-center text-white text-xs font-bold'
                el.innerHTML = `<span>${schedule.scheduledFor === 'Delivery' ? 'D' : 'S'}${index + 1}</span>`

                new maplibregl.Marker({ element: el })
                  .setLngLat(locationCoord)
                  .setPopup(new maplibregl.Popup().setHTML(`<div class="p-1 text-gray-900 font-bold text-xs">${schedule.scheduledFor === 'Delivery' ? 'Destination' : 'Warehouse'}: ${titleName}</div>`))
                  .addTo(map)
              }
            })
          }

          const el = document.createElement('div')
          el.className = 'w-8 h-8 bg-indigo-600 rounded-full border-2 border-white shadow-2xl flex items-center justify-center text-white'
          el.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M10 17h4V5H10v12z"/><path d="M4 17h2v-3H4v3z"/><path d="M18 17h2v-3h-2v3z"/><path d="M2 17h2v-3H2v3z"/><path d="M20 17h2v-3h-2v3z"/></svg>`

          const marker = new maplibregl.Marker({ element: el })
            .setLngLat(coordinates[0])
            .setPopup(new maplibregl.Popup().setHTML('<div class="p-1 text-gray-900 font-bold text-xs">Assigned Vehicle Ready</div>'))
            .addTo(map)

          markers.value[scheduleId] = marker
        }
      }
    })

    maps.value[scheduleId] = map
  }
}

// Linear Interpolation helper between point A and point B
function interpolatePosition(p1: [number, number], p2: [number, number], t: number): [number, number] {
  const lng = p1[0] + (p2[0] - p1[0]) * t
  const lat = p1[1] + (p2[1] - p1[1]) * t
  return [lng, lat]
}

async function simulateManifestation(schedule: any) {
  const scheduleId = schedule.id
  if (schedule.manifest?.status === 'Completed' || schedule.returnedAt || schedule.offloadedAt) {
    toast.add({ title: 'Already Completed', description: 'This mission has already been completed and returned.', color: 'info' })
    return
  }

  const map = routeMapInstance || maps.value[scheduleId]
  const marker = markers.value[scheduleId]
  const routeGeoJson = schedule.route || activeRoutes.value[scheduleId]

  if (!map || !marker || !routeGeoJson?.coordinates) {
    toast.add({ title: 'Simulation Error', description: 'Route not loaded on map.', color: 'error' })
    return
  }

  // Clear any existing interval before starting a new one
  if (simulationInterval) {
    clearInterval(simulationInterval)
    simulationInterval = null
  }

  simulatingId.value = scheduleId
  toast.add({ title: 'Simulation Started 🚚', description: 'Vehicle gliding along pickup route...', color: 'info' })

  const coords = routeGeoJson.coordinates
  let segmentIndex = activeSegmentIndex.value || 0
  let progress = activeProgress.value || 0
  const speedFactor = 1.5
  let frameCount = 0

  const parcelsList = schedule.manifest?.parcels || schedule.parcels || []
  const unpickedParcels = parcelsList.filter((p: any) => p.status !== 'PickedUp')

  simulationInterval = setInterval(async () => {
    if (segmentIndex < coords.length - 1) {
      const p1 = coords[segmentIndex]
      const p2 = coords[segmentIndex + 1]

      const currentPos = interpolatePosition(p1, p2, progress)

      marker.setLngLat(currentPos)
      map.panTo(currentPos)

      if (unpickedParcels.length > 0) {
        for (const parcel of unpickedParcels) {
          const originLoc = parcel.store?.location || parcel.customer?.location
          const storeCoord = originLoc?.coordinates

          if (storeCoord) {
            const distance = getDistanceFromLatLonInMeters(currentPos, storeCoord)

            if (distance < 60) {
              clearInterval(simulationInterval)
              simulationInterval = null

              activeScheduleId.value = scheduleId
              activeParcel.value = parcel
              activeStoreName.value = parcel.store?.name || 'Sender Warehouse'
              activeSegmentIndex.value = segmentIndex
              activeProgress.value = progress
              isModalOpen.value = true

              toast.add({
                title: 'Arrived at Warehouse! 📦',
                description: `Vehicle arrived at ${activeStoreName.value}. Confirm parcel pickup.`,
                color: 'warning',
                icon: 'i-lucide-map-pin'
              })
              return
            }
          }
        }
      }

      frameCount++
      if (frameCount % 10 === 0) {
        await storeTelemetry(scheduleId, { longitude: currentPos[0], latitude: currentPos[1] }).catch(() => {})
      }

      progress += speedFactor
      if (progress >= 1) {
        progress = 0
        segmentIndex++
      }
    } else {
      clearInterval(simulationInterval)
      simulationInterval = null
      simulatingId.value = null

      try {
        await returnFleetTransport(schedule.id)

        isRouteModalOpen.value = false

        toast.add({
          title: 'Mission Completed! 🎉',
          description: 'Vehicle returned to hub. Fleet transport marked as returned & parcels updated!',
          color: 'success',
          icon: 'i-lucide-check-circle'
        })
        await refresh()
      } catch (err: any) {
        toast.add({ title: 'Completion Failed', description: err?.data?.message || 'Could not finalize transport return.', color: 'error' })
      }
    }
  }, 40)
}

let simulationInterval: any = null

async function confirmParcelPickup() {
  const parcel = activeParcel.value
  const scheduleId = activeScheduleId.value
  if (!parcel || !scheduleId) return

  // 1. Clear any active interval loop
  if (simulationInterval) {
    clearInterval(simulationInterval)
    simulationInterval = null
  }

  // 2. Close the modal instantly
  isModalOpen.value = false

  try {
    const res: any = await markAsPickedUp(parcel.trackingNumber)
    const updatedParcel = res.data || res

    toast.add({
      title: 'Parcel Picked Up! ✅',
      description: `Tracking ${parcel.trackingNumber} status updated to PickedUp.`,
      color: 'success',
      icon: 'i-lucide-check-check'
    })

    // Check if the backend automatically completed the manifest upon picking up the last parcel
    if (updatedParcel?.manifest?.status === 'Completed') {
      toast.add({
        title: 'Manifest Completed! 🏁',
        description: `Manifest ${updatedParcel.manifest.code} is fully completed. All parcels collected!`,
        color: 'success',
        icon: 'i-lucide-flag'
      })
    }

    const schedule = schedules.value.find((s: any) => s.id === scheduleId)
    const parcelsList = schedule?.manifest?.parcels || schedule?.parcels || []
    const found = parcelsList.find((p: any) => p.id === parcel.id)
    if (found) {
      found.status = 'PickedUp'
    }

    // 3. Move segment index forward so vehicle departs the store stop
    activeSegmentIndex.value = (activeSegmentIndex.value || 0) + 3
    activeProgress.value = 0

    // 4. Resume simulation so the vehicle finishes its route glide back to the facility
    if (schedule) {
      simulateManifestation(schedule)
    }
  } catch (err) {
    toast.add({ title: 'Update Failed', description: 'Could not update parcel status.', color: 'error' })
  }
}

async function simulateLineHaul(schedule: any) {
  const scheduleId = schedule.id
  const map = maps.value[scheduleId]
  const marker = markers.value[scheduleId]
  const routeGeoJson = activeRoutes.value[scheduleId] || schedule.route

  if (!map || !marker || !routeGeoJson?.coordinates) {
    toast.add({ title: 'Simulation Error', description: 'Route not loaded on map.', color: 'error' })
    return
  }

  simulatingLineHaulId.value = scheduleId
  toast.add({ title: 'Line-Haul Transit Started 🚚', description: 'Vehicle gliding along overland highway route...', color: 'info' })

  const coords = routeGeoJson.coordinates
  let segmentIndex = 0
  let progress = 0
  const speedFactor = 1.5
  let frameCount = 0

  const interval = setInterval(async () => {
    if (segmentIndex < coords.length - 1) {
      const p1 = coords[segmentIndex]
      const p2 = coords[segmentIndex + 1]

      const currentPos = interpolatePosition(p1, p2, progress)

      marker.setLngLat(currentPos)
      map.panTo(currentPos)

      frameCount++
      if (frameCount % 10 === 0) {
        try {
          await storeTelemetry(scheduleId, currentPos[0], currentPos[1])
        } catch (err) {
          console.warn('Line-Haul telemetry ping failed:', err)
        }
      }

      progress += speedFactor
      if (progress >= 1) {
        progress = 0
        segmentIndex++
      }
    } else {
      clearInterval(interval)
      simulatingLineHaulId.value = null

      try {
        const bagIds = (schedule.masterBags || []).map((b: any) => b.code)

        // Call dedicated delivered endpoint for each master bag (cascades parcels to ArrivedAtHub)
        for (const bagCode of bagIds) {
          await deliverMasterBag(bagCode).catch(() => { })
        }

        activeStatuses.value[scheduleId] = 'Arrived'

        toast.add({
          title: 'Line-Haul Arrived at Destination! 🎉',
          description: 'Vehicle successfully reached destination hub. Master bags marked as Delivered & parcels updated!',
          color: 'success',
          icon: 'i-lucide-check-circle'
        })

        await refresh()
      } catch (err) {
        toast.add({ title: 'Arrival Update Failed', description: 'Could not update master bags destination status.', color: 'error' })
      }
    }
  }, 30)
}

const pendingSchedules = computed(() => {
  return schedules.value.filter((s: any) => {
    const status = s.manifestStatus || s.status
    return status !== 'Arrived' && status !== 'Completed'
  })
})

async function simulateDelivery(schedule: any) {
  const scheduleId = schedule.id
  activeScheduleType.value = schedule.scheduledFor || 'Delivery'
  const routeGeoJson = activeRoutes.value[scheduleId] || schedule.route
  let map = maps.value[scheduleId]
  let marker = markers.value[scheduleId]

  if (!map && routeGeoJson) {
    initMap(schedule, routeGeoJson)
    await nextTick()
    map = maps.value[scheduleId]
    marker = markers.value[scheduleId]
  }

  if (!map || !marker || !routeGeoJson?.coordinates) {
    toast.add({ title: 'Simulation Error', description: 'Route not loaded on map.', color: 'error' })
    return
  }

  simulatingId.value = scheduleId
  toast.add({ title: 'Delivery Started 🚚', description: 'Vehicle navigating delivery route...', color: 'info' })

  const coords = routeGeoJson.coordinates
  let segmentIndex = activeScheduleId.value === scheduleId ? activeSegmentIndex.value : 0
  let progress = activeScheduleId.value === scheduleId ? activeProgress.value : 0
  const speedFactor = 1
  let frameCount = 0

  const undeliveredParcels = (schedule.parcels || []).filter((p: any) => p.status !== 'Delivered')

  const interval = setInterval(async () => {
    if (segmentIndex < coords.length - 1) {
      const p1 = coords[segmentIndex]
      const p2 = coords[segmentIndex + 1]

      const currentPos = interpolatePosition(p1, p2, progress)

      marker.setLngLat(currentPos)
      map.panTo(currentPos)

      if (segmentIndex > 2 && undeliveredParcels.length > 0) {
        for (const parcel of undeliveredParcels) {
          if (parcel.customerLocation?.coordinates) {
            const customerCoord = parcel.customerLocation.coordinates
            const distance = getDistanceFromLatLonInMeters(currentPos, customerCoord)

            if (distance < 50) {
              clearInterval(interval)

              activeScheduleId.value = scheduleId
              activeParcel.value = parcel
              activeStoreName.value = parcel.customerName || 'Customer Drop'
              activeSegmentIndex.value = segmentIndex
              activeProgress.value = progress
              activeCoords.value = coords
              isModalOpen.value = true

              toast.add({
                title: 'Arrived at Customer Location! 📦',
                description: `Vehicle arrived at ${parcel.customerName}'s address. Confirming drop-off.`,
                color: 'warning',
                icon: 'i-lucide-map-pin'
              })
              return
            }
          }
        }
      }

      frameCount++
      if (frameCount % 10 === 0) {
        try {
          await storeTelemetry(scheduleId, currentPos[0], currentPos[1])
        } catch (err) {
          console.warn('Delivery telemetry ping failed:', err)
        }
      }

      progress += speedFactor
      if (progress >= 1) {
        progress = 0
        segmentIndex++
      }
    } else {
      // Vehicle has arrived back at the facility (end of route)
      clearInterval(interval)
      simulatingId.value = null

      try {
        const deliveryCode = schedule.deliveryCode
        if (deliveryCode) {
          await arrivedDelivery(deliveryCode)
        }

        activeStatuses.value[scheduleId] = 'Arrived'
        schedule.deliveryStatus = 'Arrived'

        toast.add({
          title: 'Vehicle Arrived Back at Facility! 🎉',
          description: 'Delivery run fully completed and vehicle checked in.',
          color: 'success',
          icon: 'i-lucide-check-circle'
        })

        await refresh()
      } catch (err: any) {
        toast.add({ 
          title: 'Arrival Failed', 
          description: err?.data?.message || 'Could not finalize vehicle arrival.', 
          color: 'error' 
        })
      }
    }
  }, 30)
}

async function confirmParcelDelivery() {
  const parcel = activeParcel.value
  const scheduleId = activeScheduleId.value
  if (!parcel || !scheduleId) return

  try {
    await markAsDelivered(parcel.trackingNumber)

    toast.add({
      title: 'Parcel Delivered! ✅',
      description: `Tracking ${parcel.trackingNumber} status updated to Delivered.`,
      color: 'success',
      icon: 'i-lucide-check-check'
    })

    const schedule = schedules.value.find((s: any) => s.id === scheduleId)
    if (schedule && schedule.parcels) {
      const found = schedule.parcels.find((p: any) => p.id === parcel.id)
      if (found) {
        found.status = 'Delivered'
      }
    }

    isModalOpen.value = false

    // Check if this was the last undelivered parcel
    const remainingUndelivered = (schedule?.parcels || []).filter((p: any) => p.status !== 'Delivered')
    if (remainingUndelivered.length === 0) {
      try {
        const deliveryCode = schedule.deliveryCode || schedule.deliveryCodes
        if (deliveryCode) {
          await completedDelivery(deliveryCode)
          schedule.deliveryStatus = 'Completed'
          
          toast.add({
            title: 'Delivery Run Completed! 🏁',
            description: 'All parcels delivered. Delivery marked as Completed! Vehicle returning to hub.',
            color: 'success',
            icon: 'i-lucide-flag'
          })
        }
      } catch (err: any) {
        console.warn('Delivery completion trigger failed:', err)
      }
    }

    if (schedule) {
      simulateDelivery(schedule)
    }
  } catch (err) {
    toast.add({ title: 'Update Failed', description: 'Could not update parcel status.', color: 'error' })
  }
}
</script>

<template>
  <div class="p-6 sm:p-10 max-w-5xl mx-auto space-y-8">
    <!-- View Route Modal -->
    <UModal v-model:open="isRouteModalOpen">
      <template #content>
        <UCard class="p-6 space-y-4 bg-gray-900 border border-gray-700 w-[600px] max-w-full">
          <div class="flex justify-between items-center border-b border-gray-800 pb-3">
            <div>
              <h3 class="text-lg font-bold text-white">Route Map Preview</h3>
              <p class="text-xs text-gray-400">Mission: {{ viewingRouteSchedule?.scheduledFor }} (#{{ viewingRouteSchedule?.id }})</p>
            </div>
            <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="sm" @click="isRouteModalOpen = false" />
          </div>

          <div class="h-[400px] w-full rounded-xl overflow-hidden border border-gray-800">
            <div id="route-modal-map-container" class="w-full h-full" />
          </div>

          <div 
            v-if="!(viewingRouteSchedule?.manifest?.status === 'Completed' || viewingRouteSchedule?.returnedAt || viewingRouteSchedule?.offloadedAt)"
            class="pt-2 border-t border-gray-800 space-y-2"
          >
            <UButton 
              :label="viewingRouteSchedule?.dispatchedAt ? 'Simulate Manifestation' : 'Dispatch Required Before Simulation'" 
              :color="viewingRouteSchedule?.dispatchedAt ? 'secondary' : 'neutral'" 
              variant="subtle" 
              icon="i-lucide-play-circle" 
              block
              size="lg"
              :disabled="!viewingRouteSchedule?.dispatchedAt"
              :loading="simulatingId === viewingRouteSchedule?.id"
              @click="simulateManifestation(viewingRouteSchedule)" 
            />
          </div>
        </UCard>
      </template>
    </UModal>

    <!-- Arrival Modal Confirmation -->
    <!-- <UModal v-model:open="isModalOpen">
      <template #content>
        <UCard class="p-6 space-y-4 bg-gray-900 border border-gray-700">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-full bg-amber-500/20 flex items-center justify-center text-amber-400">
              <UIcon name="i-lucide-warehouse" class="w-6 h-6" />
            </div>
            <div>
              <h3 class="text-lg font-bold text-white">Driver Arrived at Warehouse</h3>
              <p class="text-sm text-gray-400">{{ activeStoreName }}</p>
            </div>
          </div>

          <div class="bg-gray-800 p-4 rounded-xl space-y-2 border border-gray-700">
            <p class="text-xs text-gray-400 font-medium">ASSIGNED PARCEL:</p>
            <p class="text-indigo-400 font-mono font-bold">{{ activeParcel?.trackingNumber }}</p>
            <p class="text-sm text-gray-300">Customer: <span class="text-white font-semibold">{{
              activeParcel?.customerName }}</span></p>
          </div>

          <div class="flex gap-3 pt-2">
            <UButton block color="primary" icon="i-lucide-scan-line" @click="confirmParcelPickup">
              Scan & Confirm Pickup
            </UButton>
          </div>
        </UCard>
      </template>
    </UModal> -->

    <UModal v-model:open="isModalOpen">
      <template #content>
        <UCard class="p-6 space-y-4 bg-gray-900 border border-gray-700">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-full bg-amber-500/20 flex items-center justify-center text-amber-400">
              <UIcon :name="activeScheduleType === 'Delivery' ? 'i-lucide-map-pin' : 'i-lucide-warehouse'" class="w-6 h-6" />
            </div>
            <div>
              <h3 class="text-lg font-bold text-white">
                {{ activeScheduleType === 'Delivery' ? 'Driver Arrived at Customer Location' : 'Driver Arrived at Warehouse' }}
              </h3>
              <p class="text-sm text-gray-400">{{ activeStoreName }}</p>
            </div>
          </div>

          <div class="bg-gray-800 p-4 rounded-xl space-y-2 border border-gray-700">
            <p class="text-xs text-gray-400 font-medium">ASSIGNED PARCEL:</p>
            <p class="text-indigo-400 font-mono font-bold">{{ activeParcel?.trackingNumber }}</p>
            <p class="text-sm text-gray-300">Customer: <span class="text-white font-semibold">{{
              activeParcel?.customerName }}</span></p>
          </div>

          <div class="flex gap-3 pt-2">
            <UButton v-if="activeScheduleType === 'Delivery'" block color="primary" icon="i-lucide-check-circle" @click="confirmParcelDelivery">
              Confirm Customer Drop-Off
            </UButton>
            <UButton v-else block color="primary" icon="i-lucide-scan-line" @click="confirmParcelPickup">
              Scan & Confirm Pickup
            </UButton>
          </div>
        </UCard>
      </template>
    </UModal>

    <header>
      <h1 class="text-3xl font-bold text-primary">Good morning, {{ user?.firstName || 'Courier' }}!</h1>
      <p class="text-gray-500 dark:text-gray-400 font-medium">Welcome back! You have {{ pendingSchedules.length }}
        pending
        task(s) today.</p>
    </header>

    <div class="grid gap-6">
      <div v-if="pending" class="text-center py-20 text-gray-400">
        <UIcon name="i-lucide-loader" class="w-8 h-8 animate-spin mx-auto mb-2" />
        <p>Loading your manifests...</p>
      </div>

      <div v-else-if="error" class="text-red-400 text-center py-8">
        Failed to load tasks: {{ error.message }}
      </div>

      <template v-else-if="schedules.length > 0">
        <UCard v-for="schedule in schedules" :key="schedule.id" class="p-6 space-y-4">
          <div class="flex justify-between items-center">
            <div class="flex items-center gap-2">
              <UIcon name="i-lucide-building-2" class="w-5 h-5 text-primary" />
              <span class="font-bold text-lg text-white">{{ schedule.facilityName }}</span>
            </div>

            <div class="flex items-center gap-2">
              <!-- Mission Type Badge -->
              <UBadge color="primary" variant="subtle">
                {{ schedule.scheduledFor || schedule.type }}
              </UBadge>

              <!-- Dynamic Status Badge based on FleetTransport lifecycle timestamps -->
              <UBadge
                :color="
                  schedule.offloadedAt || schedule.manifest?.status === 'Completed' ? 'success' :
                  schedule.returnedAt ? 'info' :
                  schedule.arrivedAt ? 'info' :
                  schedule.dispatchedAt ? 'primary' : 'warning'
                "
                variant="outline"
              >
                {{
                  schedule.offloadedAt || schedule.manifest?.status === 'Completed' ? 'Completed' :
                  schedule.returnedAt ? 'Returned' :
                  schedule.arrivedAt ? 'Arrived' :
                  schedule.dispatchedAt ? 'In Transit' : 'Scheduled'
                }}
              </UBadge>
            </div>
          </div>

          <div class="text-sm text-gray-400 space-y-2 border-t border-gray-800 pt-3">
            <p><strong>Vehicle:</strong> {{ schedule.vehicleDetail }}</p>
            <p><strong>Scheduled Time:</strong> {{ formatDateTime(schedule.scheduledTime) }}</p>

            <p v-if="schedule.manifestCode || schedule.manifestCodes">
              <strong>Manifest Code:</strong>
              <span class="text-white font-mono ml-1">{{ schedule.manifestCode || schedule.manifestCodes }}</span>
            </p>
            <p v-else-if="schedule.deliveryCode || schedule.deliveryCodes">
              <strong>Delivery Code:</strong>
              <span class="text-white font-mono ml-1">{{ schedule.deliveryCode || schedule.deliveryCodes }}</span>
            </p>
            <p v-else-if="schedule.masterBags && schedule.masterBags.length > 0">
              <strong>Assigned Master Bags:</strong>
              <span class="text-secondary font-mono ml-1">
                {{schedule.masterBags.map((b: any) => b.code).join(', ')}}
              </span>
            </p>

            <!-- Parcels list preview -->
            <div v-if="schedule.parcels && schedule.parcels.length > 0" class="pt-2">
              <p class="font-bold text-gray-300 mb-1">Assigned Parcels ({{ schedule.parcels.length }}):</p>
              <div class="space-y-1 max-h-32 overflow-y-auto">
                <div v-for="parcel in schedule.parcels" :key="parcel.id"
                  class="flex justify-between bg-gray-900/60 p-2 rounded text-xs">
                  <span class="text-indigo-400 font-mono">{{ parcel.trackingNumber }}</span>
                  <span class="text-gray-400">{{ parcel.customerName }}</span>
                </div>
              </div>
            </div>

            <!-- Manifest Simulation Button -->
            <UButton
              v-if="((activeStatuses[schedule.id] || schedule.manifestStatus) === 'Accumulating') && schedule.scheduledFor === 'Accumulation'"
              block color="secondary" variant="subtle" icon="i-lucide-play-circle"
              :loading="simulatingId === schedule.id" @click="simulateManifestation(schedule)">
              Simulate Manifestation (Run Vehicle Pickup)
            </UButton>

            <!-- Delivery Simulation Button -->
            <UButton
              v-else-if="((activeStatuses[schedule.id] || schedule.deliveryStatus) === 'Loading' || (activeStatuses[schedule.id] || schedule.deliveryStatus) === 'Accumulating') && schedule.scheduledFor === 'Delivery'"
              block color="secondary" variant="subtle" icon="i-lucide-truck" :loading="simulatingId === schedule.id"
              @click="simulateDelivery(schedule)">
              Simulate Delivery Run (Run Customer Drops)
            </UButton>

            <!-- Line-Haul Transit Simulation Button -->
            <UButton
              v-else-if="((activeStatuses[schedule.id] || schedule.manifestStatus) === 'Accumulating') && schedule.scheduledFor === 'LineHaul' && (activeRoutes[schedule.id] || schedule.route)"
              block color="secondary" variant="subtle" icon="i-lucide-truck"
              :loading="simulatingLineHaulId === schedule.id" @click="simulateLineHaul(schedule)">
              Simulate Line-Haul Transit (Facility A → B)
            </UButton>

            <!-- Manifest Success Banner -->
            <div
              v-if="schedule.scheduledFor !== 'LineHaul' && (schedule.manifest?.status === 'Completed' || schedule.returnedAt || schedule.offloadedAt || (activeStatuses[schedule.id] || schedule.manifestStatus) === 'Arrived')"
              class="bg-emerald-950/40 border border-emerald-500/30 p-4 rounded-xl flex items-center gap-3 text-emerald-400 mt-4">
              <UIcon name="i-lucide-check-circle-2" class="w-6 h-6 shrink-0" />
              <div>
                <p class="font-bold">Accumulation Completed Successfully!</p>
                <p class="text-xs text-emerald-300/80">Vehicle arrived back at the hub. All parcels processed and marked as ArrivedAtOriginHub.</p>
              </div>
            </div>

            <!-- Line-Haul Success Banner (Triggers when Line-Haul transit finishes and status is Arrived) -->
            <div
              v-else-if="schedule.scheduledFor === 'LineHaul' && (activeStatuses[schedule.id] === 'Arrived' || schedule.masterBags?.[0]?.status === 'Delivered')"
              class="bg-emerald-950/40 border border-emerald-500/30 p-4 rounded-xl flex items-center gap-3 text-emerald-400 mt-4">
              <UIcon name="i-lucide-check-circle-2" class="w-6 h-6 shrink-0" />
              <div>
                <p class="font-bold">Line-Haul Transit Completed Successfully!</p>
                <p class="text-xs text-emerald-300/80">Vehicle arrived at destination hub. Master bags marked as
                  Delivered.</p>
              </div>
            </div>

            <!-- Simple Virtual Gate Departure Trigger -->
            <div
              v-if="!activeStatuses[schedule.id] && (!schedule.manifestStatus || schedule.manifestStatus === 'Scheduled') && !schedule.route && !activeRoutes[schedule.id]"
              class="pt-4 border-t border-gray-800">
              <UButton block color="primary" icon="i-lucide-door-open" @click="handleStartDeparture(schedule.id)">
                {{
                  schedule.scheduledFor === 'LineHaul'
                    ? 'Start Line-Haul Departure & Load Route'
                    : schedule.scheduledFor === 'Delivery'
                      ? 'Start Delivery Departure & Calculate Route'
                      : 'Start Departure & Calculate Route'
                }}
              </UButton>
            </div>
          </div>

          <!-- STACKED ACTION BUTTONS -->
          <div class="pt-4 border-t border-gray-800 space-y-2">
            <!-- 1st Button: Dispatch and Allocate (Shown only if not dispatched yet) -->
            <UButton
              v-if="!schedule.dispatchedAt"
              block
              color="primary"
              icon="i-lucide-check-circle-2"
              @click="handleDispatchAndAllocate(schedule)"
            >
              Dispatch and Allocate
            </UButton>

            <!-- 2nd Button: View Route -->
            <UButton
              block
              color="neutral"
              variant="subtle"
              icon="i-lucide-map"
              @click="openRouteModal(schedule)"
            >
              View Route
            </UButton>
          </div>
        </UCard>
      </template>

      <UCard v-else
        class="border-2 border-dashed border-gray-200 dark:border-gray-800 bg-transparent flex flex-col items-center justify-center py-20 text-gray-400 text-center">
        <UIcon name="i-lucide-package-search" class="w-12 h-12 mb-2 opacity-20" />
        <p>No active manifests assigned yet.</p>
      </UCard>
    </div>
  </div>
</template>