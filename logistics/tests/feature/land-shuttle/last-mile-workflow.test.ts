import { createParcel } from '#factory'
import { createContainerBarcode } from '#factory/containers.factory.js'
import {
  LocalBranchFacilityData,
  MegaGatewayFacilityData,
  infrastructureMarMnl
} from '#factory/infrastructure.factory.js'
import { createSortingBatch } from '#factory/sorting-batch.factory.js'
import { containerBarcodes } from '#modules/containers/paths/container-barcode.path.js'
import { deliveries } from '#modules/deliveries/paths.js'
import { fleetTransports } from '#modules/fleet-transports/paths.js'
import { sortingBatches } from '#modules/fulfillment-sortation/paths/sorting-batch.path.js'
import { parcels } from '#modules/parcels/paths.js'
import {
  Sector,
  PhysicalVehicle,
  Container,
  User,
  Barangay,
  NetworkLeg,
  ContainerStatus,
  FleetTransportType,
  ManifestStatus,
  ParcelStatus,
  LinehaulStatus,
  SortingBatchStatus,
  Courier,
  DeliveryStatus
} from '@prisma/client'
import { FastifyInstance } from 'fastify'
import { describe, beforeEach, test, expect } from 'vitest'

describe('Last Mile Phase', () => {
  describe('Last Mile Phase for Ecommerce Parcel Booking', () => {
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
    let selectedManilaSectorContainer: Container
    let selectedManilaMegaGatewayMotor: PhysicalVehicle
    let selectedManilaMegaGatewayRider: {
      courier: Courier & {
        user: User
      }
      token?: string
    }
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
      selectedManilaSectorContainer =
        destinationFacility.megaGatewaySectorContainer
      selectedManilaMegaGatewayMotor = destinationFacility.megaGatewayMotor
      selectedManilaMegaGatewayRider = destinationFacility.megaGatewayRider
      headers = { authorization: `Bearer ${originFacility.localBranchToken}` }
    })

    test.only('Mega Gateway Last-Mile Lifecycle', async () => {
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

      const fleetTransportLinehaul = await app.prisma.fleetTransport.create({
        data: {
          facilityId: marikina.id,
          courierId: selectedMarikinaCourier.id,
          vehicleId: selectedMarikinaVehicle.id,
          networkLegId: networkLeg.id,
          scheduledFor: FleetTransportType.Linehaul,
          scheduledTime: new Date().toISOString()
        }
      })

      const linehaul = await app.prisma.linehaul.create({
        data: {
          fleetTransportId: fleetTransportLinehaul.id,
          code: 'DLV-20261005-001',
          status: LinehaulStatus.Completed
        }
      })

      const parcel = await createParcel(app, {
        originFacilityId: marikina.id,
        currentFacilityId: manila.id,
        destinationFacilityId: manila.id,
        status: ParcelStatus.Offloaded,
        weightGrams: 2000,
        calculatedCbm: 0.001,
        manifestId: manifest.id,
        linehaulId: linehaul.id,
        deliveryId: null,
        containerBarcodeId: containerBarcode.id
      })
      console.log({ parcel })

      /**
       * Automatic Sorting
       */
      await createSortingBatch(app, { status: SortingBatchStatus.Active })

      const sortingBatchTunnelScanResponse = await app.inject({
        method: 'POST',
        url: sortingBatches.tunnelScan(parcel.trackingNumber),
        headers
      })
      const sortingBatchTunnelScanBody = sortingBatchTunnelScanResponse.json()
      console.log({ sortingBatchTunnelScanBody })
      console.log(sortingBatchTunnelScanBody.data.data)
      expect(sortingBatchTunnelScanBody.data.data.targetFacility).toBeNull()
      expect(sortingBatchTunnelScanBody.data.data.parcelSector).toBeDefined()
      expect(sortingBatchTunnelScanBody.data.data.updatedParcel).toBeDefined()
      expect(sortingBatchTunnelScanBody.data.data.updatedParcel.status).toBe(
        ParcelStatus.Bagged
      )
      const sortingBatch =
        sortingBatchTunnelScanBody.data.data.updatedParcel.sortingBatch
      expect(sortingBatch).toBeDefined()
      expect(sortingBatch.status).toBe(SortingBatchStatus.Active)
      const newContainerBarcode =
        sortingBatchTunnelScanBody.data.data.updatedParcel.containerBarcode
      expect(newContainerBarcode).toBeDefined()
      expect(newContainerBarcode.status).toBe(ContainerStatus.Open)

      const containerBarcodeSealResponse = await app.inject({
        method: 'PATCH',
        url: containerBarcodes.seal(newContainerBarcode.id),
        headers
      })
      const containerBarcodeSealBody = containerBarcodeSealResponse.json()
      console.log({ containerBarcodeSealBody })
      expect(containerBarcodeSealBody.data.status).toBe(ContainerStatus.Sealed)
      expect(containerBarcodeSealBody.data.totalParcels).toBe(1)

      const sortingBatchCompleteRsponse = await app.inject({
        method: 'PATCH',
        url: sortingBatches.complete(sortingBatch.id),
        headers
      })
      const sortingBatchCompleteBody = sortingBatchCompleteRsponse.json()
      console.log({ sortingBatchCompleteBody })
      expect(sortingBatchCompleteBody.data.status).toBe(
        SortingBatchStatus.Completed
      )

      /** Setup the Delivery */
      const deliveryIndexResponse = await app.inject({
        method: 'GET',
        url: deliveries.index,
        headers: { authorization: `Bearer ${manila.megaGatewayToken}` }
      })
      const deliveryIndexBody = deliveryIndexResponse.json()
      console.log({ deliveryIndexBody })
      console.log(deliveryIndexBody.data.sectorQueue)
      const selectedDeliverySectorQueue = deliveryIndexBody.data.sectorQueue[0]
      console.log({ selectedDeliverySectorQueue })
      const selectedDeliverySectorQueueEntry =
        selectedDeliverySectorQueue.queueEntries[0]
      console.log(selectedDeliverySectorQueueEntry)
      let tParcels = 0
      let tWeightGrams = 0
      let tVolumeCbm = 0

      const containerBarcodeIds =
        selectedDeliverySectorQueueEntry.containers.map((c) => c.id)

      selectedDeliverySectorQueueEntry.containers.forEach((c) => {
        tParcels += c.totalParcels
        tWeightGrams += c.totalWeight
        tVolumeCbm += c.totalCbm
      })

      /**
       * TODO:
       * 1. Delivery for specific Sector
       * 2. parcelIds
       */
      const payload = {
        sectorId: selectedDeliverySectorQueue.id,
        networkLegId: networkLeg.id,
        courierId: selectedMarikinaCourier.id,
        vehicleId: selectedMarikinaVehicle.id,
        scheduledTime: new Date().toISOString(),
        totalWeightGrams: tWeightGrams,
        totalVolumeCbm: tVolumeCbm,
        totalParcels: tParcels,
        containerBarcodeIds: containerBarcodeIds
      }
      const deliveryStoreResponse = await app.inject({
        method: 'POST',
        url: deliveries.store,
        headers,
        body: payload
      })
      const deliveryStoreBody = deliveryStoreResponse.json()
      console.log({ deliveryStoreBody })
      const fleetTransportDelivery = deliveryStoreBody.data.fleetTransport
      console.log({ fleetTransportDelivery })
      expect(fleetTransportDelivery.networkLegId).toBeNull()
      expect(fleetTransportDelivery.route).toBeDefined()
      const delivery = deliveryStoreBody.data
      console.log({ delivery })

      const fleetTransportDispatchResponse = await app.inject({
        method: 'PATCH',
        url: fleetTransports.dispatch(fleetTransportDelivery.id),
        headers
      })
      const fleetTransportDispatchBody = fleetTransportDispatchResponse.json()
      console.log({ fleetTransportDispatchBody })
      console.log(fleetTransportDispatchBody.data.delivery)
      expect(fleetTransportDispatchBody.data.delivery.status).toBe(
        DeliveryStatus.Distributing
      )
      expect(fleetTransportDispatchBody.data.delivery.sectorId).toBe(
        selectedDeliverySectorQueue.id
      )
      const selectedDeliveryParcel =
        fleetTransportDispatchBody.data.delivery.parcels[0]
      expect(selectedDeliveryParcel.status).toBe(ParcelStatus.OutForDelivery)
      expect(selectedDeliveryParcel.manifestId).toBeDefined()
      expect(selectedDeliveryParcel.linehaulId).toBeDefined()
      expect(selectedDeliveryParcel.deliveryId).toBeDefined()
      expect(selectedDeliveryParcel.containerBarcodeId).toBeDefined()
      expect(selectedDeliveryParcel.sortingBatchId).toBeDefined()

      const parcelDeliverResponse = await app.inject({
        method: 'PATCH',
        url: parcels.deliver(parcel.trackingNumber),
        headers
      })
      const parcelDeliveryBody = parcelDeliverResponse.json()
      console.log({ parcelDeliveryBody })
      expect(parcelDeliveryBody.data.status).toBe(ParcelStatus.Delivered)

      const deliveryCompleteRsponse = await app.inject({
        method: 'PATCH',
        url: deliveries.complete(delivery.code),
        headers
      })
      const deliveryCompleteBody = deliveryCompleteRsponse.json()
      console.log({ deliveryCompleteBody })
      expect(deliveryCompleteBody.data.status).toBe(DeliveryStatus.Completed)

      const fleetTransportReturnResponse = await app.inject({
        method: 'PATCH',
        url: fleetTransports.return(fleetTransportDelivery.id),
        headers
      })
      const fleetTransportReturnBody = fleetTransportReturnResponse.json()
      console.log({ fleetTransportReturnBody })
      expect(fleetTransportReturnBody.data.returnedAt).toBeDefined()
    })
  })
})
