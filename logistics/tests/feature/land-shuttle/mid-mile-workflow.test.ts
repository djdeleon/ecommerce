import { createParcel } from '#factory'
import { createContainerBarcode } from '#factory/containers.factory.js'
import {
  DistributionCenterFacilityData,
  LocalBranchFacilityData,
  MegaGatewayFacilityData,
  infrastructureMnlParMar
} from '#factory/infrastructure.factory.js'
import { fleetTransports } from '#modules/fleet-transports/paths.js'
import { linehauls } from '#modules/linehaul/paths.js'
import {
  Sector,
  PhysicalVehicle,
  Container,
  User,
  NetworkLeg,
  ParcelStatus,
  ManifestStatus,
  FleetTransportType,
  ContainerStatus,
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
    let selectedMarikinaContainerForManila: Container
    let selectedMarikinaCourier: User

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
      selectedMarikinaSector = marikinaFacility.localBranchSector
      selectedMarikinaVehicle = marikinaFacility.vehicles[0]
      selectedMarikinaContainerForManila =
        marikinaFacility.containersForManila[0]
      selectedMarikinaCourier = marikinaFacility.couriers[0]

      paranaque = paranaqueFacility
      headers = { authorization: `Bearer ${marikina.localBranchToken}` }

      const manilaContainersForMarikina = await app.prisma.container.findMany({
        where: { currentFacilityId: manila.id, nextFacilityId: marikina.id },
        include: { barcodes: { where: { status: ContainerStatus.Sealed } } }
      })
      selectedManilaContainerForMarikina = manilaContainersForMarikina[0]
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

      const containerBarcode = await createContainerBarcode(app, {
        containerId: selectedMarikinaContainerForManila.id,
        status: ContainerStatus.Sealed,
        totalWeightGrams: 2000,
        totalVolumeCbm: 0.001,
        totalDeclaredValue: 100.0,
        totalParcels: 1
      })

      await createParcel(app, {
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

      const linehaulStorePayload = {
        connectedToFacilityId: manila.id,
        courierId: selectedManilaCourier.id,
        vehicleId: selectedManilaVehicle.id,
        scheduledTime: new Date().toISOString(),
        containerBarcodeIds: [containerBarcode.id]
      }

      const linehaulStoreResponse = await app.inject({
        method: 'POST',
        url: linehauls.store,
        headers,
        body: linehaulStorePayload
      })

      const linehaulStoreBody = linehaulStoreResponse.json()
      console.log({ linehaulStoreBody })

      const fleetTransportLinehaul = linehaulStoreBody.data.fleetTransport
      console.log({ fleetTransportLinehaul })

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
