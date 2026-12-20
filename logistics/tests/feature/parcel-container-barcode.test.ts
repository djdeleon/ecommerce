import { createParcel } from '#factory'
import { createContainerBarcode } from '#factory/containers.factory.js'
import {
  LocalBranchFacilityData,
  MegaGatewayFacilityData,
  infrastructureMarMnl
} from '#factory/infrastructure.factory.js'
import { createManifest } from '#factory/manifest.factory.js'
import { containerBarcodes } from '#modules/containers/paths/container-barcode.path.js'
import { generateContainerBarcodeCode } from '#modules/containers/services/container-barcode.service.js'
import { linehauls } from '#modules/linehaul/paths.js'
import { generateManifestCode } from '#modules/manifests/service.js'
import { parcels } from '#modules/parcels/paths.js'
import {
  Sector,
  PhysicalVehicle,
  Container,
  User,
  Barangay,
  NetworkLeg,
  ContainerStatus,
  ParcelStatus,
  FleetTransportType,
  ManifestStatus
} from '@prisma/client'
import { FastifyInstance } from 'fastify'
import { beforeEach, describe, expect, test } from 'vitest'

describe('Parcel and ContainerBarcode Interaction', () => {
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

  test.only('should successfully batch multiple parcels into a container and seal it', async () => {
    const fleetTransport = await app.prisma.fleetTransport.create({
      data: {
        facilityId: marikina.id,
        courierId: selectedMarikinaCourier.id,
        vehicleId: selectedMarikinaVehicle.id,
        networkLegId: networkLeg.id,
        scheduledFor: FleetTransportType.Manifest,
        scheduledTime: new Date(),
        route: {},
        dispatchedAt: new Date(),
        arrivedAt: new Date(),
        returnedAt: new Date()
      }
    })
    const manifest = await app.prisma.manifest.create({
      data: {
        sectorId: selectedMarikinaSector.id,
        fleetTransportId: fleetTransport.id,
        code: await generateManifestCode(app),
        status: ManifestStatus.Completed
      }
    })

    const containerBarcode = await createContainerBarcode(app, {
      containerId: selectedMarikinaContainer.id,
      code: await generateContainerBarcodeCode(app, marikina.id),
      status: ContainerStatus.Open
    })

    // Initial container state check
    expect(containerBarcode.totalParcels).toBe(0)
    expect(containerBarcode.totalWeightGrams).toBe(0)

    // --- Parcel A ---
    const parcelA = await createParcel(app, {
      originFacilityId: marikina.id,
      currentFacilityId: marikina.id,
      destinationFacilityId: manila.id,
      weightGrams: 2000,
      calculatedCbm: 0.001,
      status: ParcelStatus.Offloaded,
      containerBarcodeId: containerBarcode.id,
      manifestId: manifest.id
    })

    const resA = await app.inject({
      method: 'PATCH',
      url: parcels.bag({
        trackingNumber: parcelA.trackingNumber,
        containerBarcodeId: containerBarcode.id
      }),
      headers
    })

    expect(resA.statusCode).toBe(200)
    expect(resA.json().data.status).toBe(ParcelStatus.Bagged)

    // Assert container metrics after Parcel A
    let dbContainer = await app.prisma.containerBarcode.findUniqueOrThrow({
      where: { id: containerBarcode.id }
    })
    expect(dbContainer.totalParcels).toBe(1)
    expect(dbContainer.totalWeightGrams).toBe(2000)
    expect(dbContainer.totalVolumeCbm).toBe(0.001)

    // --- Parcel B ---
    const parcelB = await createParcel(app, {
      originFacilityId: marikina.id,
      currentFacilityId: marikina.id,
      destinationFacilityId: manila.id,
      weightGrams: 2000,
      calculatedCbm: 0.001,
      status: ParcelStatus.Offloaded,
      containerBarcodeId: containerBarcode.id,
      manifestId: manifest.id
    })

    const resB = await app.inject({
      method: 'PATCH',
      url: parcels.bag({
        trackingNumber: parcelB.trackingNumber,
        containerBarcodeId: containerBarcode.id
      }),
      headers
    })

    expect(resB.statusCode).toBe(200)
    expect(resB.json().data.status).toBe(ParcelStatus.Bagged)

    // Assert container metrics after Parcel B
    dbContainer = await app.prisma.containerBarcode.findUniqueOrThrow({
      where: { id: containerBarcode.id }
    })
    expect(dbContainer.totalParcels).toBe(2)
    expect(dbContainer.totalWeightGrams).toBe(4000)
    expect(dbContainer.totalVolumeCbm).toBe(0.002)

    // --- Parcel C ---
    const parcelC = await createParcel(app, {
      originFacilityId: marikina.id,
      currentFacilityId: marikina.id,
      destinationFacilityId: manila.id,
      weightGrams: 2000,
      calculatedCbm: 0.001,
      status: ParcelStatus.Offloaded,
      containerBarcodeId: containerBarcode.id,
      manifestId: manifest.id
    })

    const resC = await app.inject({
      method: 'PATCH',
      url: parcels.bag({
        trackingNumber: parcelC.trackingNumber,
        containerBarcodeId: containerBarcode.id
      }),
      headers
    })

    expect(resC.statusCode).toBe(200)
    expect(resC.json().data.status).toBe(ParcelStatus.Bagged)

    // Assert final aggregated container metrics before sealing
    dbContainer = await app.prisma.containerBarcode.findUniqueOrThrow({
      where: { id: containerBarcode.id }
    })
    expect(dbContainer.totalParcels).toBe(3)
    expect(dbContainer.totalWeightGrams).toBe(6000)
    expect(dbContainer.totalVolumeCbm).toBe(0.003)

    // --- Seal Container ---
    const sealResponse = await app.inject({
      method: 'PATCH',
      url: containerBarcodes.seal(containerBarcode.id),
      headers
    })
    expect(sealResponse.statusCode).toBe(200)

    // Assert container and parcels are fully sealed and finalized
    const sealedContainer = await app.prisma.containerBarcode.findUniqueOrThrow(
      {
        where: { id: containerBarcode.id },
        include: { parcels: true }
      }
    )
    expect(sealedContainer.status).toBe(ContainerStatus.Sealed)
    expect(sealedContainer.parcels).toHaveLength(3)

    // Verify all parcels reached Bagged status
    for (const pId of [parcelA.id, parcelB.id, parcelC.id]) {
      const dbParcel = await app.prisma.parcel.findUniqueOrThrow({
        where: { id: pId }
      })
      expect(dbParcel.status).toBe(ParcelStatus.Bagged)
      expect(dbParcel.containerBarcodeId).toBe(containerBarcode.id)
    }

    const response = await app.inject({
      method: 'GET',
      url: linehauls.index,
      headers
    })

    const body = response.json()
    console.log(body)
  })

  test.skip('should successfully batch multiple parcels into 3 separate container barcodes and seal them', async () => {
    const numberOfContainers = 3
    const parcelsPerContainer = 3

    for (let i = 0; i < numberOfContainers; i++) {
      const containerBarcode = await createContainerBarcode(app, {
        containerId: selectedMarikinaContainer.id,
        code: await generateContainerBarcodeCode(app, marikina.id),
        status: ContainerStatus.Open
      })

      // Initial container state check
      expect(containerBarcode.totalParcels).toBe(0)
      expect(containerBarcode.totalWeightGrams).toBe(0)

      const createdParcelIds: number[] = []

      // Bag 3 parcels into this container barcode
      for (let j = 0; j < parcelsPerContainer; j++) {
        const parcel = await createParcel(app, {
          originFacilityId: marikina.id,
          currentFacilityId: marikina.id,
          destinationFacilityId: manila.id,
          weightGrams: 330000,
          calculatedCbm: 0.001,
          status: ParcelStatus.Offloaded,
          containerBarcodeId: containerBarcode.id
        })

        createdParcelIds.push(parcel.id)

        const res = await app.inject({
          method: 'PATCH',
          url: parcels.bag({
            trackingNumber: parcel.trackingNumber,
            containerBarcodeId: containerBarcode.id
          }),
          headers
        })
        expect(res.statusCode).toBe(200)

        // Assert cumulative container metrics incrementally
        const dbContainer = await app.prisma.containerBarcode.findUniqueOrThrow(
          {
            where: { id: containerBarcode.id }
          }
        )
        expect(dbContainer.totalParcels).toBe(j + 1)
        expect(dbContainer.totalWeightGrams).toBe((j + 1) * 330000)
        expect(dbContainer.totalVolumeCbm).toBe(
          Number(((j + 1) * 0.001).toFixed(3))
        )
      }

      // --- Seal Container ---
      const sealResponse = await app.inject({
        method: 'PATCH',
        url: containerBarcodes.seal(containerBarcode.id),
        headers
      })
      expect(sealResponse.statusCode).toBe(200)

      // Assert container and parcels are fully sealed and finalized
      const sealedContainer =
        await app.prisma.containerBarcode.findUniqueOrThrow({
          where: { id: containerBarcode.id },
          include: { parcels: true }
        })
      expect(sealedContainer.status).toBe(ContainerStatus.Sealed)
      expect(sealedContainer.parcels).toHaveLength(parcelsPerContainer)

      // Verify all parcels reached Bagged status
      for (const pId of createdParcelIds) {
        const dbParcel = await app.prisma.parcel.findUniqueOrThrow({
          where: { id: pId }
        })
        expect(dbParcel.status).toBe(ParcelStatus.Bagged)
        expect(dbParcel.containerBarcodeId).toBe(containerBarcode.id)
      }
    }

    const response = await app.inject({
      method: 'GET',
      url: linehauls.index,
      headers
    })

    const body = response.json()
    console.log(body)
  })
})
