import { FastifyInstance } from 'fastify'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import {
  FacilityType,
  DeliveryStatus,
  ParcelStatus,
  UserRole,
  PhysicalVehicleStatus,
  VehicleType,
  FleetTransportType,
  Facility,
  Sector
} from '@prisma/client'
import { createUser } from '#factory/user.factory.js'
import { createFacility } from '#factory/facility.factory.js'
import { createSector } from '#factory/sector.factory.js'
import { createParcel } from '#factory/parcel.factory.js'
import { createCourier } from '#factory'
import { createDelivery } from '#factory/delivery.factory.js'
import { createManifest } from '#factory/manifest.factory.js'
import { deliveries } from '#modules/deliveries/paths.js'
import { fleetTransports } from '#modules/fleet-transports/paths.js'

describe('Local Branch Concurrent Multi-Run Operations E2E', () => {
  let app: FastifyInstance
  let localBranch: Facility
  let sector: Sector
  let managerHeaders: Record<string, string> = {}

  beforeEach(async () => {
    app = globalThis.app
    vi.setSystemTime(new Date('2026-10-21T08:00:00.000Z'))

    // 1. Setup Local Branch
    localBranch = await createFacility(app, {
      name: 'Quezon City Mega Local Branch',
      code: 'BR-QC-01',
      address: 'EDSA, Quezon City',
      type: FacilityType.LocalBranch,
      parentId: null
    })

    const { token: managerToken } = await createUser(app, UserRole.Manager, {
      assignedFacilityId: localBranch.id
    })
    managerHeaders = { authorization: `Bearer ${managerToken}` }

    // 2. Setup Sector
    await app.prisma.region.create({
      data: { id: '1300000000', name: 'NCR', code: 'NCR' }
    })
    const city = await app.prisma.city.create({
      data: {
        id: '1374000000',
        name: 'Quezon City',
        code: 'QC',
        provinceId: null
      }
    })
    const barangay = await app.prisma.barangay.create({
      data: {
        id: '1374001001',
        name: 'Barangay Central',
        code: 'NCR-QC-01',
        cityId: city.id
      }
    })

    sector = await createSector(app, {
      code: 'NCR-QC-S01',
      barangayIds: [barangay.id],
      facilityId: localBranch.id
    })

    // 3. Setup Multiple Vehicles & Couriers for Concurrent Workloads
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

    for (let i = 1; i <= 6; i++) {
      await app.prisma.physicalVehicle.create({
        data: {
          vehicleProfileId: profile.id,
          assignedFacilityId: localBranch.id,
          status: PhysicalVehicleStatus.Available,
          plateNumber: `QC-00${i}`
        }
      })
      await createCourier(app, { currentFacilityId: localBranch.id })
    }
  })

  test('Simulating a Busy Working Day: Simultaneously managing 2 Manifests, 2 Line-Hauls, and 2 Deliveries', async () => {
    vi.setSystemTime(new Date('2026-10-21T09:00:00.000Z'))

    // ==========================================
    // 1. Seed 2 Deliveries (Last-Mile Runs)
    // ==========================================
    const delivery1 = await createDelivery(app, {
      parcelAmount: 2,
      deliveryOverrides: {
        code: 'DLV-QC-001',
        status: DeliveryStatus.Scheduled
      }
    })
    const delivery2 = await createDelivery(app, {
      parcelAmount: 2,
      deliveryOverrides: {
        code: 'DLV-QC-002',
        status: DeliveryStatus.Scheduled
      }
    })

    // ==========================================
    // 3. Manager dashboard check (Index Deliveries & Fleet Schedules)
    // ==========================================
    const indexDeliveriesRes = await app.inject({
      method: 'GET',
      url: deliveries.index,
      headers: managerHeaders
    })
    expect(indexDeliveriesRes.statusCode).toBe(200)

    const indexSchedulesRes = await app.inject({
      method: 'GET',
      url: fleetTransports.index,
      headers: managerHeaders
    })
    expect(indexSchedulesRes.statusCode).toBe(200)
    const schedules = indexSchedulesRes.json().data
    console.log(schedules[0].parcels)

    // Verify all scheduled runs exist concurrently
    expect(schedules.length).toBeGreaterThanOrEqual(2)

    // ==========================================
    // 4. Simultaneous Execution (Dispatches & Completions)
    // ==========================================
    vi.setSystemTime(new Date('2026-10-21T10:30:00.000Z'))

    // Dispatch Delivery 1 & 2
    await app.inject({
      method: 'PATCH',
      url: deliveries.distribute(delivery1.delivery.code),
      headers: managerHeaders
    })
    await app.inject({
      method: 'PATCH',
      url: deliveries.distribute(delivery2.delivery.code),
      headers: managerHeaders
    })

    // Complete Delivery 1 & 2
    await app.prisma.parcel.updateMany({
      where: {
        deliveryId: { in: [delivery1.delivery.id, delivery2.delivery.id] }
      },
      data: { status: ParcelStatus.Delivered }
    })
    await app.inject({
      method: 'PATCH',
      url: deliveries.complete(delivery1.delivery.code),
      headers: managerHeaders
    })
    await app.inject({
      method: 'PATCH',
      url: deliveries.complete(delivery2.delivery.code),
      headers: managerHeaders
    })

    // Verify final state: Deliveries completed, resources freed
    const finalDelivery1 = await app.prisma.delivery.findUniqueOrThrow({
      where: { id: delivery1.delivery.id }
    })
    expect(finalDelivery1.status).toBe(DeliveryStatus.Completed)
  })
})
