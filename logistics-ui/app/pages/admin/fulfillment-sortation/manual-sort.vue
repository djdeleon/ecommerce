<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'

const { getParcelByTracking } = useParcelService()
const { getContainers } = useContainerService() // Assuming container service exists
const toast = useToast()

definePageMeta({ title: 'Manual Sortation & Bagging Console' })

const trackingNumberInput = ref('')
const selectedParcel = ref<any>(null)
const availableContainers = ref<any[]>([])
const selectedContainerId = ref<number | null>(null)
const generatedBarcode = ref<any>(null)
const loading = ref(false)
const bagging = ref(false)
const sealing = ref(false)

const baggedParcelsLog = ref<any[]>([])

const handleParcelLookup = async () => {
  if (!trackingNumberInput.value) return
  loading.value = true
  try {
    const res: any = await getParcelByTracking(trackingNumberInput.value)
    selectedParcel.value = res.data || res
    toast.add({ title: 'Parcel Found', description: `Tracking: ${selectedParcel.value.trackingNumber}`, color: 'success' })
  } catch (err: any) {
    toast.add({ title: 'Not Found', description: err?.data?.message || 'Parcel not found.', color: 'error' })
    selectedParcel.value = null
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="space-y-6 max-w-5xl mx-auto">
    <!-- Header Banner -->
    <div class="bg-gray-800 p-6 rounded-xl border border-gray-700 flex justify-between items-center">
      <div>
        <h1 class="text-2xl font-bold text-white">Manual Sortation & Bagging Console</h1>
        <p class="text-sm text-gray-400">Scan offloaded parcels, assign to container barcodes, and seal for linehaul.
        </p>
      </div>
      <UBadge color="primary" variant="subtle" size="lg">Station #1 Active</UBadge>
    </div>

    <!-- MAIN CONSOLE GRID -->
    <div class="grid grid-cols-1 md:grid-cols-2 gap-6">

      <!-- STEP 1 & 2: SCAN & CONTAINER SELECTION -->
      <UCard class="bg-gray-800/40 border border-gray-700 space-y-4">
        <h3 class="text-sm font-semibold text-white uppercase tracking-wider">Step 1: Scan & Identify Parcel</h3>

        <div class="flex gap-2">
          <UInput v-model="trackingNumberInput" placeholder="Scan or enter tracking number..." icon="i-lucide-barcode"
            class="flex-1" @keyup.enter="handleParcelLookup" />
          <UButton label="Lookup" color="primary" :loading="loading" @click="handleParcelLookup" />
        </div>

        <div v-if="selectedParcel" class="p-3 bg-gray-900 rounded-lg border border-gray-800 space-y-1 text-xs">
          <p><span class="text-gray-400">Tracking:</span> <span
              class="text-primary font-mono font-bold">{{ selectedParcel.trackingNumber }}</span></p>
          <p><span class="text-gray-400">Status:</span> <span
              class="uppercase text-white font-semibold">{{ selectedParcel.status }}</span></p>
          <p><span class="text-gray-400">Weight:</span> {{ selectedParcel.weightGrams }}g | <span
              class="text-gray-400">Value:</span> ${{ selectedParcel.declaredValue }}</p>
        </div>

        <div class="pt-4 border-t border-gray-700 space-y-3">
          <h3 class="text-sm font-semibold text-white uppercase tracking-wider">Step 2: Assign Container Barcode</h3>
          <USelect v-model="selectedContainerId" :items="[{ label: 'Marikina Container -> Manila (ID #1)', value: 1 }]"
            placeholder="Select Destination Container..." class="w-full" />
          <UButton label="Generate & Attach Barcode" color="neutral" variant="subtle" block icon="i-lucide-qr-code" />
        </div>
      </UCard>

      <!-- STEP 3 & 4: BAG & SEAL ACTIONS -->
      <UCard class="bg-gray-800/40 border border-gray-700 space-y-4 flex flex-col justify-between">
        <div class="space-y-4">
          <h3 class="text-sm font-semibold text-white uppercase tracking-wider">Step 3 & 4: Bagging & Sealing Pipeline
          </h3>

          <div class="p-4 bg-gray-900 rounded-lg border border-gray-800 text-center space-y-2">
            <p class="text-xs text-gray-400">Active Container Barcode:</p>
            <code class="text-lg font-mono text-primary font-bold">BC-MAR-MNL-001</code>
            <p class="text-xs text-emerald-400">Status: Open (1 Parcel Bagged)</p>
          </div>

          <div class="grid grid-cols-2 gap-3 pt-2">
            <UButton label="Bag Parcel" color="success" icon="i-lucide-package-plus" block :loading="bagging" />
            <UButton label="Seal Container" color="warning" icon="i-lucide-lock" block :loading="sealing" />
          </div>
        </div>

        <div class="text-xs text-gray-400 text-center pt-4 border-t border-gray-700">
          Ready for Linehaul Dispatch phase once sealed.
        </div>
      </UCard>

    </div>

    <!-- LIVE SESSION BAGGED PARCELS TABLE -->
    <UCard>
      <template #header>
        <h3 class="text-base font-semibold">Current Session Bagged Parcels Log</h3>
      </template>
      <UTable :data="baggedParcelsLog" :columns="[
        { accessorKey: 'trackingNumber', header: 'Tracking No.' },
        { accessorKey: 'barcode', header: 'Container Barcode' },
        { accessorKey: 'status', header: 'Status' }
      ]" />
    </UCard>
  </div>
</template>