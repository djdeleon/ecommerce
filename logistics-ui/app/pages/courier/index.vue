<script setup lang="ts">
import * as maplibregl from 'maplibre-gl'

const { user, userToken, loadUser } = useAuthService()
const { getFleetTransports, getCourierTasks, arriveFleetTransport, storeTelemetry, dispatchFleetTransport, returnFleetTransport, offloadFleetTransport } = useFleetTransportService()
const { markAsPickedUp, markAsDelivered } = useParcelService()
const { dispatchManifest, completeManifest, arriveManifest } = useManifestService()
const { dispatchDelivery, completedDelivery, arrivedDelivery } = useDeliveryService()
const toast = useToast()

const router = useRouter()
const departingId = ref<number | null>(null)
const activeRoutes = ref<Record<number, any>>({})
const activeStatuses = ref<Record<number, string>>({})
const activeScheduleType = ref<string>('Manifest')
const maps = ref<Record<number, any>>({})
const markers = ref<Record<number, any>>({})
const simulatingId = ref<number | null>(null)
const simulatingLinehaulId = ref<number | null>(null)
const offloadingId = ref<number | null>(null)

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

      // 1. Plot Origin Facility Hub Marker at start of route [0]
      const facilityName = schedule.facilityName || schedule.facility?.name || schedule.networkLeg?.sourceFacility?.name || 'Facility Hub'
      const startCoords = geoJson.coordinates[0]

      if (startCoords && Array.isArray(startCoords) && startCoords.length >= 2) {
        const facilityEl = document.createElement('div')
        facilityEl.className = 'w-8 h-8 bg-indigo-600 rounded-full border-2 border-white shadow-2xl flex items-center justify-center text-white'
        facilityEl.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M3 21h18M3 7v14M21 7v14M6 11h2M6 15h2M16 11h2M16 15h2M10 3h4v4h-4z"/></svg>`

        new maplibregl.Marker({ element: facilityEl })
          .setLngLat(startCoords)
          .setPopup(new maplibregl.Popup().setHTML(`<div class="p-1 text-gray-900 font-bold text-xs">Origin Hub: ${facilityName}</div>`))
          .addTo(map)

        bounds.extend(startCoords)
      }

      // 2. Plot Destination Facility / Gateway Marker at end of route or networkLeg destination
      const destCoords = schedule.networkLeg?.destinationFacility?.location?.coordinates || geoJson.coordinates[geoJson.coordinates.length - 1]
      const destName = schedule.networkLeg?.destinationFacility?.name || 'Destination Gateway'

      if (destCoords && Array.isArray(destCoords) && destCoords.length >= 2) {
        const destEl = document.createElement('div')
        destEl.className = 'w-8 h-8 bg-amber-500 rounded-full border-2 border-white shadow-2xl flex items-center justify-center text-white'
        destEl.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>`

        new maplibregl.Marker({ element: destEl })
          .setLngLat(destCoords)
          .setPopup(new maplibregl.Popup().setHTML(`<div class="p-1 text-gray-900 font-bold text-xs">Destination: ${destName}</div>`))
          .addTo(map)

        bounds.extend(destCoords)
      }

      // 3. Plot Vehicle Starting Marker at coordinate [0]
      const vehicleEl = document.createElement('div')
      vehicleEl.className = 'w-9 h-9 flex items-center justify-center text-slate-300 drop-shadow-[0_3px_6px_rgba(0,0,0,0.9)] filter brightness-110'
      vehicleEl.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" class="w-7 h-7" viewBox="0 0 24 24" fill="currentColor"><path d="M20 8h-3V4H3c-1.1 0-2 .9-2 2v11h2c0 1.66 1.34 3 3 3s3-1.34 3-3h6c0 1.66 1.34 3 3 3s3-1.34 3-3h2v-5l-3-4zM6 18.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm12 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM17 12V9.5h2.5l1.97 2.47H17V12z"/></svg>`

      const vehicleMarker = new maplibregl.Marker({ element: vehicleEl })
        .setLngLat(geoJson.coordinates[0])
        .setPopup(new maplibregl.Popup().setHTML('<div class="p-1 text-gray-900 font-bold text-xs">Vehicle Starting Point</div>'))
        .addTo(map)

      markers.value[schedule.id] = vehicleMarker

      // 4. Plot Pickup Stops (P1, P2...) if manifest parcels exist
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

      // 5. Plot Delivery Customer Drop-Off Stops (D1, D2...) if delivery parcels exist
      const deliveryParcelsList = schedule.delivery?.parcels || schedule.parcels || []
      if (schedule.scheduledFor === 'Delivery' && deliveryParcelsList.length > 0) {
        deliveryParcelsList.forEach((parcel: any, index: number) => {
          const dropOffLoc = parcel.recipientLocation || parcel.customerLocation || parcel.destinationLocation
          const coords = dropOffLoc?.coordinates
          const customerName = parcel.recipientName || parcel.customerName || 'Customer Drop'

          if (coords && Array.isArray(coords) && coords.length >= 2) {
            const el = document.createElement('div')
            el.className = 'w-7 h-7 bg-emerald-500 rounded-full border-2 border-white shadow-lg flex items-center justify-center text-white text-xs font-bold'
            el.innerHTML = `<span>D${index + 1}</span>`

            new maplibregl.Marker({ element: el })
              .setLngLat(coords)
              .setPopup(new maplibregl.Popup().setHTML(`<div class="p-1 text-gray-900 font-bold text-xs">Drop-Off D${index + 1}: ${customerName}</div>`))
              .addTo(map)

            bounds.extend(coords)
          }
        })
      }

      map.fitBounds(bounds, { padding: 60 })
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

// Linear Interpolation helper between point A and point B
function interpolatePosition(p1: [number, number], p2: [number, number], t: number): [number, number] {
  const lng = p1[0] + (p2[0] - p1[0]) * t
  const lat = p1[1] + (p2[1] - p1[1]) * t
  return [lng, lat]
}

async function simulateManifest(schedule: any, isResuming = false) {
  const scheduleId = schedule.id
  const isLinehaul = schedule.scheduledFor === 'Linehaul'

  if (schedule.manifest?.status === 'Completed' || schedule.linehaul?.status === 'Completed' || schedule.returnedAt || schedule.offloadedAt) {
    toast.add({ title: 'Already Completed', description: 'This mission has already been completed.', color: 'info' })
    return
  }

  const map = routeMapInstance || maps.value[scheduleId]
  const marker = markers.value[scheduleId]
  const routeGeoJson = schedule.route || schedule.networkLeg?.route || activeRoutes.value[scheduleId]

  if (!map || !marker || !routeGeoJson?.coordinates) {
    toast.add({ title: 'Simulation Error', description: 'Route not loaded on map.', color: 'error' })
    return
  }

  if (simulationInterval) {
    clearInterval(simulationInterval)
    simulationInterval = null
  }

  simulatingId.value = scheduleId

  if (!isResuming) {
    toast.add({ title: 'Simulation Started 🚚', description: isLinehaul ? 'Vehicle gliding along highway route...' : 'Vehicle gliding along pickup route...', color: 'info' })
  }

  const coords = routeGeoJson.coordinates
  let segmentIndex = activeSegmentIndex.value || 0
  let progress = activeProgress.value || 0
  const speedFactor = 1.0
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

      if (!isLinehaul && unpickedParcels.length > 0) {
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
              activeStoreName.value = parcel.store?.name || parcel.customer?.name || 'Sender Warehouse'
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
        await storeTelemetry(scheduleId, { longitude: currentPos[0], latitude: currentPos[1] }).catch(() => { })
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
          description: isLinehaul ? 'Linehaul reached destination hub & container barcodes delivered!' : 'Vehicle returned to hub. Fleet transport marked as returned!',
          color: 'success',
          icon: 'i-lucide-check-circle'
        })
        await refresh()
      } catch (err: any) {
        toast.add({ title: 'Completion Failed', description: err?.data?.message || 'Could not finalize transport completion.', color: 'error' })
      }
    }
  }, 1)
}

