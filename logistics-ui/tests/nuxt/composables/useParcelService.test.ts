import { describe, test, expect, vi, beforeEach } from 'vitest'
import { registerEndpoint, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { readBody, getHeader, setResponseStatus } from 'h3'
import {
  useParcelService,
  type Parcel,
  type CreateParcelPayload,
} from '~/composables/useParcelService'

const mockToken = ref<string | null>('mock-token')

mockNuxtImport('useAuthService', () => () => ({
  userToken: mockToken,
}))

const sampleParcel: Parcel = {
  id: 1,
  trackingNumber: 'TRK-20261230-001',
  customerId: 10,
  status: 'ReadyForPickup',
  weightGrams: 1500,
  lengthCm: 30,
  widthCm: 20,
  heightCm: 15,
  declaredValue: 2500,
  shippingServiceType: 'E',
  handoffType: 'CourierPickup',
  recipientName: 'Maria Clara',
  recipientPhone: '+639171234567',
  recipientAddress: '123 Muzon, San Jose del Monte, Bulacan',
  recipientBarangayId: 5,
  originFacilityId: 1,
  createdAt: '2026-12-30T08:00:00.000Z',
  updatedAt: '2026-12-30T08:00:00.000Z',
}

describe('useParcelService Composable', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockToken.value = 'mock-token'
  })

  // 1. Queries & Creation
  describe('Queries & Creation', () => {
    test('getLooseParcels sends GET request to /parcels/loose with Authorization header', async () => {
      let authHeader: string | undefined
      const handler = vi.fn((event) => {
        authHeader = getHeader(event, 'authorization')
        return {
          message: 'Loose Parcels retrieved successfully.',
          data: [sampleParcel],
        }
      })

      registerEndpoint('http://localhost:8001/api/v1/parcels/loose', handler)

      const { getLooseParcels } = useParcelService()
      const res = await getLooseParcels()

      expect(handler).toHaveBeenCalledTimes(1)
      expect(authHeader).toBe('Bearer mock-token')
      expect(res.data).toEqual([sampleParcel])
    })

    test('getParcelsByCustomerId sends GET request to /parcels/:customerId', async () => {
      const handler = vi.fn(() => ({
        message: 'Customer parcels retrieved.',
        data: [sampleParcel],
      }))

      registerEndpoint('http://localhost:8001/api/v1/parcels/10', handler)

      const { getParcelsByCustomerId } = useParcelService()
      const res = await getParcelsByCustomerId(10)

      expect(handler).toHaveBeenCalledTimes(1)
      expect(res.data).toEqual([sampleParcel])
    })

    test('createParcel sends POST request with payload and returns 201', async () => {
      let receivedBody: unknown
      const handler = vi.fn(async (event) => {
        receivedBody = await readBody(event)
        setResponseStatus(event, 201)
        return {
          message: 'Parcel created successfully.',
          data: sampleParcel,
        }
      })

      registerEndpoint('http://localhost:8001/api/v1/parcels', {
        method: 'POST',
        handler,
      })

      const payload: CreateParcelPayload = {
        customerId: 10,
        weightGrams: 1500,
        lengthCm: 30,
        widthCm: 20,
        heightCm: 15,
        declaredValue: 2500,
        shippingServiceType: 'E',
        recipientName: 'Maria Clara',
        recipientPhone: '+639171234567',
        recipientAddress: '123 Muzon, San Jose del Monte, Bulacan',
        recipientBarangayId: 5,
        recipientCoordinates: [121.045, 14.812],
        handoffType: 'CourierPickup',
        originFacilityId: 1,
      }

      const { createParcel } = useParcelService()
      const res = await createParcel(payload)

      expect(handler).toHaveBeenCalledTimes(1)
      expect(receivedBody).toEqual(payload)
      expect(res.data.trackingNumber).toBe('TRK-20261230-001')
    })
  })

  // 2. Standard Status Transitions (PATCH without body)
  describe('Lifecycle Status Transitions', () => {
    const lifecycleCases = [
      {
        fnName: 'markAsReadyForPickup',
        path: 'ready-for-pickup',
        status: 'ReadyForPickup',
      },
      {
        fnName: 'markAsPickedUp',
        path: 'pick-up',
        status: 'PickedUp',
      },
      {
        fnName: 'markAsDroppedAtOriginHub',
        path: 'dropped-at-origin-hub',
        status: 'DroppedAtOriginHub',
      },
      {
        fnName: 'markAsDepartedFromOriginHub',
        path: 'departed-from-origin-hub',
        status: 'DepartedFromOriginHub',
      },
      {
        fnName: 'markAsArrivedAtHub',
        path: 'arrived-at-hub',
        status: 'ArrivedAtHub',
      },
      {
        fnName: 'markAsOffloaded',
        path: 'offload',
        status: 'Offloaded',
      },
      {
        fnName: 'markAsBagged',
        path: 'bagged',
        status: 'Bagged',
      },
      {
        fnName: 'markAsInCargo',
        path: 'in-cargo',
        status: 'InCargo',
      },
      {
        fnName: 'markAsDepartedFromHub',
        path: 'departed-from-hub',
        status: 'DepartedFromHub',
      },
      {
        fnName: 'markAsArrivedAtDestinationHub',
        path: 'arrived-at-destination-hub',
        status: 'ArrivedAtDestinationHub',
      },
      {
        fnName: 'markAsOutForDelivery',
        path: 'out-for-delivery',
        status: 'OutForDelivery',
      },
      {
        fnName: 'markAsDelivered',
        path: 'deliver',
        status: 'Delivered',
      },
    ] as const

    test.each(lifecycleCases)(
      '$fnName sends PATCH request to /parcels/:trackingNumber/$path',
      async ({ fnName, path, status }) => {
        const handler = vi.fn(() => ({
          message: `Updated to ${status}`,
          data: { ...sampleParcel, status },
        }))

        registerEndpoint(
          `http://localhost:8001/api/v1/parcels/TRK-20261230-001/${path}`,
          {
            method: 'PATCH',
            handler,
          }
        )

        const service = useParcelService()
        const res = await service[fnName]('TRK-20261230-001')

        expect(handler).toHaveBeenCalledTimes(1)
        expect(res.data.status).toBe(status)
      }
    )
  })

  // 3. Exception Transitions (PATCH with reason body)
  describe('Exception Transitions', () => {
    test('markAsFailedDelivery sends PATCH request with reason body', async () => {
      let receivedBody: unknown
      const handler = vi.fn(async (event) => {
        receivedBody = await readBody(event)
        return {
          message: 'Parcel delivery attempt marked as failed.',
          data: { ...sampleParcel, status: 'FailedDelivery' },
        }
      })

      registerEndpoint(
        'http://localhost:8001/api/v1/parcels/TRK-20261230-001/failed-delivery',
        {
          method: 'PATCH',
          handler,
        }
      )

      const { markAsFailedDelivery } = useParcelService()
      const res = await markAsFailedDelivery('TRK-20261230-001', {
        reason: 'Recipient unavailable at address',
      })

      expect(handler).toHaveBeenCalledTimes(1)
      expect(receivedBody).toEqual({ reason: 'Recipient unavailable at address' })
      expect(res.data.status).toBe('FailedDelivery')
    })

    test('markAsRejected sends PATCH request with reason body', async () => {
      let receivedBody: unknown
      const handler = vi.fn(async (event) => {
        receivedBody = await readBody(event)
        return {
          message: 'Parcel marked as rejected successfully.',
          data: { ...sampleParcel, status: 'Rejected' },
        }
      })

      registerEndpoint(
        'http://localhost:8001/api/v1/parcels/TRK-20261230-001/rejected',
        {
          method: 'PATCH',
          handler,
        }
      )

      const { markAsRejected } = useParcelService()
      const res = await markAsRejected('TRK-20261230-001', {
        reason: 'Damaged packaging refused by recipient',
      })

      expect(handler).toHaveBeenCalledTimes(1)
      expect(receivedBody).toEqual({
        reason: 'Damaged packaging refused by recipient',
      })
      expect(res.data.status).toBe('Rejected')
    })
  })

  // 4. Container Bag & Delivery Assignments + Error Handling
  describe('Bag & Delivery Assignments & Error Handling', () => {
    test('assignParcelToBag sends PATCH request to /parcels/:trackingNumber/bag/:containerBarcodeId', async () => {
      const handler = vi.fn(() => ({
        message: 'Parcel assigned to bag successfully.',
        data: { ...sampleParcel, status: 'Bagged' },
      }))

      registerEndpoint(
        'http://localhost:8001/api/v1/parcels/TRK-20261230-001/bag/42',
        {
          method: 'PATCH',
          handler,
        }
      )

      const { assignParcelToBag } = useParcelService()
      const res = await assignParcelToBag('TRK-20261230-001', 42)

      expect(handler).toHaveBeenCalledTimes(1)
      expect(res.data.status).toBe('Bagged')
    })

    test('assignParcelToDelivery sends PATCH request to /parcels/:trackingNumber/delivery/:deliveryId', async () => {
      const handler = vi.fn(() => ({
        message: 'Parcel assigned to delivery successfully.',
        data: { ...sampleParcel, status: 'OutForDelivery' },
      }))

      registerEndpoint(
        'http://localhost:8001/api/v1/parcels/TRK-20261230-001/delivery/77',
        {
          method: 'PATCH',
          handler,
        }
      )

      const { assignParcelToDelivery } = useParcelService()
      const res = await assignParcelToDelivery('TRK-20261230-001', 77)

      expect(handler).toHaveBeenCalledTimes(1)
      expect(res.data.status).toBe('OutForDelivery')
    })

    test('propagates API errors when request fails', async () => {
      registerEndpoint(
        'http://localhost:8001/api/v1/parcels/INVALID-TRK/deliver',
        {
          method: 'PATCH',
          handler: (event) => {
            setResponseStatus(event, 404)
            return { message: 'Parcel not found.' }
          },
        }
      )

      const { markAsDelivered } = useParcelService()

      await expect(markAsDelivered('INVALID-TRK')).rejects.toThrow()
    })
  })
})
