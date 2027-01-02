export interface GeoJsonPolygon {
  type: 'Polygon'
  coordinates: number[][][]
}

export interface Sector {
  id: number
  code: string
  localBranchId: number
  zone: GeoJsonPolygon
  barangayIds?: string[]
  createdAt?: string
  updatedAt?: string
}

export interface SectorQueryParams {
  localBranchId?: string | number
}

export interface CreateSectorPayload {
  code: string
  localBranchId: number
  zone: GeoJsonPolygon
  barangayIds?: string[]
}

export type UpdateSectorPayload = Partial<CreateSectorPayload>

export const useSectorsService = () => {
  const { $logisticsApi } = useNuxtApp()
  const endpoint = '/sectors'

  const getSectors = (params?: SectorQueryParams) =>
    $logisticsApi<ApiResponse<Sector[]>>(endpoint, {
      params,
    })

  const getSectorById = (id: number) =>
    $logisticsApi<ApiResponse<Sector>>(`${endpoint}/${id}`)

  const createSector = (payload: CreateSectorPayload) =>
    $logisticsApi<ApiResponse<Sector>>(endpoint, {
      method: 'POST',
      body: payload,
    })

  const updateSector = (id: number, payload: UpdateSectorPayload) =>
    $logisticsApi<ApiResponse<Sector>>(`${endpoint}/${id}`, {
      method: 'PUT',
      body: payload,
    })

  const deleteSector = (id: number) =>
    $logisticsApi<{ message: string }>(`${endpoint}/${id}`, {
      method: 'DELETE',
    })

  return {
    getSectors,
    getSectorById,
    createSector,
    updateSector,
    deleteSector,
  }
}

export const useSectorService = useSectorsService