let simulationInterval: any = null

async function confirmParcelPickup() {
  const parcel = activeParcel.value
  const scheduleId = activeScheduleId.value
  if (!parcel || !scheduleId) return

  // Clear any active interval loop
  if (simulationInterval) {
    clearInterval(simulationInterval)
    simulationInterval = null
  }

  // Close the modal instantly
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

    // Move segment index forward so vehicle departs the store stop
    activeSegmentIndex.value = (activeSegmentIndex.value || 0) + 3
    activeProgress.value = 0

    // Resume simulation so the vehicle finishes its route glide back to the facility
    if (schedule) {
      simulateManifest(schedule, true)
    }
  } catch (err) {
    toast.add({ title: 'Update Failed', description: 'Could not update parcel status.', color: 'error' })
  }
}

async function simulateLinehaul(schedule: any) {
  const scheduleId = schedule.id
  const map = routeMapInstance || maps.value[scheduleId]
  const marker = markers.value[scheduleId]
  const routeGeoJson = schedule.route || schedule.networkLeg?.route || activeRoutes.value[scheduleId]

  if (!map || !marker || !routeGeoJson?.coordinates) {
    toast.add({ title: 'Simulation Error', description: 'Route not loaded on map.', color: 'error' })
    return
  }

  if (simulationInterval) {
    clearInterval(simulationInterval)
    simulationInterval = null
  }

  simulatingLinehaulId.value = scheduleId
  toast.add({ title: 'Linehaul Transit Started 🚚', description: 'Vehicle heading to destination facility...', color: 'info' })

  const coords = routeGeoJson.coordinates
  let segmentIndex = 0
  let progress = 0
  const speedFactor = 1.0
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
        await storeTelemetry(scheduleId, { longitude: currentPos[0], latitude: currentPos[1] }).catch(() => { })
      }

      progress += speedFactor
      if (progress >= 1) {
        progress = 0
        segmentIndex++
      }
    } else {
      clearInterval(interval)
      simulatingLinehaulId.value = null

      try {
        await arriveFleetTransport(schedule.id)
        isRouteModalOpen.value = false

        toast.add({
          title: 'Linehaul Arrived at Destination! 🏁',
          description: 'Vehicle reached destination hub. Backhaul mission automatically generated!',
          color: 'success',
          icon: 'i-lucide-check-circle'
        })

        await refresh()
      } catch (err: any) {
        toast.add({ title: 'Arrival Update Failed', description: err?.data?.message || 'Could not update transport arrival status.', color: 'error' })
      }
    }
  }, 1)
}

