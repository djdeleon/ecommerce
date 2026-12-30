<template>
  <UModal v-model="isOpen">
    <UCard>
      <template #header>
        <div class="flex justify-between items-center">
          <h3 class="text-lg font-bold">Allocate Parcels to Vehicle</h3>
          <UBadge v-if="allocationResult" :color="allocationResult.status === 'FULL' ? 'red' : 'amber'">
            {{ allocationResult.status }}
          </UBadge>
        </div>
      </template>

      <!-- SECTION 1: FORM INPUTS -->
      <div class="space-y-4">
        <UFormGroup label="Select Sector">
          <USelect v-model="selectedSectorId" :options="sectorOptions" />
        </UFormGroup>

        <UFormGroup label="Select Vehicle (Motorcycle)">
          <USelect v-model="selectedVehicleId" :options="vehicleOptions" />
        </UFormGroup>

        <UButton :loading="isLoading" block @click="handleAllocate">
          Run Allocation
        </UButton>
      </div>

      <!-- SECTION 2: ALLOCATION RESULTS & METRICS (Appears after allocation) -->
      <div v-if="allocationResult" class="mt-6 pt-4 border-t space-y-4">
        
        <!-- Sector Summary Info -->
        <div class="text-sm bg-gray-50 dark:bg-gray-800 p-3 rounded-md">
          <p><span class="font-semibold">Sector:</span> {{ allocationResult.sector.code }}</p>
          <p><span class="font-semibold">Total Parcels:</span> {{ allocationResult.totalParcels }}</p>
          <p><span class="font-semibold">Total Declared Value:</span> ₱{{ allocationResult.totalDeclaredValue }}</p>
        </div>

        <!-- Capacity Progress Bar -->
        <div class="space-y-1">
          <div class="flex justify-between text-sm">
            <span>Vehicle Capacity Utilization</span>
            <span class="font-medium">{{ allocationResult.displayBar }}</span>
          </div>
          <UProgress 
            v-model="allocationResult.metrics.utilizationPercentage" 
            :max="100" 
            size="lg"
            :color="allocationResult.status === 'FULL' ? 'red' : 'primary'" 
          />
        </div>

        <!-- SECTION 3: ALLOCATED PARCELS TABLE -->
        <div>
          <h4 class="text-sm font-semibold mb-2">Allocated Parcels</h4>
          <UTable 
            :rows="allocationResult.parcels" 
            :columns="[
              { key: 'trackingNumber', label: 'Tracking No.' },
              { key: 'weightGrams', label: 'Weight (g)' },
              { key: 'status', label: 'Status' }
            ]" 
          />
        </div>

        <!-- SUB-COMPONENT TRIGGER: PROCEED TO DISPATCH MODAL -->
        <div class="pt-4 flex justify-end">
          <UButton color="green" icon="i-heroicons-arrow-right" @click="openDispatchModal">
            Setup Delivery &rarr;
          </UButton>
        </div>
      </div>
    </UCard>
  </UModal>
</template>