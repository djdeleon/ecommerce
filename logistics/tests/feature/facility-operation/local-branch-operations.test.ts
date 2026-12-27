import { FastifyInstance } from 'fastify'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import {
  FacilityType,
  UserRole,
  PhysicalVehicleStatus,
  VehicleType,
  Facility,
  Sector,
  TransitMode,
  FleetTransportType,
  ManifestStatus,
  ParcelStatus,
  HandoffType
} from '@prisma/client'
import { createUser } from '#factory/user.factory.js'
import { createFacility } from '#factory/facility.factory.js'
import { createSector } from '#factory/sector.factory.js'
import { createCourier, createParcel } from '#factory'
import { createNetworkLeg } from '#factory/network-leg.factory.js'
import { createManifest } from '#factory/manifest.factory.js'
import { manifests } from '#modules/manifests/paths.js'
import { deliveries } from '#modules/deliveries/paths.js'

describe('Local Branch Operations - Step-by-Step E2E', () => {
  let app: FastifyInstance
  let megaGateway: Facility
  let localBranch: Facility
  let megaGatewaySector: Sector
  let localBranchSector: Sector
  let managerMGHeaders: Record<string, string> = {}
  let managerLBHeaders: Record<string, string> = {}

  beforeEach(async () => {
    app = globalThis.app
    vi.setSystemTime(new Date('2026-10-21T08:00:00.000Z'))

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

  test('Step 1: Environment successfully initializes branch, sector, and fleet assets', async () => {
    const vehicles = await app.prisma.physicalVehicle.findMany({
      where: { assignedFacilityId: localBranch.id },
      include: { vehicleProfile: true }
    })
    expect(vehicles).toHaveLength(6)

    const vans = vehicles.filter(
      (v) => v.vehicleProfile.type === VehicleType.Van
    )
    const motorcycles = vehicles.filter(
      (v) => v.vehicleProfile.type === VehicleType.Motorcycle
    )

    expect(vans).toHaveLength(4)
    expect(motorcycles).toHaveLength(2)
  })

  test.only('Step 2: Seeding Backlog - 2 Manifests (Outbound Vendor Pickups)', async () => {
    /**
     * Manifest A
     */
    // Grab an available van and courier for Manifest A
    const vehicle = await app.prisma.physicalVehicle.findFirstOrThrow({
      where: {
        assignedFacilityId: localBranch.id,
        status: PhysicalVehicleStatus.Available
      }
    })
    const courier = await app.prisma.courier.findFirstOrThrow()

    // Three Parcels for Manifest A
    const parcel = await createParcel(app, {
      originFacilityId: localBranch.id,
      currentFacilityId: null,
      destinationFacilityId: megaGateway.id,
      originSectorId: localBranchSector.id,
      destinationSectorId: megaGatewaySector.id,
      handoffType: HandoffType.CourierPickup,
      status: ParcelStatus.ReadyForPickup,
      weightGrams: 1000000,
      calculatedCbm: 0.005,
      manifestId: null
    })

    await createParcel(app, {
      originFacilityId: localBranch.id,
      currentFacilityId: null,
      destinationFacilityId: megaGateway.id,
      originSectorId: localBranchSector.id,
      destinationSectorId: megaGatewaySector.id,
      handoffType: HandoffType.CourierPickup,
      status: ParcelStatus.ReadyForPickup,
      weightGrams: 1000000,
      calculatedCbm: 0.005,
      manifestId: null
    })

    /**
     * Manifest B
     */
    // Three Parcels for Manifest B
    await createParcel(app, {
      originFacilityId: localBranch.id,
      currentFacilityId: null,
      destinationFacilityId: megaGateway.id,
      originSectorId: localBranchSector.id,
      destinationSectorId: megaGatewaySector.id,
      handoffType: HandoffType.CourierPickup,
      status: ParcelStatus.ReadyForPickup,
      weightGrams: 2000,
      calculatedCbm: 0.005,
      manifestId: null
    })

    await createParcel(app, {
      originFacilityId: localBranch.id,
      currentFacilityId: null,
      destinationFacilityId: megaGateway.id,
      originSectorId: localBranchSector.id,
      destinationSectorId: megaGatewaySector.id,
      handoffType: HandoffType.CourierPickup,
      status: ParcelStatus.ReadyForPickup,
      weightGrams: 2000,
      calculatedCbm: 0.005,
      manifestId: null
    })

    await createParcel(app, {
      originFacilityId: localBranch.id,
      currentFacilityId: null,
      destinationFacilityId: megaGateway.id,
      originSectorId: localBranchSector.id,
      destinationSectorId: megaGatewaySector.id,
      handoffType: HandoffType.CourierPickup,
      status: ParcelStatus.ReadyForPickup,
      weightGrams: 2000,
      calculatedCbm: 0.005,
      manifestId: null
    })

    const manifestResponse = await app.inject({
      method: 'GET',
      url: manifests.index,
      headers: managerLBHeaders
    })
    const body = manifestResponse.json()
    expect(body.data.queue).toHaveLength(2) // manager sees 2 Manifest entries

    /**
     * Delivery A
     */
    await createManifest(app, {
      facilityId: megaGateway.id,
      parcelOverrides: {
        parcelAmount: 3,
        originFacilityId: megaGateway.id,
        currentFacilityId: localBranch.id,
        destinationFacilityId: localBranch.id,
        originSectorId: megaGatewaySector.id,
        destinationSectorId: localBranchSector.id,
        handoffType: HandoffType.CourierPickup,
        status: ParcelStatus.Bagged,
        weightGrams: 2000,
        calculatedCbm: 0.0001,
        deliveryId: null
      },
      fleetTransportOverrides: {
        facilityId: megaGateway.id
      }
    })

    const deliveryResponse = await app.inject({
      method: 'GET',
      url: deliveries.index,
      headers: managerLBHeaders
    })
    const deliveryBody = deliveryResponse.json()
    expect(deliveryBody.data.queue).toHaveLength(1) // manager sees 1 Delivery entry

    /**
     * LineHaul A
     */
    /**
     * We should also have createLinehaul
     */
    await createManifest(app, {
      facilityId: localBranch.id,
      parcelOverrides: {
        parcelAmount: 3,
        originFacilityId: localBranch.id,
        currentFacilityId: localBranch.id,
        destinationFacilityId: megaGateway.id,
        originSectorId: localBranchSector.id,
        destinationSectorId: megaGatewaySector.id,
        handoffType: HandoffType.CourierPickup,
        status: ParcelStatus.Bagged,
        weightGrams: 2000,
        calculatedCbm: 0.0001,
        deliveryId: null
      },
      fleetTransportOverrides: {
        facilityId: megaGateway.id
      }
    })
  })
})