async function simulateBackhaul(schedule: any) {
  const scheduleId = schedule.id
  const map = routeMapInstance || maps.value[scheduleId]
  const marker = markers.value[scheduleId]
  const routeGeoJson = schedule.route || schedule.networkLeg?.route || activeRoutes.value[scheduleId]

  if (!map || !marker || !routeGeoJson?.coordinates) {
    toast.add({ title: 'Simulation Error', description: 'Route not loaded on map.', color: 'error' })
    return
  }

  if (simulationInterval) {
    clearInterval(simulationInterval)
    simulationInterval = null
  }

  simulatingLinehaulId.value = scheduleId
  toast.add({ title: 'Backhaul Transit Started 🚚', description: 'Vehicle heading back to origin facility...', color: 'info' })

  const coords = routeGeoJson.coordinates
  let segmentIndex = 0
  let progress = 0
  const speedFactor = 1.0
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
        await storeTelemetry(scheduleId, { longitude: currentPos[0], latitude: currentPos[1] }).catch(() => { })
      }

      progress += speedFactor
      if (progress >= 1) {
        progress = 0
        segmentIndex++
      }
    } else {
      clearInterval(interval)
      simulatingLinehaulId.value = null

      try {
        await returnFleetTransport(schedule.id)
        isRouteModalOpen.value = false
        activeStatuses.value[scheduleId] = 'Returned'

        toast.add({
          title: 'Backhaul Completed! 🎉',
          description: 'Vehicle completed the return trip and checked back in at origin facility.',
          color: 'success',
          icon: 'i-lucide-check-circle'
        })

        await refresh()
      } catch (err: any) {
        toast.add({ title: 'Backhaul Update Failed', description: err?.data?.message || 'Could not complete backhaul return milestone.', color: 'error' })
      }
    }
  }, 1)
}

