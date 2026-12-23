import { describe, test, expect } from 'vitest'
import {
  calculateTransitMetrics,
  generateTransitMatrix
} from '#modules/transit/service.js'
import { FacilityType, TransitMode, VehicleType } from '@prisma/client'
import { createFacility } from '#factory/facility.factory.js'
import { createNetworkLeg } from '#factory/network-leg.factory.js'

describe('Transit Service Unit Tests', () => {
  test('successfully calculates total transit duration and distance across a multi-hop pipeline', async () => {
    const app = globalThis.app

    // Create 3 Facilities (Root A -> Root B -> Root C)
    const rootA = await createFacility(app, {
      name: 'Root A',
      code: 'GW-ROOT-A',
      type: FacilityType.MegaGateway,
      parentId: null
    })

    const rootB = await createFacility(app, {
      name: 'Root B',
      code: 'GW-ROOT-B',
      type: FacilityType.MegaGateway,
      parentId: null
    })

    const rootC = await createFacility(app, {
      name: 'Root C',
      code: 'GW-ROOT-C',
      type: FacilityType.MegaGateway,
      parentId: null
    })

    // Create Directed Network Legs with explicit distances and durations
    // Leg 1: Root A -> Root B (Distance: 10,000m, Duration: 3600s = 1 hour)
    await createNetworkLeg(app, {
      sourceFacilityId: rootA.id,
      destinationFacilityId: rootB.id,
      laneCode: 'LEG-A-B',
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

    // Leg 2: Root B -> Root C (Distance: 15,000m, Duration: 5400s = 1.5 hours)
    await createNetworkLeg(app, {
      sourceFacilityId: rootB.id,
      destinationFacilityId: rootC.id,
      laneCode: 'LEG-B-C',
      distanceMtr: 15000,
      vehicleProfile: VehicleType.Truck,
      baseTransitDuration: 5400,
      mode: TransitMode.HighwayLinehaul,
      route: {
        type: 'LineString',
        coordinates: [
          [121, 15],
          [122, 16]
        ]
      }
    })

    const routingPipeline = 'GW-ROOT-A > GW-ROOT-B > GW-ROOT-C'

    const metrics = await calculateTransitMetrics(app, routingPipeline)
    console.log({ metrics })

    // Assertions
    expect(metrics).toMatchObject({
      totalDistanceMtr: 25000, // 10,000 + 15,000
      totalTransitSeconds: 9000, // 3,600 + 5,400 (2.5 hours)
      totalTransitHours: 2.5
    })
  })

  test.only('successfully generates and stores transit matrix for facility pairs', async () => {
    const app = globalThis.app

    const dcLpa = await createFacility(app, {
      name: 'Lipa DC',
      code: 'DC-LPA-01',
      type: FacilityType.DistributionCenter,
      parentId: null
    })

    const gwMnl = await createFacility(app, {
      name: 'Manila Sorting Gateway',
      code: 'GW-MNL-02',
      type: FacilityType.MegaGateway,
      parentId: null
    })

    const gwSfd = await createFacility(app, {
      name: 'San Fernando Sorting Gateway',
      code: 'GW-SFD-01',
      type: FacilityType.MegaGateway,
      parentId: null
    })

    const brPga = await createFacility(app, {
      name: 'Padre Garcia Hub',
      code: 'BR-PGA-01',
      type: FacilityType.LocalBranch,
      parentId: dcLpa.id
    })

    const brPrc = await createFacility(app, {
      name: 'Porac Hub',
      code: 'BR-PRC-01',
      type: FacilityType.LocalBranch,
      parentId: gwSfd.id
    })

    // Create Network Legs for ALL hops in the pipeline:
    // Hops: BR-PGA-01 -> DC-LPA-01 -> GW-MNL-02 -> GW-SFD-01 -> BR-PRC-01

    // Vertical Up: BR-PGA-01 -> DC-LPA-01
    await createNetworkLeg(app, {
      sourceFacilityId: brPga.id,
      destinationFacilityId: dcLpa.id,
      laneCode: 'LEG-PGA-LPA',
      distanceMtr: 5000,
      vehicleProfile: VehicleType.Truck,
      baseTransitDuration: 1800,
      mode: TransitMode.LandShuttle,
      route: {
        type: 'LineString',
        coordinates: [
          [120, 14],
          [120.5, 14.5]
        ]
      }
    })

    // Horizontal: DC-LPA-01 -> GW-MNL-02
    await createNetworkLeg(app, {
      sourceFacilityId: dcLpa.id,
      destinationFacilityId: gwMnl.id,
      laneCode: 'LEG-LPA-MNL',
      distanceMtr: 10000,
      vehicleProfile: VehicleType.Truck,
      baseTransitDuration: 3600,
      mode: TransitMode.HighwayLinehaul,
      route: {
        type: 'LineString',
        coordinates: [
          [120.5, 14.5],
          [121, 15]
        ]
      }
    })

    // Horizontal: GW-MNL-02 -> GW-SFD-01
    await createNetworkLeg(app, {
      sourceFacilityId: gwMnl.id,
      destinationFacilityId: gwSfd.id,
      laneCode: 'LEG-MNL-SFD',
      distanceMtr: 12000,
      vehicleProfile: VehicleType.Truck,
      baseTransitDuration: 4000,
      mode: TransitMode.HighwayLinehaul,
      route: {
        type: 'LineString',
        coordinates: [
          [121, 15],
          [122, 16]
        ]
      }
    })

    // Vertical Down: GW-SFD-01 -> BR-PRC-01
    await createNetworkLeg(app, {
      sourceFacilityId: gwSfd.id,
      destinationFacilityId: brPrc.id,
      laneCode: 'LEG-SFD-PRC',
      distanceMtr: 6000,
      vehicleProfile: VehicleType.Truck,
      baseTransitDuration: 2000,
      mode: TransitMode.LandShuttle,
      route: {
        type: 'LineString',
        coordinates: [
          [122, 16],
          [122.5, 16.5]
        ]
      }
    })

    await generateTransitMatrix(app)

    const matrixRecord = await app.prisma.transitMatrix.findUnique({
      where: {
        originFacilityId_destinationFacilityId: {
          originFacilityId: brPga.id,
          destinationFacilityId: brPrc.id
        }
      }
    })

    expect(matrixRecord).not.toBeNull()
    expect(matrixRecord).toMatchObject({
      originFacilityId: brPga.id,
      destinationFacilityId: brPrc.id,
      routingPipeline:
        'BR-PGA-01 > DC-LPA-01 > GW-MNL-02 > GW-SFD-01 > BR-PRC-01',
      totalDistanceMtr: 33000, // 5000 + 10000 + 12000 + 6000
      totalTransitSeconds: 11400 // 1800 + 3600 + 4000 + 2000
    })
  })
})
