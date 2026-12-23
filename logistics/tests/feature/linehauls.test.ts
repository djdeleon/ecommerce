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
  ManifestStatus,
  Container
} from '@prisma/client'
import { linehauls } from '#modules/linehaul/paths.js'
import {
  DistributionCenterFacilityData,
  infrastructureMnlParMar,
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
  let selectedManilaSector: Sector
  let selectedManilaCourier: User
  let selectedManilaVehicle: PhysicalVehicle
  let selectedManilaContainerForMarikina: Container
  let networkLeg: NetworkLeg
  let manila: MegaGatewayFacilityData
  let paranaque: DistributionCenterFacilityData
  let headers: Record<string, string> = {}

  beforeEach(async () => {
    app = globalThis.app

    const {
      manilaFacility,
      marikinaFacility,
      paranaqueFacility,
      networkLegRoute
    } = await infrastructureMnlParMar(app)

    manila = manilaFacility
    selectedManilaVehicle = manilaFacility.vehicles[0]
    selectedManilaCourier = manilaFacility.couriers[0]
    selectedManilaSector = manilaFacility.megaGatewaySector
    networkLeg = networkLegRoute

    marikina = marikinaFacility
    paranaque = paranaqueFacility
    headers = { authorization: `Bearer ${manilaFacility.megaGatewayToken}` }

    const manilaContainersForMarikina = await app.prisma.container.findMany({
      where: { currentFacilityId: manila.id, nextFacilityId: marikina.id },
      include: { barcodes: { where: { status: ContainerStatus.Sealed } } }
    })
    selectedManilaContainerForMarikina = manilaContainersForMarikina[0]
  })

  describe('Linehaul Domain - Module Management', () => {
    /**
     * UI Frontend Index Page
     *
     * Ths time we are not going to allocate parcels, rather Container Barcodes, because parcels are linked to the Container Barcodes.
     *
     * 1st Component
     * - Allocate Containers (modal button)
     * - - We are going to let the manager manually selects container barcodes.
     * - - - the Linehaul options form:
     * - - - - Connected Facilities, Available Vans/Trucks, Available Couriers, Sealed Container Barcodes
     * - - - - - since all data are available to the UI, we are going to make this full interactive on the UI side
     * - - - - - - what I mean by this is,
     *            - When the manager clicks the `Allocate Containers`,
     *             - There is a selected Connected Facility, selected Container Barcodes, selected Vechile, selected Courier by default
     *               - and manager can manually add container Barcodes, change the sector, and watch how the Threshold Capacity increases.
     * - this means no need to have Create endpoint for the Form.
     * - - once the manager is satisfied with the configuration of the Allocate Containers, the Manager can simply hit on the button 'Create Linehaul'
     * - Okay, this is clear, but what about the endpoints? I am concerned about this because of the retrieval of facility data (sectors, container barcodes, ...)
     * - - when the 'Allocate Containers' is selected, it will hit the Allocate Endpoint.
     * - - - eager loading fits to this, let's just make the manager wait for a while so the UI is smooth when the manager plays around with it.
     * - I made an overlook, when it comes to Linehaul, we are not dealing with Sectors, rather, Connected Facilities.
     *
     * For the Store Endpoint
     * - No need to pass networkLegId
     * - - We are going to pass the connectedToFacilityId instead, and we can simply do a ping to the DB.
     *
     */
    test('GET /linehauls (Index): returns facility, network legs, available vehicles, pending master bags, and linehauls', async () => {
      const fleetTransport = await app.prisma.fleetTransport.create({
        data: {
          facilityId: manila.id,
          courierId: selectedManilaCourier.id,
          vehicleId: selectedManilaVehicle.id,
          networkLegId: networkLeg.id,
          scheduledFor: FleetTransportType.Manifest,
          scheduledTime: new Date().toISOString()
        }
      })

      const manifest = await app.prisma.manifest.create({
        data: {
          sectorId: selectedManilaSector.id,
          fleetTransportId: fleetTransport.id,
          code: await generateManifestCode(app),
          status: ManifestStatus.Scheduled
        }
      })

      const containerBarcode = await createContainerBarcode(app, {
        containerId: selectedManilaContainerForMarikina.id
      })

      const parcelA = await createParcel(app, {
        originFacilityId: manila.id,
        currentFacilityId: manila.id,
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

      expect(body.data.facility.id).toBe(manila.id)
      expect(body.data.facility.code).toBe(manila.code)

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

    test('GET /linehauls/allocate (allocate)', async () => {
      const manilaContainersForMarikina = await app.prisma.container.findMany({
        where: { currentFacilityId: manila.id, nextFacilityId: marikina.id },
        include: { barcodes: { where: { status: ContainerStatus.Sealed } } }
      })
      const manilaContainerForMarikinaA = manilaContainersForMarikina[0]
      const manilaContainerForMarikinaB = manilaContainersForMarikina[1]

      const manilaContainersForParanaque = await app.prisma.container.findMany({
        where: { currentFacilityId: manila.id, nextFacilityId: paranaque.id },
        include: { barcodes: { where: { status: ContainerStatus.Sealed } } }
      })
      const manilaContainerForParanaqueA = manilaContainersForParanaque[0]
      const manilaContainerForParanaqueB = manilaContainersForParanaque[1]

      const manilaContainerForMarikinaABarcodeA = await createContainerBarcode(
        app,
        {
          containerId: manilaContainerForMarikinaA.id,
          status: ContainerStatus.Sealed,
          totalWeightGrams: 5000,
          totalVolumeCbm: 0.001,
          totalParcels: 1,
          totalDeclaredValue: 1
        }
      )
      await createParcel(app, {
        originFacilityId: manila.id,
        currentFacilityId: manila.id,
        destinationFacilityId: marikina.id,
        status: ParcelStatus.Bagged,
        containerBarcodeId: manilaContainerForMarikinaABarcodeA.id
      })
      await createParcel(app, {
        originFacilityId: manila.id,
        currentFacilityId: manila.id,
        destinationFacilityId: marikina.id,
        status: ParcelStatus.Bagged,
        containerBarcodeId: manilaContainerForMarikinaABarcodeA.id
      })
      const manilaContainerForMarikinaABarcodeB = await createContainerBarcode(
        app,
        {
          containerId: manilaContainerForMarikinaA.id,
          status: ContainerStatus.Sealed,
          totalWeightGrams: 5000,
          totalVolumeCbm: 0.001,
          totalParcels: 1,
          totalDeclaredValue: 1
        }
      )
      await createParcel(app, {
        originFacilityId: manila.id,
        currentFacilityId: manila.id,
        destinationFacilityId: marikina.id,
        status: ParcelStatus.Bagged,
        containerBarcodeId: manilaContainerForMarikinaABarcodeB.id
      })
      await createParcel(app, {
        originFacilityId: manila.id,
        currentFacilityId: manila.id,
        destinationFacilityId: marikina.id,
        status: ParcelStatus.Bagged,
        containerBarcodeId: manilaContainerForMarikinaABarcodeB.id
      })

      const manilaContainerForMarikinaBBarcodeA = await createContainerBarcode(
        app,
        {
          containerId: manilaContainerForMarikinaB.id,
          status: ContainerStatus.Sealed,
          totalWeightGrams: 5000,
          totalVolumeCbm: 0.001,
          totalParcels: 1,
          totalDeclaredValue: 1
        }
      )
      await createParcel(app, {
        originFacilityId: manila.id,
        currentFacilityId: manila.id,
        destinationFacilityId: marikina.id,
        status: ParcelStatus.Bagged,
        containerBarcodeId: manilaContainerForMarikinaBBarcodeA.id
      })
      await createParcel(app, {
        originFacilityId: manila.id,
        currentFacilityId: manila.id,
        destinationFacilityId: marikina.id,
        status: ParcelStatus.Bagged,
        containerBarcodeId: manilaContainerForMarikinaBBarcodeA.id
      })
      const manilaContainerForMarikinaBBarcodeB = await createContainerBarcode(
        app,
        {
          containerId: manilaContainerForMarikinaB.id,
          status: ContainerStatus.Sealed,
          totalWeightGrams: 5000,
          totalVolumeCbm: 0.001,
          totalParcels: 1,
          totalDeclaredValue: 1
        }
      )
      await createParcel(app, {
        originFacilityId: manila.id,
        currentFacilityId: manila.id,
        destinationFacilityId: marikina.id,
        status: ParcelStatus.Bagged,
        containerBarcodeId: manilaContainerForMarikinaBBarcodeB.id
      })
      await createParcel(app, {
        originFacilityId: manila.id,
        currentFacilityId: manila.id,
        destinationFacilityId: marikina.id,
        status: ParcelStatus.Bagged,
        containerBarcodeId: manilaContainerForMarikinaBBarcodeB.id
      })

      const manilaContainerForParanaqueABarcodeA = await createContainerBarcode(
        app,
        {
          containerId: manilaContainerForParanaqueA.id,
          status: ContainerStatus.Sealed,
          totalWeightGrams: 5000,
          totalVolumeCbm: 0.001,
          totalParcels: 1,
          totalDeclaredValue: 1
        }
      )
      await createParcel(app, {
        originFacilityId: manila.id,
        currentFacilityId: manila.id,
        destinationFacilityId: paranaque.id,
        status: ParcelStatus.Bagged,
        containerBarcodeId: manilaContainerForParanaqueABarcodeA.id
      })
      await createParcel(app, {
        originFacilityId: manila.id,
        currentFacilityId: manila.id,
        destinationFacilityId: paranaque.id,
        status: ParcelStatus.Bagged,
        containerBarcodeId: manilaContainerForParanaqueABarcodeA.id
      })
      const manilaContainerForParanaqueABarcodeB = await createContainerBarcode(
        app,
        {
          containerId: manilaContainerForParanaqueA.id,
          status: ContainerStatus.Sealed,
          totalWeightGrams: 5000,
          totalVolumeCbm: 0.001,
          totalParcels: 1,
          totalDeclaredValue: 1
        }
      )
      await createParcel(app, {
        originFacilityId: manila.id,
        currentFacilityId: manila.id,
        destinationFacilityId: paranaque.id,
        status: ParcelStatus.Bagged,
        containerBarcodeId: manilaContainerForParanaqueABarcodeB.id
      })
      await createParcel(app, {
        originFacilityId: manila.id,
        currentFacilityId: manila.id,
        destinationFacilityId: paranaque.id,
        status: ParcelStatus.Bagged,
        containerBarcodeId: manilaContainerForParanaqueABarcodeB.id
      })

      const manilaContainerForParanaqueBBarcodeA = await createContainerBarcode(
        app,
        {
          containerId: manilaContainerForParanaqueB.id,
          status: ContainerStatus.Sealed,
          totalWeightGrams: 5000,
          totalVolumeCbm: 0.001,
          totalParcels: 1,
          totalDeclaredValue: 1
        }
      )
      await createParcel(app, {
        originFacilityId: manila.id,
        currentFacilityId: manila.id,
        destinationFacilityId: paranaque.id,
        status: ParcelStatus.Bagged,
        containerBarcodeId: manilaContainerForParanaqueBBarcodeA.id
      })
      await createParcel(app, {
        originFacilityId: manila.id,
        currentFacilityId: manila.id,
        destinationFacilityId: paranaque.id,
        status: ParcelStatus.Bagged,
        containerBarcodeId: manilaContainerForParanaqueBBarcodeA.id
      })
      const manilaContainerForParanaqueBBarcodeB = await createContainerBarcode(
        app,
        {
          containerId: manilaContainerForParanaqueB.id,
          status: ContainerStatus.Sealed,
          totalWeightGrams: 5000,
          totalVolumeCbm: 0.001,
          totalParcels: 1,
          totalDeclaredValue: 1
        }
      )
      await createParcel(app, {
        originFacilityId: manila.id,
        currentFacilityId: manila.id,
        destinationFacilityId: paranaque.id,
        status: ParcelStatus.Bagged,
        containerBarcodeId: manilaContainerForParanaqueBBarcodeB.id
      })
      await createParcel(app, {
        originFacilityId: manila.id,
        currentFacilityId: manila.id,
        destinationFacilityId: paranaque.id,
        status: ParcelStatus.Bagged,
        containerBarcodeId: manilaContainerForParanaqueBBarcodeB.id
      })

      const response = await app.inject({
        method: 'GET',
        url: linehauls.allocate,
        headers
      })
      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Linehauls allocation retrieved successfully.')

      const facility = body.data
      expect(facility).toBeDefined()

      const availableCouriers = facility.availableCouriers
      expect(availableCouriers).toBeDefined()

      const availableVehicles = facility.availableVehicles
      expect(availableVehicles).toBeDefined()

      const connectedFacilities = facility.connectedFacilities
      expect(connectedFacilities).toHaveLength(2)
      const facilityMarikina = connectedFacilities[0]
      expect(facilityMarikina.id).toBe(marikina.id)
      expect(facilityMarikina.containerBarcodes).toHaveLength(4)
      facilityMarikina.containerBarcodes.forEach((barcode: any) => {
        expect(barcode.status).toBe(ContainerStatus.Sealed)
        expect(barcode.parcels).toHaveLength(2)
      })

      const facilityParanaque = connectedFacilities[1]
      expect(facilityParanaque.id).toBe(paranaque.id)
      expect(facilityParanaque.containerBarcodes).toHaveLength(4)
    })

    test('POST /linehauls (Store): successfully creates a linehaul, schedules transport, and links master bags', async () => {
      const containerBarcode = await createContainerBarcode(app, {
        containerId: selectedManilaContainerForMarikina.id,
        status: ContainerStatus.Sealed,
        totalWeightGrams: 5000,
        totalVolumeCbm: 0.001,
        totalParcels: 1,
        totalDeclaredValue: 1
      })

      const payload = {
        connectedToFacilityId: marikina.id,
        courierId: selectedManilaCourier.id,
        vehicleId: selectedManilaVehicle.id,
        scheduledTime: new Date().toISOString(),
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
      const containerBarcode = await createContainerBarcode(app, {
        containerId: selectedManilaContainerForMarikina.id,
        status: ContainerStatus.Sealed
      })

      const fleetTransport = await app.prisma.fleetTransport.create({
        data: {
          facilityId: manila.id,
          vehicleId: selectedManilaVehicle.id,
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
          facilityId: manila.id,
          vehicleId: selectedManilaVehicle.id,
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
          facilityId: manila.id,
          vehicleId: selectedManilaVehicle.id,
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
        containerId: selectedManilaContainerForMarikina.id,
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