const pendingSchedules = computed(() => {
  return schedules.value.filter((s: any) => {
    const type = (s.scheduledFor || s.type || '').toLowerCase()
    const isCompleted =
      s.manifest?.status === 'Completed' ||
      s.returnedAt ||
      s.offloadedAt ||
      s.manifestStatus === 'Arrived' ||
      (type.includes('linehaul') && (s.arrivedAt || activeStatuses.value[s.id] === 'Arrived'))
    return !isCompleted
  })
})

async function simulateDelivery(schedule: any, isResuming = false) {
  const scheduleId = schedule.id
  activeScheduleType.value = schedule.scheduledFor || 'Delivery'

  if (schedule.returnedAt || schedule.arrivedAt || schedule.offloadedAt) {
    toast.add({ title: 'Already Completed', description: 'This delivery mission has already been completed.', color: 'info' })
    return
  }

  const map = routeMapInstance || maps.value[scheduleId]
  const marker = markers.value[scheduleId]
  const routeGeoJson = schedule.route || schedule.networkLeg?.route || activeRoutes.value[scheduleId]

  if (!map || !marker || !routeGeoJson?.coordinates) {
    toast.add({ title: 'Simulation Error', description: 'Route not loaded on map.', color: 'error' })
    return
  }

  if (simulationInterval) {
    clearInterval(simulationInterval)
    simulationInterval = null
  }

  simulatingId.value = scheduleId

  if (!isResuming) {
    toast.add({ title: 'Delivery Started 🚚', description: 'Vehicle navigating delivery route...', color: 'info' })
  }

  const coords = routeGeoJson.coordinates
  let segmentIndex = activeScheduleId.value === scheduleId ? (activeSegmentIndex.value || 0) : 0
  let progress = activeScheduleId.value === scheduleId ? (activeProgress.value || 0) : 0
  const speedFactor = 1.0
  let frameCount = 0

  simulationInterval = setInterval(async () => {
    const parcelsList = schedule.delivery?.parcels || schedule.parcels || []
    const undeliveredParcels = parcelsList.filter((p: any) => p.status !== 'Delivered')

    if (segmentIndex < coords.length - 1) {
      const p1 = coords[segmentIndex]
      const p2 = coords[segmentIndex + 1]

      const currentPos = interpolatePosition(p1, p2, progress)

      marker.setLngLat(currentPos)
      map.panTo(currentPos)

      // Only check customer stops if there are still undelivered parcels
      if (undeliveredParcels.length > 0) {
        for (const parcel of undeliveredParcels) {
          const recipientCoord = parcel.recipientLocation?.coordinates

          if (recipientCoord && Array.isArray(recipientCoord) && recipientCoord.length >= 2) {
            const distance = getDistanceFromLatLonInMeters(currentPos, recipientCoord as [number, number])

            if (distance < 120) {
              clearInterval(simulationInterval)
              simulationInterval = null

              activeScheduleId.value = scheduleId
              activeParcel.value = parcel
              activeStoreName.value = parcel.customerName || parcel.customer?.name || parcel.recipientName || 'Customer Drop'
              activeSegmentIndex.value = segmentIndex
              activeProgress.value = progress
              isModalOpen.value = true

              toast.add({
                title: 'Arrived at Customer Location! 📦',
                description: `Vehicle arrived at ${activeStoreName.value}. Confirm parcel delivery.`,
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
        await storeTelemetry(scheduleId, { longitude: currentPos[0], latitude: currentPos[1] }).catch(() => { })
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

      // try {
      //   const deliveryCode = schedule.deliveryCode || schedule.delivery?.code
      //   if (deliveryCode) {
      //     await arrivedDelivery(deliveryCode)
      //   }

      //   activeStatuses.value[scheduleId] = 'Arrived'
      //   schedule.deliveryStatus = 'Arrived'
      //   isRouteModalOpen.value = false

      //   toast.add({
      //     title: 'Vehicle Arrived Back at Facility! 🎉',
      //     description: 'Delivery run fully completed and vehicle checked in.',
      //     color: 'success',
      //     icon: 'i-lucide-check-circle'
      //   })

      //   await refresh()
      // } catch (err: any) {
      //   toast.add({
      //     title: 'Arrival Failed',
      //     description: err?.data?.message || 'Could not finalize vehicle arrival.',
      //     color: 'error'
      //   })
      // }

      try {
        await returnFleetTransport(schedule.id)

        isRouteModalOpen.value = false

        toast.add({
          title: 'Mission Completed! 🎉',
          description: 'Delivery run fully completed and vehicle checked in.',
          color: 'success',
          icon: 'i-lucide-check-circle'
        })
        await refresh()
      } catch (err: any) {
        toast.add({ title: 'Completion Failed', description: err?.data?.message || 'Could not finalize transport completion.', color: 'error' })
      }
    }
  }, 30)
}

async function confirmParcelDelivery() {
  const parcel = activeParcel.value
  const scheduleId = activeScheduleId.value
  if (!parcel || !scheduleId) return

  if (simulationInterval) {
    clearInterval(simulationInterval)
    simulationInterval = null
  }

  isModalOpen.value = false

  try {
    const res: any = await markAsDelivered(parcel.trackingNumber)
    const updatedParcel = res.data || res

    toast.add({
      title: 'Parcel Delivered! ✅',
      description: `Tracking ${parcel.trackingNumber} status updated to Delivered.`,
      color: 'success',
      icon: 'i-lucide-check-check'
    })

    if (updatedParcel?.delivery?.status === 'Completed') {
      toast.add({
        title: 'Delivery Run Completed! 🏁',
        description: `Delivery ${updatedParcel.delivery.code} is fully completed. All parcels dropped off!`,
        color: 'success',
        icon: 'i-lucide-flag'
      })
    }

    const schedule = schedules.value.find((s: any) => s.id === scheduleId)
    const parcelsList = schedule?.delivery?.parcels || schedule?.parcels || []
    const found = parcelsList.find((p: any) => p.id === parcel.id)
    if (found) {
      found.status = 'Delivered'
    }

    if (updatedParcel?.delivery?.status === 'Completed') {
      if (schedule) {
        schedule.deliveryStatus = 'Completed'
      }
    }

    activeSegmentIndex.value = (activeSegmentIndex.value || 0) + 1
    activeProgress.value = 0

    if (schedule) {
      simulateDelivery(schedule, true)
    }
  } catch (err: any) {
    toast.add({
      title: 'Update Failed',
      description: err?.data?.message || 'Could not update parcel status.',
      color: 'error'
    })
  }
}

async function handleDirectOffload(schedule: any) {
  offloadingId.value = schedule.id
  const isLinehaul = schedule.scheduledFor === 'Linehaul'

  try {
    const res: any = await offloadFleetTransport(schedule.id)
    toast.add({
      title: isLinehaul ? 'Containers Offloaded! 📦' : 'Parcels Offloaded! 📦',
      description: res.message || 'Successfully offloaded at destination.',
      color: 'success',
      icon: 'i-lucide-check-circle'
    })

    await refresh()
  } catch (err: any) {
    toast.add({
      title: 'Offload Failed',
      description: err?.data?.message || err.message || 'Could not offload.',
      color: 'error',
      icon: 'i-lucide-x-circle'
    })
  } finally {
    offloadingId.value = null
  }
}

const timeGreeting = computed(() => {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
})

const taskStatusText = computed(() => {
  const count = pendingSchedules.value.length
  if (count === 0) return 'You are all caught up with your tasks for today!'
  return `You have ${count} pending task(s) today.`
})

const isLineHaulMission = computed(() => {
  const type = (viewingRouteSchedule.value?.scheduledFor || viewingRouteSchedule.value?.type || '').toLowerCase()
  return type.includes('linehaul') || type.includes('backhaul')
})

const getLinehaulButtonLabel = (schedule: any) => {
  const type = (schedule?.scheduledFor || schedule?.type || '').toLowerCase()
  if (type.includes('backhaul')) return 'Simulate Backhaul'
  if (type.includes('linehaul')) return 'Simulate Linehaul'

  const laneCode = schedule?.networkLeg?.laneCode || ''
  return laneCode.includes('MNL-MAR') ? 'Simulate Linehaul Outbound (Return)' : 'Simulate Linehaul Inbound'
}

function handleModalSimulation(schedule: any) {
  if (!schedule) return
  const type = (schedule.scheduledFor || schedule.type || '').toLowerCase()
  if (type.includes('backhaul')) {
    simulateBackhaul(schedule)
  } else if (type.includes('linehaul')) {
    simulateLinehaul(schedule)
  } else if (type.includes('delivery')) {
    simulateDelivery(schedule)
  } else {
    simulateManifest(schedule)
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
              <p class="text-xs text-gray-400">Mission: {{ viewingRouteSchedule?.scheduledFor }}
                (#{{ viewingRouteSchedule?.id }})</p>
            </div>
            <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="sm" @click="isRouteModalOpen = false" />
          </div>

          <div class="h-[400px] w-full rounded-xl overflow-hidden border border-gray-800">
            <div id="route-modal-map-container" class="w-full h-full" />
          </div>

          <div
            v-if="!(viewingRouteSchedule?.manifest?.status === 'Completed' || viewingRouteSchedule?.linehaul?.status === 'Completed' || viewingRouteSchedule?.deliveryStatus === 'Completed' || viewingRouteSchedule?.arrivedAt || viewingRouteSchedule?.returnedAt || viewingRouteSchedule?.offloadedAt)"
            class="pt-2 border-t border-gray-800 space-y-2">
            <UButton
              :label="viewingRouteSchedule?.dispatchedAt ? (isLineHaulMission ? getLinehaulButtonLabel(viewingRouteSchedule) : (viewingRouteSchedule?.scheduledFor === 'Delivery' ? 'Simulate Delivery Run' : 'Simulate Manifest')) : 'Dispatch Required Before Simulation'"
              :color="viewingRouteSchedule?.dispatchedAt ? 'secondary' : 'neutral'" variant="subtle"
              icon="i-lucide-play-circle" block size="lg" :disabled="!viewingRouteSchedule?.dispatchedAt"
              :loading="simulatingId === viewingRouteSchedule?.id || simulatingLinehaulId === viewingRouteSchedule?.id"
              @click="handleModalSimulation(viewingRouteSchedule)" />
          </div>
        </UCard>
      </template>
    </UModal>

    <UModal v-model:open="isModalOpen">
      <template #content>
        <UCard class="p-6 space-y-4 bg-gray-900 border border-gray-700">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-full bg-amber-500/20 flex items-center justify-center text-amber-400">
              <UIcon :name="activeScheduleType === 'Delivery' ? 'i-lucide-map-pin' : 'i-lucide-warehouse'"
                class="w-6 h-6" />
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
            <p v-if="activeScheduleType === 'Delivery'" class="text-sm text-gray-300">Customer: <span
                class="text-white font-semibold">{{ activeParcel?.customerName || activeParcel?.recipientName }}</span>
            </p>
            <p v-else class="text-sm text-gray-300">Store / Sender: <span
                class="text-white font-semibold">{{ activeStoreName }}</span></p>
            <p v-if="activeParcel?.recipientPhone" class="text-xs text-gray-400">Phone: <span
                class="text-gray-200">{{ activeParcel.recipientPhone }}</span></p>
            <p v-if="activeParcel?.recipientAddress" class="text-xs text-gray-400">Address: <span
                class="text-gray-200">{{ activeParcel.recipientAddress }}</span></p>
          </div>

          <div class="flex gap-3 pt-2">
            <UButton v-if="activeScheduleType === 'Delivery'" block color="primary" icon="i-lucide-check-circle"
              @click="confirmParcelDelivery">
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
      <h1 class="text-3xl font-bold text-primary">{{ timeGreeting }}, {{ user?.firstName || 'Courier' }}!</h1>
      <p class="text-gray-500 dark:text-gray-400 font-medium">
        Welcome back! {{ taskStatusText }}
      </p>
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
              <UBadge :color="
                  schedule.offloadedAt || schedule.manifest?.status === 'Completed' ? 'success' :
                  schedule.returnedAt ? 'info' :
                    schedule.arrivedAt ? 'info' :
                      schedule.dispatchedAt ? 'primary' : 'warning'
                " variant="outline">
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
                {{ schedule.masterBags.map((b: any) => b.code).join(', ') }}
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
              v-if="((activeStatuses[schedule.id] || schedule.manifestStatus) === 'Accumulating') && schedule.scheduledFor === 'Manifest'"
              block color="secondary" variant="subtle" icon="i-lucide-play-circle"
              :loading="simulatingId === schedule.id" @click="simulateManifest(schedule)">
              Simulate Manifest (Run Vehicle Pickup)
            </UButton>

            <!-- Delivery Simulation Button -->
            <UButton
              v-else-if="((activeStatuses[schedule.id] || schedule.deliveryStatus) === 'Loading' || (activeStatuses[schedule.id] || schedule.deliveryStatus) === 'Accumulating') && schedule.scheduledFor === 'Delivery'"
              block color="secondary" variant="subtle" icon="i-lucide-truck" :loading="simulatingId === schedule.id"
              @click="simulateDelivery(schedule)">
              Simulate Delivery Run (Run Customer Drops)
            </UButton>

            <!-- Linehaul Transit Simulation Button -->
            <UButton
              v-else-if="((activeStatuses[schedule.id] || schedule.manifestStatus) === 'Accumulating') && schedule.scheduledFor === 'Linehaul' && (activeRoutes[schedule.id] || schedule.route)"
              block color="secondary" variant="subtle" icon="i-lucide-truck"
              :loading="simulatingLinehaulId === schedule.id" @click="simulateLinehaul(schedule)">
              {{ getLinehaulButtonLabel(schedule) }}
            </UButton>

            <!-- Backhaul Transit Simulation Button -->
            <UButton
              v-else-if="((activeStatuses[schedule.id] || schedule.manifestStatus) === 'Accumulating') && schedule.scheduledFor === 'Backhaul' && (activeRoutes[schedule.id] || schedule.route)"
              block color="secondary" variant="subtle" icon="i-lucide-truck-loading"
              :loading="simulatingLinehaulId === schedule.id" @click="simulateBackhaul(schedule)">
              Simulate Backhaul Return
            </UButton>

            <!-- Manifest Success Banner -->
            <div
              v-if="schedule.scheduledFor !== 'Linehaul' && schedule.scheduledFor !== 'Backhaul' && schedule.scheduledFor !== 'Delivery' && schedule.offloadedAt"
              class="bg-emerald-950/40 border border-emerald-500/30 p-4 rounded-xl flex items-center gap-3 text-emerald-400 mt-4">
              <UIcon name="i-lucide-check-circle-2" class="w-6 h-6 shrink-0" />
              <div>
                <p class="font-bold">Manifest Completed & Offloaded Successfully!</p>
                <p class="text-xs text-emerald-300/80">Vehicle returned to hub and parcels successfully offloaded.</p>
              </div>
            </div>

            <!-- Offload Button for Completed Manifests -->
            <div
              v-if="schedule.scheduledFor !== 'Backhaul' && schedule.scheduledFor !== 'Linehaul' && schedule.scheduledFor !== 'Delivery' && (schedule.returnedAt || schedule.manifest?.status === 'Completed') && !schedule.offloadedAt"
              class="pt-2">
              <UButton block color="secondary" variant="solid" icon="i-lucide-package-check"
                :loading="offloadingId === schedule.id" @click="handleDirectOffload(schedule)">
                Offload Parcels
              </UButton>
            </div>

            <!-- Linehaul Action/Success Section -->
            <template v-if="schedule.scheduledFor === 'Linehaul'">
              <!-- Offload Containers Button (Shown when arrived, before offloading) -->
              <div v-if="(schedule.arrivedAt || activeStatuses[schedule.id] === 'Arrived') && !schedule.offloadedAt"
                class="pt-2">
                <UButton block color="secondary" variant="solid" icon="i-lucide-package-check"
                  :loading="offloadingId === schedule.id" @click="handleDirectOffload(schedule)">
                  Offload Containers
                </UButton>
              </div>

              <!-- Linehaul Success Banner (Shown only AFTER offloading) -->
              <div v-if="schedule.offloadedAt"
                class="bg-emerald-950/40 border border-emerald-500/30 p-4 rounded-xl flex items-center gap-3 text-emerald-400 mt-4">
                <UIcon name="i-lucide-check-circle-2" class="w-6 h-6 shrink-0" />
                <div>
                  <p class="font-bold">Linehaul Arrived & Containers Offloaded Successfully!</p>
                  <p class="text-xs text-emerald-300/80">Vehicle reached destination hub and containers successfully
                    offloaded. Backhaul return mission is ready.</p>
                </div>
              </div>
            </template>

            <!-- Backhaul Success Banner (Triggers when Backhaul is Returned) -->
            <div
              v-if="schedule.scheduledFor === 'Backhaul' && (schedule.returnedAt || activeStatuses[schedule.id] === 'Returned')"
              class="bg-emerald-950/40 border border-emerald-500/30 p-4 rounded-xl flex items-center gap-3 text-emerald-400 mt-4">
              <UIcon name="i-lucide-check-circle-2" class="w-6 h-6 shrink-0" />
              <div>
                <p class="font-bold">Backhaul Completed Successfully!</p>
                <p class="text-xs text-emerald-300/80">Vehicle completed the return trip and checked back in at the
                  origin facility.</p>
              </div>
            </div>
          </div>

          <!-- STACKED ACTION BUTTONS -->
          <div class="pt-4 border-t border-gray-800 space-y-2">
            <!-- 1st Button: Dispatch (Differentiated by mission type) -->
            <UButton v-if="!schedule.dispatchedAt" block color="primary" icon="i-lucide-check-circle-2"
              @click="handleDispatchAndAllocate(schedule)">
              {{
                schedule.scheduledFor === 'Linehaul' ? 'Dispatch Linehaul Mission' :
                  schedule.scheduledFor === 'Backhaul' ? 'Dispatch Backhaul' :
                    'Dispatch and Allocate'
              }}
            </UButton>

            <!-- 2nd Button: View Route -->
            <UButton block color="neutral" variant="subtle" icon="i-lucide-map" @click="openRouteModal(schedule)">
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