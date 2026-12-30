import { describe, test, expect, vi, beforeEach } from 'vitest'
import { mountSuspended, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { nextTick } from 'vue'
import { CalendarDate } from '@internationalized/date'
import ManifestsPage from '~/pages/admin/manifests.vue'

const {
  mockGetManifests,
  mockGetManifestCreateOptions,
  mockAllocateManifest,
  mockCreateManifest,
  mockGetManifestByCode,
  mockUpdateManifest,
  mockDeleteManifest,
  mockToastAdd,
} = vi.hoisted(() => ({
  mockGetManifests: vi.fn(),
  mockGetManifestCreateOptions: vi.fn(),
  mockAllocateManifest: vi.fn(),
  mockCreateManifest: vi.fn(),
  mockGetManifestByCode: vi.fn(),
  mockUpdateManifest: vi.fn(),
  mockDeleteManifest: vi.fn(),
  mockToastAdd: vi.fn(),
}))

mockNuxtImport('useManifestService', () => () => ({
  getManifests: mockGetManifests,
  getManifestCreateOptions: mockGetManifestCreateOptions,
  allocateManifest: mockAllocateManifest,
  createManifest: mockCreateManifest,
  getManifestByCode: mockGetManifestByCode,
  updateManifest: mockUpdateManifest,
  deleteManifest: mockDeleteManifest,
}))

mockNuxtImport('useToast', () => () => ({
  add: mockToastAdd,
}))

describe('admin/manifests.vue', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGetManifests.mockResolvedValue({ data: { manifests: [] } })
    mockGetManifestCreateOptions.mockResolvedValue({ data: {} })
  })

  // Initial Load & Table Filtering
  describe('Data Loading & Filters', () => {
    test('loads manifests on mount and populates manifests ref', async () => {
      const sampleManifests = [
        { id: 1, code: 'MNF-001', status: 'Scheduled', totalParcels: 5 },
        { id: 2, code: 'MNF-002', status: 'Completed', totalParcels: 8 },
      ]
      mockGetManifests.mockResolvedValue({ data: { manifests: sampleManifests } })

      const wrapper = await mountSuspended(ManifestsPage)
      const vm = wrapper.vm as any

      expect(mockGetManifests).toHaveBeenCalledTimes(1)
      expect(vm.manifests).toEqual(sampleManifests)
      expect(vm.loading).toBe(false)
    })

    test('updates search and status filters and resets them with clearAllFilters', async () => {
      const wrapper = await mountSuspended(ManifestsPage)
      const vm = wrapper.vm as any

      vm.pagination.pageIndex = 2
      vm.handleSearchInput('MNF-001')
      expect(vm.searchQuery).toBe('MNF-001')
      expect(vm.pagination.pageIndex).toBe(0)

      vm.pagination.pageIndex = 3
      vm.handleStatusFilterChange('Scheduled')
      expect(vm.selectedStatus).toBe('Scheduled')
      expect(vm.pagination.pageIndex).toBe(0)

      vm.clearAllFilters()
      expect(vm.searchQuery).toBe('')
      expect(vm.selectedStatus).toBeUndefined()
      expect(vm.pagination.pageIndex).toBe(0)
    })
  })

  // Step 1: Allocate Modal & Parcel Calculation
  describe('Parcel Allocation Flow (Step 1)', () => {
    test('openAllocateModal resets form and fetches sectors, vehicles, and couriers', async () => {
      mockGetManifestCreateOptions.mockResolvedValue({
        data: {
          sectors: [{ id: 1, code: 'SEC-A' }],
          availableMotorcycles: [{ id: 2, plate: 'ABC-123' }],
          availableCouriers: [{ id: 3, name: 'Juan Dela Cruz' }],
        },
      })

      const wrapper = await mountSuspended(ManifestsPage)
      const vm = wrapper.vm as any

      vm.allocationForm.sectorId = 99
      vm.allocationResult = { status: 'OLD' }

      await vm.openAllocateModal()

      expect(vm.isAllocateModalOpen).toBe(true)
      expect(vm.allocationForm.sectorId).toBeUndefined()
      expect(vm.allocationResult).toBeNull()
      expect(vm.availableSectors).toHaveLength(1)
      expect(vm.availableVehicles).toHaveLength(1)
      expect(vm.availableCouriers).toHaveLength(1)
      expect(vm.loadingOptions).toBe(false)
    })

    test('clears allocationResult automatically when sectorId or vehicleId changes', async () => {
      const wrapper = await mountSuspended(ManifestsPage)
      const vm = wrapper.vm as any

      vm.allocationForm.sectorId = 1
      vm.allocationForm.vehicleId = 2
      await nextTick()

      vm.allocationResult = { status: 'FULL', parcels: [{ id: 101 }] }
      vm.allocationForm.vehicleId = 5
      await nextTick()

      expect(vm.allocationResult).toBeNull()
    })

    test('shows validation warning if sectorId or vehicleId is missing', async () => {
      const wrapper = await mountSuspended(ManifestsPage)
      const vm = wrapper.vm as any

      vm.allocationForm.sectorId = 1
      vm.allocationForm.vehicleId = undefined

      await vm.handleAllocateParcels()

      expect(mockAllocateManifest).not.toHaveBeenCalled()
      expect(mockToastAdd).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Validation Error',
          color: 'warning',
        })
      )
    })

    test('shows success toast and populates allocationResult when allocation succeeds', async () => {
      const mockAllocation = { status: 'FULL', parcels: [{ id: 101 }] }
      mockAllocateManifest.mockResolvedValue({ data: mockAllocation })

      const wrapper = await mountSuspended(ManifestsPage)
      const vm = wrapper.vm as any

      vm.allocationForm.sectorId = 1
      vm.allocationForm.vehicleId = 2

      await vm.handleAllocateParcels()

      expect(mockAllocateManifest).toHaveBeenCalledWith({ sectorId: 1, vehicleId: 2 })
      expect(vm.allocationResult).toEqual(mockAllocation)
      expect(mockToastAdd).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Allocation Successful',
          color: 'success',
        })
      )
      expect(vm.saving).toBe(false)
    })

    test('does not fire duplicate component toast and resets saving on API error', async () => {
      mockAllocateManifest.mockRejectedValue(new Error('Network Error'))

      const wrapper = await mountSuspended(ManifestsPage)
      const vm = wrapper.vm as any

      vm.allocationForm.sectorId = 1
      vm.allocationForm.vehicleId = 2

      await vm.handleAllocateParcels()

      expect(mockToastAdd).not.toHaveBeenCalled()
      expect(vm.saving).toBe(false)
    })
  })

  // Step 2: Confirm & Store Manifest Flow
  describe('Manifest Creation Flow (Step 2)', () => {
    test('proceedToConfirmModal transfers allocation data and switches modals', async () => {
      const wrapper = await mountSuspended(ManifestsPage)
      const vm = wrapper.vm as any

      vm.isAllocateModalOpen = true
      vm.allocationForm.sectorId = 1
      vm.allocationForm.vehicleId = 2
      vm.allocationForm.courierId = 3
      vm.allocationResult = { parcels: [{ id: 10 }, { id: 20 }] }

      vm.proceedToConfirmModal()

      expect(vm.isAllocateModalOpen).toBe(false)
      expect(vm.isConfirmCreateModalOpen).toBe(true)
      expect(vm.finalManifestForm.sectorId).toBe(1)
      expect(vm.finalManifestForm.vehicleId).toBe(2)
      expect(vm.finalManifestForm.courierId).toBe(3)
      expect(vm.finalManifestForm.parcelIds).toEqual([10, 20])
    })

    test('updates finalManifestForm.scheduledTime when calendarValue or selectedTime changes', async () => {
      const wrapper = await mountSuspended(ManifestsPage)
      const vm = wrapper.vm as any

      vm.calendarValue = new CalendarDate(2026, 12, 30)
      vm.selectedTime = '14:30'
      await nextTick()

      const expectedDate = new Date(2026, 11, 30, 14, 30).toISOString()
      expect(vm.finalManifestForm.scheduledTime).toBe(expectedDate)
    })

    test('handleStoreManifest shows warning if courierId is not assigned', async () => {
      const wrapper = await mountSuspended(ManifestsPage)
      const vm = wrapper.vm as any

      vm.finalManifestForm.courierId = null

      await vm.handleStoreManifest()

      expect(mockCreateManifest).not.toHaveBeenCalled()
      expect(mockToastAdd).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Validation Error',
          description: 'Please assign a courier before generating the manifest.',
          color: 'warning',
        })
      )
    })

    test('handleStoreManifest creates manifest, closes modal, shows toast, and reloads list', async () => {
      mockCreateManifest.mockResolvedValue({ message: 'Manifest routed' })

      const wrapper = await mountSuspended(ManifestsPage)
      const vm = wrapper.vm as any

      vm.isConfirmCreateModalOpen = true
      vm.finalManifestForm.sectorId = 1
      vm.finalManifestForm.vehicleId = 2
      vm.finalManifestForm.courierId = 3
      vm.finalManifestForm.parcelIds = [10, 20]

      await vm.handleStoreManifest()

      expect(mockCreateManifest).toHaveBeenCalledWith(vm.finalManifestForm)
      expect(vm.isConfirmCreateModalOpen).toBe(false)
      expect(mockToastAdd).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Manifest Created',
          description: 'Manifest routed',
          color: 'success',
        })
      )
      // Initial mount + reload after create
      expect(mockGetManifests).toHaveBeenCalledTimes(2)
      expect(vm.saving).toBe(false)
    })
  })

  // View, Update & Delete Flows
  describe('View, Update & Delete Manifests', () => {
    test('openViewModal fetches manifest details and closes modal on API error', async () => {
      mockGetManifestByCode.mockResolvedValueOnce({ data: { code: 'MNF-001', status: 'Scheduled' } })

      const wrapper = await mountSuspended(ManifestsPage)
      const vm = wrapper.vm as any

      await vm.openViewModal('MNF-001')
      expect(vm.isViewModalOpen).toBe(true)
      expect(vm.viewingManifest).toEqual({ code: 'MNF-001', status: 'Scheduled' })
      expect(vm.loadingDetails).toBe(false)

      // Test failure path closes modal without firing extra component toast
      mockGetManifestByCode.mockRejectedValueOnce(new Error('Not found'))
      await vm.openViewModal('INVALID')
      expect(vm.isViewModalOpen).toBe(false)
      expect(mockToastAdd).not.toHaveBeenCalled()
    })

    test('handleSaveManifest updates manifest, closes modal, and reloads list', async () => {
      mockUpdateManifest.mockResolvedValue({ message: 'Updated successfully' })

      const wrapper = await mountSuspended(ManifestsPage)
      const vm = wrapper.vm as any

      vm.openEditModal({
        code: 'MNF-001',
        status: 'Accumulating',
        totalWeightGrams: 1500,
        totalVolumeCbm: 0.5,
        totalDeclaredValue: 200,
        totalParcels: 4,
      })

      expect(vm.isModalOpen).toBe(true)

      await vm.handleSaveManifest()

      expect(mockUpdateManifest).toHaveBeenCalledWith('MNF-001', {
        status: 'Accumulating',
        totalWeightGrams: 1500,
        totalVolumeCbm: 0.5,
        totalDeclaredValue: 200,
        totalParcels: 4,
      })
      expect(vm.isModalOpen).toBe(false)
      expect(mockToastAdd).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Updated', color: 'success' })
      )
      expect(mockGetManifests).toHaveBeenCalledTimes(2)
    })

    test('handleConfirmDelete deletes manifest on success and cleans up state on error', async () => {
      mockDeleteManifest.mockResolvedValueOnce({ message: 'Manifest removed' })

      const wrapper = await mountSuspended(ManifestsPage)
      const vm = wrapper.vm as any

      vm.openDeleteModal({ code: 'MNF-001' })
      expect(vm.isDeleteModalOpen).toBe(true)

      await vm.handleConfirmDelete()

      expect(mockDeleteManifest).toHaveBeenCalledWith('MNF-001')
      expect(vm.isDeleteModalOpen).toBe(false)
      expect(vm.deletingManifest).toBeNull()
      expect(mockToastAdd).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Deleted', color: 'success' })
      )

      // Test failure path closes modal and resets deletingManifest without duplicate toast
      mockToastAdd.mockClear()
      mockDeleteManifest.mockRejectedValueOnce(new Error('Delete failed'))
      vm.openDeleteModal({ code: 'MNF-002' })

      await vm.handleConfirmDelete()

      expect(vm.isDeleteModalOpen).toBe(false)
      expect(vm.deletingManifest).toBeNull()
      expect(vm.saving).toBe(false)
      expect(mockToastAdd).not.toHaveBeenCalled()
    })
  })


  // Template Rendering, Pagination & Clipboard
  describe('Template Rendering, Pagination & Clipboard', () => {
    test('renders manifest rows, pagination footer, and Clear Filter button in DOM', async () => {
      mockGetManifests.mockResolvedValue({
        data: {
          manifests: [
            { id: 1, code: 'MNF-2026-001', totalParcels: 4, totalWeightGrams: 1200, totalVolumeCbm: 0.2, status: 'Completed' },
            { id: 2, code: 'MNF-2026-002', totalParcels: 2, totalWeightGrams: 600, totalVolumeCbm: 0.1, status: 'Scheduled' },
          ],
        },
      })

      const wrapper = await mountSuspended(ManifestsPage)
      await nextTick()

      // Table rows and status badges render in DOM
      expect(wrapper.text()).toContain('MNF-2026-001')
      expect(wrapper.text()).toContain('MNF-2026-002')
      expect(wrapper.text()).toContain('Completed')
      expect(wrapper.text()).toContain('Scheduled')

      // Pagination summary renders when manifests.length > 0
      expect(wrapper.text()).toContain('Showing page 1 of 1 (Total: 2)')

      // Clear Filter button is hidden initially, appears when searchQuery is set
      expect(wrapper.text()).not.toContain('Clear Filter')
      const vm = wrapper.vm as any
      vm.handleSearchInput('MNF-2026-001')
      await nextTick()

      expect(wrapper.text()).toContain('Clear Filter')
      expect(wrapper.text()).toContain('Showing page 1 of 1 (Total: 1)')
    })

    test('copyToClipboard copies manifest code and triggers success toast', async () => {
      const writeTextMock = vi.fn().mockResolvedValue(undefined)
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: writeTextMock },
        writable: true,
        configurable: true,
      })

      const wrapper = await mountSuspended(ManifestsPage)
      const vm = wrapper.vm as any

      vm.copyToClipboard('MNF-2026-001')

      expect(writeTextMock).toHaveBeenCalledWith('MNF-2026-001')
      expect(mockToastAdd).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Copied',
          description: 'Value copied to clipboard.',
          color: 'success',
        })
      )
    })

    test('registers Allocate Parcels button in global headerActions state', async () => {
      await mountSuspended(ManifestsPage)
      const headerActions = useState('headerActions')

      expect(headerActions.value).toBeTruthy()
      expect((headerActions.value as any).props?.label).toBe('Allocate Parcels')
    })
  })
})