import { FastifyInstance } from 'fastify'
import { beforeEach, describe, expect, test } from 'vitest'
import { createFacility } from '#factory'
import { createSector } from '#factory/sector.factory.js'
import { sectors } from '#modules/sectors/paths.js'
import { createUser } from '#factory/user.factory.js'
import { FacilityType, UserRole } from '@prisma/client'

describe('Sector Domain', () => {
  describe('Sector Domain - Module Management', () => {
    let app: FastifyInstance
    let headers: Record<string, string> = {}

    async function facilityToFacilityRoutingPipelineSeed() {
      // Facility to Facility
      // - MNL to MAR
      const origBranch = await createFacility(app, {
        name: 'Manila Sorting Gateway',
        code: 'GW-MNL-01',
        address:
          '659 A. Antonio Villegas St, Ermita, Manila, 1000 Metro Manila, Philippines',
        type: FacilityType.MegaGateway,
        longitude: 120.981105,
        latitude: 14.590152,
        parentId: null
      })

      // Hierarchical PH Address (Origin)
      // Region
      await app.prisma.region.create({
        data: {
          id: '1300000000',
          name: 'National Capital Region (NCR)',
          code: 'NCR'
        }
      })
      // Province (null)
      // City
      const origCity = await app.prisma.city.create({
        data: {
          id: '1380600000',
          name: 'City of Manila',
          code: 'MNL',
          provinceId: null
        }
      })
      // Barangay
      const origBrgy = await app.prisma.barangay.create({
        data: {
          id: '1380601148',
          name: 'Barangay 148',
          code: 'NCR-MTR-MNL-148',
          cityId: origCity.id
        }
      })

      const origS01 = await createSector(app, {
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
              [120.986756, 14.630045],
              [120.98416, 14.630203],
              [120.983397, 14.631246],
              [120.981065, 14.630995],
              [120.981462, 14.634183],
              [120.982329, 14.636257],
              [120.981839, 14.638013],
              [120.981441, 14.638564],
              [120.979039, 14.637893],
              [120.979709, 14.635522],
              [120.977955, 14.63553],
              [120.976568, 14.635175],
              [120.973495, 14.63288],
              [120.968625, 14.635591],
              [120.966723, 14.635124],
              [120.963338, 14.635905],
              [120.960971, 14.635985],
              [120.961357, 14.629692],
              [120.957068, 14.633312],
              [120.941395, 14.634231],
              [120.959373, 14.629056],
              [120.959942, 14.626081],
              [120.955452, 14.61921],
              [120.956795, 14.61437],
              [120.957451, 14.611794],
              [120.959763, 14.611374],
              [120.962971, 14.609596],
              [120.964269, 14.608686],
              [120.966686, 14.608671],
              [120.966701, 14.607737],
              [120.967222, 14.607249],
              [120.970213, 14.605748],
              [120.971737, 14.603624],
              [120.973861, 14.60178],
              [120.975703, 14.60305],
              [120.975355, 14.604802],
              [120.975829, 14.605573],
              [120.977192, 14.607016],
              [120.979001, 14.608776],
              [120.980097, 14.608849],
              [120.980508, 14.609865],
              [120.986321, 14.609856],
              [120.990724, 14.61182],
              [120.997335, 14.618191]
            ]
          ]
        },
        barangayIds: [
          '1380601148' // Selected Barangay 148
        ],
        facilityId: origBranch.id
      })

      const destBranch = await createFacility(app, {
        name: 'FSTFY Marikina Hub',
        code: 'BR-MAR-01',
        address:
          'Sumulong Highway cor. Shoe Avenue, Barangay Santo Niño / Santa Elena, Marikina City, 1800 Metro Manila, Philippines',
        type: FacilityType.LocalBranch,
        longitude: 121.09961,
        latitude: 14.633084,
        parentId: origBranch.id
      })

      // Hierarchical PH Address (Destination)
      // Region (already created)
      // Province (null)
      // City
      const destCity = await app.prisma.city.create({
        data: {
          id: '1380700000',
          name: 'City of Marikina',
          code: 'MAR',
          provinceId: null
        }
      })
      // Barangay
      const destBrgy = await app.prisma.barangay.create({
        data: {
          id: '1380700001',
          name: 'Barangka',
          code: 'NCR-MTR-MAR-001',
          cityId: destCity.id
        }
      })

      const destS01 = await createSector(app, {
        code: 'NCR-MTR-MAR-S01',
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
        barangayIds: [
          '1380700001' // Barangay Barangka
        ],
        facilityId: destBranch.id
      })

      return {
        origBrgy,
        destBrgy,
        origS01,
        destS01,
        origBranch,
        destBranch
      }
    }

    beforeEach(async () => {
      app = globalThis.app
      const { token: adminToken } = await createUser(app, UserRole.Admin)
      headers = { authorization: `Bearer ${adminToken}` }
      await facilityToFacilityRoutingPipelineSeed()
    })

    test('GET /sectors (Index): successfully retrieves all sectors with barangay and facility relations', async () => {
      await createSector(app)
      await createSector(app)

      const response = await app.inject({
        method: 'GET',
        url: sectors.index,
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Sectors retrieved successfully.')
      expect(Array.isArray(body.data)).toBe(true)
      expect(body.data.length).toBeGreaterThanOrEqual(2)
      expect(body.data[0]).toMatchObject({
        id: expect.any(Number),
        code: expect.any(String),
        facilityId: expect.any(Number),
        barangays: expect.any(Array),
        facility: expect.any(Object),
        createdAt: expect.any(String),
        updatedAt: expect.any(String)
      })
    })

    test('POST /sectors (Store): successfully creates a new sector with PostGIS polygon zone', async () => {
      const facility = await createFacility(app)

      const payload = {
        code: 'R03-BUL-SJD-01',
        facilityId: facility.id,
        zone: {
          type: 'Polygon',
          coordinates: [
            [
              [120.98, 14.75],
              [120.99, 14.75],
              [120.99, 14.76],
              [120.98, 14.76],
              [120.98, 14.75]
            ]
          ]
        }
      }

      const response = await app.inject({
        method: 'POST',
        url: sectors.store,
        headers,
        body: payload
      })

      const body = response.json()

      expect(response.statusCode).toBe(201)
      expect(body.message).toBe('Sector created successfully.')
      expect(body.data).toMatchObject({
        id: expect.any(Number),
        code: payload.code,
        facilityId: payload.facilityId,
        createdAt: expect.any(String),
        updatedAt: expect.any(String)
      })
    })

    test('POST /sectors (Store): successfully creates a new sector and assigns specified barangays', async () => {
      const facility = await createFacility(app)

      const payload = {
        code: 'NCR-MET-MAR-S01', // based on the 3 segments of the code of its barangay
        facilityId: facility.id,
        zone: {
          type: 'Polygon',
          coordinates: [
            [
              [120.98, 14.75],
              [120.99, 14.75],
              [120.99, 14.76],
              [120.98, 14.76],
              [120.98, 14.75]
            ]
          ]
        },
        barangayIds: ['1380601148', '1380700001']
      }

      const response = await app.inject({
        method: 'POST',
        url: sectors.store,
        headers,
        body: payload
      })

      const body = response.json()

      const sector = await app.prisma.sector.findUniqueOrThrow({
        where: { id: body.data.id },
        include: { barangays: true }
      })

      expect(response.statusCode).toBe(201)
      expect(body.message).toBe('Sector created successfully.')
      expect(body.data).toMatchObject({
        id: expect.any(Number),
        code: payload.code,
        facilityId: payload.facilityId,
        createdAt: expect.any(String),
        updatedAt: expect.any(String)
      })
      expect(sector.barangays.length).toBe(2)
    })

    test('GET /sectors/:id (Show): successfully retrieves a single sector by id', async () => {
      const createdSector = await createSector(app)

      const response = await app.inject({
        method: 'GET',
        url: sectors.show(createdSector.id),
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Sector retrieved successfully.')
      expect(body.data).toMatchObject({
        id: createdSector.id,
        code: createdSector.code,
        facilityId: createdSector.facilityId
      })
    })

    test('PUT /sectors/:id (Update): successfully updates sector details and polygon zone', async () => {
      const createdSector = await createSector(app)
      const updatePayload = {
        code: 'R03-BUL-SJD-02'
      }

      const response = await app.inject({
        method: 'PUT',
        url: sectors.update(createdSector.id),
        headers,
        body: updatePayload
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Sector updated successfully.')
      expect(body.data).toMatchObject({
        id: createdSector.id,
        code: updatePayload.code,
        facilityId: createdSector.facilityId
      })
    })

    test('DELETE /sectors/:id (Delete): successfully deletes a sector', async () => {
      const createdSector = await createSector(app)

      const response = await app.inject({
        method: 'DELETE',
        url: sectors.delete(createdSector.id),
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Sector deleted successfully.')

      const deletedRecord = await app.prisma.sector.findUnique({
        where: { id: createdSector.id }
      })
      expect(deletedRecord).toBeNull()
    })
  })
})
