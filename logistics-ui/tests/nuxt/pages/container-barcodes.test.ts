import { describe, test, expect, vi, beforeEach } from 'vitest'
import { mountSuspended, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { nextTick } from 'vue'
import ContainerBarcodesPage from '~/pages/admin/utilities/container-barcodes.vue'
import type { ContainerBarcode } from '~/composables/useContainerBarcodeService'

const {
  mockGetContainerBarcodes,
  mockCreateContainerBarcode,
  mockGetContainerBarcodeById,
  mockUpdateContainerBarcode,
  mockDeleteContainerBarcode,
  mockMarkContainerBarcodeFull,
  mockSealContainerBarcode,
  mockLoadContainerBarcodeInCargo,
  mockDeliverContainerBarcode,
  mockUnbagContainerBarcode,
  mockGetContainerBarcodeLabel,
  mockGetContainers,
  mockGetSortingBatches,
  mockGetFleetTransports,
  mockToastAdd,
} = vi.hoisted(() => ({
  mockGetContainerBarcodes: vi.fn(),
  mockCreateContainerBarcode: vi.fn(),
  mockGetContainerBarcodeById: vi.fn(),
  mockUpdateContainerBarcode: vi.fn(),
  mockDeleteContainerBarcode: vi.fn(),
  mockMarkContainerBarcodeFull: vi.fn(),
  mockSealContainerBarcode: vi.fn(),
  mockLoadContainerBarcodeInCargo: vi.fn(),
  mockDeliverContainerBarcode: vi.fn(),
  mockUnbagContainerBarcode: vi.fn(),
  mockGetContainerBarcodeLabel: vi.fn(),
  mockGetContainers: vi.fn(),
  mockGetSortingBatches: vi.fn(),
  mockGetFleetTransports: vi.fn(),
  mockToastAdd: vi.fn(),
}))

mockNuxtImport('useContainerBarcodeService', () => () => ({
  getContainerBarcodes: mockGetContainerBarcodes,
  createContainerBarcode: mockCreateContainerBarcode,
  getContainerBarcodeById: mockGetContainerBarcodeById,
  updateContainerBarcode: mockUpdateContainerBarcode,
  deleteContainerBarcode: mockDeleteContainerBarcode,
  markContainerBarcodeFull: mockMarkContainerBarcodeFull,
  sealContainerBarcode: mockSealContainerBarcode,
  loadContainerBarcodeInCargo: mockLoadContainerBarcodeInCargo,
  deliverContainerBarcode: mockDeliverContainerBarcode,
  unbagContainerBarcode: mockUnbagContainerBarcode,
  getContainerBarcodeLabel: mockGetContainerBarcodeLabel,
}))

mockNuxtImport('useContainerService', () => () => ({
  getContainers: mockGetContainers,
}))

mockNuxtImport('useSortingBatchService', () => () => ({
  getSortingBatches: mockGetSortingBatches,
}))

mockNuxtImport('useFleetTransportService', () => () => ({
  getFleetTransports: mockGetFleetTransports,
}))

mockNuxtImport('useToast', () => () => ({
  add: mockToastAdd,
}))

const sampleBarcodes: ContainerBarcode[] = [
  {
    id: 1,
    code: 'CB-20261230-001',
    containerId: 10,
    sortingBatchId: 3,
    fleetTransportId: 5,
    status: 'Open',
    totalWeightGrams: 8500,
    totalVolumeCbm: 0.04,
    totalDeclaredValue: 4500,
    totalParcels: 12,
    createdAt: '2026-12-30T08:00:00.000Z',
    updatedAt: '2026-12-30T08:00:00.000Z',
  },
  {
    id: 2,
    code: 'CB-20261230-002',
    containerId: 11,
    status: 'Sealed',
    totalWeightGrams: 14000,
    totalVolumeCbm: 0.07,
    totalDeclaredValue: 9200,
    totalParcels: 20,
    createdAt: '2026-12-30T08:00:00.000Z',
    updatedAt: '2026-12-30T08:00:00.000Z',
  },
]

describe('admin/container-barcodes.vue', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    mockGetContainerBarcodes.mockResolvedValue({
      message: 'Container Barcodes retrieved successfully.',
      data: [],
    })
    mockGetContainers.mockResolvedValue({
      message: 'Containers retrieved.',
      data: [{ id: 10, profileId: 1, currentFacilityId: 1, nextFacilityId: 2 }],
    })
    mockGetSortingBatches.mockResolvedValue({
      message: 'Batches retrieved.',
      data: [{ id: 3, code: 'SRT-001', status: 'Active' }],
    })
    mockGetFleetTransports.mockResolvedValue({
      message: 'Transports retrieved.',
      data: [{ id: 5, scheduledFor: 'Linehaul' }],
    })
  })

  // 1. Initial Load, DOM Rendering & Filters
  describe('Data Loading, DOM Table & Filters', () => {
    test('loads barcodes and dropdown options on mount and renders table rows', async () => {
      mockGetContainerBarcodes.mockResolvedValue({
        message: 'Success',
        data: sampleBarcodes,
      })

      const wrapper = await mountSuspended(ContainerBarcodesPage)
      await nextTick()
      const vm = wrapper.vm as any

      expect(mockGetContainerBarcodes).toHaveBeenCalledTimes(1)
      expect(vm.barcodes).toEqual(sampleBarcodes)
      expect(vm.loading).toBe(false)

      expect(wrapper.text()).toContain('CB-20261230-001')
      expect(wrapper.text()).toContain('CB-20261230-002')
      expect(wrapper.text()).toContain('8,500g')
      expect(wrapper.text()).toContain('Open')
      expect(wrapper.text()).toContain('Sealed')
      expect(wrapper.text()).toContain('Showing page 1 of 1 (Total: 2)')
    })

    test('filters by barcode code and status, then resets with clearAllFilters', async () => {
      mockGetContainerBarcodes.mockResolvedValue({
        message: 'Success',
        data: sampleBarcodes,
      })

      const wrapper = await mountSuspended(ContainerBarcodesPage)
      await nextTick()
      const vm = wrapper.vm as any

      expect(wrapper.text()).not.toContain('Clear Filter')

      vm.pagination.pageIndex = 2
      vm.handleSearchInput('CB-20261230-001')
      await nextTick()

      expect(vm.searchQuery).toBe('CB-20261230-001')
      expect(vm.pagination.pageIndex).toBe(0)
      expect(wrapper.text()).toContain('Clear Filter')
      expect(wrapper.text()).toContain('Showing page 1 of 1 (Total: 1)')

      vm.handleStatusFilterChange('Sealed')
      await nextTick()
      expect(vm.selectedStatus).toBe('Sealed')

      vm.clearAllFilters()
      await nextTick()
      expect(vm.searchQuery).toBe('')
      expect(vm.selectedStatus).toBeUndefined()
      expect(wrapper.text()).not.toContain('Clear Filter')
      expect(wrapper.text()).toContain('Showing page 1 of 1 (Total: 2)')
    })

    test('registers New Container Barcode button in global headerActions state', async () => {
      await mountSuspended(ContainerBarcodesPage)
      const headerActions = useState('headerActions')

      expect(headerActions.value).toBeTruthy()
      expect((headerActions.value as any).props?.label).toBe('New Container Barcode')
    })
  })

  // 2. Client-Side Validation
  describe('Form Validation', () => {
    test('validates required code, max length 50, containerId, and non-negative metrics', async () => {
      const wrapper = await mountSuspended(ContainerBarcodesPage)
      const vm = wrapper.vm as any

      // Empty code
      await vm.openCreateModal()
      await vm.handleSaveBarcode()
      expect(mockCreateContainerBarcode).not.toHaveBeenCalled()
      expect(mockToastAdd).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Validation Error',
          description: 'Barcode code is required.',
          color: 'warning',
        })
      )

      // Code > 50 chars
      mockToastAdd.mockClear()
      vm.formState.code = 'X'.repeat(51)
      await vm.handleSaveBarcode()
      expect(mockToastAdd).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Validation Error',
          description: 'Barcode code must be 50 characters or fewer.',
          color: 'warning',
        })
      )

      // Missing containerId
      mockToastAdd.mockClear()
      vm.formState.code = 'CB-VALID-001'
      vm.formState.containerId = undefined
      await vm.handleSaveBarcode()
      expect(mockToastAdd).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Validation Error',
          description: 'Please select a valid container.',
          color: 'warning',
        })
      )

      // Negative numeric value
      mockToastAdd.mockClear()
      vm.formState.containerId = 10
      vm.formState.totalWeightGrams = -100
      await vm.handleSaveBarcode()
      expect(mockToastAdd).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Validation Error',
          description: 'Weight, volume, declared value, and parcel count cannot be negative.',
          color: 'warning',
        })
      )
    })
  })

  // 3. Create, View, Update & Delete CRUD Flows
  describe('CRUD Modal Flows', () => {
    test('creates a new container barcode and omits unset optional foreign keys', async () => {
      mockCreateContainerBarcode.mockResolvedValue({
        message: 'Container Barcode created successfully.',
        data: sampleBarcodes[0],
      })

      const wrapper = await mountSuspended(ContainerBarcodesPage)
      const vm = wrapper.vm as any

      await vm.openCreateModal()
      vm.formState.code = '  CB-20261230-001  '
      vm.formState.containerId = 10
      vm.formState.status = 'Open'
      vm.formState.totalParcels = 12
      vm.formState.totalWeightGrams = 8500
      vm.formState.totalVolumeCbm = 0.04
      vm.formState.totalDeclaredValue = 4500

      await vm.handleSaveBarcode()

      expect(mockCreateContainerBarcode).toHaveBeenCalledWith({
        code: 'CB-20261230-001',
        containerId: 10,
        status: 'Open',
        totalParcels: 12,
        totalWeightGrams: 8500,
        totalVolumeCbm: 0.04,
        totalDeclaredValue: 4500,
      })
      expect(vm.isFormModalOpen).toBe(false)
      expect(mockToastAdd).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Created', color: 'success' })
      )
      expect(mockGetContainerBarcodes).toHaveBeenCalledTimes(2)
    })

        test('updates an existing container barcode in edit mode', async () => {
      mockUpdateContainerBarcode.mockResolvedValue({
        message: 'Container Barcode updated successfully.',
        data: { ...sampleBarcodes[0], totalParcels: 15 },
      })

      const wrapper = await mountSuspended(ContainerBarcodesPage)
      const vm = wrapper.vm as any

      await vm.openEditModal(sampleBarcodes[0])
      expect(vm.isFormModalOpen).toBe(true)
      expect(vm.isEditing).toBe(true)
      expect(vm.editingId).toBe(1)

      vm.formState.totalParcels = 15
      await vm.handleSaveBarcode()

      expect(mockUpdateContainerBarcode).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          totalParcels: 15,
          sortingBatchId: 3,
          fleetTransportId: 5,
        })
      )
      expect(vm.isFormModalOpen).toBe(false)
      expect(mockToastAdd).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Updated', color: 'success' })
      )
    })

    test('handleConfirmDelete deletes barcode on success and resets state on error', async () => {
      mockDeleteContainerBarcode.mockResolvedValueOnce({
        message: 'Deleted',
        data: sampleBarcodes[0],
      })

      const wrapper = await mountSuspended(ContainerBarcodesPage)
      const vm = wrapper.vm as any

      vm.openDeleteModal(sampleBarcodes[0])
      expect(vm.isDeleteModalOpen).toBe(true)

      await vm.handleConfirmDelete()

      expect(mockDeleteContainerBarcode).toHaveBeenCalledWith(1)
      expect(vm.isDeleteModalOpen).toBe(false)
      expect(vm.deletingBarcode).toBeNull()
      expect(mockToastAdd).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Deleted', color: 'success' })
      )

      // Error path
      mockToastAdd.mockClear()
      mockDeleteContainerBarcode.mockRejectedValueOnce(new Error('Delete failed'))
      vm.openDeleteModal(sampleBarcodes[1])

      await vm.handleConfirmDelete()

      expect(vm.isDeleteModalOpen).toBe(false)
      expect(vm.deletingBarcode).toBeNull()
      expect(vm.saving).toBe(false)
      expect(mockToastAdd).not.toHaveBeenCalled()
    })
  })

  // 4. Lifecycle Transitions, Label Printing & Clipboard
  describe('Lifecycle Transitions, Label Printing & Clipboard', () => {
    test('executes all 5 status transitions and updates viewingBarcode state', async () => {
      const wrapper = await mountSuspended(ContainerBarcodesPage)
      const vm = wrapper.vm as any

      vm.viewingBarcode = { ...sampleBarcodes[0] }

      mockMarkContainerBarcodeFull.mockResolvedValue({
        message: 'Marked Full',
        data: { ...sampleBarcodes[0], status: 'Full' },
      })
      await vm.handleStatusTransition('full')
      expect(mockMarkContainerBarcodeFull).toHaveBeenCalledWith(1)
      expect(vm.viewingBarcode.status).toBe('Full')

      mockSealContainerBarcode.mockResolvedValue({
        message: 'Sealed',
        data: { ...sampleBarcodes[0], status: 'Sealed' },
      })
      await vm.handleStatusTransition('seal')
      expect(mockSealContainerBarcode).toHaveBeenCalledWith(1)
      expect(vm.viewingBarcode.status).toBe('Sealed')

      mockLoadContainerBarcodeInCargo.mockResolvedValue({
        message: 'In Cargo',
        data: { ...sampleBarcodes[0], status: 'InCargo' },
      })
      await vm.handleStatusTransition('in-cargo')
      expect(mockLoadContainerBarcodeInCargo).toHaveBeenCalledWith(1)
      expect(vm.viewingBarcode.status).toBe('InCargo')

      mockDeliverContainerBarcode.mockResolvedValue({
        message: 'Delivered',
        data: { ...sampleBarcodes[0], status: 'Delivered' },
      })
      await vm.handleStatusTransition('deliver')
      expect(mockDeliverContainerBarcode).toHaveBeenCalledWith(1)
      expect(vm.viewingBarcode.status).toBe('Delivered')

      mockUnbagContainerBarcode.mockResolvedValue({
        message: 'Unbagged',
        data: { ...sampleBarcodes[0], status: 'Unbagged' },
      })
      await vm.handleStatusTransition('unbag')
      expect(mockUnbagContainerBarcode).toHaveBeenCalledWith(1)
      expect(vm.viewingBarcode.status).toBe('Unbagged')
      expect(vm.transitioning).toBe(false)
    })

    test('handlePrintLabel fetches HTML label and triggers browser print window', async () => {
      const mockHtml = '<html><body><h1>CB-20261230-001</h1></body></html>'
      mockGetContainerBarcodeLabel.mockResolvedValue(mockHtml)

      const mockPrintWin = {
        document: {
          open: vi.fn(),
          write: vi.fn(),
          close: vi.fn(),
        },
        focus: vi.fn(),
        print: vi.fn(),
      }
      const openSpy = vi.spyOn(window, 'open').mockReturnValue(mockPrintWin as any)

      const wrapper = await mountSuspended(ContainerBarcodesPage)
      const vm = wrapper.vm as any

      await vm.handlePrintLabel(1)

      expect(mockGetContainerBarcodeLabel).toHaveBeenCalledWith(1)
      expect(openSpy).toHaveBeenCalledWith('', '_blank', 'width=600,height=800')
      expect(mockPrintWin.document.write).toHaveBeenCalledWith(mockHtml)
      expect(mockPrintWin.print).toHaveBeenCalledTimes(1)
      expect(vm.printingId).toBeNull()

      openSpy.mockRestore()
    })

    test('copyToClipboard copies barcode string and triggers success toast', async () => {
      const writeTextMock = vi.fn().mockResolvedValue(undefined)
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: writeTextMock },
        writable: true,
        configurable: true,
      })

      const wrapper = await mountSuspended(ContainerBarcodesPage)
      const vm = wrapper.vm as any

      vm.copyToClipboard('CB-20261230-001')

      expect(writeTextMock).toHaveBeenCalledWith('CB-20261230-001')
      expect(mockToastAdd).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Copied',
          description: 'Barcode copied to clipboard.',
          color: 'success',
        })
      )
    })
  })
})
