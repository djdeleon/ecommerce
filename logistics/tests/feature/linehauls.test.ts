import { FastifyInstance } from 'fastify'
import { beforeEach, describe, expect, test } from 'vitest'
import {
  ContainerStatus,
  PhysicalVehicleStatus,
  PhysicalVehicle,
  NetworkLeg,
  LinehaulStatus,
  FleetTransportType,
  Sector,
  User,
  ParcelStatus,
  ManifestStatus
} from '@prisma/client'
import { linehauls } from '#modules/linehaul/paths.js'
import {
  infrastructureMarMnl,
  LocalBranchFacilityData,
  MegaGatewayFacilityData
} from '#factory/infrastructure.factory.js'
import { createContainerBarcode } from '#factory/containers.factory.js'
import { createParcel } from '#factory'
import { parcels } from '#modules/parcels/paths.js'
import { containerBarcodes } from '#modules/containers/paths/container-barcode.path.js'
import { generateLinehaulCode } from '#modules/linehaul/service.js'
import { generateManifestCode } from '#modules/manifests/service.js'

describe('Linehaul Domain', async () => {
  let app: FastifyInstance
  let marikina: LocalBranchFacilityData
  let selectedMarikinaSector: Sector
  let selectedMarikinaCourier: User
  let selectedMarikinaVehicle: PhysicalVehicle
  let networkLeg: NetworkLeg
  let manila: MegaGatewayFacilityData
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
    headers = { authorization: `Bearer ${originFacility.localBranchToken}` }
  })

  describe('Linehaul Domain - Module Management', () => {
    test('GET /linehauls (Index): returns facility, network legs, available vehicles, pending master bags, and linehauls', async () => {
      const fleetTransport = await app.prisma.fleetTransport.create({
        data: {
          facilityId: marikina.id,
          courierId: selectedMarikinaCourier.id,
          vehicleId: selectedMarikinaVehicle.id,
          networkLegId: networkLeg.id,
          scheduledFor: FleetTransportType.Manifest,
          scheduledTime: new Date().toISOString()
        }
      })

      const manifest = await app.prisma.manifest.create({
        data: {
          sectorId: selectedMarikinaSector.id,
          fleetTransportId: fleetTransport.id,
          code: await generateManifestCode(app),
          status: ManifestStatus.Scheduled
        }
      })

      const container = marikina.containers[0]

      const containerBarcode = await createContainerBarcode(app, {
        containerId: container.id
      })

      const parcelA = await createParcel(app, {
        originFacilityId: marikina.id,
        currentFacilityId: marikina.id,
        destinationFacilityId: manila.id,
        status: ParcelStatus.Offloaded,
        weightGrams: 2000,
        calculatedCbm: 0.001,
        manifestId: manifest.id,
        deliveryId: null
      })

      await app.inject({
        method: 'PATCH',
        url: parcels.bag({
          trackingNumber: parcelA.trackingNumber,
          containerBarcodeId: containerBarcode.id
        }),
        headers
      })

      await app.inject({
        method: 'PATCH',
        url: containerBarcodes.seal(containerBarcode.id),
        headers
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
      expect(body.data).toHaveProperty('availableVehicles')
      expect(body.data).toHaveProperty('pendingContainerBarcodes')
      expect(body.data).toHaveProperty('linehauls')
      expect(body.data).toHaveProperty('queue')

      expect(body.data.queue).toHaveLength(1)
      const selectedQueue = body.data.queue[0]
      expect(selectedQueue.id).toBeDefined()
      expect(selectedQueue.vehicleProfileId).toBeDefined()
      expect(selectedQueue.assignedFacilityId).toBeDefined()
      expect(selectedQueue.status).toBe(PhysicalVehicleStatus.Available)
      expect(selectedQueue.containers).toBeInstanceOf(Array)
      expect(selectedQueue.containers[0]).toBeDefined()
      expect(selectedQueue.containers[0].totalWeightGrams).toBeDefined()
      expect(selectedQueue.containers[0].totalVolumeCbm).toBeDefined()
      expect(selectedQueue.containers[0].totalDeclaredValue).toBeDefined()
      expect(selectedQueue.containers[0].totalParcels).toBeDefined()

      expect(body.data.facility.id).toBe(marikina.id)
      expect(body.data.facility.code).toBe(marikina.code)

      expect(body.data.availableVehicles).toHaveLength(4)
      expect(body.data.availableVehicles[0].status).toBe(
        PhysicalVehicleStatus.Available
      )

      expect(body.data.pendingContainerBarcodes).toHaveLength(1)
      expect(body.data.pendingContainerBarcodes[0].id).toBe(containerBarcode.id)
      expect(body.data.pendingContainerBarcodes[0].status).toBe(
        ContainerStatus.Sealed
      )
    })

    test('POST /linehauls (Store): successfully creates a linehaul, schedules transport, and links master bags', async () => {
      const container = marikina.containers[0]

      const containerBarcode = await createContainerBarcode(app, {
        containerId: container.id,
        status: ContainerStatus.Sealed,
        totalWeightGrams: 5000,
        totalVolumeCbm: 0.001,
        totalParcels: 1,
        totalDeclaredValue: 1
      })

      const scheduledTimeStr = new Date().toISOString()
      const payload = {
        networkLegId: networkLeg.id,
        courierId: null,
        vehicleId: selectedMarikinaVehicle.id,
        scheduledTime: scheduledTimeStr,
        containerBarcodeIds: [containerBarcode.id]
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
      expect(body.data.totalWeightGrams).toBe(5000)
      expect(body.data.totalVolumeCbm).toBe(0.001)
      expect(body.data.totalParcels).toBe(1)
      expect(body.data.totalBarcodes).toBe(1)

      const dbLinehaul = await app.prisma.linehaul.findUnique({
        where: { code: body.data.code },
        include: {
          fleetTransport: {
            include: { barcodes: true }
          }
        }
      })

      expect(dbLinehaul).not.toBeNull()
    })

    test('GET /linehauls/:code (Show): successfully retrieves a single linehaul with all relations', async () => {
      const container = marikina.containers[0]

      const containerBarcode = await createContainerBarcode(app, {
        containerId: container.id,
        status: ContainerStatus.Sealed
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
          code: await generateLinehaulCode(app),
          fleetTransportId: fleetTransport.id,
          totalWeightGrams: 3000,
          totalVolumeCbm: 0.08
        }
      })

      await app.prisma.containerBarcode.update({
        where: { id: containerBarcode.id },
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
          code: await generateLinehaulCode(app),
          fleetTransportId: fleetTransport.id,
          totalWeightGrams: 2000,
          totalVolumeCbm: 0.05,
          status: LinehaulStatus.Scheduled
        }
      })

      const updatePayload = {
        totalWeightGrams: 6000,
        totalVolumeCbm: 0.12,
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
      expect(body.data.totalWeightGrams).toBe(6000)
      expect(body.data.totalVolumeCbm).toBe(0.12)
      expect(body.data.status).toBe(LinehaulStatus.InTransit)

      const dbLinehaul = await app.prisma.linehaul.findUnique({
        where: { code: linehaul.code }
      })
      expect(dbLinehaul?.totalWeightGrams).toBe(6000)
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
          code: await generateLinehaulCode(app),
          fleetTransportId: fleetTransport.id,
          totalWeightGrams: 5000,
          totalVolumeCbm: 0.1
        }
      })

      const containerBarcode = await createContainerBarcode(app, {
        containerId: marikina.containers[0].id,
        status: ContainerStatus.Sealed,
        fleetTransportId: fleetTransport.id,
        totalWeightGrams: 5000,
        totalVolumeCbm: 0.1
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

      const dbMasterBag = await app.prisma.containerBarcode.findUniqueOrThrow({
        where: { id: containerBarcode.id }
      })
      expect(dbMasterBag.fleetTransportId).toBeNull()
      expect(dbMasterBag.status).toBe(ContainerStatus.Sealed)
    })
  })
})
