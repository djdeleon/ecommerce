import { describe, test, expect, vi, beforeEach } from 'vitest'
import { mountSuspended, mockNuxtImport, registerEndpoint } from '@nuxt/test-utils/runtime'
import { nextTick } from 'vue'
import ContainersPage from '~/pages/admin/utilities/containers.vue'
import type { Container } from '~/composables/useContainerService'
import type { ContainerProfile } from '~/composables/useContainerProfileService'

const {
  mockGetContainers,
  mockCreateContainer,
  mockGetContainerById,
  mockUpdateContainer,
  mockDeleteContainer,
  mockGetContainerProfiles,
  mockToastAdd,
} = vi.hoisted(() => ({
  mockGetContainers: vi.fn(),
  mockCreateContainer: vi.fn(),
  mockGetContainerById: vi.fn(),
  mockUpdateContainer: vi.fn(),
  mockDeleteContainer: vi.fn(),
  mockGetContainerProfiles: vi.fn(),
  mockToastAdd: vi.fn(),
}))

mockNuxtImport('useContainerService', () => () => ({
  getContainers: mockGetContainers,
  createContainer: mockCreateContainer,
  getContainerById: mockGetContainerById,
  updateContainer: mockUpdateContainer,
  deleteContainer: mockDeleteContainer,
}))

mockNuxtImport('useContainerProfileService', () => () => ({
  getContainerProfiles: mockGetContainerProfiles,
}))

mockNuxtImport('useToast', () => () => ({
  add: mockToastAdd,
}))

const sampleProfiles: ContainerProfile[] = [
  {
    id: 10,
    brand: 'EcoBox',
    type: 'Tote',
    variant: 'Standard',
    maxWeightGrams: 15000,
    maxVolumeCbm: 0.08,
    lengthCm: 50,
    widthCm: 40,
    heightCm: 40,
    createdAt: '2026-12-30T08:00:00.000Z',
    updatedAt: '2026-12-30T08:00:00.000Z',
  },
]

const sampleFacilities = [
  { id: 1, name: 'SJDM Main Hub', code: 'FAC-SJDM' },
  { id: 2, name: 'Manila Sortation Center', code: 'FAC-MNL' },
]

const sampleContainers: Container[] = [
  {
    id: 101,
    profileId: 10,
    profile: sampleProfiles[0],
    currentFacilityId: 1,
    currentFacility: sampleFacilities[0],
    nextFacilityId: 2,
    nextFacility: sampleFacilities[1],
    createdAt: '2026-12-30T08:00:00.000Z',
    updatedAt: '2026-12-30T08:00:00.000Z',
  },
  {
    id: 102,
    profileId: 10,
    currentFacilityId: 2,
    nextFacilityId: 1,
    createdAt: '2026-12-30T08:00:00.000Z',
    updatedAt: '2026-12-30T08:00:00.000Z',
  },
]

