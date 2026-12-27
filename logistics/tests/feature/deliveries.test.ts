import { FastifyInstance } from 'fastify'
import { beforeEach, describe, expect, test } from 'vitest'
import {
  DeliveryStatus,
  ParcelStatus,
  Sector,
  HandoffType,
  PhysicalVehicle,
  User,
  FleetTransportType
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
import { createFleetTransport } from '#factory/fleet-transport.factory.js'
import { generateLinehaulCode } from '#modules/linehaul/service.js'

describe('Delivery Domain', async () => {
  let app: FastifyInstance
  let marikina: LocalBranchFacilityData
  let selectedMarikinaSector: Sector
  let selectedMarikinaVehicle: PhysicalVehicle
  let selectedMarikinaCourier: User
  let manila: MegaGatewayFacilityData
  let selectedManilaSector: Sector
  let selectedManilaVehicle: PhysicalVehicle
  let selectedManilaCourier: User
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
    selectedManilaVehicle = destinationFacility.vehicles[0]
    selectedManilaCourier = destinationFacility.couriers[0]
    selectedManilaSector = destinationFacility.megaGatewaySector
    headers = { authorization: `Bearer ${originFacility.localBranchToken}` }
  })

  describe('Delivery Domain - Module Management', () => {
    /**
     * UI Frontend
     *
     * Main Component:
     * - Allocate Parcels (modal button)
     * - - This is where the Manager is going to select a sectorId and motorId.
     * - - - when the manager hits 'allocate' button in the bottom right corner of the modal, the endpoint for Parcel Allocator (not Queue Allocator anymore) is going to run
     * - - - - and show the result, if the motor capacity threshold is hit 'FULL', 'PARTIAL'
     * - - - - - we can also return something like 1000 out of 60000 or 1000/6000 bar
     * - - - - - - then this is where we are going to show the 'Setup Delivery' button to STORE Delivery for this.
     * - SO we are going to have 1 Button Component and it is Allocate Parcels in the UI
     * - Form: List of Sectors, Avalable Motorcycles, Available Couriers, Schedule Time (default to now())
     * - - THIS NEED CREATE ENDPOINT
     *
     * Sub Component:
     * - Setup Delivery (button)
     * - - not a modal button, it is a trigger button to hit the Delivery Store endpoint
     *
     * 1st Block
     * - We have to allow the frontend to display the Libre Map to display the following:
     * - - Facility, Sectors, and all Customer Coordinates that have parcels in the current Facility.
     *
     * 2nd Block
     * - The List of Deliveries with their status
     *
     * 2 Blocks are enough for now.
     */
    test('GET /deliveries (Index): returns facility, available vehicles, queue, and pending parcels', async () => {
      const { parcelIds } = await createManifest(app, {
        facilityId: marikina.id,
        parcelOverrides: {
          parcelAmount: 1,
          originFacilityId: marikina.id,
          currentFacilityId: manila.id,
          destinationFacilityId: manila.id,
          originSectorId: selectedMarikinaSector.id,
          currentSectorId: selectedManilaSector.id,
          destinationSectorId: selectedManilaSector.id,
          handoffType: HandoffType.CourierPickup,
          status: ParcelStatus.Offloaded,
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

      const fleetTransportLinehaul = await createFleetTransport(app, {
        scheduledFor: FleetTransportType.Linehaul
      })

      const linehaul = await app.prisma.linehaul.create({
        data: {
          facilityId: marikina.id,
          fleetTransportId: fleetTransportLinehaul.id,
          code: await generateLinehaulCode(app.prisma)
        }
      })
      await app.prisma.parcel.update({
        where: { id: parcelIds[0] },
        data: {
          linehaulId: linehaul.id
        }
      })

      const response = await app.inject({
        method: 'GET',
        url: deliveries.index,
        headers: { authorization: `Bearer ${manila.megaGatewayToken}` }
      })
      const body = response.json()

      expect(body.data).toHaveProperty('deliveries')

      const facility = body.data.facility
      expect(facility).toBeDefined()
      const sectors = facility.sectors
      expect(sectors).toHaveLength(1)
      expect(sectors[0]).toMatchObject({
        sectorId: selectedManilaSector.id,
        sectorCode: selectedManilaSector.code
      })

      expect(sectors[0].parcels).toHaveLength(1)
      expect(sectors[0].parcels[0]).toMatchObject({
        status: ParcelStatus.Offloaded,
        trackingNumber: expect.any(String)
      })
    })

    test('POST /deliveries/allocate (allocate)', async () => {
      await createParcel(app, {
        originFacilityId: marikina.id,
        currentFacilityId: manila.id,
        destinationFacilityId: manila.id,
        originSectorId: selectedMarikinaSector.id,
        currentSectorId: selectedManilaSector.id,
        destinationSectorId: selectedManilaSector.id,
        handoffType: HandoffType.CourierPickup,
        status: ParcelStatus.Offloaded,
        weightGrams: 2000,
        calculatedCbm: 0.0075
      })

      const response = await app.inject({
        method: 'POST',
        url: deliveries.allocate,
        headers: { authorization: `Bearer ${manila.megaGatewayToken}` },
        body: {
          sectorId: selectedManilaSector.id,
          vehicleId: selectedManilaVehicle.id
        }
      })
      const body = response.json()

      expect(response.statusCode).toBe(201)
      expect(body.message).toBe('Delivery allocated successfully.')

      // Capacity & Threshold Assertions
      expect(body.data.status).toBe('PARTIAL')
      expect(body.data.displayBar).toBeDefined()
      expect(body.data.totalParcels).toBe(1)
      expect(body.data.totalDeclaredValue).toBeDefined()

      // Metrics Assertions
      expect(body.data.metrics).toMatchObject({
        totalWeightGrams: 2000,
        currentCbm: 0.0075,
        utilizationPercentage: expect.any(Number)
      })

      // Sector & Parcels Relations Assertions
      expect(body.data.sector).toMatchObject({
        id: selectedManilaSector.id,
        code: selectedManilaSector.code,
        facilityId: manila.id
      })

      expect(body.data.parcels).toHaveLength(1)
      expect(body.data.parcels[0]).toMatchObject({
        weightGrams: 2000,
        calculatedCbm: 0.0075,
        destinationSectorId: selectedManilaSector.id
      })
    })

    test('GET /deliveries/create (Create)', async () => {
      const response = await app.inject({
        method: 'GET',
        url: deliveries.create,
        headers: { authorization: `Bearer ${manila.megaGatewayToken}` }
      })
      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Delivery options retrieved successfully.')
      expect(body.data).toHaveProperty('sectors')
      expect(body.data).toHaveProperty('availableMotorcycles')
      expect(body.data).toHaveProperty('availableCouriers')

      expect(Array.isArray(body.data.sectors)).toBe(true)
      expect(body.data.sectors[0]).toHaveProperty('id')
      expect(body.data.sectors[0]).toHaveProperty('code')

      expect(Array.isArray(body.data.availableMotorcycles)).toBe(true)

      expect(Array.isArray(body.data.availableCouriers)).toBe(true)
    })

    test('POST /deliveries (Store): successfully creates a delivery, schedules transport, and links parcels', async () => {
      await createParcel(app, {
        originFacilityId: marikina.id,
        currentFacilityId: manila.id,
        destinationFacilityId: manila.id,
        originSectorId: selectedMarikinaSector.id,
        currentSectorId: selectedManilaSector.id,
        destinationSectorId: selectedManilaSector.id,
        handoffType: HandoffType.CourierPickup,
        status: ParcelStatus.Offloaded,
        weightGrams: 2000,
        calculatedCbm: 0.0075
      })

      const payload = {
        sectorId: selectedManilaSector.id,
        vehicleId: selectedManilaVehicle.id,
        courierId: selectedManilaCourier.id,
        scheduledTime: new Date().toISOString()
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

      expect(body.data.delivery.code).toMatch(/^DLV-\d{8}-\d{3}$/)
      expect(body.data.delivery.status).toBe(DeliveryStatus.Scheduled)
      expect(body.data.delivery.sector).toBeDefined()

      expect(body.data.delivery.fleetTransport).toBeDefined()
      expect(body.data.delivery.fleetTransport.route).toBeDefined()

      expect(body.data.totalWeightGrams).toBe(2000)
      expect(body.data.totalVolumeCbm).toBe(0.0075)
      expect(body.data.totalDeclaredValue).toBe('500')
      expect(body.data.totalParcels).toBe(1)

      const dbDelivery = await app.prisma.delivery.findUnique({
        where: { code: body.data.delivery.code },
        include: { parcels: true, fleetTransport: true, logs: true }
      })

      expect(dbDelivery).not.toBeNull()
      expect(dbDelivery?.parcels).toHaveLength(1)

      expect(dbDelivery?.logs).toHaveLength(1)
      expect(dbDelivery?.logs[0]).toMatchObject({
        status: DeliveryStatus.Scheduled,
        description: expect.any(String)
      })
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
          status: DeliveryStatus.Completed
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
          totalWeightGrams: 1000,
          totalVolumeCbm: 0.001
        }
      })

      const updatePayload = {
        totalWeightGrams: 3000,
        totalVolumeCbm: 0.006,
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
      expect(body.data.totalWeightGrams).toBe(3000)
      expect(body.data.totalVolumeCbm).toBe(0.006)
      expect(body.data.status).toBe(DeliveryStatus.Distributing)

      const dbDelivery = await app.prisma.delivery.findUnique({
        where: { code: delivery.code },
        include: { logs: true }
      })
      expect(dbDelivery?.totalWeightGrams).toBe(3000)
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
          totalWeightGrams: 1000,
          totalVolumeCbm: 0.001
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

      const dbDeliveryLogs = await app.prisma.deliveryLog.findMany({
        where: { deliveryId: delivery.id }
      })
      expect(dbDeliveryLogs).toHaveLength(0)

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
          totalWeightGrams: 1000,
          totalVolumeCbm: 0.001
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

      const dbDelivery = await app.prisma.delivery.findUniqueOrThrow({
        where: { id: delivery.id },
        include: { logs: { orderBy: { recordedAt: 'desc' } } }
      })

      expect(dbDelivery.logs[0].status).toBe(DeliveryStatus.Distributing)
      expect(dbDelivery.logs[0].description).toBeDefined()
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
            totalWeightGrams: 1000,
            totalVolumeCbm: 0.001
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

        const dbDelivery = await app.prisma.delivery.findUniqueOrThrow({
          where: { id: delivery.id },
          include: { logs: { orderBy: { recordedAt: 'desc' } } }
        })

        expect(dbDelivery.logs[0].status).toBe(DeliveryStatus.Completed)
        expect(dbDelivery.logs[0].description).toBeDefined()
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
            totalWeightGrams: 1000,
            totalVolumeCbm: 0.001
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
            totalWeightGrams: 1000,
            totalVolumeCbm: 0.001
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
          totalWeightGrams: 1000,
          totalVolumeCbm: 0.001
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

      const dbDelivery = await app.prisma.delivery.findUniqueOrThrow({
        where: { id: delivery.id },
        include: { logs: { orderBy: { recordedAt: 'desc' } } }
      })

      expect(dbDelivery.logs[0].status).toBe(DeliveryStatus.Cancelled)
      expect(dbDelivery.logs[0].description).toBeDefined()
    })
  })
})
