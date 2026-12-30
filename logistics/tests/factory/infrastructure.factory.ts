import {
  FacilityType,
  UserRole,
  VehicleType,
  PhysicalVehicleStatus,
  TransitMode,
  Facility,
  Container,
  PhysicalVehicle,
  User,
  Prisma
} from '@prisma/client'
import { FastifyInstance } from 'fastify'
import { createCourier } from './courier.factory.js'
import { createFacility } from './facility.factory.js'
import { createSector } from './sector.factory.js'
import { createUser } from './user.factory.js'
import { createNetworkLeg } from './network-leg.factory.js'
import { createContainerProfile } from './containers.factory.js'

type SectorWithBarangays = Prisma.SectorGetPayload<{
  include: { barangays: true }
}>

export interface LocalBranchFacilityData extends Facility {
  localBranchToken: string
  localBranchSector: SectorWithBarangays
  vehicles: PhysicalVehicle[]
  couriers: User[]
  containersForManila: Container[]
}

export interface MegaGatewayFacilityData extends Facility {
  megaGatewayToken: string
  megaGatewaySector: SectorWithBarangays
  vehicles: PhysicalVehicle[]
  couriers: User[]
  megaGatewaySectorContainer: Container
  facilityContainers: Container[]
}

export interface DistributionCenterFacilityData extends Facility {
  distributionCenterToken: string
}

/**
 * MAR (Origin Branch) -> MNL (Destination Branch)
 */
export async function infrastructureMarMnl(fastify: FastifyInstance) {
  const {
    megaGatewayToken,
    megaGatewayData,
    megaGatewaySector,
    megaGatewaySectorContainer
  } = await megaGatewayFacility(fastify)
  const { localBranchToken, localBranchData, localBranchSector } =
    await localBranchFacility(fastify, megaGatewayData.id)
  const networkLegRoute = await fastify.prisma.networkLeg.findFirstOrThrow()

  return {
    originFacility: {
      ...localBranchData,
      localBranchToken,
      localBranchSector
    } as LocalBranchFacilityData,
    destinationFacility: {
      ...megaGatewayData,
      megaGatewayToken,
      megaGatewaySector,
      megaGatewaySectorContainer
    } as MegaGatewayFacilityData,
    networkLegRoute
  }
}

/**
 * MNL (Operating Branch)
 * Connected Facilities: PAR and MAR
 */
export async function infrastructureMnlParMar(fastify: FastifyInstance) {
  const {
    megaGatewayToken,
    megaGatewayData,
    megaGatewaySector,
    megaGatewaySectorContainer
  } = await megaGatewayFacility(fastify)
  const { localBranchToken, localBranchData, localBranchSector } =
    await localBranchFacility(fastify, megaGatewayData.id)

  const { distributionCenter } = await distributionCenterFacility(
    fastify,
    megaGatewayData.id
  )

  /**
   * Mega Gateway Facility to Facility Containers
   */
  const containerProfile = await createContainerProfile(fastify, {
    brand: 'Partners Brand',
    type: 'Gaylord Box',
    variant: 'Single-Wall Corrugated (GL484048)',
    maxWeightGrams: 150000, // 150 kg realistic limit
    maxVolumeCbm: 1.51, // ~1.51 CBM internal volume
    lengthCm: 121.9, // 48 inches
    widthCm: 101.6, // 40 inches
    heightCm: 121.9 // 48 inches
  })
  // 2 Physical Containers for Manila to Marikina Linehaul
  for (let i = 1; i <= 2; i++) {
    await app.prisma.container.create({
      data: {
        profileId: containerProfile.id,
        currentFacilityId: megaGatewayData.id,
        nextFacilityId: localBranchData.id
      }
    })
  }
  // 2 Physical Containers for Manila to Parañaque Linehaul
  for (let i = 1; i <= 2; i++) {
    await app.prisma.container.create({
      data: {
        profileId: containerProfile.id,
        currentFacilityId: megaGatewayData.id,
        nextFacilityId: distributionCenter.id
      }
    })
  }

  const facilityContainers = await fastify.prisma.container.findMany({
    where: { currentFacilityId: megaGatewayData.id }
  })

  const networkLegRoute = await fastify.prisma.networkLeg.findFirstOrThrow()

  return {
    marikinaFacility: {
      ...localBranchData,
      localBranchToken,
      localBranchSector
    } as LocalBranchFacilityData,
    manilaFacility: {
      ...megaGatewayData,
      megaGatewayToken,
      megaGatewaySector,
      megaGatewaySectorContainer,
      facilityContainers
    } as MegaGatewayFacilityData,
    networkLegRoute,
    paranaqueFacility: {
      ...distributionCenter
    } as DistributionCenterFacilityData
  }
}

