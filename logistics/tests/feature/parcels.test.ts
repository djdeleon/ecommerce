import {
  FacilityType,
  FleetTransportType,
  HandoffType,
  ManifestStatus,
  MasterBagStatus,
  ParcelStatus,
  PhysicalVehicleStatus,
  ShippingServiceType,
  SortingBatchStatus,
  TransitMode,
  UserRole,
  VehicleType
} from '@prisma/client'
import { FastifyInstance } from 'fastify'
import { beforeEach, describe, expect, test } from 'vitest'
import { createClient } from '#factory/client.factory.js'
import { generateTrackingNumbers } from '#modules/tracking-numbers/service.js'
import { calculateDigest, decryptSecret } from '#commons/utils/crypto.js'
import { seedMasterInfrustructure } from '../../prisma/seeders/tests/master-infrastructure-tests.seed.js'
import { adminParcels, clientParcels, parcels } from '#modules/parcels/paths.js'
import { createUser } from '#factory/user.factory.js'
import { createCourier, createFacility, createParcel } from '#factory'
import { createSector } from '#factory/sector.factory.js'
import { createManifest } from '#factory/manifest.factory.js'
import { manifests } from '#modules/manifests/paths.js'
import crypto from 'crypto'
import { sortingBatches } from '#modules/fulfillment-sortation/paths/sorting-batch.path.js'
import { createNetworkLeg } from '#factory/network-leg.factory.js'
import { masterBags } from '#modules/fulfillment-sortation/paths/master-bag.path.js'
import { fleetTransports } from '#modules/fleet-transports/paths.js'