describe('admin/containers.vue', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    registerEndpoint('http://localhost:8001/api/v1/facilities', () => ({
      message: 'Facilities retrieved.',
      data: sampleFacilities,
    }))

    mockGetContainers.mockResolvedValue({
      message: 'Containers retrieved successfully.',
      data: [],
    })
    mockGetContainerProfiles.mockResolvedValue({
      message: 'Profiles retrieved successfully.',
      data: sampleProfiles,
    })
  })

  // 1. Initial Load, DOM Rendering & Filters
  describe('Data Loading, DOM Table & Filters', () => {
    test('loads containers, profiles, and facilities on mount and renders table rows', async () => {
      mockGetContainers.mockResolvedValue({
        message: 'Success',
        data: sampleContainers,
      })
      mockGetContainerProfiles.mockResolvedValue({
        message: 'Success',
        data: sampleProfiles,
      })

      const wrapper = await mountSuspended(ContainersPage)
      const vm = wrapper.vm as any
      await vm.loadDropdownOptions()
      await nextTick()

      expect(mockGetContainers).toHaveBeenCalledTimes(1)
      expect(mockGetContainerProfiles).toHaveBeenCalled()
      expect(vm.containers).toEqual(sampleContainers)
      expect(vm.availableProfiles).toEqual(sampleProfiles)
      expect(vm.availableFacilities).toEqual(sampleFacilities)
      expect(vm.loading).toBe(false)

      // Verify nested relation cells & fallback cells in DOM
      expect(wrapper.text()).toContain('#101')
      expect(wrapper.text()).toContain('EcoBox - Tote')
      expect(wrapper.text()).toContain('SJDM Main Hub (FAC-SJDM)')
      expect(wrapper.text()).toContain('Manila Sortation Center (FAC-MNL)')
      expect(wrapper.text()).toContain('Profile #10')
      expect(wrapper.text()).toContain('Showing page 1 of 1 (Total: 2)')
    })

    test('filters by custom search query (ID/facility) and profileId, then resets', async () => {
      mockGetContainers.mockResolvedValue({
        message: 'Success',
        data: sampleContainers,
      })

      const wrapper = await mountSuspended(ContainersPage)
      await nextTick()
      const vm = wrapper.vm as any

      expect(wrapper.text()).not.toContain('Clear Filter')

      vm.pagination.pageIndex = 2
      vm.handleSearchInput('SJDM')
      await nextTick()

      expect(vm.searchQuery).toBe('SJDM')
      expect(vm.pagination.pageIndex).toBe(0)
      expect(wrapper.text()).toContain('Clear Filter')
      expect(wrapper.text()).toContain('Showing page 1 of 1 (Total: 1)')

      vm.handleProfileFilterChange(10)
      await nextTick()
      expect(vm.selectedProfileId).toBe(10)

      vm.clearAllFilters()
      await nextTick()
      expect(vm.searchQuery).toBe('')
      expect(vm.selectedProfileId).toBeUndefined()
      expect(wrapper.text()).not.toContain('Clear Filter')
      expect(wrapper.text()).toContain('Showing page 1 of 1 (Total: 2)')
    })

    test('registers New Container button in global headerActions state', async () => {
      await mountSuspended(ContainersPage)
      const headerActions = useState('headerActions')

      expect(headerActions.value).toBeTruthy()
      expect((headerActions.value as any).props?.label).toBe('New Container')
    })
  })

  // 2. Client-Side Validation
  describe('Form Validation', () => {
    test('shows warning when profileId, currentFacilityId, or nextFacilityId is missing', async () => {
      const wrapper = await mountSuspended(ContainersPage)
      const vm = wrapper.vm as any

      await vm.openCreateModal()
      await vm.handleSaveContainer()

      expect(mockCreateContainer).not.toHaveBeenCalled()
      expect(mockToastAdd).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Validation Error',
          description: 'Container profile, current facility, and next facility are required.',
          color: 'warning',
        })
      )
    })

    test('shows warning when currentFacilityId and nextFacilityId are identical', async () => {
      const wrapper = await mountSuspended(ContainersPage)
      const vm = wrapper.vm as any

      await vm.openCreateModal()
      vm.formState.profileId = 10
      vm.formState.currentFacilityId = 1
      vm.formState.nextFacilityId = 1

      await vm.handleSaveContainer()

      expect(mockCreateContainer).not.toHaveBeenCalled()
      expect(mockToastAdd).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Validation Error',
          description: 'Current facility and next facility must be different.',
          color: 'warning',
        })
      )
    })
  })

  // 3. Create, View, Update & Delete CRUD Flows
  describe('CRUD Modal Flows', () => {
    test('creates a new container, closes modal, shows toast, and reloads list', async () => {
      mockCreateContainer.mockResolvedValue({
        message: 'Container created successfully.',
        data: sampleContainers[0],
      })

      const wrapper = await mountSuspended(ContainersPage)
      const vm = wrapper.vm as any

      await vm.openCreateModal()
      expect(vm.isFormModalOpen).toBe(true)
      expect(vm.isEditing).toBe(false)

      vm.formState.profileId = 10
      vm.formState.currentFacilityId = 1
      vm.formState.nextFacilityId = 2

      await vm.handleSaveContainer()

      expect(mockCreateContainer).toHaveBeenCalledWith({
        profileId: 10,
        currentFacilityId: 1,
        nextFacilityId: 2,
      })
      expect(vm.isFormModalOpen).toBe(false)
      expect(mockToastAdd).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Created', color: 'success' })
      )
      expect(mockGetContainers).toHaveBeenCalledTimes(2)
      expect(vm.saving).toBe(false)
    })

    test('updates an existing container in edit mode', async () => {
      mockUpdateContainer.mockResolvedValue({
        message: 'Container updated successfully.',
        data: { ...sampleContainers[0], nextFacilityId: 2 },
      })

      const wrapper = await mountSuspended(ContainersPage)
      const vm = wrapper.vm as any

      await vm.openEditModal(sampleContainers[0])
      expect(vm.isFormModalOpen).toBe(true)
      expect(vm.isEditing).toBe(true)
      expect(vm.editingId).toBe(101)

      vm.formState.nextFacilityId = 2
      await vm.handleSaveContainer()

      expect(mockUpdateContainer).toHaveBeenCalledWith(101, {
        profileId: 10,
        currentFacilityId: 1,
        nextFacilityId: 2,
      })
      expect(vm.isFormModalOpen).toBe(false)
      expect(mockToastAdd).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Updated', color: 'success' })
      )
      expect(mockGetContainers).toHaveBeenCalledTimes(2)
    })

    test('openViewModal fetches container details and closes modal cleanly on error', async () => {
      mockGetContainerById.mockResolvedValueOnce({
        message: 'Success',
        data: sampleContainers[0],
      })

      const wrapper = await mountSuspended(ContainersPage)
      const vm = wrapper.vm as any

      await vm.openViewModal(101)
      expect(vm.isViewModalOpen).toBe(true)
      expect(vm.viewingContainer).toEqual(sampleContainers[0])
      expect(vm.loadingDetails).toBe(false)

      mockGetContainerById.mockRejectedValueOnce(new Error('Not found'))
      await vm.openViewModal(999)
      expect(vm.isViewModalOpen).toBe(false)
      expect(mockToastAdd).not.toHaveBeenCalled()
    })

    test('handleConfirmDelete deletes container on success and resets state on API error', async () => {
      mockDeleteContainer.mockResolvedValueOnce({
        message: 'Container deleted successfully.',
        data: sampleContainers[0],
      })

      const wrapper = await mountSuspended(ContainersPage)
      const vm = wrapper.vm as any

      vm.openDeleteModal(sampleContainers[0])
      expect(vm.isDeleteModalOpen).toBe(true)
      await vm.handleConfirmDelete()
expect(mockDeleteContainer).toHaveBeenCalledWith(101)
expect(vm.isDeleteModalOpen).toBe(false)
expect(vm.deletingContainer).toBeNull()
expect(mockToastAdd).toHaveBeenCalledWith(
expect.objectContaining({ title: 'Deleted', color: 'success' })
)
// Error path: closes modal, resets deletingContainer, and avoids duplicate error toast
mockToastAdd.mockClear()
mockDeleteContainer.mockRejectedValueOnce(new Error('Cannot delete active container'))
vm.openDeleteModal(sampleContainers[1])
await vm.handleConfirmDelete()
expect(vm.isDeleteModalOpen).toBe(false)
expect(vm.deletingContainer).toBeNull()
expect(vm.saving).toBe(false)
expect(mockToastAdd).not.toHaveBeenCalled()
})
})
})