export async function megaGatewayFacility(fastify: FastifyInstance) {
  const megaGateway = await createFacility(fastify, {
    name: 'Manila Sorting Gateway',
    code: 'GW-MNL-01',
    address:
      '659 A. Antonio Villegas St, Ermita, Manila, 1000 Metro Manila, Philippines',
    type: FacilityType.MegaGateway,
    longitude: 120.981105,
    latitude: 14.590152,
    parentId: null
  })

  const { token: megaGatewayToken } = await createUser(
    fastify,
    UserRole.Admin,
    {
      assignedFacilityId: megaGateway.id,
      email: 'admin-mnl@example.com'
    }
  )
  await createUser(fastify, UserRole.Manager, {
    assignedFacilityId: megaGateway.id,
    email: 'manager-mnl@example.com'
  })

  await fastify.prisma.region.upsert({
    where: { id: '1300000000' },
    update: {},
    create: { id: '1300000000', name: 'NCR', code: 'NCR' }
  })
  const city = await fastify.prisma.city.create({
    data: {
      id: '1380600000',
      name: 'City of Manila',
      code: 'MNL',
      provinceId: null
    }
  })
  await fastify.prisma.barangay.create({
    data: {
      id: '1380601148',
      name: 'Barangay 148',
      code: 'NCR-MTR-MNL-148',
      cityId: city.id
    }
  })

  const s01 = await createSector(fastify, {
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

  const megaGatewaySector = await fastify.prisma.sector.findUniqueOrThrow({
    where: { id: s01.id },
    include: { barangays: true }
  })

  // 4 Vans
  const profile = await fastify.prisma.vehicleProfile.create({
    data: {
      brand: 'Mitsubishi',
      modelName: 'L300',
      variant: 'Aluminum Van',
      maxWeightCapacityG: 1000000,
      maxUsableVolumeCbm: 3.3,
      allocationVolumeTarget: 0.75,
      lengthMm: 4200,
      widthMm: 1700,
      heightMm: 1900,
      type: VehicleType.Van
    }
  })

  for (let i = 1; i <= 4; i++) {
    const van = await fastify.prisma.physicalVehicle.create({
      data: {
        vehicleProfileId: profile.id,
        assignedFacilityId: megaGateway.id,
        status: PhysicalVehicleStatus.Available,
        plateNumber: `MNL-00${i}`
      }
    })
    await fastify.prisma.physicalVehicleLog.create({
      data: {
        physicalVehicleId: van.id,
        status: PhysicalVehicleStatus.Available
      }
    })

    await createCourier(fastify, {
      userOverrides: {
        assignedFacilityId: megaGateway.id,
        email: `crr-mnl-van${i}@example.com`
      },
      currentFacilityId: megaGateway.id
    })
  }

  // 2 Motorcycles
  const mcProfile = await fastify.prisma.vehicleProfile.create({
    data: {
      brand: 'Honda',
      modelName: 'Wave RSX Drum',
      variant: 'Large Saddlebag',
      maxWeightCapacityG: 60000,
      maxUsableVolumeCbm: 0.18,
      allocationVolumeTarget: 0.7,
      lengthMm: 500,
      widthMm: 500,
      heightMm: 720,
      type: VehicleType.Motorcycle
    }
  })

  for (let i = 1; i <= 2; i++) {
    const motor = await fastify.prisma.physicalVehicle.create({
      data: {
        vehicleProfileId: mcProfile.id,
        assignedFacilityId: megaGateway.id,
        status: PhysicalVehicleStatus.Available,
        plateNumber: `MNL-MC-00${i}`
      }
    })
    await fastify.prisma.physicalVehicleLog.create({
      data: {
        physicalVehicleId: motor.id,
        status: PhysicalVehicleStatus.Available
      }
    })
    await createCourier(fastify, {
      userOverrides: {
        assignedFacilityId: megaGateway.id,
        email: `crr-mnl-motor${i}@example.com`
      },
      currentFacilityId: megaGateway.id
    })
  }

  const vehicles = await fastify.prisma.physicalVehicle.findMany({
    where: { assignedFacilityId: megaGateway.id }
  })

  const couriers = await fastify.prisma.user.findMany({
    where: { assignedFacilityId: megaGateway.id, role: UserRole.Courier },
    include: { courier: true }
  })

  /**
   * Containers for Sector
   */
  const containerProfile = await createContainerProfile(fastify, {
    brand: 'Logistics Core',
    type: 'Bin',
    variant: 'Heavy-Duty Sorting Bin (BIN-STD-01)',
    maxWeightGrams: 50000, // e.g., 50 kg max capacity for a sorting bin
    maxVolumeCbm: 0.25, // e.g., 0.25 CBM volume limit
    lengthCm: 60.0, // 60 cm length
    widthCm: 40.0, // 40 cm width
    heightCm: 35.0 // 35 cm height
  })

  await app.prisma.container.create({
    data: {
      profileId: containerProfile.id,
      currentFacilityId: megaGateway.id,
      targetSectorId: megaGatewaySector.id
    }
  })

  const megaGatewaySectorContainers = await fastify.prisma.container.findMany({
    where: {
      currentFacilityId: megaGateway.id,
      targetSectorId: megaGatewaySector.id
    },
    include: { profile: true }
  })
  const megaGatewaySectorContainer = megaGatewaySectorContainers[0]

  await createCourier(fastify, { currentFacilityId: megaGateway.id })

  const megaGatewayData = {
    ...megaGateway,
    vehicles,
    couriers
  }

  return {
    megaGatewayToken,
    megaGatewayData,
    megaGatewaySector,
    megaGatewaySectorContainer
  }
}

export async function localBranchFacility(
  fastify: FastifyInstance,
  parentId: number
) {
  const localBranch = await createFacility(fastify, {
    name: 'FSTFY Marikina Hub',
    code: 'BR-MAR-01',
    address:
      'Sumulong Highway cor. Shoe Avenue, Marikina City, 1800 Metro Manila, Philippines',
    type: FacilityType.LocalBranch,
    longitude: 121.09961,
    latitude: 14.633084,
    parentId
  })

  const { token: localBranchToken } = await createUser(
    fastify,
    UserRole.Admin,
    {
      assignedFacilityId: localBranch.id,
      email: 'admin-mar@example.com'
    }
  )
  await createUser(fastify, UserRole.Manager, {
    assignedFacilityId: localBranch.id,
    email: 'manager-mar@example.com'
  })

  await fastify.prisma.region.upsert({
    where: { id: '1300000000' },
    update: {},
    create: { id: '1300000000', name: 'NCR', code: 'NCR' }
  })
  const localBranchCity = await fastify.prisma.city.create({
    data: {
      id: '1380700000',
      name: 'City of Marikina',
      code: 'MAR',
      provinceId: null
    }
  })

  await fastify.prisma.barangay.create({
    data: {
      id: '1380700001',
      name: 'Barangka',
      code: 'NCR-MTR-MAR-001',
      cityId: localBranchCity.id
    }
  })

  const s01 = await createSector(fastify, {
    code: 'S01',
    zone: {
      type: 'Polygon',
      coordinates: [
        [
          [121.079017, 14.618],
          [121.081742, 14.623036],
          [121.097633, 14.619783],
          [121.10496, 14.621358],
          [121.104989, 14.629395],
          [121.108693, 14.636472],
          [121.100845, 14.644581],
          [121.089698, 14.646052],
          [121.088456, 14.644246],
          [121.07733, 14.635216],
          [121.07438, 14.628329],
          [121.079017, 14.618]
        ]
      ]
    },
    barangayIds: ['1380700001'],
    facilityId: localBranch.id
  })

  const localBranchSector = await fastify.prisma.sector.findUniqueOrThrow({
    where: { id: s01.id },
    include: { barangays: true }
  })

  await createNetworkLeg(fastify, {
    sourceFacilityId: localBranch.id,
    destinationFacilityId: parentId,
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

  await createNetworkLeg(fastify, {
    sourceFacilityId: parentId,
    destinationFacilityId: localBranch.id,
    laneCode: 'LEG-MNL-MAR',
    distanceMtr: 10000,
    vehicleProfile: VehicleType.Truck,
    baseTransitDuration: 3600,
    mode: TransitMode.LandShuttle,
    route: {
      type: 'LineString',
      coordinates: [
        [120, 14],
        [121, 15]
      ]
    }
  })

  // 4 Vans
  const profile = await fastify.prisma.vehicleProfile.create({
    data: {
      brand: 'Mitsubishi',
      modelName: 'L300',
      variant: 'Aluminum Van',
      maxWeightCapacityG: 1000000,
      maxUsableVolumeCbm: 3.3,
      allocationVolumeTarget: 0.75,
      lengthMm: 4200,
      widthMm: 1700,
      heightMm: 1900,
      type: VehicleType.Van
    }
  })

  for (let i = 1; i <= 4; i++) {
    const van = await fastify.prisma.physicalVehicle.create({
      data: {
        vehicleProfileId: profile.id,
        assignedFacilityId: localBranch.id,
        status: PhysicalVehicleStatus.Available,
        plateNumber: `SJD-00${i}`
      }
    })
    await fastify.prisma.physicalVehicleLog.create({
      data: {
        physicalVehicleId: van.id,
        status: PhysicalVehicleStatus.Available
      }
    })

    await createCourier(fastify, {
      userOverrides: {
        assignedFacilityId: localBranch.id,
        email: `crr-mar-van${i}@example.com`
      },
      currentFacilityId: localBranch.id
    })
  }

  const mcProfileACount = 2
  // 2 Motorcycles
  const mcProfileA = await fastify.prisma.vehicleProfile.create({
    data: {
      brand: 'Honda',
      modelName: 'Wave RSX Drum',
      variant: 'Large Saddlebag',
      maxWeightCapacityG: 60000,
      maxUsableVolumeCbm: 0.18,
      allocationVolumeTarget: 0.7,
      lengthMm: 500,
      widthMm: 500,
      heightMm: 720,
      type: VehicleType.Motorcycle
    }
  })
  for (let i = 1; i <= mcProfileACount; i++) {
    const motor = await fastify.prisma.physicalVehicle.create({
      data: {
        vehicleProfileId: mcProfileA.id,
        assignedFacilityId: localBranch.id,
        status: PhysicalVehicleStatus.Available,
        plateNumber: `MC-00${i}`
      }
    })
    await fastify.prisma.physicalVehicleLog.create({
      data: {
        physicalVehicleId: motor.id,
        status: PhysicalVehicleStatus.Available
      }
    })
    await createCourier(fastify, {
      userOverrides: {
        assignedFacilityId: localBranch.id,
        email: `crr-mar-motor${i}@example.com`
      },
      firstName: `Courier ${i}`,
      currentFacilityId: localBranch.id
    })
  }

  // 2 Motorcycles
  const mcProfileB = await fastify.prisma.vehicleProfile.create({
    data: {
      brand: 'Honda',
      modelName: 'Wave RSX Drum',
      variant: '55L Top-Box',
      maxWeightCapacityG: 20000,
      maxUsableVolumeCbm: 0.055,
      allocationVolumeTarget: 0.85,
      lengthMm: 450,
      widthMm: 400,
      heightMm: 320,
      type: VehicleType.Motorcycle
    }
  })
  for (let i = 1; i <= 2; i++) {
    const motor = await fastify.prisma.physicalVehicle.create({
      data: {
        vehicleProfileId: mcProfileB.id,
        assignedFacilityId: localBranch.id,
        status: PhysicalVehicleStatus.Available,
        plateNumber: `MC-00${mcProfileACount + i}`
      }
    })
    await fastify.prisma.physicalVehicleLog.create({
      data: {
        physicalVehicleId: motor.id,
        status: PhysicalVehicleStatus.Available
      }
    })
    await createCourier(fastify, {
      userOverrides: {
        assignedFacilityId: localBranch.id,
        email: `crr-mar-motor${mcProfileACount + i}@example.com`
      },
      firstName: `Courier ${mcProfileACount + i}`,
      currentFacilityId: localBranch.id
    })
  }

  const vehicles = await fastify.prisma.physicalVehicle.findMany({
    where: { assignedFacilityId: localBranch.id }
  })

  const couriers = await fastify.prisma.user.findMany({
    where: { assignedFacilityId: localBranch.id, role: UserRole.Courier },
    include: { courier: true }
  })

  const containerProfile = await createContainerProfile(fastify, {
    brand: 'Partners Brand',
    type: 'Gaylord Box',
    variant: 'Single-Wall Corrugated (GL484048)',
    maxWeightGrams: 150000, // 150 kg realistic limit
    maxVolumeCbm: 1.51, // ~1.51 CBM internal volume
    lengthCm: 121.9, // 48 inches
    widthCm: 101.6, // 40 inches
    heightCm: 121.9 // 48 inches
  })

  // 2 Physical Containers for Marikina to Manila Linehaul
  for (let i = 1; i <= 2; i++) {
    await app.prisma.container.create({
      data: {
        profileId: containerProfile.id,
        currentFacilityId: localBranch.id,
        nextFacilityId: parentId
      }
    })
  }

  await fastify.prisma.connectedFacility.create({
    data: {
      facilityId: localBranch.id,
      connectedToFacilityId: parentId
    }
  })
  // reverse
  await fastify.prisma.connectedFacility.create({
    data: {
      facilityId: parentId,
      connectedToFacilityId: localBranch.id
    }
  })

  const containersForManila = await fastify.prisma.container.findMany({
    where: { currentFacilityId: localBranch.id, nextFacilityId: parentId },
    include: { profile: true }
  })

  const localBranchData = {
    ...localBranch,
    vehicles,
    couriers,
    containersForManila
  }

  return {
    localBranchToken,
    localBranchData,
    localBranchSector
  }
}

async function distributionCenterFacility(
  fastify: FastifyInstance,
  parentId: number
) {
  const distributionCenter = await createFacility(fastify, {
    name: 'Parañaque DC',
    code: 'DC-PAR-01',
    address:
      'Dr. Santos Avenue (Sucat Road), Barangay San Dionisio, Parañaque City, 1700 Metro Manila, Philippines',
    type: FacilityType.DistributionCenter,
    longitude: 120.991452,
    latitude: 14.50058,
    parentId
  })

  const { token } = await createUser(fastify, UserRole.Admin, {
    assignedFacilityId: distributionCenter.id
  })

  await fastify.prisma.region.upsert({
    where: { id: '1300000000' },
    update: {},
    create: { id: '1300000000', name: 'NCR', code: 'NCR' }
  })
  const origCity = await app.prisma.city.create({
    data: {
      id: '1381000000',
      name: 'City of Parañaque',
      code: 'PAR',
      provinceId: null
    }
  })
  // Barangay
  await app.prisma.barangay.create({
    data: {
      id: '1381000010',
      name: 'Merville',
      code: 'NCR-MTR-PAR-010',
      cityId: origCity.id
    }
  })

  const distributionCenterSector = await createSector(app, {
    code: 'NCR-MTR-PAR-S01',
    zone: {
      type: 'Polygon',
      coordinates: [
        [
          [120.1, 14.1],
          [120.1, 14.1]
        ]
      ]
    },
    barangayIds: [
      '1381000010' // Selected Barangay Merville
    ],
    facilityId: distributionCenter.id
  })

  await createNetworkLeg(fastify, {
    sourceFacilityId: distributionCenter.id,
    destinationFacilityId: parentId,
    laneCode: 'LEG-PAR-MNL',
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

  await createNetworkLeg(fastify, {
    sourceFacilityId: parentId,
    destinationFacilityId: distributionCenter.id,
    laneCode: 'LEG-MNL-PAR',
    distanceMtr: 10000,
    vehicleProfile: VehicleType.Truck,
    baseTransitDuration: 3600,
    mode: TransitMode.LandShuttle,
    route: {
      type: 'LineString',
      coordinates: [
        [120, 14],
        [121, 15]
      ]
    }
  })

  const megaGatewayProfile = await fastify.prisma.vehicleProfile.create({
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

  await fastify.prisma.physicalVehicle.create({
    data: {
      vehicleProfileId: megaGatewayProfile.id,
      assignedFacilityId: distributionCenter.id,
      status: PhysicalVehicleStatus.Available,
      plateNumber: 'PAR-001'
    }
  })

  await createCourier(fastify, { currentFacilityId: distributionCenter.id })

  await fastify.prisma.connectedFacility.create({
    data: {
      facilityId: distributionCenter.id,
      connectedToFacilityId: parentId
    }
  })
  // reverse
  await fastify.prisma.connectedFacility.create({
    data: {
      facilityId: parentId,
      connectedToFacilityId: distributionCenter.id
    }
  })

  return {
    token,
    distributionCenter,
    distributionCenterSector
  }
}