describe('Parcel Domain', () => {
  let app: FastifyInstance
  let headers: Record<string, string> = {}
  let seedData: Awaited<
    ReturnType<typeof facilityToFacilityRoutingPipelineSeed>
  >

  async function facilityToFacilityRoutingPipelineSeed() {
    const origBranch = await createFacility(app, {
      name: 'Manila Sorting Gateway',
      code: 'GW-MNL-01',
      address:
        '659 A. Antonio Villegas St, Ermita, Manila, 1000 Metro Manila, Philippines',
      type: FacilityType.MegaGateway,
      longitude: 120.981105,
      latitude: 14.590152,
      parentId: null
    })

    const origCity = await app.prisma.city.create({
      data: {
        id: '1380600000',
        name: 'City of Manila',
        code: 'MNL',
        provinceId: null
      }
    })

    const origBrgy = await app.prisma.barangay.create({
      data: {
        id: '1380601148',
        name: 'Barangay 148',
        code: 'NCR-MTR-MNL-148',
        cityId: origCity.id
      }
    })

    const origS01 = await createSector(app, {
      code: 'NCR-MTR-MNL-S01',
      zone: {
        type: 'Polygon',
        coordinates: [
          [
            [120.997335, 14.618191],
            [120.996161, 14.620762],
            [120.993822, 14.622563],
            [120.997335, 14.618191]
          ]
        ]
      },
      barangayIds: ['1380601148'],
      facilityId: origBranch.id
    })

    const destBranch = await createFacility(app, {
      name: 'FSTFY Marikina Hub',
      code: 'BR-MAR-01',
      address:
        'Sumulong Highway cor. Shoe Avenue, Marikina City, 1800 Metro Manila, Philippines',
      type: FacilityType.LocalBranch,
      longitude: 121.09961,
      latitude: 14.633084,
      parentId: origBranch.id
    })

    const destCity = await app.prisma.city.create({
      data: {
        id: '1380700000',
        name: 'City of Marikina',
        code: 'MAR',
        provinceId: null
      }
    })

    const destBrgy = await app.prisma.barangay.create({
      data: {
        id: '1380700001',
        name: 'Barangka',
        code: 'NCR-MTR-MAR-001',
        cityId: destCity.id
      }
    })

    const destS01 = await createSector(app, {
      code: 'S01',
      zone: {
        type: 'Polygon',
        coordinates: [
          [
            [121.079017, 14.618],
            [121.081742, 14.623036],
            [121.097633, 14.619783],
            [121.079017, 14.618]
          ]
        ]
      },
      barangayIds: ['1380700001'],
      facilityId: destBranch.id
    })

    await createNetworkLeg(app, {
      sourceFacilityId: origBranch.id,
      destinationFacilityId: destBranch.id,
      laneCode: 'LEG-A-B',
      distanceMtr: 10000,
      vehicleProfile: VehicleType.Truck,
      baseTransitDuration: 3600,
      mode: TransitMode.HighwayLinehaul,
      route: {
        type: 'LineString',
        coordinates: [
          [120, 14],
          [121, 15]
        ]
      }
    })

    const vehicleProfile = await app.prisma.vehicleProfile.create({
      data: {
        brand: 'Mitsubishi',
        modelName: 'L300',
        variant: 'Van',
        maxWeightCapacityG: 1000000,
        maxUsableVolumeCbm: 3.3,
        allocationVolumeTarget: 0.75,
        lengthMm: 4000,
        widthMm: 1700,
        heightMm: 1800,
        type: VehicleType.Van
      }
    })

    const physicalVehicle = await app.prisma.physicalVehicle.create({
      data: {
        vehicleProfileId: vehicleProfile.id,
        assignedFacilityId: origBranch.id,
        status: PhysicalVehicleStatus.Available,
        plateNumber: 'ABC-1234'
      }
    })

    return {
      origBrgy,
      destBrgy,
      origS01,
      destS01,
      origBranch,
      destBranch,
      physicalVehicle
    }
  }

  beforeEach(async () => {
    app = globalThis.app

    const { token: adminToken } = await createUser(app, UserRole.Admin)
    headers = { authorization: `Bearer ${adminToken}` }
    seedData = await facilityToFacilityRoutingPipelineSeed()
  })

  describe('Parcel Lifecycle - Routing Pipeline Services', () => {
    /**
     * We are going to deal a Service from beginning to end of the Parcel Lifecycle, BUT, we should also consider how the Parcel is created in the first place
     * - This means a Service should have 3 Parcel Lifecycle test since we have 3 ways to create a Parcel.
     */
    describe('Facility to Facility Routing Pipeline Service', () => {
      test('Facility to Facility Routing Pipeline Service - [a parcel can be booked by customer (customer online) - Courier Pickup]', async () => {
        /**
         * Parcel Lifecycle (Happy Path)
         * - ArrivedAtOriginHub (MegaGateway) -> Sorting -> Bagged -> DepartedFromOriginHub -> ArrivedAtDestinationHub (LocalBranch) -> OutForDelivery -> Delivered
         * - - I added Sorting and Bagged because the parcel is dropped off the Mega Gateway Facility
         * - - - Consider the Facility Type as well.
         *
         * Other Related Lifecycle:
         * - Manifest Status Lifecycle
         * - Sorting Batch Status Lifecycle
         * - Master Bag Lifecycle
         * - Fleet Transport Lifecycle
         * - Courier Status Lifecycle
         * - Vehicle Status Lifecycle
         * - Delivery Status Lifecycle
         * - Pipeline Status Lifecycle
         * - - For each facility involved.
         *
         * Related Logs:
         * - Manifest Log
         * - Master Bag Log
         * - Courier Log
         * - Vehicle Location Log
         * - Tracking Log
         * - Parcel Audit Log
         * - Delivery Log
         */
        const { user, token } = await createUser(app, UserRole.Customer)

        const { origBrgy, destBrgy, origS01, destS01, origBranch, destBranch } =
          await facilityToFacilityRoutingPipelineSeed()

        // Sender (Existing Customer) (Origin)
        const customer = await app.prisma.customer.create({
          data: {
            userId: user.id,
            contactNumber: '09171234567',
            streetAddress: 'Block 5 Lot 12, Muzon',
            barangayId: origBrgy.id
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
          recipientBarangayId: destBrgy.id
        }

        // Simply hit the endpoint instead of factory
        await app.inject({
          method: 'POST',
          url: adminParcels.store,
          headers: {
            authorization: `Bearer ${token}`
          },
          body: payload
        })

        const parcels = await app.prisma.parcel.findMany()
        console.log(parcels)
      })
      test('Facility to Facility Routing Pipeline Service - [a parcel can be booked by system (ecommerce client)]', async () => {
        const { origBrgy, destBrgy, origS01, destS01, origBranch, destBranch } =
          await facilityToFacilityRoutingPipelineSeed()
      })
    })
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
          barangayId: seedData.origBrgy.id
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
        recipientBarangayId: seedData.destBrgy.id,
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
        handoffType: HandoffType.Undecided,
        status: ParcelStatus.Booked,
        originSectorId: seedData.origS01.id,
        destinationSectorId: seedData.destS01.id,
        originFacilityId: seedData.origBranch.id,
        destinationFacilityId: seedData.destBranch.id,
        calculatedCbm: 0.003,
        recipientName: 'Maria Clara',
        recipientBarangayId: seedData.destBrgy.id,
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
          barangayId: seedData.origBrgy.id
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
        recipientBarangayId: seedData.destBrgy.id,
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
        originSectorId: seedData.origS01.id,
        destinationSectorId: seedData.destS01.id,
        originFacilityId: seedData.origBranch.id,
        destinationFacilityId: seedData.destBranch.id,
        calculatedCbm: 0.003,
        recipientName: 'Maria Clara',
        recipientBarangayId: seedData.destBrgy.id,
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
          barangayId: seedData.origBrgy.id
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
        recipientBarangayId: seedData.destBrgy.id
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
        originSectorId: seedData.origS01.id,
        destinationSectorId: seedData.destS01.id,
        originFacilityId: seedData.origBranch.id,
        destinationFacilityId: seedData.destBranch.id,
        calculatedCbm: 0.003, // (20 * 15 * 10) / 1_000_000
        recipientName: 'Maria Clara',
        recipientBarangayId: seedData.destBrgy.id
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
          barangayId: seedData.origBrgy.id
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
        recipientBarangayId: seedData.destBrgy.id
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
        originSectorId: seedData.origS01.id,
        destinationSectorId: seedData.destS01.id,
        originFacilityId: seedData.origBranch.id,
        destinationFacilityId: seedData.destBranch.id,
        calculatedCbm: 0.003,
        recipientName: 'Maria Clara',
        recipientBarangayId: seedData.destBrgy.id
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

  describe.only('Parcel Domain - Lifecycle State Machine Transitions', () => {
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
            originSectorId: seedData.origS01.id,
            destinationSectorId: seedData.destS01.id,
            originFacilityId: seedData.origBranch.id,
            destinationFacilityId: seedData.destBranch.id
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
              barangayId: seedData.origBrgy.id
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
            recipientBarangayId: seedData.destBrgy.id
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
            originSectorId: seedData.origS01.id,
            destinationSectorId: seedData.destS01.id,
            originFacilityId: seedData.origBranch.id,
            destinationFacilityId: seedData.destBranch.id,
            calculatedCbm: 0.003,
            recipientName: 'Maria Clara',
            recipientBarangayId: seedData.destBrgy.id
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

    describe('State Transition: PickedUp', () => {
      test('PATCH /api/v1/parcels/:trackingNumber/picked-up: successfully transitions a ReadyForPickup parcel to PickedUp', async () => {
        const { courier } = await createCourier(app, {
          currentFacilityId: seedData.origBranch.id
        })

        const { parcelIds } = await createManifest(app, {
          facilityId: seedData.origBranch.id,
          parcelOverrides: {
            status: ParcelStatus.ReadyForPickup,
            originSectorId: seedData.origS01.id,
            destinationSectorId: seedData.destS01.id,
            originFacilityId: seedData.origBranch.id,
            destinationFacilityId: seedData.destBranch.id
          },
          fleetTransportOverrides: { courierId: courier.id },
          manifestOverrides: { status: ManifestStatus.Dispatched }
        })

        const parcel = await app.prisma.parcel.findUniqueOrThrow({
          where: { id: parcelIds[0] }
        })

        const response = await app.inject({
          method: 'PATCH',
          url: parcels.pickedUp(parcel.trackingNumber),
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

      test('PATCH /api/v1/parcels/:trackingNumber/picked-up: blocks invalid transition from illegal states', async () => {
        const parcel = await createParcel(app, {
          status: ParcelStatus.Delivered,
          originSectorId: seedData.origS01.id,
          destinationSectorId: seedData.destS01.id,
          originFacilityId: seedData.origBranch.id,
          destinationFacilityId: seedData.destBranch.id
        })

        const response = await app.inject({
          method: 'PATCH',
          url: parcels.pickedUp(parcel.trackingNumber),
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
      test('PATCH /api/v1/manifests/:code/arrive: successfully transitions attached PickedUp parcels to ArrivedAtOriginHub', async () => {
        const { courier } = await createCourier(app, {
          currentFacilityId: seedData.origBranch.id
        })

        const { manifest, parcelIds } = await createManifest(app, {
          facilityId: seedData.origBranch.id,
          parcelOverrides: {
            status: ParcelStatus.PickedUp,
            originSectorId: seedData.origS01.id,
            destinationSectorId: seedData.destS01.id,
            originFacilityId: seedData.origBranch.id,
            destinationFacilityId: seedData.destBranch.id
          },
          fleetTransportOverrides: { courierId: courier.id },
          manifestOverrides: { status: ManifestStatus.Completed }
        })

        const response = await app.inject({
          method: 'PATCH',
          url: manifests.arrive(manifest.code),
          headers
        })

        const body = response.json()

        expect(response.statusCode).toBe(200)
        expect(body.message).toBe('Manifest arrived successfully.')
        expect(body.data.status).toBe(ManifestStatus.Arrived)

        // Verify that the parcels attached to this manifest transitioned to ArrivedAtOriginHub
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
      test('PATCH /api/v1/parcels/:trackingNumber/offloaded: successfully transitions an ArrivedAtOriginHub parcel to Offloaded', async () => {
        const parcel = await createParcel(app, {
          status: ParcelStatus.ArrivedAtOriginHub,
          originSectorId: seedData.origS01.id,
          destinationSectorId: seedData.destS01.id,
          originFacilityId: seedData.origBranch.id,
          destinationFacilityId: seedData.destBranch.id,
          currentFacilityId: seedData.origBranch.id
        })

        const response = await app.inject({
          method: 'PATCH',
          url: parcels.offloaded(parcel.trackingNumber),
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

      test('PATCH /api/v1/parcels/:trackingNumber/offloaded: blocks invalid transition from illegal states', async () => {
        const parcel = await createParcel(app, {
          status: ParcelStatus.Booked,
          originSectorId: seedData.origS01.id,
          destinationSectorId: seedData.destS01.id,
          originFacilityId: seedData.origBranch.id,
          destinationFacilityId: seedData.destBranch.id
        })

        const response = await app.inject({
          method: 'PATCH',
          url: parcels.offloaded(parcel.trackingNumber),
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
              facilityId: seedData.origBranch.id,
              status: SortingBatchStatus.Active,
              cutOffTime: new Date()
            }
          })

          await app.prisma.masterBag.create({
            data: {
              code: 'MB-20261005-001',
              sortingBatchId: sortingBatch.id,
              currentFacilityId: seedData.origBranch.id,
              nextFacilityId: seedData.destBranch.id,
              status: MasterBagStatus.Open
            }
          })

          const parcel = await createParcel(app, {
            status: ParcelStatus.Offloaded,
            originSectorId: seedData.origS01.id,
            destinationSectorId: seedData.destS01.id,
            originFacilityId: seedData.origBranch.id,
            destinationFacilityId: seedData.destBranch.id,
            currentFacilityId: seedData.origBranch.id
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
          expect(dbParcel.masterBagId).not.toBeNull()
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
              facilityId: seedData.origBranch.id,
              status: SortingBatchStatus.Active,
              cutOffTime: new Date()
            }
          })

          // Create an active Master Bag that is ALREADY at max capacity limit (e.g., 50 parcels or max weight)
          // so the next scan instantly triggers bag rollover
          const activeBag = await app.prisma.masterBag.create({
            data: {
              code: 'MB-20261005-FULL',
              sortingBatchId: sortingBatch.id,
              currentFacilityId: seedData.origBranch.id,
              nextFacilityId: seedData.destBranch.id,
              status: MasterBagStatus.Open,
              totalParcels: 50 // Triggering max parcel limit rollover
            }
          })

          const parcel = await createParcel(app, {
            status: ParcelStatus.Offloaded,
            originSectorId: seedData.origS01.id,
            destinationSectorId: seedData.destS01.id,
            originFacilityId: seedData.origBranch.id,
            destinationFacilityId: seedData.destBranch.id,
            currentFacilityId: seedData.origBranch.id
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

          const dbMasterBag = await app.prisma.masterBag.findUniqueOrThrow({
            where: { id: activeBag.id }
          })
          expect(dbMasterBag.status).toBe(MasterBagStatus.Full)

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
                facilityId: seedData.origBranch.id,
                status: SortingBatchStatus.Active,
                cutOffTime: new Date()
              }
            })

            const masterBag = await app.prisma.masterBag.create({
              data: {
                code: 'MB-STAFF-001',
                sortingBatchId: sortingBatch.id,
                currentFacilityId: seedData.origBranch.id,
                nextFacilityId: seedData.destBranch.id,
                status: MasterBagStatus.Open
              }
            })

            const parcel = await createParcel(app, {
              status: ParcelStatus.Sorting,
              masterBagId: masterBag.id,
              originSectorId: seedData.origS01.id,
              destinationSectorId: seedData.destS01.id,
              originFacilityId: seedData.origBranch.id,
              destinationFacilityId: seedData.destBranch.id,
              currentFacilityId: seedData.origBranch.id
            })

            const response = await app.inject({
              method: 'PATCH',
              url: masterBags.seal(masterBag.code),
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
          originSectorId: seedData.origS01.id,
          destinationSectorId: seedData.destS01.id,
          originFacilityId: seedData.origBranch.id,
          destinationFacilityId: seedData.destBranch.id,
          currentFacilityId: seedData.origBranch.id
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
          originSectorId: seedData.origS01.id,
          destinationSectorId: seedData.destS01.id,
          originFacilityId: seedData.origBranch.id,
          destinationFacilityId: seedData.destBranch.id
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
          originSectorId: seedData.origS01.id,
          destinationSectorId: seedData.destS01.id,
          originFacilityId: seedData.origBranch.id,
          destinationFacilityId: seedData.destBranch.id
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
          originSectorId: seedData.origS01.id,
          destinationSectorId: seedData.destS01.id,
          originFacilityId: seedData.origBranch.id,
          destinationFacilityId: seedData.destBranch.id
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

    describe.only('State Transition: DepartedFromOriginHub ; Triggered By: Fleet Transport LineHaul Dispatch Endpoint', () => {
      test('PATCH /api/v1/fleet-transports/:id/dispatch: successfully transitions InCargo parcels to DepartedFromOriginHub upon transport dispatch', async () => {
        const { courier } = await createCourier(app, {
          currentFacilityId: seedData.origBranch.id
        })

        const parcel = await createParcel(app, {
          status: ParcelStatus.InCargo,
          originSectorId: seedData.origS01.id,
          destinationSectorId: seedData.destS01.id,
          originFacilityId: seedData.origBranch.id,
          destinationFacilityId: seedData.destBranch.id,
          currentFacilityId: seedData.origBranch.id
        })

        const profile = await app.prisma.vehicleProfile.create({
          data: {
            brand: 'Mitsubishi',
            modelName: 'Canter',
            variant: 'Truck',
            maxWeightCapacityG: 3000000,
            maxUsableVolumeCbm: 12.0,
            allocationVolumeTarget: 0.8,
            lengthMm: 6000,
            widthMm: 2000,
            heightMm: 2200,
            type: VehicleType.Truck
          }
        })

        const vehicle = await app.prisma.physicalVehicle.create({
          data: {
            vehicleProfileId: profile.id,
            assignedFacilityId: seedData.origBranch.id,
            plateNumber: 'TRK-9999'
          }
        })

        const fleetTransport = await app.prisma.fleetTransport.create({
          data: {
            facilityId: seedData.origBranch.id,
            vehicleId: vehicle.id,
            courierId: courier.id,
            scheduledFor: FleetTransportType.LineHaul,
            scheduledTime: new Date()
          }
        })

        // Link parcel to this fleet transport / dispatch action
        // (Assuming your fleet transport dispatch service updates attached parcels or master bags)
        await app.prisma.masterBag.updateMany({
          where: { id: parcel.masterBagId ?? undefined },
          data: { fleetTransportId: fleetTransport.id }
        })

        const masterBags = await app.prisma.masterBag.findMany()
        console.log({ masterBags })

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
    console.log(response.json())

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
  //     url: `/ jnt / parcels / ${ parcel.id }/picked-up`,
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
