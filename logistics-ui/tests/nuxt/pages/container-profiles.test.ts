import { describe, test, expect, vi, beforeEach } from 'vitest'
import { mountSuspended, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { nextTick } from 'vue'
import ContainerProfilesPage from '~/pages/admin/utilities/container-profiles.vue'
import type { ContainerProfile } from '~/composables/useContainerProfileService'

const {
  mockGetContainerProfiles,
  mockCreateContainerProfile,
  mockGetContainerProfileById,
  mockUpdateContainerProfile,
  mockDeleteContainerProfile,
  mockToastAdd,
} = vi.hoisted(() => ({
  mockGetContainerProfiles: vi.fn(),
  mockCreateContainerProfile: vi.fn(),
  mockGetContainerProfileById: vi.fn(),
  mockUpdateContainerProfile: vi.fn(),
  mockDeleteContainerProfile: vi.fn(),
  mockToastAdd: vi.fn(),
}))

mockNuxtImport('useContainerProfileService', () => () => ({
  getContainerProfiles: mockGetContainerProfiles,
  createContainerProfile: mockCreateContainerProfile,
  getContainerProfileById: mockGetContainerProfileById,
  updateContainerProfile: mockUpdateContainerProfile,
  deleteContainerProfile: mockDeleteContainerProfile,
}))

mockNuxtImport('useToast', () => () => ({
  add: mockToastAdd,
}))

const sampleProfiles: ContainerProfile[] = [
  {
    id: 1,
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
  {
    id: 2,
    brand: 'FlexiPack',
    type: 'Pouch',
    variant: 'Large',
    maxWeightGrams: 5000,
    maxVolumeCbm: 0.02,
    lengthCm: 40,
    widthCm: 25,
    heightCm: 20,
    createdAt: '2026-12-30T08:00:00.000Z',
    updatedAt: '2026-12-30T08:00:00.000Z',
  },
]

describe('admin/container-profiles.vue', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGetContainerProfiles.mockResolvedValue({
      message: 'Container Profiles retrieved successfully.',
      data: [],
    })
  })

  // 1. Initial Load, DOM Rendering & Filters
  describe('Data Loading, DOM Table & Filters', () => {
    test('loads profiles on mount, derives unique typeOptions, and renders table rows', async () => {
      mockGetContainerProfiles.mockResolvedValue({
        message: 'Container Profiles retrieved successfully.',
        data: sampleProfiles,
      })

      const wrapper = await mountSuspended(ContainerProfilesPage)
      await nextTick()
      const vm = wrapper.vm as any

      expect(mockGetContainerProfiles).toHaveBeenCalledTimes(1)
      expect(vm.profiles).toEqual(sampleProfiles)
      expect(vm.typeOptions).toEqual(['Tote', 'Pouch'])
      expect(vm.loading).toBe(false)

      // Verify formatted cells and pagination in DOM
      expect(wrapper.text()).toContain('EcoBox')
      expect(wrapper.text()).toContain('FlexiPack')
      expect(wrapper.text()).toContain('50 × 40 × 40')
      expect(wrapper.text()).toContain('15,000g')
      expect(wrapper.text()).toContain('Showing page 1 of 1 (Total: 2)')
    })

    test('filters by brand and type and resets with clearAllFilters', async () => {
      mockGetContainerProfiles.mockResolvedValue({
        message: 'Success',
        data: sampleProfiles,
      })

      const wrapper = await mountSuspended(ContainerProfilesPage)
      await nextTick()
      const vm = wrapper.vm as any

      expect(wrapper.text()).not.toContain('Clear Filter')

      vm.pagination.pageIndex = 2
      vm.handleSearchInput('EcoBox')
      await nextTick()

      expect(vm.searchQuery).toBe('EcoBox')
      expect(vm.pagination.pageIndex).toBe(0)
      expect(wrapper.text()).toContain('Clear Filter')
      expect(wrapper.text()).toContain('Showing page 1 of 1 (Total: 1)')

      vm.handleTypeFilterChange('Pouch')
      await nextTick()
      expect(vm.selectedType).toBe('Pouch')

      vm.clearAllFilters()
      await nextTick()
      expect(vm.searchQuery).toBe('')
      expect(vm.selectedType).toBeUndefined()
      expect(wrapper.text()).not.toContain('Clear Filter')
      expect(wrapper.text()).toContain('Showing page 1 of 1 (Total: 2)')
    })

    test('registers New Container Profile button in global headerActions state', async () => {
      await mountSuspended(ContainerProfilesPage)
      const headerActions = useState('headerActions')

      expect(headerActions.value).toBeTruthy()
      expect((headerActions.value as any).props?.label).toBe('New Container Profile')
    })
  })

  // 2. Auto-CBM Calculation & Validation
  describe('Form Watchers & TypeBox Validation', () => {
    test('auto-calculates maxVolumeCbm when dimensions change and clamps to minimum 0.01', async () => {
      const wrapper = await mountSuspended(ContainerProfilesPage)
      const vm = wrapper.vm as any

      // 100cm * 50cm * 40cm = 200,000 cm3 = 0.2 CBM
      vm.formState.lengthCm = 100
      vm.formState.widthCm = 50
      vm.formState.heightCm = 40
      await nextTick()
      expect(vm.formState.maxVolumeCbm).toBe(0.2)

      // Very small dimensions clamp to minimum 0.01 CBM
      vm.formState.lengthCm = 5
      vm.formState.widthCm = 5
      vm.formState.heightCm = 5
      await nextTick()
      expect(vm.formState.maxVolumeCbm).toBe(0.01)
    })

    test('shows validation warning when required text fields are empty or exceed 50 chars', async () => {
      const wrapper = await mountSuspended(ContainerProfilesPage)
      const vm = wrapper.vm as any

      vm.openCreateModal()
      await vm.handleSaveProfile()

      expect(mockCreateContainerProfile).not.toHaveBeenCalled()
      expect(mockToastAdd).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Validation Error',
          description: 'Brand, type, and variant are required.',
          color: 'warning',
        })
      )

      mockToastAdd.mockClear()
      vm.formState.brand = 'A'.repeat(51)
      vm.formState.type = 'Tote'
      vm.formState.variant = 'Standard'

      await vm.handleSaveProfile()

      expect(mockCreateContainerProfile).not.toHaveBeenCalled()
      expect(mockToastAdd).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Validation Error',
          description: 'Brand, type, and variant must be 50 characters or fewer.',
          color: 'warning',
        })
      )
    })

    test('shows validation warning when numeric fields are zero or negative', async () => {
      const wrapper = await mountSuspended(ContainerProfilesPage)
      const vm = wrapper.vm as any

      vm.openCreateModal()
      vm.formState.brand = 'EcoBox'
      vm.formState.type = 'Tote'
      vm.formState.variant = 'Standard'
      vm.formState.maxWeightGrams = 0

      await vm.handleSaveProfile()

      expect(mockCreateContainerProfile).not.toHaveBeenCalled()
      expect(mockToastAdd).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Validation Error',
          description: 'Weight, volume, and dimensions must be positive numbers.',
          color: 'warning',
        })
      )
    })
  })

  // 3. Create, View, Update & Delete CRUD Flows
  describe('CRUD Modal Flows', () => {
    test('creates a new container profile, closes modal, shows toast, and reloads list', async () => {
      mockCreateContainerProfile.mockResolvedValue({
        message: 'Container Profile created successfully.',
        data: sampleProfiles[0],
      })

      const wrapper = await mountSuspended(ContainerProfilesPage)
      const vm = wrapper.vm as any

      vm.openCreateModal()
      expect(vm.isFormModalOpen).toBe(true)
      expect(vm.isEditing).toBe(false)

      vm.formState.brand = '  EcoBox  '
      vm.formState.type = '  Tote  '
      vm.formState.variant = '  Standard  '
      vm.formState.lengthCm = 50
      vm.formState.widthCm = 40
      vm.formState.heightCm = 40
      vm.formState.maxWeightGrams = 15000
      await nextTick()

      await vm.handleSaveProfile()

      expect(mockCreateContainerProfile).toHaveBeenCalledWith({
        brand: 'EcoBox',
        type: 'Tote',
        variant: 'Standard',
        maxWeightGrams: 15000,
        maxVolumeCbm: 0.08,
        lengthCm: 50,
        widthCm: 40,
        heightCm: 40,
      })
      expect(vm.isFormModalOpen).toBe(false)
      expect(mockToastAdd).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Created', color: 'success' })
      )
      expect(mockGetContainerProfiles).toHaveBeenCalledTimes(2)
      expect(vm.saving).toBe(false)
    })

    test('updates an existing container profile in edit mode', async () => {
      mockUpdateContainerProfile.mockResolvedValue({
        message: 'Container Profile updated successfully.',
        data: { ...sampleProfiles[0], variant: 'Heavy Duty' },
      })

      const wrapper = await mountSuspended(ContainerProfilesPage)
      const vm = wrapper.vm as any

      vm.openEditModal(sampleProfiles[0])
      expect(vm.isFormModalOpen).toBe(true)
      expect(vm.isEditing).toBe(true)
      expect(vm.editingId).toBe(1)

      vm.formState.variant = 'Heavy Duty'
      await vm.handleSaveProfile()

      expect(mockUpdateContainerProfile).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ variant: 'Heavy Duty' })
      )
      expect(vm.isFormModalOpen).toBe(false)
      expect(mockToastAdd).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Updated', color: 'success' })
      )
      expect(mockGetContainerProfiles).toHaveBeenCalledTimes(2)
    })

    test('openViewModal fetches profile details and closes modal cleanly on error', async () => {
      mockGetContainerProfileById.mockResolvedValueOnce({
        message: 'Success',
        data: sampleProfiles[0],
      })

      const wrapper = await mountSuspended(ContainerProfilesPage)
      const vm = wrapper.vm as any

      await vm.openViewModal(1)
      expect(vm.isViewModalOpen).toBe(true)
      expect(vm.viewingProfile).toEqual(sampleProfiles[0])
      expect(vm.loadingDetails).toBe(false)

      mockGetContainerProfileById.mockRejectedValueOnce(new Error('Not found'))
      await vm.openViewModal(999)
      expect(vm.isViewModalOpen).toBe(false)
      expect(mockToastAdd).not.toHaveBeenCalled()
    })

    test('handleConfirmDelete deletes profile on success and resets state on API error', async () => {
      mockDeleteContainerProfile.mockResolvedValueOnce({
        message: 'Container Profile deleted successfully.',
        data: sampleProfiles[0],
      })

      const wrapper = await mountSuspended(ContainerProfilesPage)
      const vm = wrapper.vm as any

      vm.openDeleteModal(sampleProfiles[0])
      expect(vm.isDeleteModalOpen).toBe(true)

      await vm.handleConfirmDelete()

      expect(mockDeleteContainerProfile).toHaveBeenCalledWith(1)
      expect(vm.isDeleteModalOpen).toBe(false)
      expect(vm.deletingProfile).toBeNull()
      expect(mockToastAdd).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Deleted', color: 'success' })
      )

      // Error path: closes modal, resets deletingProfile, and avoids duplicate error toast
      mockToastAdd.mockClear()
      mockDeleteContainerProfile.mockRejectedValueOnce(new Error('In use by containers'))
      vm.openDeleteModal(sampleProfiles[1])

      await vm.handleConfirmDelete()

      expect(vm.isDeleteModalOpen).toBe(false)
      expect(vm.deletingProfile).toBeNull()
      expect(vm.saving).toBe(false)
      expect(mockToastAdd).not.toHaveBeenCalled()
    })
  })
})
