import {
  FleetTransportType,
  HandoffType,
  ContainerStatus,
  ParcelStatus,
  ShippingServiceType,
  SortingBatchStatus,
  UserRole,
  NetworkLeg,
  PhysicalVehicle,
  Sector,
  User,
  Barangay,
  Container,
  ManifestStatus
} from '@prisma/client'
import { FastifyInstance } from 'fastify'
import { beforeEach, describe, expect, test } from 'vitest'
import { createClient } from '#factory/client.factory.js'
import { generateTrackingNumbers } from '#modules/tracking-numbers/service.js'
import { calculateDigest, decryptSecret } from '#commons/utils/crypto.js'
import { seedMasterInfrustructure } from '../../prisma/seeders/tests/master-infrastructure-tests.seed.js'
import { adminParcels, clientParcels, parcels } from '#modules/parcels/paths.js'
import { createUser } from '#factory/user.factory.js'
import { createCourier, createParcel } from '#factory'
import { createManifest } from '#factory/manifest.factory.js'
import crypto from 'crypto'
import { sortingBatches } from '#modules/sorting-batches/paths.js'
import { fleetTransports } from '#modules/fleet-transports/paths.js'
import {
  infrastructureMarMnl,
  LocalBranchFacilityData,
  MegaGatewayFacilityData
} from '#factory/infrastructure.factory.js'
import { createContainerBarcode } from '#factory/containers.factory.js'
import { containerBarcodes } from '#modules/containers/paths/container-barcode.path.js'
import { generateDeliveryCode } from '#modules/deliveries/service.js'
import { generateLinehaulCode } from '#modules/linehaul/service.js'

