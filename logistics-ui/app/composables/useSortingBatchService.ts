export type SortationBatchStatus = 'Scheduled' | 'Active' | 'Completed' | 'Cancelled'

export interface SortationBatch {
  id: number
  code: string
  startTime?: string
  endTime?: string
  cutOffTime: string
  facilityId: number
  status: SortationBatchStatus
  completedAt?: string
  facility?: any
  _count?: { masterBags: number; looseParcels: number }
  createdAt: string
  updatedAt: string
}

export const useSortingBatchService = () => {
  const { $logisticsApi } = useNuxtApp()
  const endpoint = '/sorting-batches'

  const getSortingBatches = () =>
    $logisticsApi<ApiResponse<SortationBatch[]>>(endpoint)

  const getSortingBatchById = (id: number | string) =>
    $logisticsApi<ApiResponse<SortationBatch>>(`${endpoint}/${id}`)

  const createSortingBatch = (payload: Partial<SortationBatch>) =>
    $logisticsApi<ApiResponse<SortationBatch>>(endpoint, {
      method: 'POST',
      body: payload,
    })

  const updateSortingBatch = (id: number | string, payload: Partial<SortationBatch>) =>
    $logisticsApi<ApiResponse<SortationBatch>>(`${endpoint}/${id}`, {
      method: 'PUT',
      body: payload,
    })

  const deleteSortingBatch = (id: number | string) =>
    $logisticsApi<{ message: string }>(`${endpoint}/${id}`, {
      method: 'DELETE',
    })

  const tunnelScan = (trackingNumber: string) =>
    $logisticsApi<ApiResponse<any>>(`${endpoint}/${trackingNumber}/tunnel-scan`, {
      method: 'POST',
    })

  const completeSortingBatch = (sortingBatchId: number | string) =>
    $logisticsApi<ApiResponse<SortationBatch>>(`${endpoint}/${sortingBatchId}`, {
      method: 'PUT',
      body: {
        status: 'Completed',
        completedAt: new Date().toISOString(),
      },
    })

  return {
    getSortingBatches,
    getSortingBatchById,
    createSortingBatch,
    updateSortingBatch,
    deleteSortingBatch,
    tunnelScan,
    completeSortingBatch,
  }
}
