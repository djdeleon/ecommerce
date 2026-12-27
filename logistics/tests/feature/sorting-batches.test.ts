import { createFacility, createParcel } from '#factory'
import {
  ParcelStatus,
  ManifestStatus,
  UserRole,
  Courier,
  FleetTransportType,
  SortingBatchStatus,
  PhysicalVehicle,
  Sector,
  User
} from '@prisma/client'
import { FastifyInstance } from 'fastify'
import { describe, beforeEach, test, expect } from 'vitest'
import { seedMasterInfrustructure } from '../../prisma/seeders/tests/master-infrastructure-tests.seed.js'
import { fleetTransports } from '#modules/fleet-transports/paths.js'
import { parcels } from '#modules/parcels/paths.js'
import { sortingBatches } from '#modules/sorting-batches/paths.js'
import { createFleetTransport } from '#factory/fleet-transport.factory.js'
import { createManifest } from '#factory/manifest.factory.js'
import { createUser } from '#factory/user.factory.js'
import { createSortingBatch } from '#factory/sorting-batch.factory.js'
import {
  infrastructureMarMnl,
  LocalBranchFacilityData,
  MegaGatewayFacilityData
} from '#factory/infrastructure.factory.js'

describe('Sorting Batch Management', () => {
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

  describe('Two Ways of Sortation', () => {
    /**
     * Manual Sortation doesn't need Sorting Batch. It works with Master Bag
     */

    /**
     * For Manual Sorting
     * - [Manifest]: ArrivedAtOriginHub -> Offloaded -> Bagged -> InCargo -> DepartedFromOriginHub
     * - [Delivery]: ArrivedAtDestinationHub -> Offloaded -> Bagged -> InCargo -> OutForDelivery -> Delivered
     */
    test.skip('Manual Sortation (Local Branch Facility)', async () => {
      const parcel = await createParcel(app, {
        weightGrams: 2000,
        lengthCm: 30,
        widthCm: 20,
        heightCm: 10,
        status: ParcelStatus.ArrivedAtHub
      })
      const parcelLogs = await app.prisma.parcelLog.findMany({
        where: { id: parcel.id }
      })
      console.log({ parcelLogs })
      const masterBag = await createMasterBag(app)
      console.log({ parcel, masterBag })
    })

    /**
     * For Automatic Sorting
     * - ArrivedAtHub -> Offloaded -> Sorting -> Bagged -> InCargo -> DepartedFromHub
     */

    test.skip('arrived parcels can be set to bagged', async () => {
      await seedMasterInfrustructure(app)

      const result = await createManifest(app, {
        parcelOverrides: { status: ParcelStatus.ArrivedAtOriginHub },
        manifestOverrides: { status: ManifestStatus.Arrived }
      })

      const selectedParcel = await app.prisma.parcel.findUniqueOrThrow({
        where: { id: result.parcelIds[0] }
      })

      const response = await app.inject({
        method: 'PATCH',
        url: parcels.bagged(selectedParcel.trackingNumber)
      })

      const body = response.json()
      const data = body.data ?? body

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Parcel is bagged successfully.')
      expect(data.status).toBe(ParcelStatus.Bagged)

      const parcelLog = await app.prisma.parcelLog.findFirst({
        where: {
          parcelId: selectedParcel.id,
          status: ParcelStatus.Bagged
        },
        orderBy: { createdAt: 'desc' }
      })
      expect(parcelLog).toBeDefined()
      expect(parcelLog?.parcelId).toBe(selectedParcel.id)
      expect(parcelLog?.status).toBe(ParcelStatus.Bagged)
      expect(parcelLog?.description).toBeDefined()
    })

    test.skip('bagged parcels can be scheduled to move on to the next facility', async () => {
      await seedMasterInfrustructure(app)

      const result = await createManifest(app, {
        parcelOverrides: { status: ParcelStatus.ArrivedAtOriginHub },
        manifestOverrides: { status: ManifestStatus.Arrived }
      })

      const {
        id: facilityId,
        sectors,
        vehicles: vehicleList,
        users: couriers,
        sourceLegs
      } = await app.prisma.facility.findFirstOrThrow({
        where: { code: 'DC-PAR-01' },
        include: {
          sectors: true,
          vehicles: true,
          users: {
            where: { role: UserRole.Courier },
            include: { courier: true }
          },
          sourceLegs: true
        }
      })
      const selectedVehicle = vehicleList[0]
      const selectedCourier = couriers[0].courier as Courier
      const selectedNetworkLeg = sourceLegs[0] // 'LEG-PAR-MNL-IN'
      const { token } = await createUser(app, UserRole.Manager, {
        assignedFacilityId: facilityId
      })

      const payload = {
        courierId: selectedCourier.id,
        vehicleId: selectedVehicle.id,
        networkLegId: selectedNetworkLeg.id,
        scheduledFor: FleetTransportType.LineHaul,
        scheduledTime: '2026-10-23T08:00:00.000Z'
      }
      const response = await app.inject({
        method: 'POST',
        url: fleetTransports.store,
        headers: {
          authorization: `Bearer ${token}`
        },
        body: payload
      })

      const body = response.json()
      const data = body.data ?? body

      expect(response.statusCode).toBe(201)
      expect(body.message).toBe('Fleet Transport created successfully.')

      expect(data.id).toBeDefined()
      expect(data.courierId).toBe(selectedCourier.id)
      expect(data.vehicleId).toBe(selectedVehicle.id)
      expect(data.networkLegId).toBe(selectedNetworkLeg.id)
    })

    test.skip('bagged parcels can be set to departed from hub', async () => {
      await seedMasterInfrustructure(app)

      const result = await createManifest(app, {
        parcelOverrides: { status: ParcelStatus.Bagged },
        manifestOverrides: { status: ManifestStatus.Arrived }
      })

      const selectedParcel = await app.prisma.parcel.findUniqueOrThrow({
        where: { id: result.parcelIds[0] }
      })

      const response = await app.inject({
        method: 'PATCH',
        url: parcels.departedFromHub(selectedParcel.trackingNumber)
      })

      const body = response.json()
      const data = body.data ?? body

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Parcel is departed from hub successfully.')
      expect(data.status).toBe(ParcelStatus.DepartedFromHub)

      const parcelLog = await app.prisma.parcelLog.findFirst({
        where: {
          parcelId: selectedParcel.id,
          status: ParcelStatus.DepartedFromHub
        },
        orderBy: { createdAt: 'desc' }
      })
      expect(parcelLog).toBeDefined()
      expect(parcelLog?.parcelId).toBe(selectedParcel.id)
      expect(parcelLog?.status).toBe(ParcelStatus.DepartedFromHub)
      expect(parcelLog?.description).toBeDefined()
    })

    test.skip('a departed parcel can be set to arrived at hub', async () => {
      await seedMasterInfrustructure(app)

      // Static Routing Pipeline ("DC-PAR-01 > GW-MNL-01 > BR-MAR-01")
      const originFacility = await app.prisma.facility.findFirstOrThrow({
        where: { code: 'DC-PAR-01' }
      })
      const destinationFacility = await app.prisma.facility.findFirstOrThrow({
        where: { code: 'BR-MAR-01' } // Final Destination not the next one
      })

      const result = await createManifest(app, {
        parcelOverrides: {
          status: ParcelStatus.DepartedFromHub,
          originFacilityId: originFacility.id,
          currentFacilityId: originFacility.id,
          destinationFacilityId: destinationFacility.id,
          sortingCodeCache: 'NCR-MTR-MAR-S01',
          routingPipelineCache: 'DC-PAR-01 > GW-MNL-01 > BR-MAR-01'
        },
        manifestOverrides: { status: ManifestStatus.Arrived }
      })

      const selectedParcel = await app.prisma.parcel.findUniqueOrThrow({
        where: { id: result.parcelIds[0] }
      })

      const response = await app.inject({
        method: 'PATCH',
        url: parcels.arrivedAtHub(selectedParcel.trackingNumber)
      })

      const body = response.json()
      const data = body.data ?? body
      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Parcel has arrived at hub successfully.')
      expect(data.status).toBe(ParcelStatus.ArrivedAtHub)

      expect(data.originFacilityId).toBe(2)
      expect(data.currentFacilityId).toBe(1)
      expect(data.destinationFacilityId).toBe(3)
    })

    // Reserved for GPS Simulation (Both Arrive and Dispatch need an endpoint)
    test.skip('a bagged parcel and sealed master bag can depart from hub', async () => {
      await seedMasterInfrustructure(app)

      const result = await createManifest(app, {
        parcelOverrides: { status: ParcelStatus.ArrivedAtOriginHub },
        manifestOverrides: { status: ManifestStatus.Arrived }
      })

      const {
        id: facilityId,
        sectors,
        vehicles,
        users: couriers,
        sourceLegs
      } = await app.prisma.facility.findFirstOrThrow({
        where: { code: 'GW-MNL-01' },
        include: {
          sectors: true,
          vehicles: true,
          users: {
            where: { role: UserRole.Courier },
            include: { courier: true }
          },
          sourceLegs: true
        }
      })
      const selectedVehicle = vehicles[0]
      const selectedCourier = couriers[0].courier as Courier
      const selectedNetworkLeg = sourceLegs[1] // 'LEG-MNL-MAR-OUT'

      const courierSchedule = await createFleetTransport(app, {
        scheduledFor: FleetTransportType.LineHaul,
        courierId: selectedCourier.id,
        vehicleId: selectedVehicle.id,
        networkLegId: selectedNetworkLeg.id
      })

      // Now, this is where the driver is going to scan the master bag to dispatch
      // - we gonna hit another master bag endpoint
      const masterBag = await createMasterBag(app, {
        status: MasterBagStatus.Sealed
      })

      /**
       * GeoFencing
       * - This is where we gonna integrate the gps (VehicleLocationLogs)
       */

      // From coordsPointA to coordsPointB is 123.74meters (Haversine)
      const coordsPointA = [120.98091, 14.59009]
      const coordsPointB = [120.98056, 14.59115]
      const longitudeDiff = 0.00035 // 120.98091 - 120.98056
      const latitudeDiff = -0.00106 // 14.59009 - 14.59115
      // so to move the Dot from Point A to Point B (Simulating the Vehicle GPS Movement)
      // First the Longitude of Point A should get from 120.98091 to 120.98056
      // - which we can subtract Point A's Longitude to Point B's Longitude which is 0.00035
      // - - We can use this longitudeDiff to decrementally subtract the Point A' Longitude
      // Second the Latitude
      // - we need to incrementally add the latitudeDiff
    })

    test.skip('a bagged parcel and sealed master bag can arrive at the destination hub', async () => {})

    test.skip('a bagged parcel and sealed master bag at the destination hub can be sorted to their designated sectors', async () => {
      await seedMasterInfrustructure(app)

      await createSortingBatch(app, { status: SortingBatchStatus.Active })

      // Static Routing Pipeline ("DC-PAR-01 > GW-MNL-01 > BR-MAR-01")
      const originFacility = await app.prisma.facility.findFirstOrThrow({
        where: { code: 'DC-PAR-01' }
      })
      const destinationFacility = await app.prisma.facility.findFirstOrThrow({
        where: { code: 'BR-MAR-01' } // Final Destination not the next one
      })

      const result = await createManifest(app, {
        parcelOverrides: {
          status: ParcelStatus.DepartedFromHub,
          originFacilityId: originFacility.id,
          currentFacilityId: originFacility.id,
          destinationFacilityId: destinationFacility.id,
          sortingCodeCache: 'NCR-MTR-MAR-S01',
          routingPipelineCache: 'DC-PAR-01 > GW-MNL-01 > BR-MAR-01'
        },
        manifestOverrides: { status: ManifestStatus.Arrived }
      })

      const selectedParcel = await app.prisma.parcel.findUniqueOrThrow({
        where: { id: result.parcelIds[0] }
      })

      const sortingCodeSegments = selectedParcel.sortingCodeCache.split('-')
      const sectorKey = sortingCodeSegments[sortingCodeSegments.length - 1]
      console.log(sectorKey)

      const destinationSector = await app.prisma.sector.findUniqueOrThrow({
        where: { id: selectedParcel.destinationSectorId }
      })
      console.log(destinationSector)
      return

      const response = await app.inject({
        method: 'POST',
        url: sortingBatches.tunnelScan(selectedParcel.trackingNumber)
      })
    })

    test.skip('an arrived at hub parcel can be moved to the next destination facility', async () => {
      await seedMasterInfrustructure(app)

      // Static Routing Pipeline ("DC-PAR-01 > GW-MNL-01 > BR-MAR-01")
      const originFacility = await app.prisma.facility.findFirstOrThrow({
        where: { code: 'DC-PAR-01' }
      })
      const destinationFacility = await app.prisma.facility.findFirstOrThrow({
        where: { code: 'BR-MAR-01' } // Final Destination not the next one
      })
      const currentFacility = await app.prisma.facility.findFirstOrThrow({
        where: { code: 'GW-MNL-01' } // Parcel is currently at MNL Gateway
      })

      const result = await createManifest(app, {
        parcelOverrides: {
          status: ParcelStatus.ArrivedAtHub,
          originFacilityId: originFacility.id,
          currentFacilityId: currentFacility.id,
          destinationFacilityId: destinationFacility.id,
          sortingCodeCache: 'NCR-MTR-MAR-S01',
          routingPipelineCache: 'DC-PAR-01 > GW-MNL-01 > BR-MAR-01'
        },
        manifestOverrides: { status: ManifestStatus.Arrived }
      })

      const selectedParcel = await app.prisma.parcel.findUniqueOrThrow({
        where: { id: result.parcelIds[0] }
      })

      const sortingBatch = await createSortingBatch(app, {
        status: SortingBatchStatus.Active // simulates the running of the Converyor Belt
      })
      console.log({ selectedParcel, sortingBatch })
      return

      /**
       * This is now where we have sorting batch
       * - I think the next parcel status transition would be 'Sorted'
       * - when do we begin the Sortation?
       * - - I think we can virtually think that a facility has a "Sorting Machine" that runs thrice a day.
       * - - this runs in schedule.
       * - - let's add some constraints
       * - - - in the morning, it only runs when there are 3 or more
       * - - - it runs again in the morning when the other batch of 3 or more parcels are ready to be sorted
       * - - - it runs the last time in the afternoon for the last sortation of the day.
       */

      /**
       * TODO
       * Based on Falcon's YT Video
       * 1. Bulk Random Parcels feeding the Sorting Machine
       * - at this point there's no tracking needed for the parcel status
       * 2. Orientation
       * - For the parcel to face the Barcode Scanner in the middle of the Sorting Machine
       * - But I'll go with Multi-Sided Barcode Scanners so it doesn't matter where the parcel is facing
       * 3. Weighing
       * 4. Spacing
       * 5. Tunnel Scan (Barcode and Dimension)
       * - the parcel is scanned ('Sorting')
       * 6. Sorting into Collection Chutes
       * - no need to have a schema for the chutes, it is the physical representation of a facility
       * 7. Secondary Sorting into Master Bags (With Master Barcode)
       * - the parcel is scanned ('Bagged')
       *
       * next would be scheduling the outbound. MNL to MAR
       *
       * TODO: DO THE SIMULATION HARDWARE SENDOR ENDPOINTS (TUNNEL BARCODE SCAN, WEIGH, DIMENSION)
       * - For Parcel Attribute Audit
       */

      const response = await app.inject({
        method: 'PATCH',
        url: parcels.arrivedAtHub(selectedParcel.trackingNumber)
      })

      const body = response.json()
      const data = body.data ?? body
    })
  })

  describe.only('Sorting Batch Domain - Module Management', () => {
    test('GET /sorting-batches (Index): successfully retrieves all sorting batches with facility relations and status types', async () => {
      const { token } = await createUser(app, UserRole.Manager)
      await createSortingBatch(app)

      const response = await app.inject({
        method: 'GET',
        url: sortingBatches.index,
        headers: {
          authorization: `Bearer ${token}`
        }
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Sorting Batches retrieved successfully.')
      expect(body.data).toHaveProperty('sortingBatches')
      expect(Array.isArray(body.data.sortingBatches)).toBe(true)
      expect(body.data.sortingBatches.length).toBeGreaterThan(0)
      expect(body.data.sortingBatches[0]).toMatchObject({
        id: expect.any(Number),
        code: expect.any(String),
        facilityId: expect.any(Number),
        status: expect.any(String),
        facility: expect.any(Object),
        _count: expect.any(Object)
      })
    })

    test('POST /sorting-batches (Store): successfully creates a new sorting batch with generated shift code', async () => {
      const facility = await createFacility(app)

      const { token } = await createUser(app, UserRole.Manager, {
        assignedFacilityId: facility.id
      })

      const payload = {
        startTime: '1970-01-01T18:00:00Z',
        endTime: '1970-01-01T04:00:00Z',
        cutOffTime: '1970-01-01T23:00:00Z',
        facilityId: facility.id
      }

      const response = await app.inject({
        method: 'POST',
        url: sortingBatches.store,
        headers: {
          authorization: `Bearer ${token}`
        },
        body: payload
      })

      const body = response.json()

      expect(response.statusCode).toBe(201)
      expect(body.message).toBe('Sorting Batch created successfully.')
      expect(body.data.status).toBe(SortingBatchStatus.Scheduled)
      expect(body.data).toMatchObject({
        id: expect.any(Number),
        code: expect.any(String),
        facilityId: payload.facilityId,
        cutOffTime: expect.any(String),
        createdAt: expect.any(String),
        updatedAt: expect.any(String)
      })
    })

    test('GET /sorting-batches/:id (Show): successfully retrieves a single sorting batch with facility, master bags, and loose parcels', async () => {
      const { token } = await createUser(app, UserRole.Manager)
      const createdBatch = await createSortingBatch(app)

      const response = await app.inject({
        method: 'GET',
        url: sortingBatches.show(createdBatch.id),
        headers: {
          authorization: `Bearer ${token}`
        }
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Sorting Batch retrieved successfully.')
      expect(body.data).toMatchObject({
        id: createdBatch.id,
        code: createdBatch.code,
        facilityId: createdBatch.facilityId,
        facility: expect.any(Object),
        barcodes: expect.any(Array),
        looseParcels: expect.any(Array)
      })
    })

    test('PUT /sorting-batches/:id (Update): successfully updates sorting batch status and shift timestamps', async () => {
      const { token } = await createUser(app, UserRole.Manager)

      const createdBatch = await createSortingBatch(app)

      const updatePayload = {
        status: SortingBatchStatus.Active
      }

      const response = await app.inject({
        method: 'PUT',
        url: sortingBatches.update(createdBatch.id),
        headers: {
          authorization: `Bearer ${token}`
        },
        body: updatePayload
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Sorting Batch updated successfully.')
      expect(body.data).toMatchObject({
        id: createdBatch.id,
        status: updatePayload.status
      })
    })

    test('DELETE /sorting-batches/:id (Delete): successfully deletes a sorting batch', async () => {
      const { token } = await createUser(app, UserRole.Manager)

      const createdBatch = await createSortingBatch(app)

      const response = await app.inject({
        method: 'DELETE',
        url: sortingBatches.delete(createdBatch.id),
        headers: {
          authorization: `Bearer ${token}`
        }
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Sorting Batch deleted successfully.')

      const deletedRecord = await app.prisma.sortingBatch.findUnique({
        where: { id: createdBatch.id }
      })
      expect(deletedRecord).toBeNull()
    })
  })

  describe.only('Sorting Batch Domain - State Transitions', () => {
    test('PATCH /sorting-batches/:id/active: successfully activates a Scheduled sorting batch, sets startTime, and logs transition', async () => {
      const batch = await createSortingBatch(app, {
        status: SortingBatchStatus.Scheduled
      })

      const response = await app.inject({
        method: 'PATCH',
        url: sortingBatches.active(batch.id),
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Sorting Batch activated successfully.')
      expect(body.data).toMatchObject({
        id: batch.id,
        status: SortingBatchStatus.Active,
        startTime: expect.any(String)
      })

      const log = await app.prisma.sortingBatchLog.findFirst({
        where: {
          sortingBatchId: batch.id,
          status: SortingBatchStatus.Active
        }
      })
      expect(log).not.toBeNull()
      expect(log?.description).toContain(batch.code)
    })

    test('PATCH /sorting-batches/:id/complete: successfully completes an Active sorting batch, sets completedAt, and logs total processed parcels', async () => {
      const batch = await createSortingBatch(app, {
        status: SortingBatchStatus.Active
      })

      const response = await app.inject({
        method: 'PATCH',
        url: sortingBatches.complete(batch.id),
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Sorting Batch completed successfully.')
      expect(body.data).toMatchObject({
        id: batch.id,
        status: SortingBatchStatus.Completed,
        completedAt: expect.any(String),
        endTime: expect.any(String)
      })

      const log = await app.prisma.sortingBatchLog.findFirst({
        where: {
          sortingBatchId: batch.id,
          status: SortingBatchStatus.Completed
        }
      })
      expect(log).not.toBeNull()
      expect(log?.description).toContain(batch.code)
    })

    test('PATCH /sorting-batches/:id/cancel: successfully cancels a sorting batch with reason and logs transition', async () => {
      const batch = await createSortingBatch(app, {
        status: SortingBatchStatus.Scheduled
      })

      const response = await app.inject({
        method: 'PATCH',
        url: sortingBatches.cancel(batch.id),
        headers,
        body: {
          reason: 'Power interruption at sorting hub'
        }
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Sorting Batch cancelled successfully.')
      expect(body.data).toMatchObject({
        id: batch.id,
        status: SortingBatchStatus.Cancelled
      })

      const log = await app.prisma.sortingBatchLog.findFirst({
        where: {
          sortingBatchId: batch.id,
          status: SortingBatchStatus.Cancelled
        }
      })
      expect(log).not.toBeNull()
      expect(log?.description).toContain('Power interruption at sorting hub')
    })
  })

  describe.only('Sorting Batch Domain - Tunnel Scanner Pass', () => {
    test('POST /sorting-batches/tunnel-scan/:trackingNumber: successfully audits parcel dimensions, assigns active master bag, and transitions parcel to Sorting', async () => {
      await createSortingBatch(app, { status: SortingBatchStatus.Active })

      const result = await createManifest(app, {
        facilityId: marikina.id,
        parcelOverrides: {
          status: ParcelStatus.Offloaded,
          originFacilityId: marikina.id,
          currentFacilityId: marikina.id,
          destinationFacilityId: manila.id
        },
        manifestOverrides: { status: ManifestStatus.Completed }
      })

      const selectedParcel = await app.prisma.parcel.findUniqueOrThrow({
        where: { id: result.parcelIds[0] }
      })

      const response = await app.inject({
        method: 'POST',
        url: sortingBatches.tunnelScan(selectedParcel.trackingNumber),
        headers
      })

      const body = response.json()
      const data = body.data ?? body
      const { auditedParcel, targetFacility } = data.data

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Sorting Batch Parcel scanned successfully.')

      expect(data.tunnelSensorStatus).toBe('SUCCESS')
      expect(data.hardwareMessage).toBeDefined()

      expect(targetFacility.code).toBe(manila.code)
      expect(auditedParcel).toBeDefined()
      expect(auditedParcel.parcelId).toBe(selectedParcel.id)
      expect(auditedParcel.weightGrams).toBeGreaterThan(0)
      expect(auditedParcel.calculatedCbm).toBeGreaterThan(0)

      const updatedParcel = await app.prisma.parcel.findUnique({
        where: { id: selectedParcel.id }
      })
      expect(updatedParcel?.status).toBe(ParcelStatus.Bagged)

      const auditLog = await app.prisma.parcelAuditLog.findUnique({
        where: { parcelId: selectedParcel.id }
      })
      expect(auditLog).toBeDefined()
      expect(auditLog?.weightGrams).toBe(auditedParcel.weightGrams)

      const logs = await app.prisma.parcelLog.findMany({
        where: {
          parcelId: selectedParcel.id
        },
        orderBy: { createdAt: 'desc' }
      })
      expect(logs[0].status).toBe(ParcelStatus.Bagged)
      expect(logs[1].status).toBe(ParcelStatus.Sorting)
    })
  })
})
