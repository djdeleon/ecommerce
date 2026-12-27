import { createParcel } from '#factory'
import { createContainerBarcode } from '#factory/containers.factory.js'
import {
  LocalBranchFacilityData,
  MegaGatewayFacilityData,
  infrastructureMarMnl,
  infrastructureMnlParMar
} from '#factory/infrastructure.factory.js'
import { createSortingBatch } from '#factory/sorting-batch.factory.js'
import { containerBarcodes } from '#modules/containers/paths/container-barcode.path.js'
import { deliveries } from '#modules/deliveries/paths.js'
import { fleetTransports } from '#modules/fleet-transports/paths.js'
import { sortingBatches } from '#modules/sorting-batches/paths.js'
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
import { generateLinehaulCode } from '#modules/linehaul/service.js'

describe('Last Mile Phase', () => {
  describe('Last Mile Phase for Ecommerce Parcel Booking', () => {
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

      const containerBarcode = await createContainerBarcode(app, {
        containerId: selectedMarikinaContainerForManila.id,
        status: ContainerStatus.Sealed,
        totalWeightGrams: 2000,
        totalVolumeCbm: 0.001,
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
          facilityId: marikina.id,
          fleetTransportId: fleetTransportLinehaul.id,
          code: await generateLinehaulCode(app),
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
      // const deliveryIndexResponse = await app.inject({
      //   method: 'GET',
      //   url: deliveries.index,
      //   headers: { authorization: `Bearer ${manila.megaGatewayToken}` }
      // })
      // const deliveryIndexBody = deliveryIndexResponse.json()
      // console.log({ deliveryIndexBody })
      // console.log(deliveryIndexBody.data.sectorQueue)
      // const selectedDeliverySectorQueue = deliveryIndexBody.data.sectorQueue[0]
      // console.log({ selectedDeliverySectorQueue })
      // const selectedDeliverySectorQueueEntry =
      //   selectedDeliverySectorQueue.queueEntries[0]
      // console.log(selectedDeliverySectorQueueEntry)
      // let tParcels = 0
      // let tWeightGrams = 0
      // let tVolumeCbm = 0

      // const containerBarcodeIds =
      //   selectedDeliverySectorQueueEntry.containers.map((c) => c.id)

      // selectedDeliverySectorQueueEntry.containers.forEach((c) => {
      //   tParcels += c.totalParcels
      //   tWeightGrams += c.totalWeightGrams
      //   tVolumeCbm += c.totalVolumeCbm
      // })

      /**
       * TODO:
       * 1. Delivery for specific Sector
       * 2. parcelIds
       */
      const payload = {
        sectorId: selectedManilaSector.id,
        networkLegId: networkLeg.id,
        courierId: selectedMarikinaCourier.id,
        vehicleId: selectedMarikinaVehicle.id,
        scheduledTime: new Date().toISOString()
      }
      const deliveryStoreResponse = await app.inject({
        method: 'POST',
        url: deliveries.store,
        headers,
        body: payload
      })
      const deliveryStoreBody = deliveryStoreResponse.json()
      console.log({ deliveryStoreBody })
      const fleetTransportDelivery =
        deliveryStoreBody.data.delivery.fleetTransport
      console.log({ fleetTransportDelivery })
      expect(fleetTransportDelivery.networkLegId).toBeNull()
      expect(fleetTransportDelivery.route).toBeDefined()
      const delivery = deliveryStoreBody.data.delivery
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
        selectedManilaSector.id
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
