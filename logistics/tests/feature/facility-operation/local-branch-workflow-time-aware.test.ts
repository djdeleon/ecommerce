import { FastifyInstance } from 'fastify'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import {
  FacilityType,
  DeliveryStatus,
  ParcelStatus,
  UserRole,
  PhysicalVehicleStatus,
  VehicleType,
  Facility,
  Sector,
  PhysicalVehicle,
  Courier
} from '@prisma/client'
import { createUser } from '#factory/user.factory.js'
import { createFacility } from '#factory/facility.factory.js'
import { createSector } from '#factory/sector.factory.js'
import { createParcel } from '#factory/parcel.factory.js'
import { createCourier } from '#factory'
import { deliveries } from '#modules/deliveries/paths.js'

describe('Local Branch Daily Operations E2E Workflow (Time-Aware Simulation)', () => {
  let app: FastifyInstance
  let localBranch: Facility
  let sector: Sector
  let vehicle: PhysicalVehicle
  let courier: Courier
  let managerHeaders: Record<string, string> = {}

  beforeEach(async () => {
    app = globalThis.app

    // Set simulated time to 08:00 AM (Facility Opening Time)
    const openingDate = new Date('2026-10-21T08:00:00.000Z')
    vi.setSystemTime(openingDate)

    // 1. Setup Local Branch Facility
    localBranch = await createFacility(app, {
      name: 'San Jose Local Branch',
      code: 'BR-SJD-01',
      address: 'San Jose del Monte, Bulacan',
      type: FacilityType.LocalBranch,
      longitude: 121.0437,
      latitude: 14.8136,
      parentId: null
    })

    // 2. Setup Facility Schedule (Opening: 08:00, Closing: 18:00, CutOff: 17:00)
    await app.prisma.facilitySchedule.create({
      data: {
        facilityId: localBranch.id,
        openingTime: new Date('1970-01-01T08:00:00.000Z'),
        closingTime: new Date('1970-01-01T18:00:00.000Z'),
        cutOffTime: new Date('1970-01-01T17:00:00.000Z')
      }
    })

    const { token: managerToken } = await createUser(app, UserRole.Manager, {
      assignedFacilityId: localBranch.id
    })
    managerHeaders = { authorization: `Bearer ${managerToken}` }

    // 3. Setup Sector linked to Local Branch
    await app.prisma.region.create({
      data: { id: '0300000000', name: 'Central Luzon', code: 'R03' }
    })
    const province = await app.prisma.province.create({
      data: {
        id: '0314000000',
        name: 'Bulacan',
        code: 'BUL',
        regionId: '0300000000'
      }
    })
    const city = await app.prisma.city.create({
      data: {
        id: '0314200000',
        name: 'City of San Jose del Monte',
        code: 'SJD',
        provinceId: province.id
      }
    })
    const barangay = await app.prisma.barangay.create({
      data: {
        id: '0314201001',
        name: 'Barangay 1',
        code: 'R03-BUL-SJD-01',
        cityId: city.id
      }
    })

    sector = await createSector(app, {
      code: 'R03-BUL-SJD-01',
      barangayIds: [barangay.id],
      facilityId: localBranch.id
    })

    // 4. Setup Available Physical Vehicle & Courier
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
        assignedFacilityId: localBranch.id,
        status: PhysicalVehicleStatus.Available,
        plateNumber: 'SJD-1234'
      }
    })

    const courierResult = await createCourier(app, {
      currentFacilityId: localBranch.id
    })
    courier = courierResult.courier
  })

  test('Simulated Working Day: 08:00 Open -> 08:30 Inbound Parcels -> 09:00 Delivery Scheduling -> 10:00 Dispatch -> 02:00 PM Completion', async () => {
    // ==========================================
    // 08:30 AM: Morning Inbound
    // ==========================================
    vi.setSystemTime(new Date('2026-10-21T08:30:00.000Z'))

    const parcel1 = await createParcel(app, {
      originSectorId: sector.id,
      destinationSectorId: sector.id,
      currentFacilityId: localBranch.id,
      status: ParcelStatus.ArrivedAtDestinationHub,
      weightGrams: 3000,
      calculatedCbm: 0.01
    })

    // ==========================================
    // 09:00 AM: Manager schedules delivery run before cut-off (17:00)
    // ==========================================
    vi.setSystemTime(new Date('2026-10-21T09:00:00.000Z'))

    const storePayload = {
      sectorId: sector.id,
      courierId: courier.id,
      vehicleId: vehicle.id,
      scheduledTime: new Date('2026-10-21T10:00:00.000Z').toISOString(), // 10:00 AM schedule
      parcelIds: [parcel1.id],
      currentWeightGrams: 3000,
      currentVolumeCbm: 0.01
    }

    const storeResponse = await app.inject({
      method: 'POST',
      url: deliveries.store,
      headers: managerHeaders,
      body: storePayload
    })

    const storeBody = storeResponse.json()
    expect(storeResponse.statusCode).toBe(201)
    const deliveryCode = storeBody.data.code

    // ==========================================
    // 10:00 AM: Courier departs for distribution
    // ==========================================
    vi.setSystemTime(new Date('2026-10-21T10:00:00.000Z'))

    const distributeResponse = await app.inject({
      method: 'PATCH',
      url: deliveries.distribute(deliveryCode),
      headers: managerHeaders
    })
    expect(distributeResponse.statusCode).toBe(200)

    // ==========================================
    // 02:00 PM (14:00): Successful Delivery Completion
    // ==========================================
    vi.setSystemTime(new Date('2026-10-21T14:00:00.000Z'))

    await app.prisma.parcel.update({
      where: { id: parcel1.id },
      data: { status: ParcelStatus.Delivered }
    })

    const completeResponse = await app.inject({
      method: 'PATCH',
      url: deliveries.complete(deliveryCode),
      headers: managerHeaders
    })

    expect(completeResponse.statusCode).toBe(200)
    expect(completeResponse.json().data.status).toBe(DeliveryStatus.Completed)
  })
})