describe('Parcel Domain', () => {
  let app: FastifyInstance
  let marikina: LocalBranchFacilityData
  let selectedMarikinaSector: Sector
  let selectedMarikinaVehicle: PhysicalVehicle
  let selectedMarikinaContainerForManila: Container
  let selectedMarikinaCourier: User
  let selectedMarikinaBarangaySector: Barangay
  let networkLeg: NetworkLeg
  let manila: MegaGatewayFacilityData
  let selectedManilaSector: Sector
  let selectedManilaBarangaySector: Barangay
  let headers: Record<string, string> = {}

  beforeEach(async () => {
    app = globalThis.app

    const { originFacility, destinationFacility, networkLegRoute } =
      await infrastructureMarMnl(app)

    marikina = originFacility
    selectedMarikinaSector = originFacility.localBranchSector
    selectedMarikinaBarangaySector =
      originFacility.localBranchSector.barangays[0]
    selectedMarikinaVehicle = originFacility.vehicles[0]
    selectedMarikinaContainerForManila = originFacility.containersForManila[0]
    selectedMarikinaCourier = originFacility.couriers[0]
    networkLeg = networkLegRoute

    manila = destinationFacility
    selectedManilaSector = destinationFacility.megaGatewaySector
    selectedManilaBarangaySector =
      destinationFacility.megaGatewaySector.barangays[0]
    headers = { authorization: `Bearer ${originFacility.localBranchToken}` }
  })

  describe('4 Ways to Create Parcels', () => {
    test('a parcel can be booked by system: Ecommerce Client Vendor (sender) - HandoffType [SenderDropoff]', async () => {
      const client = await createClient(app, { name: 'Laravel E-Commerce' })
      const plainTextSecret = decryptSecret(client.apiSecret)

      // Sender (Store) (Origin) using seedData
      const store = await app.prisma.store.create({
        data: {
          clientId: client.id,
          externalFacilityId: 1,
          name: 'Laravel E-Commerce - Manila',
          contactNumber: '09171234567',
          streetAddress: 'Block 5 Lot 12, Muzon',
          barangayId: selectedMarikinaBarangaySector.id
        }
      })

      await app.prisma.$executeRaw`
        UPDATE "stores"
        SET location = ST_SetSRID(ST_MakePoint(120.9706452, 14.6235001), 4326)
        WHERE id = ${store.id}
      `

      const payload = {
        storeId: store.id,
        shippingServiceType: ShippingServiceType.R,
        weightGrams: 1500,
        lengthCm: 20,
        widthCm: 15,
        heightCm: 10,
        declaredValue: 500,
        recipientName: 'Maria Clara',
        recipientPhone: '09189876543',
        recipientAddress: '123 Barangka St',
        recipientBarangayId: selectedManilaBarangaySector.id,
        recipientCoordinates: {
          lng: 121.0821671,
          lat: 14.6327704
        }
      }

      // Compute HMAC signature required by client-signature-auth middleware
      const rawBodyString = JSON.stringify(payload)
      const signature = crypto
        .createHash('md5')
        .update(rawBodyString + plainTextSecret, 'utf8')
        .digest('base64')

      const response = await app.inject({
        method: 'POST',
        url: clientParcels.store,
        headers: {
          'x-api-key': client.apiKey,
          'x-signature': signature
        },
        body: payload
      })

      const body = response.json()

      expect(response.statusCode).toBe(201)
      expect(body.message).toBe('Parcel created successfully.')
      expect(body.data).toMatchObject({
        storeId: store.id,
        customerId: null,
        /**
         * This needs an endpoint or I think we have to do Webhook
         * - because the trigger is on the side of Ecommerce because the system might have to do update and side effects
         * - - then do the webhook
         * - - - webhook is when you make a server api call then wait for its response. this response might take a while. and this response
         * - - - - needs a hook as bridge to know where to show up.
         * - if the customer simply changes a status why not make a clientAuth? middleware
         */
        handoffType: HandoffType.Undecided,
        status: ParcelStatus.Booked,
        originSectorId: selectedMarikinaSector.id,
        destinationSectorId: selectedManilaSector.id,
        originFacilityId: marikina.id,
        destinationFacilityId: manila.id,
        calculatedCbm: 0.003,
        recipientName: 'Maria Clara',
        recipientBarangayId: selectedManilaBarangaySector.id,
        recipientCoordinates: {
          lng: payload.recipientCoordinates.lng,
          lat: payload.recipientCoordinates.lat
        }
      })
      expect(body.data.trackingNumber).toBeTruthy()

      const savedParcel = await app.prisma.parcel.findUnique({
        where: { id: body.data.id },
        include: { parcelLogs: true }
      })

      expect(savedParcel).not.toBeNull()
      expect(savedParcel?.parcelLogs).toHaveLength(1)
    })

    test('a parcel can be booked by system: Ecommerce Client Vendor (sender) - HandoffType [CourierPickup]', async () => {
      const client = await createClient(app, { name: 'Laravel E-Commerce' })
      const plainTextSecret = decryptSecret(client.apiSecret)

      // Sender (Store) (Origin) using seedData
      const store = await app.prisma.store.create({
        data: {
          clientId: client.id,
          externalFacilityId: 1,
          name: 'Laravel E-Commerce - Manila',
          contactNumber: '09171234567',
          streetAddress: 'Block 5 Lot 12, Muzon',
          barangayId: selectedMarikinaBarangaySector.id
        }
      })

      await app.prisma.$executeRaw`
        UPDATE "stores"
        SET location = ST_SetSRID(ST_MakePoint(120.9706452, 14.6235001), 4326)
        WHERE id = ${store.id}
      `

      const payload = {
        storeId: store.id,
        handoffType: HandoffType.CourierPickup,
        shippingServiceType: ShippingServiceType.R,
        weightGrams: 1500,
        lengthCm: 20,
        widthCm: 15,
        heightCm: 10,
        declaredValue: 500,
        recipientName: 'Maria Clara',
        recipientPhone: '09189876543',
        recipientAddress: '123 Barangka St',
        recipientBarangayId: selectedManilaBarangaySector.id,
        recipientCoordinates: {
          lng: 121.0821671,
          lat: 14.6327704
        }
      }

      // Compute HMAC signature for client signature auth middleware
      const rawBodyString = JSON.stringify(payload)
      const signature = crypto
        .createHash('md5')
        .update(rawBodyString + plainTextSecret, 'utf8')
        .digest('base64')

      const response = await app.inject({
        method: 'POST',
        url: clientParcels.store,
        headers: {
          'x-api-key': client.apiKey,
          'x-signature': signature
        },
        body: payload
      })

      const body = response.json()

      expect(response.statusCode).toBe(201)
      expect(body.message).toBe('Parcel created successfully.')
      expect(body.data).toMatchObject({
        storeId: store.id,
        customerId: null,
        handoffType: HandoffType.CourierPickup,
        status: ParcelStatus.Booked,
        originSectorId: selectedMarikinaSector.id,
        destinationSectorId: selectedManilaSector.id,
        originFacilityId: marikina.id,
        destinationFacilityId: manila.id,
        calculatedCbm: 0.003,
        recipientName: 'Maria Clara',
        recipientBarangayId: selectedManilaBarangaySector.id,
        recipientCoordinates: {
          lng: payload.recipientCoordinates.lng,
          lat: payload.recipientCoordinates.lat
        }
      })
      expect(body.data.trackingNumber).toBeTruthy()

      const savedParcel = await app.prisma.parcel.findUnique({
        where: { id: body.data.id },
        include: { parcelLogs: true }
      })

      expect(savedParcel).not.toBeNull()
      expect(savedParcel?.parcelLogs).toHaveLength(1)
    })

    test('a parcel can be booked by admin: Customer Platform (sender) [WalkIn] - HandoffType [SenderDropoff]', async () => {
      const { user } = await createUser(app, UserRole.Customer)

      // This is used for the Admin to be able to select the Customer on the dropdown
      // Customer fills out a paper form
      const customer = await app.prisma.customer.create({
        data: {
          userId: user.id,
          contactNumber: '09171234567',
          streetAddress: 'Block 5 Lot 12, Muzon',
          barangayId: selectedMarikinaBarangaySector.id
        }
      })

      const payload = {
        customerId: customer.id,
        handoffType: HandoffType.SenderDropoff,
        shippingServiceType: ShippingServiceType.R,
        weightGrams: 1500,
        lengthCm: 20,
        widthCm: 15,
        heightCm: 10,
        declaredValue: 500,
        recipientName: 'Maria Clara',
        recipientPhone: '09189876543',
        recipientAddress: '123 Barangka St',
        recipientBarangayId: selectedManilaBarangaySector.id
      }

      const response = await app.inject({
        method: 'POST',
        url: adminParcels.store,
        headers,
        body: payload
      })

      const body = response.json()

      expect(response.statusCode).toBe(201)
      expect(body.message).toBe('Parcel created successfully.')
      expect(body.data).toMatchObject({
        customerId: customer.id,
        storeId: null,
        handoffType: HandoffType.SenderDropoff,
        status: ParcelStatus.ArrivedAtOriginHub,
        originSectorId: selectedMarikinaSector.id,
        destinationSectorId: selectedManilaSector.id,
        originFacilityId: marikina.id,
        destinationFacilityId: manila.id,
        calculatedCbm: 0.003, // (20 * 15 * 10) / 1_000_000
        recipientName: 'Maria Clara',
        recipientBarangayId: selectedManilaBarangaySector.id
      })
      expect(body.data.trackingNumber).toBeTruthy()

      const savedParcel = await app.prisma.parcel.findUnique({
        where: { id: body.data.id },
        include: { parcelLogs: true }
      })

      expect(savedParcel).not.toBeNull()
      expect(savedParcel?.parcelLogs).toHaveLength(1)
    })

    test('a parcel can be booked by customer: Customer Platform (sender) [WalkIn] - HandoffType [CourierPickup]', async () => {
      const { user } = await createUser(app, UserRole.Customer)

      // Sender (Existing Customer) (Origin) using seedData
      const customer = await app.prisma.customer.create({
        data: {
          userId: user.id,
          contactNumber: '09171234567',
          streetAddress: 'Block 5 Lot 12, Muzon',
          barangayId: selectedMarikinaBarangaySector.id
        }
      })

      const payload = {
        customerId: customer.id,
        handoffType: HandoffType.CourierPickup,
        shippingServiceType: ShippingServiceType.R,
        weightGrams: 1500,
        lengthCm: 20,
        widthCm: 15,
        heightCm: 10,
        declaredValue: 500,
        recipientName: 'Maria Clara',
        recipientPhone: '09189876543',
        recipientAddress: '123 Barangka St',
        recipientBarangayId: selectedManilaBarangaySector.id
      }

      const response = await app.inject({
        method: 'POST',
        url: parcels.store,
        headers,
        body: payload
      })

      const body = response.json()

      expect(response.statusCode).toBe(201)
      expect(body.message).toBe('Parcel created successfully.')
      expect(body.data).toMatchObject({
        customerId: customer.id,
        storeId: null,
        handoffType: HandoffType.CourierPickup,
        status: ParcelStatus.ReadyForPickup,
        originSectorId: selectedMarikinaSector.id,
        destinationSectorId: selectedManilaSector.id,
        originFacilityId: marikina.id,
        destinationFacilityId: manila.id,
        calculatedCbm: 0.003,
        recipientName: 'Maria Clara',
        recipientBarangayId: selectedManilaBarangaySector.id
      })
      expect(body.data.trackingNumber).toBeTruthy()

      const savedParcel = await app.prisma.parcel.findUnique({
        where: { id: body.data.id },
        include: { parcelLogs: true }
      })

      expect(savedParcel).not.toBeNull()
      expect(savedParcel?.parcelLogs).toHaveLength(1)
    })
  })

  describe('Parcel Domain - Lifecycle State Machine Transitions', () => {
    describe('State Transition: ReadyForPickup', () => {
      describe('State Transition: ReadyForPickup (E-Commerce Vendor Trigger)', () => {
        test('PATCH /api/v1/parcels/:trackingNumber/ready-for-pickup: successfully transitions a Booked parcel to ReadyForPickup when triggered by E-Commerce merchant', async () => {
          const client = await app.prisma.client.create({
            data: {
              name: 'GadgetHub PH',
              apiKey: 'test-api-key-123',
              apiSecret: 'test-secret',
              webhookUrl: 'https://example.com/webhook',
              webhookSecret: 'wh-secret'
            }
          })

          const parcel = await createParcel(app, {
            clientId: client.id,
            status: ParcelStatus.Booked,
            originSectorId: selectedMarikinaSector.id,
            destinationSectorId: selectedManilaSector.id,
            originFacilityId: marikina.id,
            destinationFacilityId: manila.id
          })

          const response = await app.inject({
            method: 'PATCH',
            url: parcels.readyForPickup(parcel.trackingNumber),
            headers: { 'x-api-key': client.apiKey }
          })

          const body = response.json()

          expect(response.statusCode).toBe(200)
          expect(body.message).toBe(
            'Parcel marked as ready for pickup successfully.'
          )
          expect(body.data.status).toBe(ParcelStatus.ReadyForPickup)

          const dbParcel = await app.prisma.parcel.findUniqueOrThrow({
            where: { id: parcel.id },
            include: { parcelLogs: { orderBy: { createdAt: 'desc' } } }
          })

          expect(dbParcel.status).toBe(ParcelStatus.ReadyForPickup)
          expect(dbParcel.parcelLogs[0].status).toBe(
            ParcelStatus.ReadyForPickup
          )
        })
      })

      describe('State Transition: ReadyForPickup (Parcel Creation Handoff: Customer Platform - Courier Pickup Trigger)', () => {
        test('POST /api/v1/parcels: successfully creates a customer parcel with CourierPickup handoff initialized at ReadyForPickup', async () => {
          const { user } = await createUser(app, UserRole.Customer)

          const customer = await app.prisma.customer.create({
            data: {
              userId: user.id,
              contactNumber: '09171234567',
              streetAddress: 'Block 5 Lot 12, Muzon',
              barangayId: selectedMarikinaBarangaySector.id
            }
          })

          const payload = {
            customerId: customer.id,
            handoffType: HandoffType.CourierPickup,
            shippingServiceType: ShippingServiceType.R,
            weightGrams: 1500,
            lengthCm: 20,
            widthCm: 15,
            heightCm: 10,
            declaredValue: 500,
            recipientName: 'Maria Clara',
            recipientPhone: '09189876543',
            recipientAddress: '123 Barangka St',
            recipientBarangayId: selectedManilaBarangaySector.id
          }

          const response = await app.inject({
            method: 'POST',
            url: parcels.store,
            headers,
            body: payload
          })

          const body = response.json()

          expect(response.statusCode).toBe(201)
          expect(body.message).toBe('Parcel created successfully.')
          expect(body.data).toMatchObject({
            customerId: customer.id,
            storeId: null,
            handoffType: HandoffType.CourierPickup,
            status: ParcelStatus.ReadyForPickup,
            originSectorId: selectedMarikinaSector.id,
            destinationSectorId: selectedManilaSector.id,
            originFacilityId: marikina.id,
            destinationFacilityId: manila.id,
            calculatedCbm: 0.003,
            recipientName: 'Maria Clara',
            recipientBarangayId: selectedManilaBarangaySector.id
          })
          expect(body.data.trackingNumber).toBeTruthy()

          const savedParcel = await app.prisma.parcel.findUnique({
            where: { id: body.data.id },
            include: { parcelLogs: true }
          })
          expect(savedParcel).not.toBeNull()
          expect(savedParcel?.parcelLogs).toHaveLength(1)
        })
      })
    })

    describe('State Transition: PickUp', () => {
      test('PATCH /api/v1/parcels/:trackingNumber/pick-up: successfully transitions a ReadyForPickup parcel to PickUp', async () => {
        const { courier } = await createCourier(app, {
          currentFacilityId: marikina.id
        })

        const { parcelIds } = await createManifest(app, {
          facilityId: marikina.id,
          manifestOverrides: {
            status: ManifestStatus.Accumulating
          },
          parcelOverrides: {
            status: ParcelStatus.ReadyForPickup,
            originSectorId: selectedMarikinaSector.id,
            destinationSectorId: selectedManilaSector.id,
            originFacilityId: marikina.id,
            destinationFacilityId: manila.id,
            parcelAmount: 1
          },
          fleetTransportOverrides: { courierId: courier.id }
        })

        const parcel = await app.prisma.parcel.findUniqueOrThrow({
          where: { id: parcelIds[0] }
        })

        const response = await app.inject({
          method: 'PATCH',
          url: parcels.pickUp(parcel.trackingNumber),
          headers
        })

        const body = response.json()

        expect(response.statusCode).toBe(200)
        expect(body.message).toBe('Parcel picked up successfully.')
        expect(body.data.status).toBe(ParcelStatus.PickedUp)

        const dbParcel = await app.prisma.parcel.findUniqueOrThrow({
          where: { id: parcel.id },
          include: { parcelLogs: { orderBy: { createdAt: 'desc' } } }
        })

        expect(dbParcel.status).toBe(ParcelStatus.PickedUp)
        expect(dbParcel.parcelLogs[0].status).toBe(ParcelStatus.PickedUp)
      })

      test('PATCH /api/v1/parcels/:trackingNumber/pick-up: blocks invalid transition from illegal states', async () => {
        const parcel = await createParcel(app, {
          status: ParcelStatus.Delivered,
          originSectorId: selectedMarikinaSector.id,
          destinationSectorId: selectedManilaSector.id,
          originFacilityId: marikina.id,
          destinationFacilityId: manila.id
        })

        const response = await app.inject({
          method: 'PATCH',
          url: parcels.pickUp(parcel.trackingNumber),
          headers
        })

        expect(response.statusCode).toBeGreaterThanOrEqual(400)

        const dbParcel = await app.prisma.parcel.findUniqueOrThrow({
          where: { id: parcel.id }
        })
        expect(dbParcel.status).toBe(ParcelStatus.Delivered)
      })
    })

    describe('State Transition: ArrivedAtOriginHub ; Triggered By: Manifest Arrive Endpoint', () => {
      test('PATCH /api/v1/fleet-transports/:id/arrive: successfully transitions attached PickUp parcels to ArrivedAtOriginHub', async () => {
        const { fleetTransport, parcelIds } = await createManifest(app, {
          parcelOverrides: {
            parcelAmount: 1,
            originFacilityId: marikina.id,
            destinationFacilityId: manila.id,
            status: ParcelStatus.ArrivedAtOriginHub
          },
          fleetTransportOverrides: {
            courierId: selectedMarikinaCourier.id,
            scheduledFor: FleetTransportType.Manifest,
            dispatchedAt: new Date() // Already dispatched
          }
        })

        const response = await app.inject({
          method: 'PATCH',
          url: fleetTransports.arrive(fleetTransport.id),
          headers
        })

        const body = response.json()

        expect(response.statusCode).toBe(200)
        expect(body.data.arrivedAt).not.toBeNull()

        const dbTransport = await app.prisma.fleetTransport.findUniqueOrThrow({
          where: { id: fleetTransport.id }
        })
        expect(dbTransport.arrivedAt).not.toBeNull()

        const dbParcel = await app.prisma.parcel.findUniqueOrThrow({
          where: { id: parcelIds[0] },
          include: { parcelLogs: { orderBy: { createdAt: 'desc' } } }
        })

        expect(dbParcel.status).toBe(ParcelStatus.ArrivedAtOriginHub)
        expect(dbParcel.parcelLogs[0].status).toBe(
          ParcelStatus.ArrivedAtOriginHub
        )
      })
    })

    describe('State Transition: Offloaded', () => {
      test('PATCH /api/v1/parcels/:trackingNumber/offload: successfully transitions an ArrivedAtOriginHub parcel to Offloaded', async () => {
        const parcel = await createParcel(app, {
          status: ParcelStatus.ArrivedAtOriginHub,
          originSectorId: selectedMarikinaSector.id,
          destinationSectorId: selectedManilaSector.id,
          originFacilityId: marikina.id,
          destinationFacilityId: manila.id,
          currentFacilityId: marikina.id
        })

        const response = await app.inject({
          method: 'PATCH',
          url: parcels.offload(parcel.trackingNumber),
          headers
        })

        const body = response.json()

        expect(response.statusCode).toBe(200)
        expect(body.message).toBe('Parcel offloaded successfully.')
        expect(body.data.status).toBe(ParcelStatus.Offloaded)

        const dbParcel = await app.prisma.parcel.findUniqueOrThrow({
          where: { id: parcel.id },
          include: { parcelLogs: { orderBy: { createdAt: 'desc' } } }
        })

        expect(dbParcel.status).toBe(ParcelStatus.Offloaded)
        expect(dbParcel.parcelLogs[0].status).toBe(ParcelStatus.Offloaded)
      })

      test('PATCH /api/v1/parcels/:trackingNumber/offload: blocks invalid transition from illegal states', async () => {
        const parcel = await createParcel(app, {
          status: ParcelStatus.Booked,
          originSectorId: selectedMarikinaSector.id,
          destinationSectorId: selectedManilaSector.id,
          originFacilityId: marikina.id,
          destinationFacilityId: manila.id
        })

        const response = await app.inject({
          method: 'PATCH',
          url: parcels.offload(parcel.trackingNumber),
          headers
        })

        expect(response.statusCode).toBeGreaterThanOrEqual(400)

        const dbParcel = await app.prisma.parcel.findUniqueOrThrow({
          where: { id: parcel.id }
        })
        expect(dbParcel.status).toBe(ParcelStatus.Booked)
      })
    })

    describe('State Transition: Sorting', () => {
      describe('State Transition: Sorting (Sorting Machine Trigger)', () => {
        test('POST /api/v1/sorting-batches/tunnel-scan: successfully triggers parcel Sorting via automated scanner tunnel', async () => {
          const sortingBatch = await app.prisma.sortingBatch.create({
            data: {
              code: 'SB-20261005-001',
              facilityId: marikina.id,
              status: SortingBatchStatus.Active,
              cutOffTime: new Date()
            }
          })

          await createContainerBarcode(app, {
            containerId: selectedMarikinaContainerForManila.id,
            sortingBatchId: sortingBatch.id
          })

          const parcel = await createParcel(app, {
            status: ParcelStatus.Offloaded,
            originSectorId: selectedMarikinaSector.id,
            destinationSectorId: selectedManilaSector.id,
            originFacilityId: marikina.id,
            destinationFacilityId: manila.id,
            currentFacilityId: marikina.id
          })

          const response = await app.inject({
            method: 'POST',
            url: sortingBatches.tunnelScan(parcel.trackingNumber),
            headers,
            body: {
              trackingNumber: parcel.trackingNumber
            }
          })

          const body = response.json()

          expect(response.statusCode).toBe(200)
          expect(body.message).toBe(
            'Sorting Batch Parcel scanned successfully.'
          )
          expect(body.data.tunnelSensorStatus).toBe('SUCCESS')

          const dbParcel = await app.prisma.parcel.findUniqueOrThrow({
            where: { id: parcel.id },
            include: {
              parcelLogs: { orderBy: { createdAt: 'desc' } },
              auditLog: true
            }
          })

          expect(dbParcel.status).toBe(ParcelStatus.Bagged)
          expect(dbParcel.containerBarcodeId).not.toBeNull()
          expect(dbParcel.auditLog).not.toBeNull()
          expect(dbParcel.parcelLogs[0].status).toBe(ParcelStatus.Bagged)
          expect(dbParcel.parcelLogs[1].status).toBe(ParcelStatus.Sorting)
          expect(dbParcel.parcelLogs[1].description).toContain(
            'Automated scanner tunnel audit'
          )
        })
      })
    })

    describe('State Transition: Bagged', () => {
      describe('State Transition: Bagged (Sorting Machine Trigger)', () => {
        test('POST /api/v1/sorting-batches/tunnel-scan: automatically transitions parcels to Bagged when master bag capacity rollover occurs', async () => {
          const sortingBatch = await app.prisma.sortingBatch.create({
            data: {
              code: 'SB-20261005-002',
              facilityId: marikina.id,
              status: SortingBatchStatus.Active,
              cutOffTime: new Date()
            }
          })

          // Create an active Master Bag that is ALREADY at max capacity limit (e.g., 50 parcels or max weight)
          // so the next scan instantly triggers bag rollover
          const activeContainerBarcode = await createContainerBarcode(app, {
            code: 'MB-20261005-FULL',
            sortingBatchId: sortingBatch.id,
            status: ContainerStatus.Open,
            totalParcels: 50 // Triggering max parcel limit rollover
          })

          const parcel = await createParcel(app, {
            status: ParcelStatus.Offloaded,
            originSectorId: selectedMarikinaSector.id,
            destinationSectorId: selectedManilaSector.id,
            originFacilityId: marikina.id,
            destinationFacilityId: manila.id,
            currentFacilityId: marikina.id
          })

          const response = await app.inject({
            method: 'POST',
            url: sortingBatches.tunnelScan(parcel.trackingNumber),
            headers,
            body: {
              trackingNumber: parcel.trackingNumber
            }
          })

          const body = response.json()

          expect(response.statusCode).toBe(200)
          expect(body.data.tunnelSensorStatus).toBe('SUCCESS')

          const dbContainerBarcode =
            await app.prisma.containerBarcode.findUniqueOrThrow({
              where: { id: activeContainerBarcode.id }
            })
          expect(dbContainerBarcode.status).toBe(ContainerStatus.Full)

          const dbParcel = await app.prisma.parcel.findUniqueOrThrow({
            where: { id: parcel.id },
            include: { parcelLogs: { orderBy: { createdAt: 'desc' } } }
          })

          expect(dbParcel.status).toBe(ParcelStatus.Bagged)
        })

        describe('State Transition: Bagged (Staff Trigger)', () => {
          test('PATCH /api/v1/master-bags/:code/seal: successfully transitions consolidated parcels to Bagged when staff seals a Master Bag', async () => {
            const sortingBatch = await app.prisma.sortingBatch.create({
              data: {
                code: 'SB-20261005-003',
                facilityId: marikina.id,
                status: SortingBatchStatus.Active,
                cutOffTime: new Date()
              }
            })

            const activeContainerBarcode = await createContainerBarcode(app, {
              code: 'MB-STAFF-001',
              containerId: selectedMarikinaContainerForManila.id,
              sortingBatchId: sortingBatch.id,
              status: ContainerStatus.Open
            })

            const parcel = await createParcel(app, {
              status: ParcelStatus.Bagged,
              containerBarcodeId: activeContainerBarcode.id,
              originSectorId: selectedMarikinaSector.id,
              destinationSectorId: selectedManilaSector.id,
              originFacilityId: marikina.id,
              destinationFacilityId: manila.id,
              currentFacilityId: marikina.id
            })

            const response = await app.inject({
              method: 'PATCH',
              url: containerBarcodes.seal(activeContainerBarcode.id),
              headers
            })

            expect(response.statusCode).toBe(200)

            const dbParcel = await app.prisma.parcel.findUniqueOrThrow({
              where: { id: parcel.id },
              include: { parcelLogs: { orderBy: { createdAt: 'desc' } } }
            })

            expect(dbParcel.status).toBe(ParcelStatus.Bagged)
            expect(dbParcel.parcelLogs[0].status).toBe(ParcelStatus.Bagged)
          })
        })
      })
    })

    describe('State Transition: InCargo', () => {
      test('PATCH /api/v1/parcels/:trackingNumber/in-cargo: successfully transitions a Bagged parcel to InCargo', async () => {
        const parcel = await createParcel(app, {
          status: ParcelStatus.Bagged,
          originSectorId: selectedMarikinaSector.id,
          destinationSectorId: selectedManilaSector.id,
          originFacilityId: marikina.id,
          destinationFacilityId: manila.id,
          currentFacilityId: marikina.id
        })

        const response = await app.inject({
          method: 'PATCH',
          url: parcels.inCargo(parcel.trackingNumber),
          headers
        })

        const body = response.json()

        expect(response.statusCode).toBe(200)
        expect(body.message).toBe('Parcel loaded into cargo successfully.')
        expect(body.data.status).toBe(ParcelStatus.InCargo)

        const dbParcel = await app.prisma.parcel.findUniqueOrThrow({
          where: { id: parcel.id },
          include: { parcelLogs: { orderBy: { createdAt: 'desc' } } }
        })

        expect(dbParcel.status).toBe(ParcelStatus.InCargo)
        expect(dbParcel.parcelLogs[0].status).toBe(ParcelStatus.InCargo)
      })

      test('PATCH /api/v1/parcels/:trackingNumber/in-cargo: blocks invalid transition from illegal states', async () => {
        const parcel = await createParcel(app, {
          status: ParcelStatus.Booked,
          originSectorId: selectedMarikinaSector.id,
          destinationSectorId: selectedManilaSector.id,
          originFacilityId: marikina.id,
          destinationFacilityId: manila.id
        })

        const response = await app.inject({
          method: 'PATCH',
          url: parcels.inCargo(parcel.trackingNumber),
          headers
        })

        expect(response.statusCode).toBeGreaterThanOrEqual(400)

        const dbParcel = await app.prisma.parcel.findUniqueOrThrow({
          where: { id: parcel.id }
        })
        expect(dbParcel.status).toBe(ParcelStatus.Booked)
      })
    })

    describe('State Transition: DroppedAtOriginHub', () => {
      test('PATCH /api/v1/parcels/:trackingNumber/dropped-at-origin-hub: successfully transitions a Booked parcel to DroppedAtOriginHub', async () => {
        const parcel = await createParcel(app, {
          status: ParcelStatus.Booked,
          originSectorId: selectedMarikinaSector.id,
          destinationSectorId: selectedManilaSector.id,
          originFacilityId: marikina.id,
          destinationFacilityId: manila.id
        })

        const response = await app.inject({
          method: 'PATCH',
          url: parcels.droppedAtOriginHub(parcel.trackingNumber),
          headers
        })

        const body = response.json()

        expect(response.statusCode).toBe(200)
        expect(body.message).toBe('Parcel dropped at origin hub successfully.')
        expect(body.data.status).toBe(ParcelStatus.DroppedAtOriginHub)

        const dbParcel = await app.prisma.parcel.findUniqueOrThrow({
          where: { id: parcel.id },
          include: { parcelLogs: { orderBy: { createdAt: 'desc' } } }
        })

        expect(dbParcel.status).toBe(ParcelStatus.DroppedAtOriginHub)
        expect(dbParcel.parcelLogs[0].status).toBe(
          ParcelStatus.DroppedAtOriginHub
        )
      })

      test('PATCH /api/v1/parcels/:trackingNumber/dropped-at-origin-hub: blocks invalid transition from illegal states', async () => {
        const parcel = await createParcel(app, {
          status: ParcelStatus.Delivered,
          originSectorId: selectedMarikinaSector.id,
          destinationSectorId: selectedManilaSector.id,
          originFacilityId: marikina.id,
          destinationFacilityId: manila.id
        })

        const response = await app.inject({
          method: 'PATCH',
          url: parcels.droppedAtOriginHub(parcel.trackingNumber),
          headers
        })

        expect(response.statusCode).toBeGreaterThanOrEqual(400)

        const dbParcel = await app.prisma.parcel.findUniqueOrThrow({
          where: { id: parcel.id }
        })
        expect(dbParcel.status).toBe(ParcelStatus.Delivered)
      })
    })

    describe('State Transition: DepartedFromOriginHub ; Triggered By: Fleet Transport Linehaul Dispatch Endpoint', () => {
      test('PATCH /api/v1/fleet-transports/:id/dispatch: successfully transitions InCargo parcels to DepartedFromOriginHub upon transport dispatch', async () => {
        const parcel = await createParcel(app, {
          status: ParcelStatus.InCargo,
          originSectorId: selectedMarikinaSector.id,
          destinationSectorId: selectedManilaSector.id,
          originFacilityId: marikina.id,
          currentFacilityId: marikina.id,
          destinationFacilityId: manila.id
        })

        const fleetTransport = await app.prisma.fleetTransport.create({
          data: {
            facilityId: marikina.id,
            vehicleId: selectedMarikinaVehicle.id,
            courierId: selectedMarikinaCourier.id,
            scheduledFor: FleetTransportType.Linehaul,
            networkLegId: networkLeg.id,
            scheduledTime: new Date()
          }
        })

        await app.prisma.linehaul.create({
          data: {
            facilityId: marikina.id,
            code: await generateLinehaulCode(app),
            fleetTransportId: fleetTransport.id
          }
        })

        // Link parcel to this fleet transport / dispatch action
        await app.prisma.containerBarcode.updateMany({
          where: { id: parcel.containerBarcodeId ?? undefined },
          data: { fleetTransportId: fleetTransport.id }
        })

        const response = await app.inject({
          method: 'PATCH',
          url: fleetTransports.dispatch(fleetTransport.id),
          headers
        })

        const body = response.json()
        console.log(body)

        expect(response.statusCode).toBe(200)

        const dbParcel = await app.prisma.parcel.findUniqueOrThrow({
          where: { id: parcel.id },
          include: { parcelLogs: { orderBy: { createdAt: 'desc' } } }
        })

        expect(dbParcel.status).toBe(ParcelStatus.DepartedFromOriginHub)
        expect(dbParcel.parcelLogs[0].status).toBe(
          ParcelStatus.DepartedFromOriginHub
        )
      })
    })

    describe('State Transition: Bagged (Staff Trigger)', () => {
      test('PATCH /api/v1/parcels/:trackingNumber/bag/:containerBarcodeId: successfully assigns a parcel to a container and transitions to Bagged', async () => {
        const activeContainerBarcode = await createContainerBarcode(app, {
          code: 'MB-BAG-ENDPOINT-01',
          containerId: selectedMarikinaContainerForManila.id,
          status: ContainerStatus.Open
        })

        const parcel = await createParcel(app, {
          status: ParcelStatus.Offloaded,
          originSectorId: selectedMarikinaSector.id,
          destinationSectorId: selectedManilaSector.id,
          originFacilityId: marikina.id,
          destinationFacilityId: manila.id,
          currentFacilityId: marikina.id,
          weightGrams: 1000,
          lengthCm: 10,
          widthCm: 10,
          heightCm: 10
        })

        const response = await app.inject({
          method: 'PATCH',
          url: parcels.bag({
            trackingNumber: parcel.trackingNumber,
            containerBarcodeId: activeContainerBarcode.id
          }),
          headers
        })

        const body = response.json()

        expect(response.statusCode).toBe(200)
        expect(body.message).toBe('Parcel assigned to bag successfully.')
        expect(body.data.status).toBe(ParcelStatus.Bagged)
        expect(body.data.containerBarcodeId).toBe(activeContainerBarcode.id)

        // Verify container totals were atomically incremented
        const dbContainer = await app.prisma.containerBarcode.findUniqueOrThrow(
          {
            where: { id: activeContainerBarcode.id }
          }
        )
        expect(dbContainer.totalParcels).toBe(1)
        expect(dbContainer.totalWeightGrams).toBe(1000)
        expect(dbContainer.totalVolumeCbm).toBe(parcel.calculatedCbm)

        // Verify parcel log was written
        const dbParcel = await app.prisma.parcel.findUniqueOrThrow({
          where: { id: parcel.id },
          include: { parcelLogs: { orderBy: { createdAt: 'desc' } } }
        })
        expect(dbParcel.status).toBe(ParcelStatus.Bagged)
        expect(dbParcel.parcelLogs[0].status).toBe(ParcelStatus.Bagged)
      })
    })

    describe('State Transition: Bagged (Staff Trigger)', () => {
      test('PATCH /api/v1/parcels/:trackingNumber/delivery/:deliveryId: successfully assigns a parcel to a delivery and transitions to Bagged', async () => {
        const delivery = await app.prisma.delivery.create({
          data: {
            sectorId: selectedMarikinaSector.id,
            code: await generateDeliveryCode(app)
          }
        })

        const parcel = await createParcel(app, {
          status: ParcelStatus.Offloaded,
          originSectorId: selectedMarikinaSector.id,
          destinationSectorId: selectedManilaSector.id,
          originFacilityId: marikina.id,
          destinationFacilityId: manila.id,
          currentFacilityId: marikina.id,
          weightGrams: 1000,
          lengthCm: 10,
          widthCm: 10,
          heightCm: 10
        })

        const response = await app.inject({
          method: 'PATCH',
          url: parcels.delivery({
            trackingNumber: parcel.trackingNumber,
            deliveryId: delivery.id
          }),
          headers
        })

        const body = response.json()

        expect(response.statusCode).toBe(200)
        expect(body.message).toBe('Parcel assigned to delivery successfully.')
        expect(body.data.status).toBe(ParcelStatus.Bagged)
        expect(body.data.containerBarcodeId).toBe(delivery.id)

        // Verify container totals were atomically incremented
        const dbContainer = await app.prisma.delivery.findUniqueOrThrow({
          where: { id: delivery.id }
        })
        expect(dbContainer.totalParcels).toBe(1)
        expect(dbContainer.totalWeightGrams).toBe(parcel.weightGrams)
        expect(dbContainer.totalVolumeCbm).toBe(parcel.calculatedCbm)

        // Verify parcel log was written
        const dbParcel = await app.prisma.parcel.findUniqueOrThrow({
          where: { id: parcel.id },
          include: { parcelLogs: { orderBy: { createdAt: 'desc' } } }
        })
        expect(dbParcel.status).toBe(ParcelStatus.Bagged)
        expect(dbParcel.parcelLogs[0].status).toBe(ParcelStatus.Bagged)
      })
    })
  })

  describe('Client Handoff Update', () => {
    test('PATCH /api/v1/client/parcels/:trackingNumber/handoff-type: successfully updates parcel handoff type from Undecided', async () => {
      const client = await createClient(app, { name: 'Handoff Vendor' })
      const plainTextSecret = decryptSecret(client.apiSecret)

      const parcel = await createParcel(app, {
        clientId: client.id,
        handoffType: HandoffType.Undecided,
        status: ParcelStatus.Booked,
        originSectorId: selectedMarikinaSector.id,
        destinationSectorId: selectedManilaSector.id,
        originFacilityId: marikina.id,
        destinationFacilityId: manila.id
      })

      const payload = {
        handoffType: 'CourierPickup'
      }

      const rawBodyString = JSON.stringify(payload)
      const signature = crypto
        .createHash('md5')
        .update(rawBodyString + plainTextSecret, 'utf8')
        .digest('base64')

      const response = await app.inject({
        method: 'PATCH',
        url: clientParcels.handoffType(parcel.trackingNumber),
        headers: {
          'x-api-key': client.apiKey,
          'x-signature': signature
        },
        body: payload
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Parcel Handoff Type updated successfully.')
      expect(body.data.handoffType).toBe(HandoffType.CourierPickup)
      expect(body.data.status).toBe(ParcelStatus.ReadyForPickup)

      const dbParcel = await app.prisma.parcel.findUniqueOrThrow({
        where: { id: parcel.id },
        include: { parcelLogs: { orderBy: { createdAt: 'desc' } } }
      })

      expect(dbParcel.handoffType).toBe(HandoffType.CourierPickup)
      expect(dbParcel.status).toBe(ParcelStatus.ReadyForPickup)
      expect(dbParcel.parcelLogs[0].status).toBe(ParcelStatus.ReadyForPickup)
    })

    test('PATCH /api/v1/client/parcels/:trackingNumber/handoff-type: blocks updating handoff type if already decided', async () => {
      const client = await createClient(app, { name: 'Handoff Vendor 2' })
      const plainTextSecret = decryptSecret(client.apiSecret)

      // Create parcel with handoffType already set to CourierPickup (not Undecided)
      const parcel = await createParcel(app, {
        clientId: client.id,
        handoffType: HandoffType.CourierPickup,
        status: ParcelStatus.ReadyForPickup,
        originSectorId: selectedMarikinaSector.id,
        destinationSectorId: selectedManilaSector.id,
        originFacilityId: marikina.id,
        destinationFacilityId: manila.id
      })

      const payload = {
        handoffType: 'SenderDropoff'
      }

      const rawBodyString = JSON.stringify(payload)
      const signature = crypto
        .createHash('md5')
        .update(rawBodyString + plainTextSecret, 'utf8')
        .digest('base64')

      const response = await app.inject({
        method: 'PATCH',
        url: clientParcels.update(parcel.trackingNumber),
        headers: {
          'x-api-key': client.apiKey,
          'x-signature': signature
        },
        body: payload
      })

      expect(response.statusCode).toBeGreaterThanOrEqual(400)

      // Verify the handoff type remained unchanged in the database
      const dbParcel = await app.prisma.parcel.findUniqueOrThrow({
        where: { id: parcel.id }
      })
      expect(dbParcel.handoffType).toBe(HandoffType.CourierPickup)
    })
  })

  test.skip('a Laravel vendor can book a parcel', async () => {
    await seedMasterInfrustructure(app)

    const client = await createClient({
      apiKey: 'apk_99faa7f6c27c0c382d94182c5f3727d9',
      apiSecret:
        '6fbe5fdbbf51a044cec3a396:f2a52895dd162b6c9c4832a86bf3c360:d963793640fd69acdcde62bf362369eafd24aeb712e68730eba681b3e94a8b3b3c9d74727fe2581ba55e6f021151ed453a4cf50b7a255a77064e1da7fc6aadd2'
    })
    // console.log(client)

    const trackingNumber = (
      await generateTrackingNumbers({
        apiKey: client.apiKey,
        size: 1
      })
    )[0].trackingNumber

    // await app.prisma.megaGateway.createMany({
    //   data: [
    //     { id: 1, name: "NCR Sorting Gateway Clark", coverageCode: "R01", code: "GW-R01-01", address: "123 ABC St." },
    //     { id: 2, name: "North Luzon Expressway Gateway Bocaue", coverageCode: "R03", code: "GW-NL-01", address: "123 ABC St." },
    //     { id: 3, name: "South Luzon Expressway Gateway Calamba", coverageCode: "R4A", code: "GW-SL-01", address: "123 ABC St." },
    //   ],
    //   skipDuplicates: true
    // });

    // await app.prisma.distributionCenter.createMany({
    //   data: [
    //     { id: 1, name: "Caloocan District Central DC", coverageCode: "NCR-CAL", code: "DC-NCR-CAL-01", megaGatewayId: 1, address: "456 DEF St." },
    //     { id: 2, name: "Bulacan Provincial DC (Marilao)", coverageCode: "R03-BUL", code: "DC-R03-BUL-01", megaGatewayId: 2, address: "456 DEF St." },
    //     { id: 3, name: "Cavite Provincial DC (Dasmariñas)", coverageCode: "R4A-CAV", code: "DC-R4A-CAV-01", megaGatewayId: 3, address: "456 DEF St." },
    //     { id: 4, name: "Urdaneta DC", coverageCode: "R01-PAN", code: "DC-01-PAN-01", megaGatewayId: 1, address: "456 DEF St." },
    //   ],
    //   skipDuplicates: true
    // });

    // const urdanetaDC = await app.prisma.distributionCenter.create({
    //   data: {
    //     name: "Urdaneta DC",
    //     coverageCode: "R01-PAN",
    //     code: "DC-01-PAN-01",
    //     megaGatewayId: 1,
    //     address: "456 DEF St."
    //   },
    // });

    // await app.prisma.localBranch.createMany({
    //   data: [
    //     {
    //       id: 1,
    //       name: "Caloocan South Branch Delivery Hub",
    //       coverageCode: "NCR-CAL-CAL",
    //       code: "BR-CAL-01",
    //       distributionCenterId: 1,
    //       address: "789 GHI St."
    //     },
    //     {
    //       id: 2,
    //       name: "San Jose Del Monte Delivery Hub",
    //       coverageCode: "R03-BUL-SJD",
    //       code: "BR-BUL-SJD-01",
    //       distributionCenterId: 2,
    //       address: "789 GHI St."
    //     },
    //     {
    //       id: 3,
    //       name: "Dasmariñas City Delivery Hub",
    //       coverageCode: "R4A-CAV-DAS",
    //       code: "BR-CAV-DAS-01",
    //       distributionCenterId: 3,
    //       address: "789 GHI St."
    //     }
    //   ],
    //   skipDuplicates: true
    // });

    const rawBodyString = JSON.stringify({
      merchant_details: {
        name: 'Johnny Dee',
        shop_name: 'Manila Mega Store',
        contact_number: '09112233445',
        pickup_address: {
          region: 'National Capital Region (NCR)',
          province: null, // NCR has no province in PSGC
          city: 'Parañaque',
          barangay: 'Baclaran', // "NCR-MET-PAR-S01" (1381000001)
          full_address:
            '659 A. Antonio Villegas St, Ermita, Manila, 1000 Metro Manila, Philippines',
          coordinates: {
            longitude: 120.987694,
            latitude: 14.5290214
          }
        }
      },
      customer_details: {
        name: 'Jane Doe',
        contact_number: '09123456789',
        email: 'jane.doe@example.com',
        delivery_address: {
          region: 'National Capital Region (NCR)',
          province: null,
          city: 'Marikina City',
          barangay: 'Barangka', // "NCR-MET-MAR-S01" (1380700001)
          full_address:
            'Sumulong Highway cor. Shoe Avenue, Barangay Barangka, Marikina City',
          coordinates: {
            longitude: 121.0821662,
            latitude: 14.6327812
          }
        }
      },
      parcel_info: {
        weight_grams: 1500,
        length_cm: 25.5,
        width_cm: 15.0,
        height_cm: 10.0,
        item_description: 'Wireless Mechanical Keyboard',
        declared_value: 2500.0
      },
      order_info: {
        order_id: 'ORD-2026-00123',
        tracking_number: trackingNumber,
        service_type: 'regular',
        payment_method: 'online'
      }
    })
    const plainTextSecret = decryptSecret(client.apiSecret)
    const signature = calculateDigest(rawBodyString, plainTextSecret)

    // console.log({ rawBodyString })
    // console.log({ signature })

    const response = await app.inject({
      method: 'POST',
      url: parcels.store,
      headers: {
        'x-api-key': client.apiKey,
        'x-signature': signature,
        'content-type': 'application/json'
      },
      body: rawBodyString
    })

    const data = response.json().data

    const trackingNumberData = await app.prisma.trackingNumber.findFirstOrThrow(
      {
        where: { number: data.tracking_number },
        include: {
          parcel: true
        }
      }
    )

    expect(trackingNumberData.isAssigned).toBe(true)
    expect(trackingNumberData.clientId).toBe(client.id)

    const parcel = trackingNumberData.parcel
    expect((parcel as any).status).toBe(ParcelStatus.ReadyForPickup)

    expect(response.statusCode).toBe(201)
    expect(await app.prisma.parcel.count()).toBe(1)
    expect(await app.prisma.parcelLog.count()).toBe(1)
  }, 60000)

  test.skip('intra-sector booking is not allowed', async () => {})

  // test.only('a Laravel vendor can download a waybill', async () => {
  //   const response = app.inject({
  //     method: 'GET',
  //     url: API_ROUTES.parcels.waybill
  //   })
  // })

  // test('a Laravel vendor can set the parcel to ready_for_pickup', async () => {
  //   const parcel = await createParcel()
  //   createTrackingLog(parcel.id)

  //   const response = await app.inject({
  //     method: 'PATCH',
  //     url: `/ jnt / parcels / ${ parcel.externalOrderId } / ready -for-pickup`,
  //     headers: {
  //       authorization: `Bearer ${ expectedKey } `
  //     },
  //   })

  //   expect(response.statusCode).toBe(200)
  //   expect(response.json().data.id).toBe(parcel.id)
  //   expect(response.json().data.status).toBe(ParcelStatus.ReadyForPickup)

  //   const parcelTrackingLogs = await prisma.parcelLog.findMany({
  //     where: {
  //       parcelId: parcel.id
  //     }
  //   })

  //   expect(parcelTrackingLogs.length).toBe(2)
  //   expect(parcelTrackingLogs[0].status).toBe(ParcelStatus.PendingPickup)
  //   expect(parcelTrackingLogs[1].status).toBe(ParcelStatus.ReadyForPickup)
  // })

  // test('a ready_for_pickup parcel can be picked up by available courier wtih assigned facility with webhook dispatch', async () => {
  //   const parcel = await createParcel({
  //     externalOrderId: '1'
  //   })
  //   await createTrackingLog(parcel.id)
  //   await createTrackingLog(parcel.id, ParcelStatus.ReadyForPickup)

  //   const courier = await createCourier({}, true)

  //   const authHeaders = await actAsCourier(app, courier.user)

  //   const response = await app.inject({
  //     method: 'PATCH',
  //     url: `/ jnt / parcels / ${ parcel.id }/pick-up`,
  //     headers: authHeaders
  //   })

  //   expect(response.statusCode).toBe(200)
  //   expect(response.json().data.id).toBe(parcel.id)
  //   expect(response.json().data.status).toBe(ParcelStatus.PickedUp)

  //   const parcelTrackingLogs = await prisma.parcelLog.findMany({
  //     where: {
  //       parcelId: parcel.id
  //     }
  //   })

  //   expect(parcelTrackingLogs.length).toBe(3)
  //   expect(parcelTrackingLogs[0].status).toBe(ParcelStatus.PendingPickup)
  //   expect(parcelTrackingLogs[1].status).toBe(ParcelStatus.ReadyForPickup)
  //   expect(parcelTrackingLogs[2].status).toBe(ParcelStatus.PickedUp)
  // })

  // test('a picked_up parcel can be set to in_transit', async () => {
  //   const parcel = await createParcel()
  //   await createTrackingLog(parcel.id)
  //   await createTrackingLog(parcel.id, ParcelStatus.ReadyForPickup)
  //   await createTrackingLog(parcel.id, ParcelStatus.PickedUp)

  //   const courier = await createCourier({}, true)

  //   const authHeaders = await actAsCourier(app, courier.user)

  //   const response = await app.inject({
  //     method: 'PATCH',
  //     url: `/jnt/parcels/${parcel.id}/in-transit`,
  //     headers: authHeaders
  //   })

  //   expect(response.statusCode).toBe(200)
  //   expect(response.json().data.id).toBe(parcel.id)
  //   expect(response.json().data.status).toBe(ParcelStatus.InTransit)

  //   const parcelTrackingLogs = await prisma.parcelLog.findMany({
  //     where: {
  //       parcelId: parcel.id
  //     }
  //   })

  //   expect(parcelTrackingLogs.length).toBe(4)
  //   expect(parcelTrackingLogs[0].status).toBe(ParcelStatus.PendingPickup)
  //   expect(parcelTrackingLogs[1].status).toBe(ParcelStatus.ReadyForPickup)
  //   expect(parcelTrackingLogs[2].status).toBe(ParcelStatus.PickedUp)
  //   expect(parcelTrackingLogs[3].status).toBe(ParcelStatus.InTransit)
  // })

  // test('an in_transit parcel can be set to arrived_at_hub', async () => {
  //   const parcel = await createParcel()
  //   await createTrackingLog(parcel.id)
  //   await createTrackingLog(parcel.id, ParcelStatus.ReadyForPickup)
  //   await createTrackingLog(parcel.id, ParcelStatus.PickedUp)
  //   await createTrackingLog(parcel.id, ParcelStatus.InTransit)

  //   const courier = await createCourier({}, true)

  //   const authHeaders = await actAsCourier(app, courier.user)

  //   const response = await app.inject({
  //     method: 'PATCH',
  //     url: `/jnt/parcels/${parcel.id}/arrived-at-hub`,
  //     headers: authHeaders
  //   })

  //   expect(response.statusCode).toBe(200)
  //   expect(response.json().data.id).toBe(parcel.id)
  //   expect(response.json().data.status).toBe(ParcelStatus.ArrivedAtHub)

  //   const parcelTrackingLogs = await prisma.parcelLog.findMany({
  //     where: {
  //       parcelId: parcel.id
  //     }
  //   })

  //   expect(parcelTrackingLogs.length).toBe(5)
  //   expect(parcelTrackingLogs[0].status).toBe(ParcelStatus.PendingPickup)
  //   expect(parcelTrackingLogs[1].status).toBe(ParcelStatus.ReadyForPickup)
  //   expect(parcelTrackingLogs[2].status).toBe(ParcelStatus.PickedUp)
  //   expect(parcelTrackingLogs[3].status).toBe(ParcelStatus.InTransit)
  //   expect(parcelTrackingLogs[4].status).toBe(ParcelStatus.ArrivedAtHub)
  // })

  // test('an arrived_at_hub parcel can be set to out_for_delivery', async () => {
  //   const parcel = await createParcel()
  //   await createTrackingLog(parcel.id)
  //   await createTrackingLog(parcel.id, ParcelStatus.ReadyForPickup)
  //   await createTrackingLog(parcel.id, ParcelStatus.PickedUp)
  //   await createTrackingLog(parcel.id, ParcelStatus.InTransit)
  //   await createTrackingLog(parcel.id, ParcelStatus.ArrivedAtHub)

  //   const courier = await createCourier({}, true)

  //   const authHeaders = await actAsCourier(app, courier.user)

  //   const response = await app.inject({
  //     method: 'PATCH',
  //     url: `/jnt/parcels/${parcel.id}/out-for-delivery`,
  //     headers: authHeaders
  //   })

  //   expect(response.statusCode).toBe(200)
  //   expect(response.json().data.id).toBe(parcel.id)
  //   expect(response.json().data.status).toBe(ParcelStatus.OutForDelivery)

  //   const parcelTrackingLogs = await prisma.parcelLog.findMany({
  //     where: {
  //       parcelId: parcel.id
  //     }
  //   })

  //   expect(parcelTrackingLogs.length).toBe(6)
  //   expect(parcelTrackingLogs[0].status).toBe(ParcelStatus.PendingPickup)
  //   expect(parcelTrackingLogs[1].status).toBe(ParcelStatus.ReadyForPickup)
  //   expect(parcelTrackingLogs[2].status).toBe(ParcelStatus.PickedUp)
  //   expect(parcelTrackingLogs[3].status).toBe(ParcelStatus.InTransit)
  //   expect(parcelTrackingLogs[4].status).toBe(ParcelStatus.ArrivedAtHub)
  //   expect(parcelTrackingLogs[5].status).toBe(ParcelStatus.OutForDelivery)
  // })

  // test('an out_for_delivery parcel can be set to delivered', async () => {
  //   const parcel = await createParcel()
  //   await createTrackingLog(parcel.id)
  //   await createTrackingLog(parcel.id, ParcelStatus.ReadyForPickup)
  //   await createTrackingLog(parcel.id, ParcelStatus.PickedUp)
  //   await createTrackingLog(parcel.id, ParcelStatus.InTransit)
  //   await createTrackingLog(parcel.id, ParcelStatus.ArrivedAtHub)
  //   await createTrackingLog(parcel.id, ParcelStatus.OutForDelivery)

  //   const courier = await createCourier({}, true)

  //   const authHeaders = await actAsCourier(app, courier.user)

  //   const response = await app.inject({
  //     method: 'PATCH',
  //     url: `/jnt/parcels/${parcel.id}/delivered`,
  //     headers: authHeaders
  //   })

  //   expect(response.statusCode).toBe(200)
  //   expect(response.json().data.id).toBe(parcel.id)
  //   expect(response.json().data.status).toBe(ParcelStatus.Delivered)

  //   const parcelTrackingLogs = await prisma.parcelLog.findMany({
  //     where: {
  //       parcelId: parcel.id
  //     }
  //   })

  //   expect(parcelTrackingLogs.length).toBe(7)
  //   expect(parcelTrackingLogs[0].status).toBe(ParcelStatus.PendingPickup)
  //   expect(parcelTrackingLogs[1].status).toBe(ParcelStatus.ReadyForPickup)
  //   expect(parcelTrackingLogs[2].status).toBe(ParcelStatus.PickedUp)
  //   expect(parcelTrackingLogs[3].status).toBe(ParcelStatus.InTransit)
  //   expect(parcelTrackingLogs[4].status).toBe(ParcelStatus.ArrivedAtHub)
  //   expect(parcelTrackingLogs[5].status).toBe(ParcelStatus.OutForDelivery)
  //   expect(parcelTrackingLogs[6].status).toBe(ParcelStatus.Delivered)
  // })

  // test('a Laravel vendor can set the parcel to rejected', async () => {
  //   const parcel = await createParcel()
  //   createTrackingLog(parcel.id)

  //   const response = await app.inject({
  //     method: 'PATCH',
  //     url: `/jnt/parcels/${parcel.id}/rejected`,
  //     headers: {
  //       authorization: `Bearer ${expectedKey}`
  //     },
  //   })

  //   expect(response.statusCode).toBe(200)
  //   expect(response.json().data.id).toBe(parcel.id)
  //   expect(response.json().data.status).toBe(ParcelStatus.Rejected)

  //   const parcelTrackingLogs = await prisma.parcelLog.findMany({
  //     where: {
  //       parcelId: parcel.id
  //     }
  //   })

  //   expect(parcelTrackingLogs.length).toBe(2)
  //   expect(parcelTrackingLogs[0].status).toBe(ParcelStatus.PendingPickup)
  //   expect(parcelTrackingLogs[1].status).toBe(ParcelStatus.Rejected)
  // })

  // test('a parcel can have a facility', async () => {
  //   const parcel = await createParcel()
  //   const facility = await createFacility()

  //   const response = await app.inject({
  //     method: 'PATCH',
  //     url: `/jnt/parcels/${parcel.id}/assign-facility`,
  //     headers: {
  //       authorization: `Bearer ${expectedKey}`
  //     },
  //     body: {
  //       facilityId: facility.id
  //     }
  //   })

  //   expect(response.statusCode).toBe(200)
  //   expect(response.json().data.id).toBe(parcel.id)
  //   expect(response.json().data.currentFacility.id).toBe(facility.id)
  // })

  // test('a parcel can have a courier', async () => {
  //   const parcel = await createParcel()
  //   const courier = await createCourier()

  //   const response = await app.inject({
  //     method: 'PATCH',
  //     url: `/jnt/parcels/${parcel.id}/assign-courier`,
  //     headers: {
  //       authorization: `Bearer ${expectedKey}`
  //     },
  //     body: {
  //       courierId: courier.id
  //     }
  //   })

  //   expect(response.statusCode).toBe(200)
  //   expect(response.json().data.id).toBe(parcel.id)
  //   expect(response.json().data.assignedCourier.id).toBe(courier.id)
  // })
})
