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
  PhysicalVehicle,
  Courier
} from '@prisma/client'
import { createUser } from '#factory/user.factory.js'
import { createFacility } from '#factory/facility.factory.js'
import { createSector } from '#factory/sector.factory.js'
import { createParcel } from '#factory/parcel.factory.js'
import { createCourier } from '#factory'
import { deliveries } from '#modules/deliveries/paths.js'

describe('Local Branch Daily Operations E2E Workflow', () => {
  let app: FastifyInstance
  let localBranch: Facility
  let sector: Sector
  let vehicle: PhysicalVehicle
  let courier: Courier
  let managerHeaders: Record<string, string> = {}

  beforeEach(async () => {
    app = globalThis.app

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

    // 2. Setup Manager User
    const { token: managerToken, user: managerUser } = await createUser(
      app,
      UserRole.Manager,
      {
        assignedFacilityId: localBranch.id
      }
    )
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

    // 4. Setup Available Physical Vehicle & Courier assigned to Branch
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

  test('Complete Local Branch Daily Workflow: Inbound Parcels -> Dashboard Queue -> Delivery Creation -> Dispatch -> Successful Completion', async () => {
    // ==========================================
    // STEP 1: Morning Inbound (Parcels arrive at branch destination hub)
    // ==========================================
    const parcel1 = await createParcel(app, {
      originSectorId: sector.id,
      destinationSectorId: sector.id,
      currentFacilityId: localBranch.id,
      status: ParcelStatus.ArrivedAtDestinationHub,
      weightGrams: 3000,
      calculatedCbm: 0.01
    })

    const parcel2 = await createParcel(app, {
      originSectorId: sector.id,
      destinationSectorId: sector.id,
      currentFacilityId: localBranch.id,
      status: ParcelStatus.ArrivedAtDestinationHub,
      weightGrams: 2000,
      calculatedCbm: 0.005
    })

    // ==========================================
    // STEP 2: Manager checks dashboard queue (GET /deliveries)
    // ==========================================
    const indexResponse = await app.inject({
      method: 'GET',
      url: deliveries.index,
      headers: managerHeaders
    })

    const indexBody = indexResponse.json()
    expect(indexResponse.statusCode).toBe(200)
    expect(indexBody.data.facility.id).toBe(localBranch.id)
    expect(indexBody.data.availableVehicles).toHaveLength(1)
    expect(indexBody.data.queue).toHaveLength(1)
    expect(indexBody.data.queue[0].totalCount).toBe(2)
    expect(indexBody.data.queue[0].totalWeightGrams).toBe(5000)
    expect(indexBody.data.queue[0].selectedVehicle.id).toBe(vehicle.id)
    expect(indexBody.data.pendingParcels).toHaveLength(2)

    // ==========================================
    // STEP 3: Manager creates delivery run (POST /deliveries)
    // ==========================================
    const storePayload = {
      sectorId: sector.id,
      courierId: courier.id,
      vehicleId: vehicle.id,
      scheduledTime: new Date(Date.now() + 3600000).toISOString(),
      parcelIds: [parcel1.id, parcel2.id],
      currentWeightGrams: 5000,
      currentVolumeCbm: 0.015
    }

    const storeResponse = await app.inject({
      method: 'POST',
      url: deliveries.store,
      headers: managerHeaders,
      body: storePayload
    })

    const storeBody = storeResponse.json()
    expect(storeResponse.statusCode).toBe(201)
    expect(storeBody.data.code).toMatch(/^DLV-\d{8}-\d{3}$/)
    expect(storeBody.data.totalParcels).toBe(2)
    const deliveryCode = storeBody.data.code

    // ==========================================
    // STEP 4: Courier departs for distribution (PATCH /deliveries/:code/distribute)
    // ==========================================
    const distributeResponse = await app.inject({
      method: 'PATCH',
      url: deliveries.distribute(deliveryCode),
      headers: managerHeaders
    })

    const distributeBody = distributeResponse.json()
    expect(distributeResponse.statusCode).toBe(200)
    expect(distributeBody.data.status).toBe(DeliveryStatus.Distributing)

    // Verify side-effects: parcels are OutForDelivery, vehicle is InTransit, courier is Busy
    const updatedParcel1 = await app.prisma.parcel.findUniqueOrThrow({
      where: { id: parcel1.id }
    })
    const updatedParcel2 = await app.prisma.parcel.findUniqueOrThrow({
      where: { id: parcel2.id }
    })
    expect(updatedParcel1.status).toBe(ParcelStatus.OutForDelivery)
    expect(updatedParcel2.status).toBe(ParcelStatus.OutForDelivery)

    const transitVehicle = await app.prisma.physicalVehicle.findUniqueOrThrow({
      where: { id: vehicle.id }
    })
    expect(transitVehicle.status).toBe(PhysicalVehicleStatus.InTransit)

    const busyCourier = await app.prisma.courier.findUniqueOrThrow({
      where: { id: courier.id }
    })
    expect(busyCourier.status).toBe('Busy')

    // ==========================================
    // STEP 5: Courier completes deliveries (Mark parcels Delivered & PATCH /deliveries/:code/complete)
    // ==========================================
    await app.prisma.parcel.updateMany({
      where: { deliveryId: storeBody.data.deliveryId },
      data: { status: ParcelStatus.Delivered }
    })

    const completeResponse = await app.inject({
      method: 'PATCH',
      url: deliveries.complete(deliveryCode),
      headers: managerHeaders
    })

    const completeBody = completeResponse.json()
    expect(completeResponse.statusCode).toBe(200)
    expect(completeBody.data.status).toBe(DeliveryStatus.Completed)

    // Verify final side-effects: vehicle and courier are freed back to Available
    const availableVehicle = await app.prisma.physicalVehicle.findUniqueOrThrow(
      { where: { id: vehicle.id } }
    )
    expect(availableVehicle.status).toBe(PhysicalVehicleStatus.Available)

    const availableCourier = await app.prisma.courier.findUniqueOrThrow({
      where: { id: courier.id }
    })
    expect(availableCourier.status).toBe('Available')
  })
})
