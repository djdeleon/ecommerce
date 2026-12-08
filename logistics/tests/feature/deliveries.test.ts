import { FastifyInstance } from 'fastify'
import { beforeEach, describe, expect, test } from 'vitest'
import {
  FacilityType,
  DeliveryStatus,
  ParcelStatus,
  UserRole,
  PhysicalVehicleStatus,
  VehicleType,
  Facility,
  Sector,
  HandoffType,
  TransitMode
} from '@prisma/client'
import { createUser } from '#factory/user.factory.js'
import { createFacility } from '#factory/facility.factory.js'
import { createSector } from '#factory/sector.factory.js'
import { createCourier, createParcel } from '#factory'
import { deliveries } from '#modules/deliveries/paths.js'
import { createDelivery } from '#factory/delivery.factory.js'
import { createManifest } from '#factory/manifest.factory.js'
import { createNetworkLeg } from '#factory/network-leg.factory.js'

describe('Delivery Domain', async () => {
  let app: FastifyInstance
  let megaGateway: Facility
  let localBranch: Facility
  let megaGatewaySector: Sector
  let localBranchSector: Sector
  let managerLBHeaders: Record<string, string> = {}
  let managerMGHeaders: Record<string, string> = {}

  beforeEach(async () => {
    app = globalThis.app

    /**
     * MAR (Origin Branch) -> MNL (Destination Branch)
     */

    /**
     * Setup Distribution Center LineHaul Branch
     */
    megaGateway = await createFacility(app, {
      name: 'Manila Sorting Gateway',
      code: 'GW-MNL-01',
      address:
        '659 A. Antonio Villegas St, Ermita, Manila, 1000 Metro Manila, Philippines',
      type: FacilityType.MegaGateway,
      longitude: 120.981105,
      latitude: 14.590152,
      parentId: null
    })

    const { token: managerMGToken } = await createUser(app, UserRole.Manager, {
      assignedFacilityId: megaGateway.id
    })
    managerMGHeaders = { authorization: `Bearer ${managerMGToken}` }

    const city = await app.prisma.city.create({
      data: {
        id: '1380600000',
        name: 'City of Manila',
        code: 'MNL',
        provinceId: null
      }
    })

    await app.prisma.barangay.create({
      data: {
        id: '1380601148',
        name: 'Barangay 148',
        code: 'NCR-MTR-MNL-148',
        cityId: city.id
      }
    })

    megaGatewaySector = await createSector(app, {
      code: 'NCR-MTR-MNL-S01',
      zone: {
        type: 'Polygon',
        coordinates: [
          [
            [120.997335, 14.618191],
            [120.996161, 14.620762],
            [120.993822, 14.622563],
            [120.997335, 14.618191]
          ]
        ]
      },
      barangayIds: ['1380601148'],
      facilityId: megaGateway.id
    })

    const megaGatewayProfile = await app.prisma.vehicleProfile.create({
      data: {
        brand: 'Mitsubishi',
        modelName: 'L300',
        variant: 'Van',
        maxWeightCapacityG: 2000000,
        maxUsableVolumeCbm: 5.0,
        allocationVolumeTarget: 0.75,
        lengthMm: 4000,
        widthMm: 1700,
        heightMm: 1800,
        type: VehicleType.Van
      }
    })

    await app.prisma.physicalVehicle.create({
      data: {
        vehicleProfileId: megaGatewayProfile.id,
        assignedFacilityId: megaGateway.id,
        status: PhysicalVehicleStatus.Available,
        plateNumber: 'MNL-001'
      }
    })
    await createCourier(app, { currentFacilityId: megaGateway.id })

    /**
     * Setup Local Branch
     */
    localBranch = await createFacility(app, {
      name: 'FSTFY Marikina Hub',
      code: 'BR-MAR-01',
      address:
        'Sumulong Highway cor. Shoe Avenue, Marikina City, 1800 Metro Manila, Philippines',
      type: FacilityType.LocalBranch,
      longitude: 121.09961,
      latitude: 14.633084,
      parentId: megaGateway.id
    })

    const { token: managerLBToken } = await createUser(app, UserRole.Manager, {
      assignedFacilityId: localBranch.id
    })
    managerLBHeaders = { authorization: `Bearer ${managerLBToken}` }

    const lbCity = await app.prisma.city.create({
      data: {
        id: '1380700000',
        name: 'City of Marikina',
        code: 'MAR',
        provinceId: null
      }
    })

    await app.prisma.barangay.create({
      data: {
        id: '1380700001',
        name: 'Barangka',
        code: 'NCR-MTR-MAR-001',
        cityId: lbCity.id
      }
    })

    localBranchSector = await createSector(app, {
      code: 'S01',
      zone: {
        type: 'Polygon',
        coordinates: [
          [
            [121.079017, 14.618],
            [121.081742, 14.623036],
            [121.097633, 14.619783],
            [121.079017, 14.618]
          ]
        ]
      },
      barangayIds: ['1380700001'],
      facilityId: localBranch.id
    })

    await createNetworkLeg(app, {
      sourceFacilityId: localBranch.id,
      destinationFacilityId: megaGateway.id,
      laneCode: 'LEG-MAR-MNL',
      distanceMtr: 10000,
      vehicleProfile: VehicleType.Truck,
      baseTransitDuration: 3600,
      mode: TransitMode.HighwayLinehaul,
      route: {
        type: 'LineString',
        coordinates: [
          [120, 14],
          [121, 15]
        ]
      }
    })

    // 4 Vans
    const profile = await app.prisma.vehicleProfile.create({
      data: {
        brand: 'Mitsubishi',
        modelName: 'L300',
        variant: 'Van',
        maxWeightCapacityG: 2000000,
        maxUsableVolumeCbm: 5.0,
        allocationVolumeTarget: 0.75,
        lengthMm: 4000,
        widthMm: 1700,
        heightMm: 1800,
        type: VehicleType.Van
      }
    })

    for (let i = 1; i <= 4; i++) {
      await app.prisma.physicalVehicle.create({
        data: {
          vehicleProfileId: profile.id,
          assignedFacilityId: localBranch.id,
          status: PhysicalVehicleStatus.Available,
          plateNumber: `SJD-00${i}`
        }
      })
      await createCourier(app, { currentFacilityId: localBranch.id })
    }

    // 2 Motorcycles
    const mcProfile = await app.prisma.vehicleProfile.create({
      data: {
        brand: 'Honda',
        modelName: 'Wave',
        variant: 'Underbone',
        maxWeightCapacityG: 115000,
        maxUsableVolumeCbm: 0.007,
        allocationVolumeTarget: 0.75,
        lengthMm: 1900,
        widthMm: 700,
        heightMm: 1000,
        type: VehicleType.Motorcycle
      }
    })

    for (let i = 1; i <= 2; i++) {
      await app.prisma.physicalVehicle.create({
        data: {
          vehicleProfileId: mcProfile.id,
          assignedFacilityId: localBranch.id,
          status: PhysicalVehicleStatus.Available,
          plateNumber: `MC-00${i}`
        }
      })
      await createCourier(app, { currentFacilityId: localBranch.id })
    }
  })

  describe('Delivery Domain - Module Management', () => {
    test('GET /deliveries (Index): returns facility, available vehicles, queue, and pending parcels', async () => {
      const { parcelIds } = await createManifest(app, {
        facilityId: megaGateway.id,
        parcelOverrides: {
          parcelAmount: 1,
          originFacilityId: megaGateway.id,
          currentFacilityId: localBranch.id,
          destinationFacilityId: localBranch.id,
          originSectorId: megaGatewaySector.id,
          destinationSectorId: localBranchSector.id,
          handoffType: HandoffType.CourierPickup,
          status: ParcelStatus.InCargo,
          weightGrams: 2000,
          calculatedCbm: 0.0001,
          deliveryId: null
        },
        fleetTransportOverrides: {
          facilityId: megaGateway.id
        }
      })

      const response = await app.inject({
        method: 'GET',
        url: deliveries.index,
        headers: managerLBHeaders
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Deliveries retrieved successfully.')
      expect(body.data).toHaveProperty('facility')
      expect(body.data).toHaveProperty('availableVehicles')
      expect(body.data).toHaveProperty('queue')
      expect(body.data).toHaveProperty('pendingParcels')

      expect(body.data.facility.id).toBe(localBranch.id)
      expect(body.data.facility.code).toBe(localBranch.code)
      expect(body.data.facility.sectors).toHaveLength(1)

      expect(body.data.availableVehicles).toHaveLength(6)
      expect(body.data.availableVehicles[0].status).toBe(
        PhysicalVehicleStatus.Available
      )

      expect(body.data.queue).toHaveLength(1)
      expect(body.data.queue[0]).toMatchObject({
        destinationSectorId: localBranchSector.id,
        totalCount: 1,
        totalWeightGrams: 2000,
        totalCbm: 0.0001
      })
      expect(body.data.queue[0].parcelIds).toEqual(
        expect.arrayContaining(parcelIds)
      )
      expect(body.data.queue[0].selectedVehicle).not.toBeNull()

      expect(body.data.pendingParcels).toHaveLength(1)
      expect(body.data.pendingParcels[0]).toMatchObject({
        id: parcelIds[0],
        destinationSectorId: localBranchSector.id,
        status: 'in_cargo',
        weightGrams: 2000,
        calculatedCbm: 0.0001
      })
    })

    test('POST /deliveries (Store): successfully creates a delivery, schedules transport, and links parcels', async () => {
      // Grab an available van and courier for Manifest A
      const vehicle = await app.prisma.physicalVehicle.findFirstOrThrow({
        where: {
          assignedFacilityId: localBranch.id,
          status: PhysicalVehicleStatus.Available
        }
      })
      const courier = await app.prisma.courier.findFirstOrThrow()

      const parcel = await createParcel(app, {
        originFacilityId: megaGateway.id,
        currentFacilityId: localBranch.id,
        destinationFacilityId: localBranch.id,
        originSectorId: megaGatewaySector.id,
        destinationSectorId: localBranchSector.id,
        handoffType: HandoffType.CourierPickup,
        status: ParcelStatus.ArrivedAtDestinationHub,
        weightGrams: 2000,
        calculatedCbm: 0.0075
      })

      const scheduledTimeStr = new Date().toISOString()
      const payload = {
        sectorId: localBranchSector.id,
        vehicleId: vehicle.id,
        courierId: courier.id,
        currentWeightGrams: 2000,
        currentVolumeCbm: 0.0075,
        scheduledTime: scheduledTimeStr,
        parcelIds: [parcel.id]
      }

      const response = await app.inject({
        method: 'POST',
        url: deliveries.store,
        headers: managerLBHeaders,
        body: payload
      })

      const body = response.json()

      expect(response.statusCode).toBe(201)
      expect(body.message).toBe('Delivery created successfully.')
      expect(body.data.code).toMatch(/^DLV-\d{8}-\d{3}$/)
      expect(body.data.status).toBe(DeliveryStatus.Scheduled)
      expect(body.data.totalParcels).toBe(1)
      expect(body.data.currentWeightGrams).toBe(2000)

      const dbDelivery = await app.prisma.delivery.findUnique({
        where: { code: body.data.code },
        include: { parcels: true, fleetTransport: true, logs: true }
      })

      expect(dbDelivery).not.toBeNull()
      expect(dbDelivery?.parcels).toHaveLength(1)
    })

    test('GET /deliveries/:code (Show): successfully retrieves a single delivery with all relations', async () => {
      const { delivery } = await createDelivery(app, {
        parcelAmount: 1,
        parcelOverrides: {
          originFacilityId: megaGateway.id,
          currentFacilityId: localBranch.id,
          destinationFacilityId: localBranch.id,
          originSectorId: megaGatewaySector.id,
          destinationSectorId: localBranchSector.id,
          handoffType: HandoffType.CourierPickup,
          status: ParcelStatus.Delivered
        },
        deliveryOverrides: {
          code: 'DLV-20261005-004',
          status: DeliveryStatus.Completed,
          currentWeightGrams: 1000,
          currentVolumeCbm: 0.001
        }
      })

      const response = await app.inject({
        method: 'GET',
        url: deliveries.show(delivery.code),
        headers: managerLBHeaders
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Delivery retrieved successfully.')
      expect(body.data.code).toBe(delivery.code)
      expect(body.data).toHaveProperty('sector')
      expect(body.data).toHaveProperty('fleetTransport')
      expect(body.data).toHaveProperty('parcels')
    })

    test('PUT /deliveries/:code (Update): successfully updates delivery data and logs status changes', async () => {
      const { delivery } = await createDelivery(app, {
        parcelAmount: 1,
        parcelOverrides: {
          originFacilityId: megaGateway.id,
          currentFacilityId: localBranch.id,
          destinationFacilityId: localBranch.id,
          originSectorId: megaGatewaySector.id,
          destinationSectorId: localBranchSector.id,
          handoffType: HandoffType.CourierPickup
        },
        deliveryOverrides: {
          code: 'DLV-20261005-004',
          status: DeliveryStatus.Completed,
          currentWeightGrams: 1000,
          currentVolumeCbm: 0.001
        }
      })

      const updatePayload = {
        currentWeightGrams: 3000,
        currentVolumeCbm: 0.006,
        status: DeliveryStatus.Distributing
      }

      const response = await app.inject({
        method: 'PUT',
        url: deliveries.update(delivery.code),
        headers: managerLBHeaders,
        body: updatePayload
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Delivery updated successfully.')
      expect(body.data.currentWeightGrams).toBe(3000)
      expect(body.data.currentVolumeCbm).toBe(0.006)
      expect(body.data.status).toBe(DeliveryStatus.Distributing)

      const dbDelivery = await app.prisma.delivery.findUnique({
        where: { code: delivery.code },
        include: { logs: true }
      })
      expect(dbDelivery?.currentWeightGrams).toBe(3000)
      expect(dbDelivery?.status).toBe(DeliveryStatus.Distributing)
      expect(dbDelivery?.logs.length).toBeGreaterThan(0)
    })

    test('DELETE /deliveries/:code (Delete): successfully deletes delivery and unlinks associated parcels', async () => {
      const { delivery, parcelIds } = await createDelivery(app, {
        parcelAmount: 1,
        parcelOverrides: {
          originFacilityId: megaGateway.id,
          currentFacilityId: localBranch.id,
          destinationFacilityId: localBranch.id,
          originSectorId: megaGatewaySector.id,
          destinationSectorId: localBranchSector.id,
          handoffType: HandoffType.CourierPickup
        },
        deliveryOverrides: {
          code: 'DLV-20261005-004',
          status: DeliveryStatus.Completed,
          currentWeightGrams: 1000,
          currentVolumeCbm: 0.001
        }
      })

      const response = await app.inject({
        method: 'DELETE',
        url: deliveries.delete(delivery.code),
        headers: managerLBHeaders
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Delivery deleted successfully.')

      const dbDelivery = await app.prisma.delivery.findUnique({
        where: { code: delivery.code }
      })
      expect(dbDelivery).toBeNull()

      const unlinkedParcels = await app.prisma.parcel.findMany({
        where: { id: { in: parcelIds } }
      })
      for (const parcel of unlinkedParcels) {
        expect(parcel.deliveryId).toBeNull()
      }
    })
  })

  describe('Delivery Domain - Lifecycle State Machine Transitions', () => {
    test('PATCH /deliveries/:code/distribute: dispatches delivery, updates status to Distributing, parcels to OutForDelivery', async () => {
      const { courier } = await createCourier(app, {
        currentFacilityId: megaGateway.id
      })

      const { delivery, parcelIds } = await createDelivery(app, {
        parcelAmount: 1,
        parcelOverrides: {
          originFacilityId: megaGateway.id,
          currentFacilityId: localBranch.id,
          destinationFacilityId: localBranch.id,
          originSectorId: megaGatewaySector.id,
          destinationSectorId: localBranchSector.id,
          handoffType: HandoffType.CourierPickup,
          status: ParcelStatus.ArrivedAtDestinationHub
        },
        fleetTransportOverrides: {
          courierId: courier.id
        },
        deliveryOverrides: {
          code: 'DLV-20261005-004',
          currentWeightGrams: 1000,
          currentVolumeCbm: 0.001
        }
      })

      const response = await app.inject({
        method: 'PATCH',
        url: deliveries.distribute(delivery.code),
        headers: managerLBHeaders
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Delivery marked as distributing successfully.')
      expect(body.data.status).toBe(DeliveryStatus.Distributing)

      const dbParcel = await app.prisma.parcel.findUniqueOrThrow({
        where: { id: parcelIds[0] }
      })
      expect(dbParcel.status).toBe(ParcelStatus.OutForDelivery)
    })

    describe('State Transition: Completed', () => {
      test('PATCH /deliveries/:code/complete: completes delivery and marks parcels as Delivered', async () => {
        const { delivery, parcelIds } = await createDelivery(app, {
          parcelAmount: 1,
          parcelOverrides: {
            originFacilityId: megaGateway.id,
            currentFacilityId: localBranch.id,
            destinationFacilityId: localBranch.id,
            originSectorId: megaGatewaySector.id,
            destinationSectorId: localBranchSector.id,
            handoffType: HandoffType.CourierPickup,
            status: ParcelStatus.Delivered
          },
          deliveryOverrides: {
            code: 'DLV-20261005-004',
            status: DeliveryStatus.Distributing,
            currentWeightGrams: 1000,
            currentVolumeCbm: 0.001
          }
        })

        const response = await app.inject({
          method: 'PATCH',
          url: deliveries.complete(delivery.code),
          headers: managerLBHeaders
        })

        const body = response.json()

        expect(response.statusCode).toBe(200)
        expect(body.message).toBe('Delivery completed successfully.')
        expect(body.data.status).toBe(DeliveryStatus.Completed)

        const dbParcel = await app.prisma.parcel.findUniqueOrThrow({
          where: { id: parcelIds[0] }
        })
        expect(dbParcel.status).toBe(ParcelStatus.Delivered)
      })

      test('PATCH /deliveries/:code/complete: blocks completion if parcels are still remaining (not Delivered)', async () => {
        const { delivery } = await createDelivery(app, {
          parcelAmount: 1,
          parcelOverrides: {
            originFacilityId: megaGateway.id,
            currentFacilityId: localBranch.id,
            destinationFacilityId: localBranch.id,
            originSectorId: megaGatewaySector.id,
            destinationSectorId: localBranchSector.id,
            handoffType: HandoffType.CourierPickup,
            status: ParcelStatus.OutForDelivery
          },
          deliveryOverrides: {
            code: 'DLV-20261005-004',
            status: DeliveryStatus.Distributing,
            currentWeightGrams: 1000,
            currentVolumeCbm: 0.001
          }
        })

        const response = await app.inject({
          method: 'PATCH',
          url: deliveries.complete(delivery.code),
          headers: managerLBHeaders
        })

        const body = response.json()

        expect(response.statusCode).toBe(400)
        expect(body.message).toContain('Delivery cannot be completed')
      })

      test('PATCH /deliveries/:code/complete: returns 404 if delivery code does not exist', async () => {
        const response = await app.inject({
          method: 'PATCH',
          url: deliveries.complete('DLV-NONEXISTENT'),
          headers: managerLBHeaders
        })

        const body = response.json()

        expect(response.statusCode).toBe(404)
        expect(body.message).toContain('not found')
      })

      test('PATCH /deliveries/:code/complete: returns 400 if delivery is already completed', async () => {
        const { delivery } = await createDelivery(app, {
          parcelAmount: 1,
          parcelOverrides: {
            originFacilityId: megaGateway.id,
            currentFacilityId: localBranch.id,
            destinationFacilityId: localBranch.id,
            originSectorId: megaGatewaySector.id,
            destinationSectorId: localBranchSector.id,
            handoffType: HandoffType.CourierPickup,
            status: ParcelStatus.Delivered
          },
          deliveryOverrides: {
            code: 'DLV-20261005-004',
            status: DeliveryStatus.Completed,
            currentWeightGrams: 1000,
            currentVolumeCbm: 0.001
          }
        })

        const response = await app.inject({
          method: 'PATCH',
          url: deliveries.complete(delivery.code),
          headers: managerLBHeaders
        })

        const body = response.json()

        expect(response.statusCode).toBe(400)
        expect(body.message).toContain('already completed')
      })
    })

    test('PATCH /deliveries/:code/cancel: cancels delivery and releases parcels back to hub', async () => {
      const { delivery, parcelIds } = await createDelivery(app, {
        parcelAmount: 1,
        parcelOverrides: {
          originFacilityId: megaGateway.id,
          currentFacilityId: localBranch.id,
          destinationFacilityId: localBranch.id,
          originSectorId: megaGatewaySector.id,
          destinationSectorId: localBranchSector.id,
          handoffType: HandoffType.CourierPickup,
          status: ParcelStatus.OutForDelivery
        },
        deliveryOverrides: {
          code: 'DLV-20261005-004',
          status: DeliveryStatus.Scheduled,
          currentWeightGrams: 1000,
          currentVolumeCbm: 0.001
        }
      })

      const response = await app.inject({
        method: 'PATCH',
        url: deliveries.cancel(delivery.code),
        headers: managerLBHeaders,
        body: { reason: 'Vehicle breakdown' }
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Delivery cancelled successfully.')
      expect(body.data.status).toBe(DeliveryStatus.Cancelled)

      const dbParcel = await app.prisma.parcel.findUniqueOrThrow({
        where: { id: parcelIds[0] }
      })
      expect(dbParcel.deliveryId).toBeNull()
      expect(dbParcel.status).toBe(ParcelStatus.ArrivedAtDestinationHub)
    })
  })
})
