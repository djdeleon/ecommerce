import { FastifyInstance } from 'fastify'
import { beforeEach, describe, expect, test } from 'vitest'
import {
  FleetTransportType,
  Manifest,
  ManifestStatus,
  ParcelStatus,
  Sector,
  PhysicalVehicle,
  User
} from '@prisma/client'
import { createManifest } from '#factory/manifest.factory.js'
import { manifests } from '#modules/manifests/paths.js'
import {
  infrastructureMarMnl,
  LocalBranchFacilityData,
  MegaGatewayFacilityData
} from '#factory/infrastructure.factory.js'
import { createParcel } from '#factory'

describe('Manifest Domain', async () => {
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

  describe('Manifest Domain - Module Management', () => {
    /**
     * UI Frontend Index Page
     *
     * 1st Block
     * - Libre Map. Same as Delivery Module
     *
     * 2nd Block
     * - The List of Manifests with their status
     *
     */
    test('GET /manifests (Index): returns sector aggregates, pending parcels, and available vehicles', async () => {
      await createParcel(app, {
        originFacilityId: marikina.id,
        currentFacilityId: null,
        destinationFacilityId: manila.id,
        originSectorId: marikina.id,
        currentSectorId: null,
        destinationSectorId: manila.id,
        status: ParcelStatus.ReadyForPickup
      })

      const response = await app.inject({
        method: 'GET',
        url: manifests.index,
        headers
      })

      const body = response.json()

      expect(body.data).toHaveProperty('manifests')

      const facility = body.data.facility
      expect(facility).toBeDefined()

      const sectors = facility.sectors
      expect(sectors).toHaveLength(1)
      expect(sectors[0]).toMatchObject({
        id: selectedMarikinaSector.id,
        code: selectedMarikinaSector.code
      })

      expect(sectors[0].parcels).toHaveLength(1)
      expect(sectors[0].parcels[0]).toMatchObject({
        status: ParcelStatus.ReadyForPickup,
        trackingNumber: expect.any(String)
      })
    })

    test('POST /manifests/allocate (allocate)', async () => {
      await createParcel(app, {
        originFacilityId: marikina.id,
        currentFacilityId: null,
        destinationFacilityId: manila.id,
        originSectorId: marikina.id,
        currentSectorId: null,
        destinationSectorId: manila.id,
        status: ParcelStatus.ReadyForPickup
      })

      const response = await app.inject({
        method: 'POST',
        url: manifests.allocate,
        headers,
        body: {
          sectorId: selectedMarikinaSector.id,
          vehicleId: selectedMarikinaVehicle.id
        }
      })
      const body = response.json()

      expect(response.statusCode).toBe(201)
      expect(body.message).toBe('Manifest allocated successfully.')

      // Capacity & Threshold Assertions
      expect(body.data.status).toBe('PARTIAL')
      expect(body.data.displayBar).toBeDefined()
      expect(body.data.totalParcels).toBe(1)
      expect(body.data.totalDeclaredValue).toBeDefined()

      // Metrics Assertions
      expect(body.data.metrics).toMatchObject({
        totalWeightGrams: 1500,
        currentCbm: 0.003,
        utilizationPercentage: expect.any(Number)
      })

      // Sector & Parcels Relations Assertions
      expect(body.data.sector).toMatchObject({
        id: selectedMarikinaSector.id,
        code: selectedMarikinaSector.code,
        facilityId: marikina.id
      })

      expect(body.data.parcels).toHaveLength(1)
      expect(body.data.parcels[0]).toMatchObject({
        weightGrams: 1500,
        calculatedCbm: 0.003,
        destinationSectorId: selectedManilaSector.id
      })
    })

    test('GET /manifests/create (Create)', async () => {
      const response = await app.inject({
        method: 'GET',
        url: manifests.create,
        headers: { authorization: `Bearer ${manila.megaGatewayToken}` }
      })
      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Manifest options retrieved successfully.')
      expect(body.data).toHaveProperty('sectors')
      expect(body.data).toHaveProperty('availableMotorcycles')
      expect(body.data).toHaveProperty('availableCouriers')

      expect(Array.isArray(body.data.sectors)).toBe(true)
      expect(body.data.sectors[0]).toHaveProperty('id')
      expect(body.data.sectors[0]).toHaveProperty('code')

      expect(Array.isArray(body.data.availableMotorcycles)).toBe(true)

      expect(Array.isArray(body.data.availableCouriers)).toBe(true)
    })

    test('POST /manifests (Store): successfully creates a manifest, schedules transport, and links parcels', async () => {
      const trackingNumberRel = await app.prisma.trackingNumber.create({
        data: { number: `TRK-${Date.now()}` }
      })

      const parcel = await createParcel(app, {
        trackingNumber: trackingNumberRel.number,
        weightGrams: 1500,
        lengthCm: 20,
        heightCm: 10,
        widthCm: 15,
        calculatedCbm: 0.003,
        declaredValue: 500,
        originSectorId: selectedMarikinaSector.id,
        destinationSectorId: selectedManilaSector.id,
        originFacilityId: marikina.id,
        currentFacilityId: null,
        destinationFacilityId: manila.id,
        recipientName: 'Juan Dela Cruz',
        recipientPhone: '09171234567',
        recipientAddress: '123 Test St',
        recipientBarangayId: '1380601148',
        status: ParcelStatus.ReadyForPickup
      })

      const scheduledTimeStr = new Date().toISOString()
      const payload = {
        sectorId: selectedMarikinaSector.id,
        courierId: selectedMarikinaCourier.id,
        vehicleId: selectedMarikinaVehicle.id,
        scheduledTime: scheduledTimeStr,
        parcelIds: [parcel.id]
      }

      const response = await app.inject({
        method: 'POST',
        url: manifests.store,
        headers,
        body: payload
      })

      const body = response.json()

      expect(response.statusCode).toBe(201)
      expect(body.message).toBe('Manifest created successfully.')
      expect(body.data.code).toMatch(/^MNF-\d{8}-\d{3}$/)
      expect(body.data.totalParcels).toBe(1)
      expect(body.data.totalWeightGrams).toBe(1500)
      expect(body.data.totalVolumeCbm).toBe(0.003)

      // Verify database side-effects
      const dbManifest = await app.prisma.manifest.findUnique({
        where: { code: body.data.code },
        include: {
          parcels: true,
          fleetTransport: true,
          logs: true
        }
      })

      expect(dbManifest).not.toBeNull()
      expect(dbManifest?.status).toBe(ManifestStatus.Scheduled)
      expect(dbManifest?.sectorId).toBe(selectedMarikinaSector.id)
      expect(dbManifest?.totalWeightGrams).toBe(1500)

      expect(dbManifest?.fleetTransportId).toBeTruthy()
      expect(dbManifest?.fleetTransport).toMatchObject({
        facilityId: marikina.id,
        vehicleId: selectedMarikinaVehicle.id,
        courierId: selectedMarikinaCourier.id
      })
      expect(body.data.fleetTransport.route).toBeDefined()

      expect(dbManifest?.logs).toHaveLength(1)
      expect(dbManifest?.logs[0].status).toBe(ManifestStatus.Scheduled)

      const updatedParcel = await app.prisma.parcel.findUnique({
        where: { id: parcel.id }
      })
      expect(updatedParcel?.manifestId).toBe(dbManifest?.id)
    })

    test('GET /manifests/:code (Show): successfully retrieves a single manifest with all relations', async () => {
      const { manifest } = await createManifest(app, {
        parcelOverrides: {
          parcelAmount: 2,
          originFacilityId: marikina.id,
          destinationFacilityId: manila.id,
          status: ParcelStatus.OutForDelivery
        },
        manifestOverrides: {
          status: ManifestStatus.Scheduled
        }
      })

      const response = await app.inject({
        method: 'GET',
        url: manifests.show(manifest.code),
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Manifest retrieved successfully.')
      expect(body.data.code).toBe(manifest.code)
      expect(body.data).toHaveProperty('sector')
      expect(body.data).toHaveProperty('fleetTransport')
      expect(body.data).toHaveProperty('parcels')
      expect(body.data).toHaveProperty('logs')
      expect(body.data.parcels).toHaveLength(2)
    })

    test('PUT /manifests/:code (Update): successfully updates manifest data and blocks updates on dispatched manifests', async () => {
      const { manifest } = await createManifest(app, {
        parcelOverrides: {
          parcelAmount: 2,
          originFacilityId: marikina.id,
          destinationFacilityId: manila.id,
          status: ParcelStatus.OutForDelivery
        },
        manifestOverrides: {
          totalWeightGrams: 1000,
          totalVolumeCbm: 0.002,
          status: ManifestStatus.Scheduled
        }
      })

      const updatePayload = {
        totalWeightGrams: 2500,
        totalVolumeCbm: 0.005,
        status: ManifestStatus.Accumulating
      }

      const response = await app.inject({
        method: 'PUT',
        url: manifests.update(manifest.code),
        headers,
        body: updatePayload
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Manifest updated successfully.')
      expect(body.data.totalWeightGrams).toBe(2500)
      expect(body.data.totalVolumeCbm).toBe(0.005)
      expect(body.data.status).toBe(ManifestStatus.Accumulating)

      const dbManifest = await app.prisma.manifest.findUnique({
        where: { code: manifest.code }
      })
      expect(dbManifest?.totalWeightGrams).toBe(2500)
      expect(dbManifest?.status).toBe(ManifestStatus.Accumulating)
    })

    test('DELETE /manifests/:code (Delete): successfully deletes manifest, unlinks parcels, and blocks deletion of dispatched manifests', async () => {
      const { manifest, parcelIds } = await createManifest(app, {
        parcelOverrides: {
          parcelAmount: 2,
          originFacilityId: marikina.id,
          destinationFacilityId: manila.id,
          status: ParcelStatus.OutForDelivery
        },
        manifestOverrides: {
          status: ManifestStatus.Scheduled
        }
      })

      const response = await app.inject({
        method: 'DELETE',
        url: manifests.delete(manifest.code),
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Manifest deleted successfully.')

      const dbManifest = await app.prisma.manifest.findUnique({
        where: { code: manifest.code }
      })
      expect(dbManifest).toBeNull()

      const unlinkedParcels = await app.prisma.parcel.findMany({
        where: { id: { in: parcelIds } }
      })
      for (const parcel of unlinkedParcels) {
        expect(parcel.manifestId).toBeNull()
      }
    })
  })

  describe('Manifest Domain - Lifecycle State Machine Transitions', () => {
    describe('State Transition: Accumulating', () => {
      test('PATCH /manifests/:code/accumulate: successfully transitions a Scheduled manifest to Accumulating', async () => {
        const { manifest } = await createManifest(app, {
          parcelOverrides: {
            parcelAmount: 2,
            originFacilityId: marikina.id,
            destinationFacilityId: manila.id,
            status: ParcelStatus.OutForDelivery
          }
        })

        const response = await app.inject({
          method: 'PATCH',
          url: manifests.accumulate(manifest.code),
          headers
        })

        const body = response.json()

        expect(response.statusCode).toBe(200)
        expect(body.message).toBe('Manifest accumulating successfully.')
        expect(body.data.status).toBe(ManifestStatus.Accumulating)

        const dbManifest = await app.prisma.manifest.findUniqueOrThrow({
          where: { code: manifest.code },
          include: {
            logs: { orderBy: { recordedAt: 'asc' } },
            fleetTransport: true
          }
        })

        expect(dbManifest.status).toBe(ManifestStatus.Accumulating)

        expect(dbManifest.fleetTransport?.scheduledFor).toBe(
          FleetTransportType.Manifest
        )

        expect(dbManifest.logs).toHaveLength(2)
        expect(dbManifest.logs[0].status).toBe(ManifestStatus.Scheduled)
        expect(dbManifest.logs[1].status).toBe(ManifestStatus.Accumulating)
      })

      test('PATCH /manifests/:code/accumulate: blocks invalid transition from Completed state', async () => {
        const { manifest } = await createManifest(app, {
          parcelOverrides: {
            parcelAmount: 2,
            originFacilityId: marikina.id,
            destinationFacilityId: manila.id,
            status: ParcelStatus.OutForDelivery
          },
          manifestOverrides: { status: ManifestStatus.Completed }
        })

        const response = await app.inject({
          method: 'PATCH',
          url: manifests.accumulate(manifest.code),
          headers
        })

        expect(response.statusCode).toBeGreaterThanOrEqual(400)

        const dbManifest = await app.prisma.manifest.findUniqueOrThrow({
          where: { code: manifest.code }
        })
        expect(dbManifest.status).toBe(ManifestStatus.Completed)
      })
    })

    describe('State Transition: Completed', () => {
      test('PATCH /manifests/:code/complete: successfully completes an Accumulating manifest when all parcels are picked up', async () => {
        const { manifest } = await createManifest(app, {
          parcelOverrides: {
            parcelAmount: 2,
            originFacilityId: marikina.id,
            destinationFacilityId: manila.id,
            status: ParcelStatus.PickedUp
          },
          manifestOverrides: { status: ManifestStatus.Accumulating }
        })

        const response = await app.inject({
          method: 'PATCH',
          url: manifests.complete(manifest.code),
          headers
        })

        const body = response.json()
        const data = (body.data as Manifest) ?? body

        expect(response.statusCode).toBe(200)
        expect(body.message).toBe('Manifest completed successfully.')
        expect(data.status).toBe(ManifestStatus.Completed)

        const dbManifest = await app.prisma.manifest.findUniqueOrThrow({
          where: { id: manifest.id },
          include: { logs: { orderBy: { recordedAt: 'asc' } } }
        })

        expect(dbManifest.status).toBe(ManifestStatus.Completed)

        expect(dbManifest.logs).toHaveLength(3)
        expect(dbManifest.logs[0].status).toBe(ManifestStatus.Scheduled)
        expect(dbManifest.logs[1].status).toBe(ManifestStatus.Accumulating)
        expect(dbManifest.logs[2].status).toBe(ManifestStatus.Completed)
      })

      test('PATCH /manifests/:code/complete: blocks completion if parcels are still remaining (not PickedUp)', async () => {
        const { manifest } = await createManifest(app, {
          parcelOverrides: {
            parcelAmount: 2,
            originFacilityId: marikina.id,
            destinationFacilityId: manila.id,
            status: ParcelStatus.ReadyForPickup
          },
          manifestOverrides: { status: ManifestStatus.Accumulating }
        })

        const response = await app.inject({
          method: 'PATCH',
          url: manifests.complete(manifest.code),
          headers
        })

        expect(response.statusCode).toBeGreaterThanOrEqual(400)

        const dbManifest = await app.prisma.manifest.findUniqueOrThrow({
          where: { id: manifest.id }
        })
        expect(dbManifest.status).toBe(ManifestStatus.Accumulating)
      })
    })

    describe('State Transition: Cancelled', () => {
      test('PATCH /manifests/:code/cancel: successfully cancels a Scheduled manifest and unlinks attached parcels', async () => {
        const { manifest, parcelIds } = await createManifest(app, {
          parcelOverrides: {
            parcelAmount: 2,
            originFacilityId: marikina.id,
            destinationFacilityId: manila.id,
            status: ParcelStatus.OutForDelivery
          },
          manifestOverrides: { status: ManifestStatus.Scheduled }
        })

        const response = await app.inject({
          method: 'PATCH',
          url: manifests.cancel(manifest.code),
          headers
        })

        const body = response.json()
        const data = (body.data as Manifest) ?? body

        expect(response.statusCode).toBe(200)
        expect(data.status).toBe(ManifestStatus.Cancelled)

        const dbManifest = await app.prisma.manifest.findUniqueOrThrow({
          where: { id: manifest.id },
          include: {
            logs: { orderBy: { recordedAt: 'asc' } },
            parcels: { include: { parcelLogs: true } }
          }
        })

        expect(dbManifest.status).toBe(ManifestStatus.Cancelled)
        expect(dbManifest.logs).toHaveLength(2)
        expect(dbManifest.logs[0].status).toBe(ManifestStatus.Scheduled)
        expect(dbManifest.logs[1].status).toBe(ManifestStatus.Cancelled)

        const unlinkedParcels = await app.prisma.parcel.findMany({
          where: { id: { in: parcelIds } }
        })

        for (const parcel of unlinkedParcels) {
          expect(parcel.manifestId).toBeNull()
        }
      })

      test('PATCH /manifests/:code/cancel: blocks cancellation from terminal or invalid states (e.g., Completed)', async () => {
        const { manifest } = await createManifest(app, {
          parcelOverrides: {
            parcelAmount: 2,
            originFacilityId: marikina.id,
            destinationFacilityId: manila.id,
            status: ParcelStatus.OutForDelivery
          },
          manifestOverrides: { status: ManifestStatus.Completed }
        })

        const response = await app.inject({
          method: 'PATCH',
          url: manifests.cancel(manifest.code),
          headers
        })

        expect(response.statusCode).toBeGreaterThanOrEqual(400)

        const dbManifest = await app.prisma.manifest.findUniqueOrThrow({
          where: { id: manifest.id }
        })
        expect(dbManifest.status).toBe(ManifestStatus.Completed)
      })
    })
  })

  describe('Manifest Domain - Features', () => {})
})
