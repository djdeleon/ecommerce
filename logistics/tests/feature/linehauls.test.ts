import { FastifyInstance } from 'fastify'
import { beforeEach, describe, expect, test } from 'vitest'
import {
  FacilityType,
  MasterBagStatus,
  UserRole,
  PhysicalVehicleStatus,
  VehicleType,
  TransitMode,
  Facility,
  PhysicalVehicle,
  NetworkLeg,
  LinehaulStatus,
  FleetTransportType
} from '@prisma/client'
import { createUser } from '#factory/user.factory.js'
import { createFacility } from '#factory/facility.factory.js'
import { linehauls } from '#modules/linehaul/paths.js'
import { createNetworkLeg } from '#factory/network-leg.factory.js'

describe('Linehaul Domain', async () => {
  let app: FastifyInstance
  let sourceFacility: Facility
  let destinationFacility: Facility
  let vehicle: PhysicalVehicle
  let networkLeg: NetworkLeg
  let headers: Record<string, string> = {}

  beforeEach(async () => {
    app = globalThis.app

    sourceFacility = await createFacility(app, {
      name: 'Origin Gateway Hub',
      code: 'GW-MNL-01',
      address: 'Manila, Philippines',
      type: FacilityType.MegaGateway,
      longitude: 120.981105,
      latitude: 14.590152,
      parentId: null
    })

    destinationFacility = await createFacility(app, {
      name: 'Destination Regional Center',
      code: 'DC-CEB-01',
      address: 'Cebu, Philippines',
      type: FacilityType.DistributionCenter,
      longitude: 123.8854,
      latitude: 10.3157,
      parentId: null
    })

    const { token: managerToken } = await createUser(app, UserRole.Manager, {
      assignedFacilityId: sourceFacility.id
    })
    headers = { authorization: `Bearer ${managerToken}` }

    const vehicleProfile = await app.prisma.vehicleProfile.create({
      data: {
        brand: 'Isuzu',
        modelName: 'Forward',
        variant: 'Wing Van',
        maxWeightCapacityG: 10000000,
        maxUsableVolumeCbm: 25.0,
        allocationVolumeTarget: 0.8,
        lengthMm: 8000,
        widthMm: 2400,
        heightMm: 2500,
        type: VehicleType.Truck
      }
    })

    vehicle = await app.prisma.physicalVehicle.create({
      data: {
        vehicleProfileId: vehicleProfile.id,
        assignedFacilityId: sourceFacility.id,
        status: PhysicalVehicleStatus.Available,
        plateNumber: 'LNH-9999'
      }
    })

    networkLeg = await createNetworkLeg(app, {
      sourceFacilityId: sourceFacility.id,
      destinationFacilityId: destinationFacility.id,
      laneCode: 'MNL-CEB-01',
      route: {
        type: 'LineString',
        coordinates: [
          [120.981105, 14.590152],
          [123.8854, 10.3157]
        ]
      },
      distanceMtr: 570000,
      vehicleProfile: 'Truck',
      baseTransitDuration: 86400,
      mode: TransitMode.MaritimeRoro,
      cutOffTime: '18:00:00'
    })
  })

  describe('Linehaul Domain - Module Management', () => {
    test('GET /linehauls (Index): returns facility, network legs, available vehicles, pending master bags, and linehauls', async () => {
      // Create a sorting batch required for master bags
      const sortingBatch = await app.prisma.sortingBatch.create({
        data: {
          code: 'SB-MNL-20261005-001',
          facilityId: sourceFacility.id,
          cutOffTime: new Date('1970-01-01T18:00:00.000Z')
        }
      })

      // Create a sealed master bag ready for linehaul dispatch
      const masterBag = await app.prisma.masterBag.create({
        data: {
          code: 'BAG-MNL-CEB-001',
          sortingBatchId: sortingBatch.id,
          currentFacilityId: sourceFacility.id,
          nextFacilityId: destinationFacility.id,
          status: MasterBagStatus.Sealed,
          totalWeight: 5000,
          totalCbm: 0.15
        }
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

      expect(body.data.facility.id).toBe(sourceFacility.id)
      expect(body.data.facility.code).toBe(sourceFacility.code)

      expect(body.data.networkLegs).toHaveLength(1)
      expect(body.data.networkLegs[0].id).toBe(networkLeg.id)

      expect(body.data.availableVehicles).toHaveLength(1)
      expect(body.data.availableVehicles[0].id).toBe(vehicle.id)
      expect(body.data.availableVehicles[0].status).toBe(
        PhysicalVehicleStatus.Available
      )

      expect(body.data.pendingMasterBags).toHaveLength(1)
      expect(body.data.pendingMasterBags[0].id).toBe(masterBag.id)
      expect(body.data.pendingMasterBags[0].status).toBe(MasterBagStatus.Sealed)
    })

    test('POST /linehauls (Store): successfully creates a linehaul, schedules transport, and links master bags', async () => {
      const sortingBatch = await app.prisma.sortingBatch.create({
        data: {
          code: 'SB-MNL-20261005-002',
          facilityId: sourceFacility.id,
          cutOffTime: new Date('1970-01-01T18:00:00.000Z')
        }
      })

      const masterBag = await app.prisma.masterBag.create({
        data: {
          code: 'BAG-MNL-CEB-002',
          sortingBatchId: sortingBatch.id,
          currentFacilityId: sourceFacility.id,
          nextFacilityId: destinationFacility.id,
          status: MasterBagStatus.Sealed,
          totalWeight: 4000,
          totalCbm: 0.1
        }
      })

      const scheduledTimeStr = new Date().toISOString()
      const payload = {
        networkLegId: networkLeg.id,
        courierId: null,
        vehicleId: vehicle.id,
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
      const sortingBatch = await app.prisma.sortingBatch.create({
        data: {
          code: 'SB-MNL-20261005-003',
          facilityId: sourceFacility.id,
          cutOffTime: new Date('1970-01-01T18:00:00.000Z')
        }
      })

      const masterBag = await app.prisma.masterBag.create({
        data: {
          code: 'BAG-MNL-CEB-003',
          sortingBatchId: sortingBatch.id,
          currentFacilityId: sourceFacility.id,
          nextFacilityId: destinationFacility.id,
          status: MasterBagStatus.Sealed,
          totalWeight: 3000,
          totalCbm: 0.08
        }
      })

      const fleetTransport = await app.prisma.fleetTransport.create({
        data: {
          facilityId: sourceFacility.id,
          vehicleId: vehicle.id,
          networkLegId: networkLeg.id,
          scheduledFor: FleetTransportType.LineHaul,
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
          facilityId: sourceFacility.id,
          vehicleId: vehicle.id,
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
      const sortingBatch = await app.prisma.sortingBatch.create({
        data: {
          code: 'SB-MNL-20261005-004',
          facilityId: sourceFacility.id,
          cutOffTime: new Date('1970-01-01T18:00:00.000Z')
        }
      })

      const fleetTransport = await app.prisma.fleetTransport.create({
        data: {
          facilityId: sourceFacility.id,
          vehicleId: vehicle.id,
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

      const masterBag = await app.prisma.masterBag.create({
        data: {
          code: 'BAG-MNL-CEB-004',
          sortingBatchId: sortingBatch.id,
          currentFacilityId: sourceFacility.id,
          nextFacilityId: destinationFacility.id,
          status: MasterBagStatus.Dispatched,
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
