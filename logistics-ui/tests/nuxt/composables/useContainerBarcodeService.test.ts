import { describe, test, expect, vi, beforeEach } from 'vitest'
import { registerEndpoint, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { readBody, getHeader, setResponseStatus, setResponseHeader } from 'h3'
import {
  useContainerBarcodeService,
  type ContainerBarcode,
  type CreateContainerBarcodePayload,
} from '~/composables/useContainerBarcodeService'

const mockToken = ref<string | null>('mock-token')

mockNuxtImport('useAuthService', () => () => ({
  userToken: mockToken,
}))

const sampleBarcode: ContainerBarcode = {
  id: 1,
  code: 'CB-20261230-001',
  containerId: 10,
  sortingBatchId: 3,
  fleetTransportId: 5,
  status: 'Open',
  totalWeightGrams: 8500,
  totalVolumeCbm: 0.04,
  totalDeclaredValue: 4500.5,
  totalParcels: 12,
  createdAt: '2026-12-30T08:00:00.000Z',
  updatedAt: '2026-12-30T08:00:00.000Z',
}

describe('useContainerBarcodeService Composable', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockToken.value = 'mock-token'
  })

  // 1. Standard CRUD Operations
  describe('CRUD Operations', () => {
    test('getContainerBarcodes sends GET request with Authorization header', async () => {
      let authHeader: string | undefined
      const handler = vi.fn((event) => {
        authHeader = getHeader(event, 'authorization')
        return {
          message: 'Container Barcodes retrieved successfully.',
          data: [sampleBarcode],
        }
      })

      registerEndpoint('http://localhost:8001/api/v1/container-barcodes', handler)

      const { getContainerBarcodes } = useContainerBarcodeService()
      const res = await getContainerBarcodes()

      expect(handler).toHaveBeenCalledTimes(1)
      expect(authHeader).toBe('Bearer mock-token')
      expect(res.data).toEqual([sampleBarcode])
    })

    test('createContainerBarcode sends POST request with valid payload and returns 201', async () => {
      let receivedBody: unknown
      const handler = vi.fn(async (event) => {
        receivedBody = await readBody(event)
        setResponseStatus(event, 201)
        return {
          message: 'Container Barcode created successfully.',
          data: sampleBarcode,
        }
      })

      registerEndpoint('http://localhost:8001/api/v1/container-barcodes', {
        method: 'POST',
        handler,
      })

      const payload: CreateContainerBarcodePayload = {
        code: 'CB-20261230-001',
        containerId: 10,
        sortingBatchId: 3,
        fleetTransportId: 5,
        status: 'Open',
        totalWeightGrams: 8500,
        totalVolumeCbm: 0.04,
        totalDeclaredValue: 4500.5,
        totalParcels: 12,
      }

      const { createContainerBarcode } = useContainerBarcodeService()
      const res = await createContainerBarcode(payload)

      expect(handler).toHaveBeenCalledTimes(1)
      expect(receivedBody).toEqual(payload)
      expect(res.data.code).toBe('CB-20261230-001')
    })

    test('getContainerBarcodeById sends GET request to /container-barcodes/:id', async () => {
      const handler = vi.fn(() => ({
        message: 'Container Barcode retrieved successfully.',
        data: sampleBarcode,
      }))

      registerEndpoint('http://localhost:8001/api/v1/container-barcodes/1', handler)

      const { getContainerBarcodeById } = useContainerBarcodeService()
      const res = await getContainerBarcodeById(1)

      expect(handler).toHaveBeenCalledTimes(1)
      expect(res.data).toEqual(sampleBarcode)
    })

    test('updateContainerBarcode sends PUT request with partial payload', async () => {
      let receivedBody: unknown
      const handler = vi.fn(async (event) => {
        receivedBody = await readBody(event)
        return {
          message: 'Container Barcode updated successfully.',
          data: { ...sampleBarcode, totalParcels: 15, totalWeightGrams: 10200 },
        }
      })

      registerEndpoint('http://localhost:8001/api/v1/container-barcodes/1', {
        method: 'PUT',
        handler,
      })

      const { updateContainerBarcode } = useContainerBarcodeService()
      const res = await updateContainerBarcode(1, {
        totalParcels: 15,
        totalWeightGrams: 10200,
      })

      expect(handler).toHaveBeenCalledTimes(1)
      expect(receivedBody).toEqual({
        totalParcels: 15,
        totalWeightGrams: 10200,
      })
      expect(res.data.totalParcels).toBe(15)
    })

    test('deleteContainerBarcode sends DELETE request to /container-barcodes/:id', async () => {
      const handler = vi.fn(() => ({
        message: 'Container Barcode deleted successfully.',
        data: sampleBarcode,
      }))

      registerEndpoint('http://localhost:8001/api/v1/container-barcodes/1', {
        method: 'DELETE',
        handler,
      })

      const { deleteContainerBarcode } = useContainerBarcodeService()
      const res = await deleteContainerBarcode(1)

      expect(handler).toHaveBeenCalledTimes(1)
      expect(res.message).toBe('Container Barcode deleted successfully.')
    })
  })

  // 2. Lifecycle Status Transitions (PATCH)
  describe('Lifecycle Status Transitions', () => {
    const lifecycleCases = [
      {
        fnName: 'markContainerBarcodeFull',
        path: 'full',
        status: 'Full',
      },
      {
        fnName: 'sealContainerBarcode',
        path: 'seal',
        status: 'Sealed',
      },
      {
        fnName: 'loadContainerBarcodeInCargo',
        path: 'in-cargo',
        status: 'InCargo',
      },
      {
        fnName: 'deliverContainerBarcode',
        path: 'deliver',
        status: 'Delivered',
      },
      {
        fnName: 'unbagContainerBarcode',
        path: 'unbag',
        status: 'Unbagged',
      },
    ] as const

    test.each(lifecycleCases)(
      '$fnName sends PATCH request to /container-barcodes/:id/$path',
      async ({ fnName, path, status }) => {
        const handler = vi.fn(() => ({
          message: `Updated to ${status}`,
          data: { ...sampleBarcode, status },
        }))

        registerEndpoint(
          `http://localhost:8001/api/v1/container-barcodes/1/${path}`,
          {
            method: 'PATCH',
            handler,
          }
        )

        const service = useContainerBarcodeService()
        const res = await service[fnName](1)

        expect(handler).toHaveBeenCalledTimes(1)
        expect(res.data.status).toBe(status)
      }
    )
  })

  // 3. Printable HTML Label & Error Handling
  describe('Printable Label & Error Handling', () => {
    test('getContainerBarcodeLabel fetches raw text/html string from /container-barcodes/:id/label', async () => {
      const mockHtml = '<html><body><h1>CB-20261230-001</h1></body></html>'
      const handler = vi.fn((event) => {
        setResponseHeader(event, 'content-type', 'text/html')
        return mockHtml
      })

      registerEndpoint(
        'http://localhost:8001/api/v1/container-barcodes/1/label',
        handler
      )

      const { getContainerBarcodeLabel } = useContainerBarcodeService()
      const html = await getContainerBarcodeLabel(1)

      expect(handler).toHaveBeenCalledTimes(1)
      expect(typeof html).toBe('string')
      expect(html).toContain('CB-20261230-001')
    })

    test('propagates API errors when request fails', async () => {
      registerEndpoint(
        'http://localhost:8001/api/v1/container-barcodes/999',
        (event) => {
          setResponseStatus(event, 404)
          return { message: 'Container Barcode not found.' }
        }
      )

      const { getContainerBarcodeById } = useContainerBarcodeService()

      await expect(getContainerBarcodeById(999)).rejects.toThrow()
    })
  })
})
