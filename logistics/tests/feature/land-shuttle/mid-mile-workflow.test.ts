import { createParcel } from '#factory'
import { createContainerBarcode } from '#factory/containers.factory.js'
import {
  LocalBranchFacilityData,
  MegaGatewayFacilityData,
  infrastructureMarMnl
} from '#factory/infrastructure.factory.js'
import { createManifest } from '#factory/manifest.factory.js'
import { fleetTransports } from '#modules/fleet-transports/paths.js'
import { linehauls } from '#modules/linehaul/paths.js'
import {
  Sector,
  PhysicalVehicle,
  Container,
  User,
  Barangay,
  NetworkLeg,
  HandoffType,
  ParcelStatus,
  ManifestStatus,
  FleetTransportType,
  ContainerStatus,
  TransitMode,
  LinehaulStatus,
  PhysicalVehicleStatus,
  CourierStatus,
  PipelineStatus
} from '@prisma/client'
import { FastifyInstance } from 'fastify'
import { describe, beforeEach, test, expect } from 'vitest'

describe('Mid Mile Phase', () => {
  describe('Mid Mile Phase for Ecommerce Parcel Booking', () => {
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

    /**
     * Mid Mile ends when Parcels are Offloaded
     */
    test.only('Local Branch Mid-Mile Lifecycle', async () => {
      /**
       * Parcel Creation (a parcel can be booked by system: Ecommerce Client Vendor (sender) - HandoffType [SenderDropoff])
       */
      const fleetTransportManifest = await app.prisma.fleetTransport.create({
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
          fleetTransportId: fleetTransportManifest.id,
          code: 'MNF-20261005-001',
          status: ManifestStatus.Scheduled
        }
      })

      const container = marikina.containers[0]

      const containerBarcode = await createContainerBarcode(app, {
        containerId: container.id,
        status: ContainerStatus.Sealed,
        totalWeight: 2000,
        totalCbm: 0.001,
        totalParcels: 1
      })

      const parcel = await createParcel(app, {
        originFacilityId: marikina.id,
        currentFacilityId: marikina.id,
        destinationFacilityId: manila.id,
        status: ParcelStatus.Bagged,
        weightGrams: 2000,
        calculatedCbm: 0.001,
        manifestId: manifest.id,
        deliveryId: null,
        containerBarcodeId: containerBarcode.id
      })

      const linehaulIndexResponse = await app.inject({
        method: 'GET',
        url: linehauls.index,
        headers
      })
      const linehaulIndexBody = linehaulIndexResponse.json()
      console.log({ linehaulIndexBody })
      console.log(linehaulIndexBody.data.queue)
      expect(linehaulIndexBody.data.linehauls).toHaveLength(0)
      expect(linehaulIndexBody.data.queue).toHaveLength(1)
      const selectedLinehaulQueue = linehaulIndexBody.data.queue[0]
      console.log({ selectedLinehaulQueue })

      expect(selectedLinehaulQueue.containers).toHaveLength(1)
      expect(selectedLinehaulQueue.containers[0].status).toBe(
        ContainerStatus.Sealed
      )
      expect(selectedLinehaulQueue.containers[0].totalParcels).toBe(1)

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
      expect(linehaulStoreBody.data.totalParcels).toBe(1)
      expect(linehaulStoreBody.data.parcels).toHaveLength(1)
      const fleetTransportLinehaul = linehaulStoreBody.data.fleetTransport
      console.log({ fleetTransportLinehaul })
      expect(fleetTransportLinehaul.scheduledFor).toBe(
        FleetTransportType.Linehaul
      )
      expect(linehaulStoreBody.data.containerBarcodes).toHaveLength(1)
      expect(fleetTransportLinehaul.route).toBeNull()
      expect(fleetTransportLinehaul.networkLeg).toBeDefined()
      expect(fleetTransportLinehaul.networkLeg.mode).toBe(
        TransitMode.HighwayLinehaul
      )

      const fleetTransportDispatchResponse = await app.inject({
        method: 'PATCH',
        url: fleetTransports.dispatch(fleetTransportLinehaul.id),
        headers
      })
      const fleetTransportDispatchBody = fleetTransportDispatchResponse.json()
      console.log({ fleetTransportDispatchBody })
      expect(fleetTransportDispatchBody.data.linehaul.status).toBe(
        LinehaulStatus.InTransit
      )
      expect(fleetTransportDispatchBody.data.dispatchedAt).toBeDefined()
      expect(fleetTransportDispatchBody.data.vehicle.status).toBe(
        PhysicalVehicleStatus.InTransit
      )
      expect(fleetTransportDispatchBody.data.courier.status).toBe(
        CourierStatus.Busy
      )
      const pipelineList = await app.prisma.parcelFacilityPipeline.findMany()
      const parcelPipelineMarikina = pipelineList[0]
      const parcelPipelineManila = pipelineList[1]
      expect(parcelPipelineMarikina.status).toBe(PipelineStatus.Departed)
      expect(parcelPipelineManila.status).toBe(PipelineStatus.Incoming)

      const fleetTransportArriveResponse = await app.inject({
        method: 'PATCH',
        url: fleetTransports.arrive(fleetTransportLinehaul.id),
        headers
      })
      const fleetTransportArriveBody = fleetTransportArriveResponse.json()
      console.log({ fleetTransportArriveBody })
      expect(fleetTransportArriveBody.data.arrivedAt).toBeDefined()
      console.log(fleetTransportArriveBody.data.linehaul)
      expect(fleetTransportArriveBody.data.linehaul.parcels).toHaveLength(1)
      expect(
        fleetTransportArriveBody.data.linehaul.parcels[0].currentFacilityId
      ).toBe(manila.id)
      expect(fleetTransportArriveBody.data.linehaul.parcels[0].status).toBe(
        ParcelStatus.ArrivedAtDestinationHub
      )

      // Mid MIle ends
      const fleetTransportOffloadResponse = await app.inject({
        method: 'PATCH',
        url: fleetTransports.offload(fleetTransportLinehaul.id),
        headers
      })
      const fleetTransportOffloadBody = fleetTransportOffloadResponse.json()
      console.log({ fleetTransportOffloadBody })
      expect(fleetTransportOffloadBody.data.linehaul.status).toBe(
        LinehaulStatus.Completed
      )
      expect(fleetTransportOffloadBody.data.linehaul.parcels[0].status).toBe(
        ParcelStatus.Offloaded
      )
      expect(fleetTransportOffloadBody.data.offloadedAt).toBeDefined()

      const fleetTransportReturnResponse = await app.inject({
        method: 'PATCH',
        url: fleetTransports.return(fleetTransportLinehaul.id),
        headers
      })
      const fleetTransportReturnBody = fleetTransportReturnResponse.json()
      console.log({ fleetTransportReturnBody })
      expect(fleetTransportReturnBody.data.vehicle.status).toBe(
        PhysicalVehicleStatus.Available
      )
      expect(fleetTransportReturnBody.data.courier.status).toBe(
        CourierStatus.Available
      )
    })
  })
})
