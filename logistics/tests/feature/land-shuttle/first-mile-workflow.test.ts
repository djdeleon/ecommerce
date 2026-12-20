/**
 * Combination of Manifest and Fleet Transport
 * - Fleet Transport is needed to transition from First MIle to Mid MIle
 */
import { createParcel } from '#factory'
import {
  ParcelStatus,
  ManifestStatus,
  PipelineStatus,
  FleetTransportType,
  ContainerStatus,
  HandoffType,
  Barangay,
  Container,
  NetworkLeg,
  PhysicalVehicle,
  Sector,
  User,
  Parcel,
  PhysicalVehicleStatus,
  CourierStatus,
  LinehaulStatus
} from '@prisma/client'
import { FastifyInstance } from 'fastify'
import { beforeEach, describe, expect, test } from 'vitest'
import { fleetTransports } from '#modules/fleet-transports/paths.js'
import { containerBarcodes } from '#modules/containers/paths/container-barcode.path.js'
import {
  LocalBranchFacilityData,
  MegaGatewayFacilityData,
  infrastructureMarMnl
} from '#factory/infrastructure.factory.js'
import { manifests } from '#modules/manifests/paths.js'
import { parcels } from '#modules/parcels/paths.js'
import { createContainerBarcode } from '#factory/containers.factory.js'
import { linehauls } from '#modules/linehaul/paths.js'

