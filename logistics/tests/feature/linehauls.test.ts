import { FastifyInstance } from 'fastify'
import { beforeEach, describe, expect, test } from 'vitest'
import {
  MasterBagStatus,
  PhysicalVehicleStatus,
  PhysicalVehicle,
  NetworkLeg,
  LinehaulStatus,
  FleetTransportType,
  Sector,
  User,
  HandoffType,
  ParcelStatus
} from '@prisma/client'
import { linehauls } from '#modules/linehaul/paths.js'
import {
  infrastructureMarMnl,
  LocalBranchFacilityData,
  MegaGatewayFacilityData
} from '#factory/infrastructure.factory.js'
import { createManifest } from '#factory/manifest.factory.js'

describe('Linehaul Domain', async () => {
  let app: FastifyInstance
  let marikina: LocalBranchFacilityData
  let selectedMarikinaSector: Sector
  let selectedMarikinaCourier: User
  let selectedMarikinaVehicle: PhysicalVehicle
  let networkLeg: NetworkLeg
  let manila: MegaGatewayFacilityData
  let selectedManilaSector: Sector
  let headers: Record<string, string> = {}

  beforeEach(async () => {
    app = globalThis.app

    const { originFacility, destinationFacility, networkLegRoute } =
      await infrastructureMarMnl(app)

    marikina = originFacility
    selectedMarikinaSector = originFacility.localBranchSector
    selectedMarikinaVehicle = originFacility.vehicles[0]
    selectedMarikinaCourier = originFacility.couriers[0]
    networkLeg = networkLegRoute

    manila = destinationFacility
    selectedManilaSector = destinationFacility.megaGatewaySector
    headers = { authorization: `Bearer ${originFacility.localBranchToken}` }
  })

  describe('Linehaul Domain - Module Management', () => {
    test.only('GET /linehauls (Index): returns facility, network legs, available vehicles, pending master bags, and linehauls', async () => {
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
          deliveryId: null,
          masterBagId: marikina.masterBags[0].id
        },
        fleetTransportOverrides: {
          facilityId: marikina.id,
          vehicleId: selectedMarikinaVehicle.id,
          courierId: selectedMarikinaCourier.id
        }
      })

      const masterBag = await app.prisma.masterBag.update({
        where: { id: marikina.masterBags[0].id },
        data: { status: MasterBagStatus.Sealed }
      })

      const response = await app.inject({
        method: 'GET',
        url: linehauls.index,
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Linehauls retrieved successfully.')
      expect(body.data).toHaveProperty('facility')
      expect(body.data).toHaveProperty('networkLegs')
      expect(body.data).toHaveProperty('availableVehicles')
      expect(body.data).toHaveProperty('pendingMasterBags')
      expect(body.data).toHaveProperty('linehauls')

      expect(body.data.facility.id).toBe(marikina.id)
      expect(body.data.facility.code).toBe(marikina.code)

      expect(body.data.networkLegs).toHaveLength(1)
      expect(body.data.networkLegs[0].id).toBe(networkLeg.id)

      expect(body.data.availableVehicles).toHaveLength(4)
      expect(body.data.availableVehicles[0].status).toBe(
        PhysicalVehicleStatus.Available
      )

      expect(body.data.pendingMasterBags).toHaveLength(1)
      expect(body.data.pendingMasterBags[0].id).toBe(masterBag.id)
      expect(body.data.pendingMasterBags[0].status).toBe(MasterBagStatus.Sealed)
    })

    test('POST /linehauls (Store): successfully creates a linehaul, schedules transport, and links master bags', async () => {
      const masterBag = await app.prisma.masterBag.update({
        where: { id: marikina.masterBags[0].id },
        data: { status: MasterBagStatus.Sealed }
      })

      const scheduledTimeStr = new Date().toISOString()
      const payload = {
        networkLegId: networkLeg.id,
        courierId: null,
        vehicleId: selectedMarikinaVehicle.id,
        currentWeightGrams: 4000,
        currentVolumeCbm: 0.1,
        scheduledTime: scheduledTimeStr,
        masterBagIds: [masterBag.id]
      }

      const response = await app.inject({
        method: 'POST',
        url: linehauls.store,
        headers,
        body: payload
      })

      const body = response.json()

      expect(response.statusCode).toBe(201)
      expect(body.message).toBe('Linehaul created successfully.')
      expect(body.data.code).toMatch(/^LNH-\d{8}-\d{3}$/)
      expect(body.data.status).toBe(LinehaulStatus.Scheduled)
      expect(body.data.totalMasterBags).toBe(1)
      expect(body.data.currentWeightGrams).toBe(4000)

      const dbLinehaul = await app.prisma.linehaul.findUnique({
        where: { code: body.data.code },
        include: {
          fleetTransport: {
            include: { masterBags: true }
          }
        }
      })

      expect(dbLinehaul).not.toBeNull()
      expect(dbLinehaul?.fleetTransport.masterBags).toHaveLength(1)
    })

    test('GET /linehauls/:code (Show): successfully retrieves a single linehaul with all relations', async () => {
      const masterBag = await app.prisma.masterBag.update({
        where: { id: marikina.masterBags[0].id },
        data: { status: MasterBagStatus.Sealed }
      })

      const fleetTransport = await app.prisma.fleetTransport.create({
        data: {
          facilityId: marikina.id,
          vehicleId: selectedMarikinaVehicle.id,
          networkLegId: networkLeg.id,
          scheduledFor: FleetTransportType.Linehaul,
          scheduledTime: new Date()
        }
      })

      const linehaul = await app.prisma.linehaul.create({
        data: {
          code: 'LNH-20261005-001',
          fleetTransportId: fleetTransport.id,
          currentWeightGrams: 3000,
          currentVolumeCbm: 0.08
        }
      })

      await app.prisma.masterBag.update({
        where: { id: masterBag.id },
        data: { fleetTransportId: fleetTransport.id }
      })

      const response = await app.inject({
        method: 'GET',
        url: linehauls.show(linehaul.code),
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Linehaul retrieved successfully.')
      expect(body.data.code).toBe(linehaul.code)
      expect(body.data).toHaveProperty('fleetTransport')
    })

    test('PUT /linehauls/:code (Update): successfully updates linehaul data', async () => {
      const fleetTransport = await app.prisma.fleetTransport.create({
        data: {
          facilityId: marikina.id,
          vehicleId: selectedMarikinaVehicle.id,
          networkLegId: networkLeg.id,
          scheduledFor: FleetTransportType.Linehaul,
          scheduledTime: new Date()
        }
      })

      const linehaul = await app.prisma.linehaul.create({
        data: {
          code: 'LNH-20261005-002',
          fleetTransportId: fleetTransport.id,
          currentWeightGrams: 2000,
          currentVolumeCbm: 0.05,
          status: LinehaulStatus.Scheduled
        }
      })

      const updatePayload = {
        currentWeightGrams: 6000,
        currentVolumeCbm: 0.12,
        status: LinehaulStatus.InTransit
      }

      const response = await app.inject({
        method: 'PUT',
        url: linehauls.update(linehaul.code),
        headers,
        body: updatePayload
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Linehaul updated successfully.')
      expect(body.data.currentWeightGrams).toBe(6000)
      expect(body.data.currentVolumeCbm).toBe(0.12)
      expect(body.data.status).toBe(LinehaulStatus.InTransit)

      const dbLinehaul = await app.prisma.linehaul.findUnique({
        where: { code: linehaul.code }
      })
      expect(dbLinehaul?.currentWeightGrams).toBe(6000)
      expect(dbLinehaul?.status).toBe(LinehaulStatus.InTransit)
    })

    test('DELETE /linehauls/:code (Delete): successfully deletes linehaul and releases associated master bags', async () => {
      const fleetTransport = await app.prisma.fleetTransport.create({
        data: {
          facilityId: marikina.id,
          vehicleId: selectedMarikinaVehicle.id,
          networkLegId: networkLeg.id,
          scheduledFor: FleetTransportType.Linehaul,
          scheduledTime: new Date()
        }
      })

      const linehaul = await app.prisma.linehaul.create({
        data: {
          code: 'LNH-20261005-003',
          fleetTransportId: fleetTransport.id,
          currentWeightGrams: 5000,
          currentVolumeCbm: 0.1
        }
      })

      const masterBag = await app.prisma.masterBag.update({
        where: { id: marikina.masterBags[0].id },
        data: {
          currentFacilityId: marikina.id,
          nextFacilityId: manila.id,
          status: MasterBagStatus.Sealed,
          fleetTransportId: fleetTransport.id,
          totalWeight: 5000,
          totalCbm: 0.1
        }
      })

      const response = await app.inject({
        method: 'DELETE',
        url: linehauls.delete(linehaul.code),
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Linehaul deleted successfully.')

      const dbLinehaul = await app.prisma.linehaul.findUnique({
        where: { code: linehaul.code }
      })
      expect(dbLinehaul).toBeNull()

      const dbMasterBag = await app.prisma.masterBag.findUniqueOrThrow({
        where: { id: masterBag.id }
      })
      expect(dbMasterBag.fleetTransportId).toBeNull()
      expect(dbMasterBag.status).toBe(MasterBagStatus.Sealed)
    })
  })
})
