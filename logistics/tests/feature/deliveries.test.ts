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
  PhysicalVehicle
} from '@prisma/client'
import { createUser } from '#factory/user.factory.js'
import { createFacility } from '#factory/facility.factory.js'
import { createSector } from '#factory/sector.factory.js'
import { createCourier, createParcel } from '#factory'
import { deliveries } from '#modules/deliveries/paths.js'
import { createDelivery } from '#factory/delivery.factory.js'

describe('Delivery Domain', async () => {
  let app: FastifyInstance
  let facility: Facility
  let sector: Sector
  let vehicle: PhysicalVehicle
  let headers: Record<string, string> = {}

  beforeEach(async () => {
    app = globalThis.app

    facility = await createFacility(app, {
      name: 'Manila Local Branch',
      code: 'BR-MNL-01',
      address: 'Manila, Philippines',
      type: FacilityType.LocalBranch,
      longitude: 120.981105,
      latitude: 14.590152,
      parentId: null
    })

    const { token: managerToken } = await createUser(app, UserRole.Manager, {
      assignedFacilityId: facility.id
    })
    headers = { authorization: `Bearer ${managerToken}` }

    // Hierarchical PH Address
    await app.prisma.region.create({
      data: {
        id: '1300000000',
        name: 'National Capital Region (NCR)',
        code: 'NCR'
      }
    })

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

    sector = await createSector(app, {
      code: 'NCR-MTR-MNL-S01',
      zone: {
        type: 'Polygon',
        coordinates: [
          [
            [120.997335, 14.618191],
            [120.996161, 14.620762],
            [120.993822, 14.622563],
            [120.992624, 14.623468],
            [120.990515, 14.625138],
            [120.993059, 14.635933],
            [120.997335, 14.618191]
          ]
        ]
      },
      barangayIds: ['1380601148'],
      facilityId: facility.id
    })

    const vehicleProfile = await app.prisma.vehicleProfile.create({
      data: {
        brand: 'Mitsubishi',
        modelName: 'L300',
        variant: 'Van',
        maxWeightCapacityG: 1000000,
        maxUsableVolumeCbm: 3.3,
        allocationVolumeTarget: 0.75,
        lengthMm: 4000,
        widthMm: 1700,
        heightMm: 1800,
        type: VehicleType.Van
      }
    })

    vehicle = await app.prisma.physicalVehicle.create({
      data: {
        vehicleProfileId: vehicleProfile.id,
        assignedFacilityId: facility.id,
        status: PhysicalVehicleStatus.Available,
        plateNumber: 'ABC-1234'
      }
    })
  })

  describe('Delivery Domain - Module Management', () => {
    test('GET /deliveries (Index): returns facility, available vehicles, queue, and pending parcels', async () => {
      const parcel = await createParcel(app, {
        originSectorId: sector.id,
        destinationSectorId: sector.id,
        currentFacilityId: facility.id,
        status: ParcelStatus.ArrivedAtDestinationHub,
        weightGrams: 2000,
        calculatedCbm: 0.005,
        deliveryId: null
      })

      const parcelIds = [parcel.id]

      const response = await app.inject({
        method: 'GET',
        url: deliveries.index,
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Deliveries retrieved successfully.')
      expect(body.data).toHaveProperty('facility')
      expect(body.data).toHaveProperty('availableVehicles')
      expect(body.data).toHaveProperty('queue')
      expect(body.data).toHaveProperty('pendingParcels')

      expect(body.data.facility.id).toBe(facility.id)
      expect(body.data.facility.code).toBe(facility.code)
      expect(body.data.facility.sectors).toHaveLength(1)

      expect(body.data.availableVehicles).toHaveLength(1)
      expect(body.data.availableVehicles[0].id).toBe(vehicle.id)
      expect(body.data.availableVehicles[0].status).toBe(
        PhysicalVehicleStatus.Available
      )

      expect(body.data.queue).toHaveLength(1)
      expect(body.data.queue[0]).toMatchObject({
        originSectorId: sector.id,
        totalCount: 1,
        totalWeightGrams: 2000,
        totalCbm: 0.005
      })
      expect(body.data.queue[0].parcelIds).toEqual(
        expect.arrayContaining(parcelIds)
      )
      expect(body.data.queue[0].selectedVehicle).not.toBeNull()
      expect(body.data.queue[0].selectedVehicle.id).toBe(vehicle.id)

      expect(body.data.pendingParcels).toHaveLength(1)
      expect(body.data.pendingParcels[0]).toMatchObject({
        id: parcelIds[0],
        destinationSectorId: sector.id,
        status: 'arrived_at_destination_hub',
        weightGrams: 2000,
        calculatedCbm: 0.005
      })
    })

    test('POST /deliveries (Store): successfully creates a delivery, schedules transport, and links parcels', async () => {
      const parcel = await createParcel(app, {
        originSectorId: sector.id,
        destinationSectorId: sector.id,
        currentFacilityId: facility.id,
        status: ParcelStatus.ArrivedAtDestinationHub,
        weightGrams: 2000,
        calculatedCbm: 0.0075
      })

      const scheduledTimeStr = new Date().toISOString()
      const payload = {
        sectorId: sector.id,
        courierId: null,
        vehicleId: vehicle.id,
        currentWeightGrams: 2000,
        currentVolumeCbm: 0.0075,
        scheduledTime: scheduledTimeStr,
        parcelIds: [parcel.id]
      }

      const response = await app.inject({
        method: 'POST',
        url: deliveries.store,
        headers,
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
        parcelAmount: 2,
        deliveryOverrides: {
          code: 'DLV-20261005-001',
          currentWeightGrams: 4000,
          currentVolumeCbm: 0.01
        }
      })

      const response = await app.inject({
        method: 'GET',
        url: deliveries.show(delivery.code),
        headers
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
        deliveryOverrides: {
          code: 'DLV-20261005-002',
          currentWeightGrams: 1000,
          currentVolumeCbm: 0.002,
          status: DeliveryStatus.Scheduled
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
        headers,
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
        parcelAmount: 2,
        deliveryOverrides: {
          code: 'DLV-20261005-003'
        }
      })

      const response = await app.inject({
        method: 'DELETE',
        url: deliveries.delete(delivery.code),
        headers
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
        currentFacilityId: facility.id
      })

      const { delivery, parcelIds } = await createDelivery(app, {
        parcelAmount: 1,
        parcelOverrides: {
          originSectorId: sector.id,
          destinationSectorId: sector.id,
          currentFacilityId: facility.id,
          status: ParcelStatus.ArrivedAtDestinationHub
        },
        fleetTransportOverrides: {
          courierId: courier.id
        },
        deliveryOverrides: {
          code: 'DLV-20261005-002',
          currentWeightGrams: 1000,
          currentVolumeCbm: 0.001
        }
      })

      const response = await app.inject({
        method: 'PATCH',
        url: deliveries.distribute(delivery.code),
        headers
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
            originSectorId: sector.id,
            destinationSectorId: sector.id,
            currentFacilityId: facility.id,
            status: ParcelStatus.Delivered
          },
          deliveryOverrides: {
            code: 'DLV-20261005-003',
            status: DeliveryStatus.Distributing,
            currentWeightGrams: 1000,
            currentVolumeCbm: 0.001
          }
        })

        const response = await app.inject({
          method: 'PATCH',
          url: deliveries.complete(delivery.code),
          headers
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
            originSectorId: sector.id,
            destinationSectorId: sector.id,
            currentFacilityId: facility.id,
            status: ParcelStatus.OutForDelivery
          },
          deliveryOverrides: {
            code: 'DLV-20261005-005',
            status: DeliveryStatus.Distributing,
            currentWeightGrams: 1000,
            currentVolumeCbm: 0.001
          }
        })

        const response = await app.inject({
          method: 'PATCH',
          url: deliveries.complete(delivery.code),
          headers
        })

        const body = response.json()

        expect(response.statusCode).toBe(400)
        expect(body.message).toContain('Delivery cannot be completed')
      })

      test('PATCH /deliveries/:code/complete: returns 404 if delivery code does not exist', async () => {
        const response = await app.inject({
          method: 'PATCH',
          url: deliveries.complete('DLV-NONEXISTENT'),
          headers
        })

        const body = response.json()

        expect(response.statusCode).toBe(404)
        expect(body.message).toContain('not found')
      })

      test('PATCH /deliveries/:code/complete: returns 400 if delivery is already completed', async () => {
        const { delivery } = await createDelivery(app, {
          parcelAmount: 1,
          parcelOverrides: {
            status: ParcelStatus.Delivered
          },
          deliveryOverrides: {
            code: 'DLV-20261005-999',
            status: DeliveryStatus.Completed,
            currentWeightGrams: 1000,
            currentVolumeCbm: 0.001
          }
        })

        const response = await app.inject({
          method: 'PATCH',
          url: deliveries.complete(delivery.code),
          headers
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
          originSectorId: sector.id,
          destinationSectorId: sector.id,
          currentFacilityId: facility.id,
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
        headers,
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