describe('First Mile Phase', () => {
  describe('First Mile Phase for Ecommerce Parcel Booking', () => {
    let app: FastifyInstance
    let marikina: LocalBranchFacilityData
    let selectedMarikinaSector: Sector
    let selectedMarikinaVehicle: PhysicalVehicle
    let selectedMarikinaContainer: Container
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
      selectedMarikinaContainer = originFacility.containers[0]
      selectedMarikinaCourier = originFacility.couriers[0]
      networkLeg = networkLegRoute

      manila = destinationFacility
      selectedManilaSector = destinationFacility.megaGatewaySector
      selectedManilaBarangaySector =
        destinationFacility.megaGatewaySector.barangays[0]
      headers = { authorization: `Bearer ${originFacility.localBranchToken}` }
    })

    test('Local Branch First-Mile Lifecycle', async () => {
      /**
       * Parcel Creation (a parcel can be booked by system: Ecommerce Client Vendor (sender) - HandoffType [SenderDropoff])
       */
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
        originFacilityId: marikina.id,
        currentFacilityId: null,
        destinationFacilityId: manila.id,
        handoffType: HandoffType.SenderDropoff,
        status: ParcelStatus.Booked
      })

      const readyForPickupResponse = await app.inject({
        method: 'PATCH',
        url: parcels.readyForPickup(parcel.trackingNumber),
        headers: { 'x-api-key': client.apiKey }
      })
      const readyForPickupBody = readyForPickupResponse.json()
      expect(readyForPickupBody.data.status).toBe(ParcelStatus.ReadyForPickup) // For Manifest Queue

      const manifestIndexResponse = await app.inject({
        method: 'GET',
        url: manifests.index,
        headers
      })
      const manifestIndexBody = manifestIndexResponse.json()
      expect(manifestIndexBody.data.queue).toHaveLength(1)
      const selectedManifestQueue = manifestIndexBody.data.queue[0]
      const manifestQueuePayload = {
        sectorId: selectedManifestQueue.originSectorId,
        courierId: selectedMarikinaCourier.id,
        vehicleId: selectedManifestQueue.selectedVehicle.id,
        totalWeight: selectedManifestQueue.totalWeightGrams,
        totalCbm: selectedManifestQueue.totalCbm,
        totalParcels: selectedManifestQueue.parcelIds.length,
        scheduledTime: new Date().toISOString(),
        parcelIds: selectedManifestQueue.parcelIds
      }

      const manifestStoreResponse = await app.inject({
        method: 'POST',
        url: manifests.store,
        headers,
        body: manifestQueuePayload
      })
      const manifestStoreBody = manifestStoreResponse.json()
      const manifest = manifestStoreBody.data.manifest
      const selectedVehicleId = manifestStoreBody.data.fleetTransport.vehicleId
      console.log({ selectedVehicleId })

      expect(manifestStoreBody.data.manifest.id).toBe(1)
      expect(manifestStoreBody.data.manifest.status).toBe(
        ManifestStatus.Scheduled
      )
      expect(manifestStoreBody.data.fleetTransport).toBeDefined()
      expect(manifestStoreBody.data.fleetTransport.scheduledFor).toBe(
        FleetTransportType.Manifest
      )
      expect(manifestStoreBody.data.fleetTransport.route).toBeDefined()
      expect(manifestStoreBody.data.fleetTransport.dispatchedAt).toBeNull()
      expect(manifestStoreBody.data.fleetTransport.arrivedAt).toBeNull()
      expect(manifestStoreBody.data.fleetTransport.returnedAt).toBeNull()

      const fleetTransport = manifestStoreBody.data.fleetTransport

      const fleetTransportDispatchResponse = await app.inject({
        method: 'PATCH',
        url: fleetTransports.dispatch(fleetTransport.id),
        headers
      })
      const fleetTransportDispatchBody = fleetTransportDispatchResponse.json()
      console.log(fleetTransportDispatchBody.data.vehicle)
      expect(fleetTransportDispatchBody.data.manifest.status).toBe(
        ManifestStatus.Accumulating
      )
      expect(fleetTransportDispatchBody.data.dispatchedAt).toBeDefined()
      expect(fleetTransportDispatchBody.data.vehicle.status).toBe(
        PhysicalVehicleStatus.InTransit
      )
      expect(fleetTransportDispatchBody.data.courier.status).toBe(
        CourierStatus.Busy
      )
      const parcelPipelinesIncoming =
        await app.prisma.parcelFacilityPipeline.findMany({
          where: { parcelId: parcel.id }
        })
      expect(parcelPipelinesIncoming[0].status).toBe(PipelineStatus.Incoming)

      const parcelPickupResponse = await app.inject({
        method: 'PATCH',
        url: parcels.pickUp(parcel.trackingNumber),
        headers
      })
      const parcelPickupBody = parcelPickupResponse.json()
      expect(parcelPickupBody.data.status).toBe(ParcelStatus.PickedUp)
      // Manifest Lifecycle complete
      expect(parcelPickupBody.data.manifest.status).toBe(
        ManifestStatus.Completed
      )
      expect(parcelPickupBody.data.manifest.totalParcels).toBe(1)

      const fleetTransportReturnResponse = await app.inject({
        method: 'PATCH',
        url: fleetTransports.return(fleetTransport.id),
        headers
      })
      const fleetTransportReturnBody = fleetTransportReturnResponse.json()
      expect(fleetTransportReturnBody.data.arrivedAt).toBeNull()
      expect(fleetTransportReturnBody.data.returnedAt).toBeDefined()
      expect(fleetTransportReturnBody.data.manifest.parcels).toHaveLength(1)
      expect(fleetTransportReturnBody.data.manifest.parcels[0].manifestId).toBe(
        manifestStoreBody.data.manifest.id
      )
      expect(fleetTransportReturnBody.data.manifest.parcels[0].status).toBe(
        ParcelStatus.ArrivedAtOriginHub
      )
      expect(
        fleetTransportReturnBody.data.manifest.parcels[0].currentFacilityId
      ).toBe(fleetTransportReturnBody.data.facilityId)
      const parcelPipelinesArrived =
        await app.prisma.parcelFacilityPipeline.findMany({
          where: { parcelId: parcel.id },
          orderBy: { createdAt: 'desc' }
        })
      expect(parcelPipelinesArrived[0].status).toBe(PipelineStatus.Arrived)
      expect(parcelPipelinesArrived[0].arrivedAt).toBeDefined()

      const fleetTransportOffloadResponse = await app.inject({
        method: 'PATCH',
        url: fleetTransports.offload(fleetTransport.id),
        headers
      })
      const fleetTransportOffloadBody = fleetTransportOffloadResponse.json()
      console.log({ fleetTransportOffloadBody })
      // Fleet Transport Lifecycle complete
      expect(fleetTransportOffloadBody.data.offloadedAt).toBeDefined()
      fleetTransportOffloadBody.data.manifest.parcels.forEach((p: Parcel) =>
        expect(p.status).toBe(ParcelStatus.Offloaded)
      )
      // Physical Vehicle and Courier Status complete
      expect(fleetTransportOffloadBody.data.vehicle.status).toBe(
        PhysicalVehicleStatus.Available
      )
      expect(fleetTransportOffloadBody.data.courier.status).toBe(
        CourierStatus.Available
      )

      /**
       * Manual Sorting
       */
      const containerBarcode = await createContainerBarcode(app, {
        containerId: selectedMarikinaContainer.id
      })

      const parcelBagResponse = await app.inject({
        method: 'PATCH',
        url: parcels.bag({
          trackingNumber: parcel.trackingNumber,
          containerBarcodeId: containerBarcode.id
        }),
        headers
      })
      const parcelBagBody = parcelBagResponse.json()
      // Parcel First Mile Status complete
      expect(parcelBagBody.data.status).toBe(ParcelStatus.Bagged)
      expect(parcelBagBody.data.containerBarcodeId).toBe(containerBarcode.id)

      const containerBarcodeSealResponse = await app.inject({
        method: 'PATCH',
        url: containerBarcodes.seal(containerBarcode.id),
        headers
      })
      const containerBarcodeSealBody = containerBarcodeSealResponse.json()
      expect(containerBarcodeSealBody.data.status).toBe(ContainerStatus.Sealed)
      expect(containerBarcodeSealBody.data.totalParcels).toBe(1)

      /**
       * First Mile Transition to Mid Mile
       */
      const payload = {
        networkLegId: networkLeg.id,
        courierId: selectedMarikinaCourier.id,
        vehicleId: selectedMarikinaVehicle.id,
        scheduledTime: new Date().toISOString(),
        containerBarcodeIds: [containerBarcode.id]
      }
      const linehaulStoreResponse = await app.inject({
        method: 'POST',
        url: linehauls.store,
        headers,
        body: payload
      })
      const linehaulStoreBody = linehaulStoreResponse.json()
      console.log({ linehaulStoreBody })

      /**
       * Two ways of loading the Containers in the Vehicle
       * 1. On Linehaul Creation (positive scenario)
       * 2. Linehaul and Container Barcode link
       */
      expect(
        linehaulStoreBody.data.containerBarcodes[0].parcels[0].status
      ).toBe(ParcelStatus.InCargo)
      expect(linehaulStoreBody.data.status).toBe(LinehaulStatus.Scheduled)

      const fleetTransportLinehaul = linehaulStoreBody.data.fleetTransport

      expect(fleetTransportLinehaul.networkLeg.sourceFacilityId).toBe(
        marikina.id
      )
      expect(fleetTransportLinehaul.networkLeg.destinationFacilityId).toBe(
        manila.id
      )
      expect(fleetTransportLinehaul.route).toBeNull()
      expect(fleetTransportLinehaul.scheduledFor).toBe(
        FleetTransportType.Linehaul
      )

      const fleetTransportLinehaulDispatchResponse = await app.inject({
        method: 'PATCH',
        url: fleetTransports.dispatch(fleetTransportLinehaul.id),
        headers
      })
      const fleetTransportLinehaulDispatchBody =
        fleetTransportLinehaulDispatchResponse.json()

      expect(fleetTransportLinehaulDispatchBody.data.linehaul).toBeDefined()
      expect(fleetTransportLinehaulDispatchBody.data.linehaul.status).toBe(
        LinehaulStatus.InTransit
      )
      expect(
        fleetTransportLinehaulDispatchBody.data.linehaul.totalWeightGrams
      ).toBe(1500)
      expect(
        fleetTransportLinehaulDispatchBody.data.linehaul.totalVolumeCbm
      ).toBe(0.003)
      expect(
        fleetTransportLinehaulDispatchBody.data.linehaul.totalParcels
      ).toBe(1)

      expect(fleetTransportLinehaulDispatchBody.data.dispatchedAt).toBeDefined()
      expect(fleetTransportLinehaulDispatchBody.data.vehicle.status).toBe(
        PhysicalVehicleStatus.InTransit
      )
      expect(fleetTransportLinehaulDispatchBody.data.courier.status).toBe(
        CourierStatus.Busy
      )
      // Parcel Marikina Pipeline Status complete
      const parcelMarikinaPipelinesDeparted =
        await app.prisma.parcelFacilityPipeline.findMany({
          where: { parcelId: parcel.id, facilityId: marikina.id },
          orderBy: { createdAt: 'desc' }
        })
      console.log({ parcelMarikinaPipelinesDeparted })
      expect(parcelMarikinaPipelinesDeparted).toHaveLength(3)
      expect(parcelMarikinaPipelinesDeparted[0].status).toBe(
        PipelineStatus.Departed
      )
      expect(parcelMarikinaPipelinesDeparted[0].arrivedAt).toBeDefined()
      expect(parcelMarikinaPipelinesDeparted[0].departedAt).toBeDefined()
      // Parcel Manila Pipeline Status complete
      const parcelManilaPipelinesIncoming =
        await app.prisma.parcelFacilityPipeline.findMany({
          where: { parcelId: parcel.id, facilityId: manila.id },
          orderBy: { createdAt: 'desc' }
        })
      console.log({ parcelManilaPipelinesIncoming })
      expect(parcelManilaPipelinesIncoming).toHaveLength(1)
      expect(parcelManilaPipelinesIncoming[0].status).toBe(
        PipelineStatus.Incoming
      )
      expect(parcelManilaPipelinesIncoming[0].arrivedAt).toBeDefined()
      expect(parcelManilaPipelinesIncoming[0].departedAt).toBeNull()

      const containerBarcodeLogs =
        await app.prisma.containerBarcodeLog.findMany({
          where: { barcodeId: containerBarcode.id }
        })
      expect(containerBarcodeLogs).toHaveLength(2)
      expect(containerBarcodeLogs[0].status).toBe(ContainerStatus.Open)
      expect(containerBarcodeLogs[1].status).toBe(ContainerStatus.Sealed)

      const physicalVehicleLogs = await app.prisma.physicalVehicleLog.findMany({
        where: { physicalVehicleId: selectedVehicleId }
      })
      expect(physicalVehicleLogs).toHaveLength(4)
      expect(physicalVehicleLogs[0].status).toBe(
        PhysicalVehicleStatus.Available
      )
      expect(physicalVehicleLogs[1].status).toBe(
        PhysicalVehicleStatus.InTransit
      )
      expect(physicalVehicleLogs[2].status).toBe(
        PhysicalVehicleStatus.Available
      )
      expect(physicalVehicleLogs[3].status).toBe(
        PhysicalVehicleStatus.InTransit
      )

      const courierLogs = await app.prisma.courierLog.findMany({
        where: { courierId: selectedMarikinaCourier.id }
      })
      expect(courierLogs).toHaveLength(4)
      expect(courierLogs[0].status).toBe(CourierStatus.Available)
      expect(courierLogs[1].status).toBe(CourierStatus.Busy)
      expect(courierLogs[2].status).toBe(CourierStatus.Available)
      expect(courierLogs[3].status).toBe(CourierStatus.Busy)

      const parcelLogs = await app.prisma.parcelLog.findMany({
        where: { parcelId: parcel.id }
      })
      expect(parcelLogs).toHaveLength(8)
      expect(parcelLogs[0].status).toBe(ParcelStatus.Booked)
      expect(parcelLogs[1].status).toBe(ParcelStatus.ReadyForPickup)
      expect(parcelLogs[2].status).toBe(ParcelStatus.PickedUp)
      expect(parcelLogs[3].status).toBe(ParcelStatus.ArrivedAtOriginHub)
      expect(parcelLogs[4].status).toBe(ParcelStatus.Offloaded)
      expect(parcelLogs[5].status).toBe(ParcelStatus.Bagged)
      expect(parcelLogs[6].status).toBe(ParcelStatus.InCargo)
      expect(parcelLogs[7].status).toBe(ParcelStatus.DepartedFromOriginHub)

      const parcelAuditLogs = await app.prisma.parcelAuditLog.findMany({
        where: { parcelId: parcel.id }
      })
      expect(parcelAuditLogs).toHaveLength(0)

      const manifestLogs = await app.prisma.manifestLog.findMany({
        where: { manifestId: manifest.id }
      })
      expect(manifestLogs).toHaveLength(3)
      expect(manifestLogs[0].status).toBe(ManifestStatus.Scheduled)
      expect(manifestLogs[1].status).toBe(ManifestStatus.Accumulating)
      expect(manifestLogs[2].status).toBe(ManifestStatus.Completed)
    })
  })
})
