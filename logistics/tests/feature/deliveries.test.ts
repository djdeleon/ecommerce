import { FastifyInstance } from 'fastify'
import { beforeEach, describe, expect, test } from 'vitest'
import {
  DeliveryStatus,
  ParcelStatus,
  PhysicalVehicleStatus,
  Sector,
  HandoffType,
  PhysicalVehicle,
  User
} from '@prisma/client'
import { deliveries } from '#modules/deliveries/paths.js'
import { createDelivery } from '#factory/delivery.factory.js'
import { createManifest } from '#factory/manifest.factory.js'
import {
  LocalBranchFacilityData,
  MegaGatewayFacilityData,
  infrastructureMarMnl
} from '#factory/infrastructure.factory.js'
import { createParcel } from '#factory'

describe('Delivery Domain', async () => {
  let app: FastifyInstance
  let marikina: LocalBranchFacilityData
  let selectedMarikinaSector: Sector
  let selectedMarikinaVehicle: PhysicalVehicle
  let selectedMarikinaCourier: User
  let manila: MegaGatewayFacilityData
  let selectedManilaSector: Sector
  let headers: Record<string, string> = {}

  beforeEach(async () => {
    app = globalThis.app

    const { originFacility, destinationFacility } =
      await infrastructureMarMnl(app)

    marikina = originFacility
    selectedMarikinaSector = originFacility.localBranchSector
    selectedMarikinaVehicle = originFacility.vehicles[0]
    selectedMarikinaCourier = originFacility.couriers[0]

    manila = destinationFacility
    selectedManilaSector = destinationFacility.megaGatewaySector
    headers = { authorization: `Bearer ${originFacility.localBranchToken}` }
  })

  describe('Delivery Domain - Module Management', () => {
    test('GET /deliveries (Index): returns facility, available vehicles, queue, and pending parcels', async () => {
      const { parcelIds } = await createManifest(app, {
        facilityId: marikina.id,
        parcelOverrides: {
          parcelAmount: 1,
          originFacilityId: marikina.id,
          currentFacilityId: manila.id,
          destinationFacilityId: manila.id,
          originSectorId: selectedMarikinaSector.id,
          destinationSectorId: selectedManilaSector.id,
          handoffType: HandoffType.CourierPickup,
          status: ParcelStatus.InCargo,
          weightGrams: 2000,
          calculatedCbm: 0.0001,
          deliveryId: null
        },
        fleetTransportOverrides: {
          facilityId: marikina.id,
          vehicleId: selectedMarikinaVehicle.id,
          courierId: selectedMarikinaCourier.id
        }
      })

      const response = await app.inject({
        method: 'GET',
        url: deliveries.index,
        headers: { authorization: `Bearer ${manila.megaGatewayToken}` }
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Deliveries retrieved successfully.')
      expect(body.data).toHaveProperty('facility')
      expect(body.data).toHaveProperty('availableVehicles')
      expect(body.data).toHaveProperty('queue')
      expect(body.data).toHaveProperty('pendingParcels')

      expect(body.data.facility.id).toBe(manila.id)
      expect(body.data.facility.code).toBe(manila.code)
      expect(body.data.facility.sectors).toHaveLength(1)

      expect(body.data.availableVehicles).toHaveLength(1)
      expect(body.data.availableVehicles[0].status).toBe(
        PhysicalVehicleStatus.Available
      )

      expect(body.data.queue).toHaveLength(1)
      expect(body.data.queue[0]).toMatchObject({
        destinationSectorId: selectedManilaSector.id,
        totalCount: 1,
        totalWeightGrams: 2000,
        totalCbm: 0.0001
      })
      expect(body.data.queue[0].parcelIds).toEqual(
        expect.arrayContaining(parcelIds)
      )
      expect(body.data.queue[0].selectedVehicle).not.toBeNull()

      expect(body.data.pendingParcels).toHaveLength(1)
      expect(body.data.pendingParcels[0]).toMatchObject({
        id: parcelIds[0],
        destinationSectorId: selectedManilaSector.id,
        status: 'in_cargo',
        weightGrams: 2000,
        calculatedCbm: 0.0001
      })
    })

    test('POST /deliveries (Store): successfully creates a delivery, schedules transport, and links parcels', async () => {
      const parcel = await createParcel(app, {
        originFacilityId: manila.id,
        currentFacilityId: marikina.id,
        destinationFacilityId: marikina.id,
        originSectorId: selectedManilaSector.id,
        destinationSectorId: selectedMarikinaSector.id,
        handoffType: HandoffType.CourierPickup,
        status: ParcelStatus.ArrivedAtDestinationHub,
        weightGrams: 2000,
        calculatedCbm: 0.0075
      })

      const scheduledTimeStr = new Date().toISOString()
      const payload = {
        sectorId: selectedMarikinaSector.id,
        vehicleId: selectedMarikinaVehicle.id,
        courierId: selectedMarikinaCourier.id,
        currentWeightGrams: 2000,
        currentVolumeCbm: 0.0075,
        scheduledTime: scheduledTimeStr,
        parcelIds: [parcel.id]
      }

      const response = await app.inject({
        method: 'POST',
        url: deliveries.store,
        headers,
        body: payload
      })

      const body = response.json()

      expect(response.statusCode).toBe(201)
      expect(body.message).toBe('Delivery created successfully.')
      expect(body.data.code).toMatch(/^DLV-\d{8}-\d{3}$/)
      expect(body.data.status).toBe(DeliveryStatus.Scheduled)
      expect(body.data.totalParcels).toBe(1)
      expect(body.data.currentWeightGrams).toBe(2000)

      const dbDelivery = await app.prisma.delivery.findUnique({
        where: { code: body.data.code },
        include: { parcels: true, fleetTransport: true, logs: true }
      })

      expect(dbDelivery).not.toBeNull()
      expect(dbDelivery?.parcels).toHaveLength(1)
    })

    test('GET /deliveries/:code (Show): successfully retrieves a single delivery with all relations', async () => {
      const { delivery } = await createDelivery(app, {
        parcelAmount: 1,
        parcelOverrides: {
          originFacilityId: manila.id,
          currentFacilityId: marikina.id,
          destinationFacilityId: marikina.id,
          originSectorId: selectedManilaSector.id,
          destinationSectorId: selectedMarikinaSector.id,
          handoffType: HandoffType.CourierPickup,
          status: ParcelStatus.Delivered
        },
        deliveryOverrides: {
          code: 'DLV-20261005-004',
          status: DeliveryStatus.Completed,
          currentWeightGrams: 1000,
          currentVolumeCbm: 0.001
        }
      })

      const response = await app.inject({
        method: 'GET',
        url: deliveries.show(delivery.code),
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Delivery retrieved successfully.')
      expect(body.data.code).toBe(delivery.code)
      expect(body.data).toHaveProperty('sector')
      expect(body.data).toHaveProperty('fleetTransport')
      expect(body.data).toHaveProperty('parcels')
    })

    test('PUT /deliveries/:code (Update): successfully updates delivery data and logs status changes', async () => {
      const { delivery } = await createDelivery(app, {
        parcelAmount: 1,
        parcelOverrides: {
          originFacilityId: manila.id,
          currentFacilityId: marikina.id,
          destinationFacilityId: marikina.id,
          originSectorId: selectedMarikinaSector.id,
          destinationSectorId: selectedManilaSector.id,
          handoffType: HandoffType.CourierPickup
        },
        deliveryOverrides: {
          code: 'DLV-20261005-004',
          status: DeliveryStatus.Completed,
          currentWeightGrams: 1000,
          currentVolumeCbm: 0.001
        }
      })

      const updatePayload = {
        currentWeightGrams: 3000,
        currentVolumeCbm: 0.006,
        status: DeliveryStatus.Distributing
      }

      const response = await app.inject({
        method: 'PUT',
        url: deliveries.update(delivery.code),
        headers,
        body: updatePayload
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Delivery updated successfully.')
      expect(body.data.currentWeightGrams).toBe(3000)
      expect(body.data.currentVolumeCbm).toBe(0.006)
      expect(body.data.status).toBe(DeliveryStatus.Distributing)

      const dbDelivery = await app.prisma.delivery.findUnique({
        where: { code: delivery.code },
        include: { logs: true }
      })
      expect(dbDelivery?.currentWeightGrams).toBe(3000)
      expect(dbDelivery?.status).toBe(DeliveryStatus.Distributing)
      expect(dbDelivery?.logs.length).toBeGreaterThan(0)
    })

    test('DELETE /deliveries/:code (Delete): successfully deletes delivery and unlinks associated parcels', async () => {
      const { delivery, parcelIds } = await createDelivery(app, {
        parcelAmount: 1,
        parcelOverrides: {
          originFacilityId: manila.id,
          currentFacilityId: marikina.id,
          destinationFacilityId: marikina.id,
          originSectorId: selectedManilaSector.id,
          destinationSectorId: selectedMarikinaSector.id,
          handoffType: HandoffType.CourierPickup
        },
        deliveryOverrides: {
          code: 'DLV-20261005-004',
          status: DeliveryStatus.Completed,
          currentWeightGrams: 1000,
          currentVolumeCbm: 0.001
        }
      })

      const response = await app.inject({
        method: 'DELETE',
        url: deliveries.delete(delivery.code),
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Delivery deleted successfully.')

      const dbDelivery = await app.prisma.delivery.findUnique({
        where: { code: delivery.code }
      })
      expect(dbDelivery).toBeNull()

      const unlinkedParcels = await app.prisma.parcel.findMany({
        where: { id: { in: parcelIds } }
      })
      for (const parcel of unlinkedParcels) {
        expect(parcel.deliveryId).toBeNull()
      }
    })
  })

  describe('Delivery Domain - Lifecycle State Machine Transitions', () => {
    test('PATCH /deliveries/:code/distribute: dispatches delivery, updates status to Distributing, parcels to OutForDelivery', async () => {
      const { delivery, parcelIds } = await createDelivery(app, {
        parcelAmount: 1,
        parcelOverrides: {
          originFacilityId: manila.id,
          currentFacilityId: marikina.id,
          destinationFacilityId: marikina.id,
          originSectorId: selectedManilaSector.id,
          destinationSectorId: selectedMarikinaSector.id,
          handoffType: HandoffType.CourierPickup,
          status: ParcelStatus.ArrivedAtDestinationHub
        },
        fleetTransportOverrides: {
          courierId: selectedMarikinaCourier.id
        },
        deliveryOverrides: {
          code: 'DLV-20261005-004',
          currentWeightGrams: 1000,
          currentVolumeCbm: 0.001
        }
      })

      const response = await app.inject({
        method: 'PATCH',
        url: deliveries.distribute(delivery.code),
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Delivery marked as distributing successfully.')
      expect(body.data.status).toBe(DeliveryStatus.Distributing)

      const dbParcel = await app.prisma.parcel.findUniqueOrThrow({
        where: { id: parcelIds[0] }
      })
      expect(dbParcel.status).toBe(ParcelStatus.OutForDelivery)
    })

    describe('State Transition: Completed', () => {
      test('PATCH /deliveries/:code/complete: completes delivery and marks parcels as Delivered', async () => {
        const { delivery, parcelIds } = await createDelivery(app, {
          parcelAmount: 1,
          parcelOverrides: {
            originFacilityId: manila.id,
            currentFacilityId: marikina.id,
            destinationFacilityId: marikina.id,
            originSectorId: selectedManilaSector.id,
            destinationSectorId: selectedMarikinaSector.id,
            handoffType: HandoffType.CourierPickup,
            status: ParcelStatus.Delivered
          },
          deliveryOverrides: {
            code: 'DLV-20261005-004',
            status: DeliveryStatus.Distributing,
            currentWeightGrams: 1000,
            currentVolumeCbm: 0.001
          }
        })

        const response = await app.inject({
          method: 'PATCH',
          url: deliveries.complete(delivery.code),
          headers
        })

        const body = response.json()

        expect(response.statusCode).toBe(200)
        expect(body.message).toBe('Delivery completed successfully.')
        expect(body.data.status).toBe(DeliveryStatus.Completed)

        const dbParcel = await app.prisma.parcel.findUniqueOrThrow({
          where: { id: parcelIds[0] }
        })
        expect(dbParcel.status).toBe(ParcelStatus.Delivered)
      })

      test('PATCH /deliveries/:code/complete: blocks completion if parcels are still remaining (not Delivered)', async () => {
        const { delivery } = await createDelivery(app, {
          parcelAmount: 1,
          parcelOverrides: {
            originFacilityId: manila.id,
            currentFacilityId: marikina.id,
            destinationFacilityId: marikina.id,
            originSectorId: selectedManilaSector.id,
            destinationSectorId: selectedMarikinaSector.id,
            handoffType: HandoffType.CourierPickup,
            status: ParcelStatus.OutForDelivery
          },
          deliveryOverrides: {
            code: 'DLV-20261005-004',
            status: DeliveryStatus.Distributing,
            currentWeightGrams: 1000,
            currentVolumeCbm: 0.001
          }
        })

        const response = await app.inject({
          method: 'PATCH',
          url: deliveries.complete(delivery.code),
          headers
        })

        const body = response.json()

        expect(response.statusCode).toBe(400)
        expect(body.message).toContain('Delivery cannot be completed')
      })

      test('PATCH /deliveries/:code/complete: returns 404 if delivery code does not exist', async () => {
        const response = await app.inject({
          method: 'PATCH',
          url: deliveries.complete('DLV-NONEXISTENT'),
          headers
        })

        const body = response.json()

        expect(response.statusCode).toBe(404)
        expect(body.message).toContain('not found')
      })

      test('PATCH /deliveries/:code/complete: returns 400 if delivery is already completed', async () => {
        const { delivery } = await createDelivery(app, {
          parcelAmount: 1,
          parcelOverrides: {
            originFacilityId: manila.id,
            currentFacilityId: marikina.id,
            destinationFacilityId: marikina.id,
            originSectorId: selectedManilaSector.id,
            destinationSectorId: selectedMarikinaSector.id,
            handoffType: HandoffType.CourierPickup,
            status: ParcelStatus.Delivered
          },
          deliveryOverrides: {
            code: 'DLV-20261005-004',
            status: DeliveryStatus.Completed,
            currentWeightGrams: 1000,
            currentVolumeCbm: 0.001
          }
        })

        const response = await app.inject({
          method: 'PATCH',
          url: deliveries.complete(delivery.code),
          headers
        })

        const body = response.json()

        expect(response.statusCode).toBe(400)
        expect(body.message).toContain('already completed')
      })
    })

    test('PATCH /deliveries/:code/cancel: cancels delivery and releases parcels back to hub', async () => {
      const { delivery, parcelIds } = await createDelivery(app, {
        parcelAmount: 1,
        parcelOverrides: {
          originFacilityId: manila.id,
          currentFacilityId: marikina.id,
          destinationFacilityId: marikina.id,
          originSectorId: selectedManilaSector.id,
          destinationSectorId: selectedMarikinaSector.id,
          handoffType: HandoffType.CourierPickup,
          status: ParcelStatus.OutForDelivery
        },
        deliveryOverrides: {
          code: 'DLV-20261005-004',
          status: DeliveryStatus.Scheduled,
          currentWeightGrams: 1000,
          currentVolumeCbm: 0.001
        }
      })

      const response = await app.inject({
        method: 'PATCH',
        url: deliveries.cancel(delivery.code),
        headers,
        body: { reason: 'Vehicle breakdown' }
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Delivery cancelled successfully.')
      expect(body.data.status).toBe(DeliveryStatus.Cancelled)

      const dbParcel = await app.prisma.parcel.findUniqueOrThrow({
        where: { id: parcelIds[0] }
      })
      expect(dbParcel.deliveryId).toBeNull()
      expect(dbParcel.status).toBe(ParcelStatus.ArrivedAtDestinationHub)
    })
  })
})
