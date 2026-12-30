import { describe, test, expect, vi, beforeEach } from 'vitest'
import { registerEndpoint, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { readBody, getHeader, setResponseStatus } from 'h3'
import {
  usePhysicalVehiclesService,
  type PhysicalVehicle,
  type PhysicalVehiclePayload,
} from '~/composables/usePhysicalVehicleService'

const mockToken = ref<string | null>('mock-token')

mockNuxtImport('useAuthService', () => () => ({
  userToken: mockToken,
}))

const sampleVehicle: PhysicalVehicle = {
  id: 1,
  plateNumber: 'NAA-1234',
  vin: '1HGCM82633A004352',
  vehicleProfileId: 2,
  status: 'Available',
  currentMileage: 14500,
  createdAt: '2026-12-30T08:00:00.000Z',
  updatedAt: '2026-12-30T08:00:00.000Z',
}

describe('usePhysicalVehiclesService Composable', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockToken.value = 'mock-token'
  })

  test('getPhysicalVehicles sends GET request with Authorization header', async () => {
    let authHeader: string | undefined
    const handler = vi.fn((event) => {
      authHeader = getHeader(event, 'authorization')
      return {
        message: 'Physical vehicles retrieved successfully.',
        data: [sampleVehicle],
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/physical-vehicles', handler)

    const { getPhysicalVehicles } = usePhysicalVehiclesService()
    const res = await getPhysicalVehicles()

    expect(handler).toHaveBeenCalledTimes(1)
    expect(authHeader).toBe('Bearer mock-token')
    expect(res.data).toEqual([sampleVehicle])
  })

  test('getPhysicalVehicleById sends GET request to /physical-vehicles/:id', async () => {
    const handler = vi.fn(() => ({
      message: 'Physical vehicle retrieved successfully.',
      data: sampleVehicle,
    }))

    registerEndpoint('http://localhost:8001/api/v1/physical-vehicles/1', handler)

    const { getPhysicalVehicleById } = usePhysicalVehiclesService()
    const res = await getPhysicalVehicleById(1)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.data).toEqual(sampleVehicle)
  })

  test('createPhysicalVehicle sends POST request with payload and returns 201', async () => {
    let receivedBody: unknown
    const handler = vi.fn(async (event) => {
      receivedBody = await readBody(event)
      setResponseStatus(event, 201)
      return {
        message: 'Physical vehicle created successfully.',
        data: sampleVehicle,
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/physical-vehicles', {
      method: 'POST',
      handler,
    })

    const payload: PhysicalVehiclePayload = {
      plateNumber: 'NAA-1234',
      vin: '1HGCM82633A004352',
      vehicleProfileId: 2,
      status: 'Available',
      currentMileage: 14500,
    }

    const { createPhysicalVehicle } = usePhysicalVehiclesService()
    const res = await createPhysicalVehicle(payload)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedBody).toEqual(payload)
    expect(res.data.plateNumber).toBe('NAA-1234')
  })

  test('updatePhysicalVehicle sends PUT request with partial payload', async () => {
    let receivedBody: unknown
    const handler = vi.fn(async (event) => {
      receivedBody = await readBody(event)
      return {
        message: 'Physical vehicle updated successfully.',
        data: { ...sampleVehicle, status: 'Maintenance', currentMileage: 15000 },
      }
    })

    registerEndpoint('http://localhost:8001/api/v1/physical-vehicles/1', {
      method: 'PUT',
      handler,
    })

    const { updatePhysicalVehicle } = usePhysicalVehiclesService()
    const res = await updatePhysicalVehicle(1, {
      status: 'Maintenance',
      currentMileage: 15000,
    })

    expect(handler).toHaveBeenCalledTimes(1)
    expect(receivedBody).toEqual({
      status: 'Maintenance',
      currentMileage: 15000,
    })
    expect(res.data.status).toBe('Maintenance')
  })

  test('deletePhysicalVehicle sends DELETE request to /physical-vehicles/:id', async () => {
    const handler = vi.fn(() => ({
      message: 'Physical vehicle deleted successfully.',
    }))

    registerEndpoint('http://localhost:8001/api/v1/physical-vehicles/1', {
      method: 'DELETE',
      handler,
    })

    const { deletePhysicalVehicle } = usePhysicalVehiclesService()
    const res = await deletePhysicalVehicle(1)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(res.message).toBe('Physical vehicle deleted successfully.')
  })

  test('propagates API errors when request fails', async () => {
    registerEndpoint('http://localhost:8001/api/v1/physical-vehicles/999', (event) => {
      setResponseStatus(event, 404)
      return { message: 'Physical vehicle not found.' }
    })

    const { getPhysicalVehicleById } = usePhysicalVehiclesService()

    await expect(getPhysicalVehicleById(999)).rejects.toThrow()
  })
})
