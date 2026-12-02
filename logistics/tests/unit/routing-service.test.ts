import { describe, test, expect } from 'vitest'
import {
  calculateRoutingPipeline,
  getFacilityAscendants,
  getFacilityRootNode,
  getInterRootNetworkPath
} from '#modules/routing/service.js'
import { FacilityType } from '@prisma/client'
import { createFacility } from '#factory/facility.factory.js'
import { createNetworkLeg } from '#factory/network-leg.factory.js'

describe('Routing Service Unit Tests', () => {
  describe('getFacilityAscendants', () => {
    test('successfully retrieves all ascendants from leaf up to root', async () => {
      const app = globalThis.app

      const parentFacility = await createFacility(app, {
        name: 'Test Mega Gateway',
        code: 'GW-TST-01',
        type: FacilityType.MegaGateway,
        parentId: null
      })

      const childFacility = await createFacility(app, {
        name: 'Test Local Branch',
        code: 'BR-TST-01',
        type: FacilityType.LocalBranch,
        parentId: parentFacility.id
      })

      const ascendants = await getFacilityAscendants(app, childFacility.id)

      expect(Array.isArray(ascendants)).toBe(true)
      expect(ascendants.length).toBe(2)

      expect(ascendants[0]).toMatchObject({
        id: childFacility.id,
        code: 'BR-TST-01',
        depth: 1
      })

      expect(ascendants[1]).toMatchObject({
        id: parentFacility.id,
        code: 'GW-TST-01',
        depth: 2
      })
    })

    test('returns only the facility itself when it has no parent (root node)', async () => {
      const app = globalThis.app

      const rootFacility = await createFacility(app, {
        name: 'Standalone Root Facility',
        code: 'GW-ROOT-01',
        type: FacilityType.MegaGateway,
        parentId: null
      })

      const ascendants = await getFacilityAscendants(app, rootFacility.id)

      expect(Array.isArray(ascendants)).toBe(true)
      expect(ascendants.length).toBe(1)
      expect(ascendants[0]).toMatchObject({
        id: rootFacility.id,
        code: 'GW-ROOT-01',
        depth: 1
      })
    })

    test('returns empty array when querying a non-existent facility', async () => {
      const app = globalThis.app

      const ascendants = await getFacilityAscendants(app, 999999)

      expect(Array.isArray(ascendants)).toBe(true)
      expect(ascendants.length).toBe(0)
    })
  })

  describe('getFacilityRootNode', () => {
    test('successfully retrieves the root node from a nested child facility', async () => {
      const app = globalThis.app

      const rootFacility = await createFacility(app, {
        name: 'Root Gateway',
        code: 'GW-ROOT-02',
        type: FacilityType.MegaGateway,
        parentId: null
      })

      const childFacility = await createFacility(app, {
        name: 'Child Branch',
        code: 'BR-CHILD-01',
        type: FacilityType.LocalBranch,
        parentId: rootFacility.id
      })

      const rootNode = await getFacilityRootNode(app, childFacility.id)

      expect(rootNode).not.toBeNull()
      expect(rootNode).toMatchObject({
        id: rootFacility.id,
        code: 'GW-ROOT-02',
        parent_id: null
      })
    })

    test('returns the facility itself if it is already a root node', async () => {
      const app = globalThis.app

      const rootFacility = await createFacility(app, {
        name: 'Standalone Facility',
        code: 'GW-STANDALONE',
        type: FacilityType.MegaGateway,
        parentId: null
      })

      const rootNode = await getFacilityRootNode(app, rootFacility.id)

      expect(rootNode).not.toBeNull()
      expect(rootNode).toMatchObject({
        id: rootFacility.id,
        code: 'GW-STANDALONE',
        parent_id: null
      })
    })

    test('returns null when querying a non-existent facility', async () => {
      const app = globalThis.app

      const rootNode = await getFacilityRootNode(app, 999999)

      expect(rootNode).toBeNull()
    })
  })

  describe('getInterRootNetworkPath', () => {
    test('successfully finds network path across multiple root nodes (Root A -> Root B)', async () => {
      const app = globalThis.app

      const rootA = await createFacility(app, {
        name: 'Root Gateway A',
        code: 'GW-ROOT-A',
        type: FacilityType.MegaGateway,
        parentId: null
      })

      const rootB = await createFacility(app, {
        name: 'Root Gateway B',
        code: 'GW-ROOT-B',
        type: FacilityType.MegaGateway,
        parentId: null
      })

      const senderLeaf = await createFacility(app, {
        name: 'Sender Leaf Branch',
        code: 'BR-SENDER',
        type: FacilityType.LocalBranch,
        parentId: rootA.id
      })

      const recipientLeaf = await createFacility(app, {
        name: 'Recipient Leaf Branch',
        code: 'BR-RECIPIENT',
        type: FacilityType.LocalBranch,
        parentId: rootB.id
      })

      await createNetworkLeg(app, {
        sourceFacilityId: rootA.id,
        destinationFacilityId: rootB.id,
        laneCode: 'LEG-A-B',
        distanceMtr: 10000,
        vehicleProfile: 'Aluminum Van',
        baseTransitDuration: 3600,
        mode: 'HighwayLinehaul',
        route: {
          type: 'LineString',
          coordinates: [
            [120.0, 14.0],
            [121.0, 15.0]
          ]
        }
      })

      const path = await getInterRootNetworkPath(
        app,
        senderLeaf.id,
        recipientLeaf.id
      )

      expect(Array.isArray(path)).toBe(true)
      expect(path.length).toBe(1)
      expect(path[0]).toMatchObject({
        current_facility_id: rootA.id,
        next_facility_id: rootB.id,
        lane_code: 'LEG-A-B',
        hop_count: 1
      })
    })

    test('ignores network legs that connect non-root (child) facilities', async () => {
      const app = globalThis.app

      const rootA = await createFacility(app, {
        name: 'Root A',
        code: 'GW-ROOT-A2',
        type: FacilityType.MegaGateway,
        parentId: null
      })

      const rootB = await createFacility(app, {
        name: 'Root B',
        code: 'GW-ROOT-B2',
        type: FacilityType.MegaGateway,
        parentId: null
      })

      // Create a child branch under Root A
      const childBranch = await createFacility(app, {
        name: 'Child Branch A',
        code: 'BR-CHILD-A',
        type: FacilityType.LocalBranch,
        parentId: rootA.id
      })

      await createNetworkLeg(app, {
        sourceFacilityId: childBranch.id, // <-- Not a root node
        destinationFacilityId: rootB.id,
        laneCode: 'LEG-INVALID',
        distanceMtr: 5000,
        vehicleProfile: 'Van',
        baseTransitDuration: 1800,
        mode: 'HighwayLinehaul',
        route: {
          type: 'LineString',
          coordinates: [
            [120, 14],
            [121, 15]
          ]
        }
      })

      const senderLeaf = await createFacility(app, {
        name: 'Sender Leaf',
        code: 'BR-SND',
        type: FacilityType.LocalBranch,
        parentId: rootA.id
      })

      const recipientLeaf = await createFacility(app, {
        name: 'Recipient Leaf',
        code: 'BR-REC',
        type: FacilityType.LocalBranch,
        parentId: rootB.id
      })

      // Since the network leg starts at a child branch, the inter-root query should ignore it
      const path = await getInterRootNetworkPath(
        app,
        senderLeaf.id,
        recipientLeaf.id
      )

      expect(Array.isArray(path)).toBe(true)
      expect(path.length).toBe(0) // rejects the non-root leg
    })

    test('returns empty array when sender and recipient are under the same root node (no inter-root legs needed)', async () => {
      const app = globalThis.app

      const rootA = await createFacility(app, {
        name: 'Standalone Root A',
        code: 'GW-SOLO-A',
        type: FacilityType.MegaGateway,
        parentId: null
      })

      const senderLeaf = await createFacility(app, {
        name: 'Local Sender',
        code: 'BR-LOCAL-1',
        type: FacilityType.LocalBranch,
        parentId: rootA.id
      })

      const recipientLeaf = await createFacility(app, {
        name: 'Local Recipient',
        code: 'BR-LOCAL-2',
        type: FacilityType.LocalBranch,
        parentId: rootA.id
      })

      // Since they share the same root, inter-root network path should find 0 network hops
      const path = await getInterRootNetworkPath(
        app,
        senderLeaf.id,
        recipientLeaf.id
      )

      expect(Array.isArray(path)).toBe(true)
      expect(path.length).toBe(0)
    })

    test('returns empty array when no network legs exist between different roots', async () => {
      const app = globalThis.app

      const rootA = await createFacility(app, {
        name: 'Isolated Root A',
        code: 'GW-ISO-A',
        type: FacilityType.MegaGateway,
        parentId: null
      })

      const rootB = await createFacility(app, {
        name: 'Isolated Root B',
        code: 'GW-ISO-B',
        type: FacilityType.MegaGateway,
        parentId: null
      })

      const path = await getInterRootNetworkPath(app, rootA.id, rootB.id)

      expect(Array.isArray(path)).toBe(true)
      expect(path.length).toBe(0)
    })

    test('respects directed edges (A -> B exists, but B -> A returns no path)', async () => {
      const app = globalThis.app

      const rootA = await createFacility(app, {
        name: 'Gateway A',
        code: 'GW-DIR-A',
        type: FacilityType.MegaGateway,
        parentId: null
      })

      const rootB = await createFacility(app, {
        name: 'Gateway B',
        code: 'GW-DIR-B',
        type: FacilityType.MegaGateway,
        parentId: null
      })

      const leafA = await createFacility(app, {
        name: 'Leaf A',
        code: 'BR-DIR-A',
        type: FacilityType.LocalBranch,
        parentId: rootA.id
      })

      const leafB = await createFacility(app, {
        name: 'Leaf B',
        code: 'BR-DIR-B',
        type: FacilityType.LocalBranch,
        parentId: rootB.id
      })

      // Create a DIRECTED network leg from Root A -> Root B ONLY
      await createNetworkLeg(app, {
        sourceFacilityId: rootA.id,
        destinationFacilityId: rootB.id,
        laneCode: 'LEG-A-TO-B',
        distanceMtr: 10000,
        vehicleProfile: 'Truck',
        baseTransitDuration: 3600,
        mode: 'HighwayLinehaul',
        route: {
          type: 'LineString',
          coordinates: [
            [120, 14],
            [121, 15]
          ]
        }
      })

      // Forward direction (Root A -> Root B) should successfully find a path
      const forwardPath = await getInterRootNetworkPath(app, leafA.id, leafB.id)
      expect(forwardPath.length).toBe(1)
      expect(forwardPath[0]).toMatchObject({
        current_facility_id: rootA.id,
        next_facility_id: rootB.id,
        lane_code: 'LEG-A-TO-B'
      })

      // Backward direction (Root B -> Root A) should return 0 hops because no return leg exists!
      const backwardPath = await getInterRootNetworkPath(
        app,
        leafB.id,
        leafA.id
      )
      expect(Array.isArray(backwardPath)).toBe(true)
      expect(backwardPath.length).toBe(0)
    })

    test('successfully finds multi-hop network path across 4 roots (Root A -> B -> C -> D)', async () => {
      const app = globalThis.app

      // Create 4 Root Nodes (A, B, C, D)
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

      const rootD = await createFacility(app, {
        name: 'Root D',
        code: 'GW-ROOT-D',
        type: FacilityType.MegaGateway,
        parentId: null
      })

      // Create Sender & Recipient leaves
      const senderLeaf = await createFacility(app, {
        name: 'Sender Leaf',
        code: 'BR-SENDER',
        type: FacilityType.LocalBranch,
        parentId: rootA.id
      })

      const recipientLeaf = await createFacility(app, {
        name: 'Recipient Leaf',
        code: 'BR-RECIPIENT',
        type: FacilityType.LocalBranch,
        parentId: rootD.id
      })

      // Create 3 Network Legs forming the chain: A -> B -> C -> D
      await createNetworkLeg(app, {
        sourceFacilityId: rootA.id,
        destinationFacilityId: rootB.id,
        laneCode: 'LEG-A-B',
        distanceMtr: 10000,
        vehicleProfile: 'Truck',
        baseTransitDuration: 3600,
        mode: 'HighwayLinehaul',
        route: {
          type: 'LineString',
          coordinates: [
            [120, 14],
            [121, 15]
          ]
        }
      })

      await createNetworkLeg(app, {
        sourceFacilityId: rootB.id,
        destinationFacilityId: rootC.id,
        laneCode: 'LEG-B-C',
        distanceMtr: 12000,
        vehicleProfile: 'Truck',
        baseTransitDuration: 4000,
        mode: 'HighwayLinehaul',
        route: {
          type: 'LineString',
          coordinates: [
            [121, 15],
            [122, 16]
          ]
        }
      })

      await createNetworkLeg(app, {
        sourceFacilityId: rootC.id,
        destinationFacilityId: rootD.id,
        laneCode: 'LEG-C-D',
        distanceMtr: 15000,
        vehicleProfile: 'Truck',
        baseTransitDuration: 4500,
        mode: 'HighwayLinehaul',
        route: {
          type: 'LineString',
          coordinates: [
            [122, 16],
            [123, 17]
          ]
        }
      })

      // Test pathfinding across the 4-tier chain
      const path = await getInterRootNetworkPath(
        app,
        senderLeaf.id,
        recipientLeaf.id
      )

      expect(Array.isArray(path)).toBe(true)
      expect(path.length).toBe(3) // Exactly 3 network legs (edges) should show up!

      expect(path[0]).toMatchObject({
        current_facility_id: rootA.id,
        next_facility_id: rootB.id,
        lane_code: 'LEG-A-B',
        hop_count: 1
      })

      expect(path[1]).toMatchObject({
        current_facility_id: rootB.id,
        next_facility_id: rootC.id,
        lane_code: 'LEG-B-C',
        hop_count: 2
      })

      expect(path[2]).toMatchObject({
        current_facility_id: rootC.id,
        next_facility_id: rootD.id,
        lane_code: 'LEG-C-D',
        hop_count: 3
      })
    })
  })

  describe('calculateRoutingPipeline', () => {
    test('successfully calculates vertical pipeline when sender and recipient share the same root node', async () => {
      const app = globalThis.app

      const mnl = await createFacility(app, {
        name: 'Manila Sorting Gateway',
        code: 'GW-MNL-01',
        type: FacilityType.MegaGateway,
        parentId: null
      })

      const smp = await createFacility(app, {
        name: 'FSTFY Simpocan Hub',
        code: 'BR-SMP-01',
        type: FacilityType.LocalBranch,
        parentId: mnl.id
      })

      const marHub = await createFacility(app, {
        name: 'FSTFY Marikina Hub',
        code: 'BR-MAR-01',
        type: FacilityType.LocalBranch,
        parentId: mnl.id
      })

      const pipeline = await calculateRoutingPipeline(app, smp.id, marHub.id)

      expect(pipeline).toBe('BR-SMP-01 > GW-MNL-01 > BR-MAR-01')
    })

    test('successfully calculates horizontal/inter-root pipeline when sender and recipient are under different roots', async () => {
      const app = globalThis.app

      const rootA = await createFacility(app, {
        name: 'Lipa DC',
        code: 'DC-LPA-01',
        type: FacilityType.DistributionCenter,
        parentId: null
      })

      const mnl = await createFacility(app, {
        name: 'Manila Sorting Gateway',
        code: 'GW-MNL-02',
        type: FacilityType.MegaGateway,
        parentId: null
      })

      const rootC = await createFacility(app, {
        name: 'San Fernando Sorting Gateway',
        code: 'GW-SFD-01',
        type: FacilityType.MegaGateway,
        parentId: null
      })

      const pga = await createFacility(app, {
        name: 'Padre Garcia Hub',
        code: 'DC-PGA-01',
        type: FacilityType.LocalBranch,
        parentId: rootA.id
      })

      const prc = await createFacility(app, {
        name: 'Porac Hub',
        code: 'BR-PRC-01',
        type: FacilityType.LocalBranch,
        parentId: rootC.id
      })

      await createNetworkLeg(app, {
        sourceFacilityId: rootA.id,
        destinationFacilityId: mnl.id,
        laneCode: 'LEG-LPA-MNL',
        distanceMtr: 10000,
        vehicleProfile: 'Truck',
        baseTransitDuration: 3600,
        mode: 'HighwayLinehaul',
        route: {
          type: 'LineString',
          coordinates: [
            [120, 14],
            [121, 15]
          ]
        }
      })

      await createNetworkLeg(app, {
        sourceFacilityId: mnl.id,
        destinationFacilityId: rootC.id,
        laneCode: 'LEG-MNL-SFD',
        distanceMtr: 12000,
        vehicleProfile: 'Truck',
        baseTransitDuration: 4000,
        mode: 'HighwayLinehaul',
        route: {
          type: 'LineString',
          coordinates: [
            [121, 15],
            [122, 16]
          ]
        }
      })

      const pipeline = await calculateRoutingPipeline(app, pga.id, prc.id)

      expect(pipeline).toBe(
        'DC-PGA-01 > DC-LPA-01 > GW-MNL-02 > GW-SFD-01 > BR-PRC-01'
      )
    })

    test('throws an error when sender facility does not exist', async () => {
      const app = globalThis.app

      const validRoot = await createFacility(app, {
        name: 'Valid Root',
        code: 'GW-VALID-01',
        type: FacilityType.MegaGateway,
        parentId: null
      })
      const validLeaf = await createFacility(app, {
        name: 'Valid Leaf',
        code: 'BR-VALID-01',
        type: FacilityType.LocalBranch,
        parentId: validRoot.id
      })

      // Pass non-existent sender ID (999999)
      await expect(
        calculateRoutingPipeline(app, 999999, validLeaf.id)
      ).rejects.toThrow(
        'Could not resolve root nodes for routing pipeline calculation.'
      )
    })

    test('throws an error when recipient facility does not exist', async () => {
      const app = globalThis.app

      const validRoot = await createFacility(app, {
        name: 'Valid Root',
        code: 'GW-VALID-02',
        type: FacilityType.MegaGateway,
        parentId: null
      })
      const validLeaf = await createFacility(app, {
        name: 'Valid Leaf',
        code: 'BR-VALID-02',
        type: FacilityType.LocalBranch,
        parentId: validRoot.id
      })

      // Pass non-existent recipient ID (999999)
      await expect(
        calculateRoutingPipeline(app, validLeaf.id, 999999)
      ).rejects.toThrow(
        'Could not resolve root nodes for routing pipeline calculation.'
      )
    })

    test('throws an error when different roots have no connecting network legs', async () => {
      const app = globalThis.app

      const rootA = await createFacility(app, {
        name: 'Isolated Root A',
        code: 'GW-ISO-A2',
        type: FacilityType.MegaGateway,
        parentId: null
      })
      const leafA = await createFacility(app, {
        name: 'Leaf A',
        code: 'BR-ISO-A',
        type: FacilityType.LocalBranch,
        parentId: rootA.id
      })

      const rootB = await createFacility(app, {
        name: 'Isolated Root B',
        code: 'GW-ISO-B2',
        type: FacilityType.MegaGateway,
        parentId: null
      })
      const leafB = await createFacility(app, {
        name: 'Leaf B',
        code: 'BR-ISO-B',
        type: FacilityType.LocalBranch,
        parentId: rootB.id
      })

      // No network legs created between rootA and rootB
      await expect(
        calculateRoutingPipeline(app, leafA.id, leafB.id)
      ).rejects.toThrow(
        'No valid network route found between different root nodes.'
      )
    })
  })
})
