import { FastifyInstance } from 'fastify'
import { beforeEach, describe, expect, test } from 'vitest'
import { FacilityType, TransitMode, UserRole } from '@prisma/client'
import { createFacility } from '#factory'
import { networkLegs } from '#modules/network-legs/paths.js'
import {
  CreateNetworkLegBody,
  UpdateNetworkLegBody
} from '#modules/network-legs/schema.js'
import { transitModeMap } from '#modules/network-legs/transit-mode-map.js'
import { createNetworkLeg } from '#factory/network-leg.factory.js'
import { createUser } from '#factory/user.factory.js'
import { createSector } from '#factory/sector.factory.js'
import { calculateRoutingPipeline } from '#modules/routing/service.js'

describe('Network Leg Domain', () => {
  let app: FastifyInstance
  let headers: Record<string, string> = {}

  beforeEach(async () => {
    app = globalThis.app
    const admin = await createUser(app, UserRole.Admin)
    headers = { authorization: `Bearer ${admin.token}` }
  })

  describe('Network Leg Domain - Module Management', () => {
    test('GET /network-legs (Index): successfully retrieves all network legs with facility relations', async () => {
      await createNetworkLeg(app)
      await createNetworkLeg(app)

      const response = await app.inject({
        method: 'GET',
        url: networkLegs.index,
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Network Legs retrieved successfully.')
      expect(Array.isArray(body.data)).toBe(true)
      expect(body.data.length).toBeGreaterThanOrEqual(2)
      expect(body.data[0]).toMatchObject({
        id: expect.any(Number),
        sourceFacilityId: expect.any(Number),
        destinationFacilityId: expect.any(Number),
        laneCode: expect.any(String),
        distanceMtr: expect.any(Number),
        vehicleProfile: expect.any(String),
        baseTransitDuration: expect.any(Number),
        mode: expect.any(String),
        cutOffTime: expect.any(String),
        sourceFacility: expect.any(Object),
        destinationFacility: expect.any(Object),
        createdAt: expect.any(String),
        updatedAt: expect.any(String)
      })
    })

    test('POST /network-legs (Store): successfully creates a new network leg with route geometry', async () => {
      const sourceFacility = await createFacility(app, { name: 'Origin Hub' })
      const destinationFacility = await createFacility(app, {
        name: 'Destination Hub'
      })

      const payload: CreateNetworkLegBody = {
        sourceFacilityId: sourceFacility.id,
        destinationFacilityId: destinationFacility.id,
        laneCode: 'ORG-DST-HL',
        route: {
          type: 'LineString',
          coordinates: [
            [120.98, 14.75],
            [121.05, 14.8],
            [121.1, 14.85]
          ]
        },
        distanceMtr: 45,
        vehicleProfile: 'Aluminum Van',
        baseTransitDuration: 7200,
        mode: TransitMode.HighwayLinehaul,
        cutOffTime: '18:00:00'
      }

      const response = await app.inject({
        method: 'POST',
        url: networkLegs.store,
        headers,
        body: payload
      })

      const body = response.json()

      expect(response.statusCode).toBe(201)
      expect(body.message).toBe('Network Leg created successfully.')
      expect(body.data).toMatchObject({
        id: expect.any(Number),
        laneCode: payload.laneCode,
        distanceMtr: payload.distanceMtr,
        mode: transitModeMap[payload.mode]
      })
    })

    test('GET /network-legs/:id (Show): successfully retrieves a single network leg by id', async () => {
      const createdLeg = await createNetworkLeg(app)

      const response = await app.inject({
        method: 'GET',
        url: networkLegs.show(createdLeg.id),
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Network Leg retrieved successfully.')
      expect(body.data).toMatchObject({
        id: createdLeg.id,
        laneCode: createdLeg.laneCode
      })
    })

    test('PUT /network-legs/:id (Update): successfully updates network leg details and route geometry', async () => {
      const createdLeg = await createNetworkLeg(app)

      const payload: UpdateNetworkLegBody = {
        laneCode: 'UPDATED-LANE',
        distanceMtr: 50,
        mode: TransitMode.HighwayLinehaul
      }

      const response = await app.inject({
        method: 'PUT',
        url: networkLegs.update(createdLeg.id),
        headers,
        body: payload
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Network Leg updated successfully.')
      expect(body.data).toMatchObject({
        id: createdLeg.id,
        laneCode: payload.laneCode,
        distanceMtr: payload.distanceMtr,
        mode: payload.mode
      })
    })

    test('DELETE /network-legs/:id (Delete): successfully deletes a network leg', async () => {
      const createdLeg = await createNetworkLeg(app)

      const response = await app.inject({
        method: 'DELETE',
        url: networkLegs.delete(createdLeg.id),
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Network Leg deleted successfully.')

      const deletedRecord = await app.prisma.networkLeg.findUnique({
        where: { id: createdLeg.id }
      })
      expect(deletedRecord).toBeNull()
    })
  })

  describe('Network Leg Domain - Connecting Two Facilities', () => {
    describe('2 Steps to get the Route Pipeline for Two Coordinates', () => {
      describe('Step 1: Find the Branch', () => {
        /**
         * Two ways to do this
         * 1. By Coordinates
         * 2. By Barangay Id
         */
        test('by Barangay ID', async () => {
          const senderDetails = {
            barangayId: '1731500056',
            coordinates: [118.5516837, 9.80815]
          }

          const mnl = await createFacility(app, {
            name: 'Manila Sorting Gateway',
            code: 'GW-MNL-01',
            address:
              '659 A. Antonio Villegas St, Ermita, Manila, 1000 Metro Manila, Philippines',
            type: FacilityType.MegaGateway,
            longitude: 120.981105,
            latitude: 14.590152,
            parentId: null
          })

          const smp = await createFacility(app, {
            name: 'FSTFY Simpocan Hub',
            code: 'BR-SMP-01',
            type: FacilityType.LocalBranch,
            longitude: 118.5916957,
            latitude: 9.7997543,
            parentId: mnl.id
          })

          // Hierarchical PH Address (Origin)
          // Region
          const mim = await app.prisma.region.create({
            data: {
              id: '1700000000',
              name: 'Mimaropa Region',
              code: 'MIM'
            }
          })

          // Province
          const plw = await app.prisma.province.create({
            data: {
              id: '1705300000',
              name: 'Palawan',
              code: 'PLW',
              regionId: mim.id
            }
          })

          // City
          const prp = await app.prisma.city.create({
            data: {
              id: '1731500000',
              name: 'Puerto Princesa City',
              code: 'PRP',
              provinceId: plw.id
            }
          })

          // Barangay
          await app.prisma.barangay.create({
            data: {
              id: '1731500056',
              name: 'Simpocan',
              code: 'SMP',
              cityId: prp.id
            }
          })

          await createSector(app, {
            code: `${mim.code}-${plw.code}-${prp.code}-S01`,
            zone: {
              type: 'Polygon',
              coordinates: [
                [
                  [118.56850932800012, 9.845669529000077],
                  [118.54172786783134, 9.807673881326789],
                  [118.52827311085319, 9.783339008556151],
                  [118.5976021, 9.6664947],
                  [118.684728, 9.8214131],
                  [118.56850932800012, 9.845669529000077]
                ]
              ]
            },
            barangayIds: [
              '1731500056' // Selected Barangay Simpocan
            ],
            facilityId: smp.id
          })

          const { sector: senderSector } =
            await app.prisma.barangay.findUniqueOrThrow({
              where: { id: senderDetails.barangayId },
              include: { sector: true }
            })
          expect(senderSector).toBeDefined()

          const recipientDetails = {
            barangayId: '0305404016',
            coordinates: [120.6348674, 15.0326448]
          }

          /**
           * San Fernando Root Node
           */
          const sfd = await createFacility(app, {
            name: 'San Fernando Sorting Gateway',
            code: 'GW-SFD-01',
            type: FacilityType.MegaGateway,
            longitude: 120.6876035,
            latitude: 15.0314592
          })

          const sna = await createFacility(app, {
            name: 'FSTFY San Antonio Hub',
            code: 'BR-SNA-01',
            type: FacilityType.LocalBranch,
            longitude: 120.6368367,
            latitude: 15.0254596,
            parentId: sfd.id
          })

          // Hierarchical PH Address (Origin)
          // Region
          const r03 = await app.prisma.region.create({
            data: {
              id: '0300000000',
              name: 'Region III (Central Luzon)',
              code: 'R03'
            }
          })

          // Province
          const pmp = await app.prisma.province.create({
            data: {
              id: '0305400000',
              name: 'Pampanga',
              code: 'PMP',
              regionId: r03.id
            }
          })

          // City
          const blr = await app.prisma.city.create({
            data: {
              id: '0305404000',
              name: 'Bacolor',
              code: 'BLR',
              provinceId: pmp.id
            }
          })

          // Barangay
          await app.prisma.barangay.create({
            data: {
              id: '0305404016',
              name: 'San Antonio',
              code: 'SMP',
              cityId: blr.id
            }
          })

          await createSector(app, {
            code: `${r03.code}-${pmp.code}-${blr.code}-S01`,
            zone: {
              type: 'Polygon',
              coordinates: [
                [
                  [118.56850932800012, 9.845669529000077],
                  [118.54172786783134, 9.807673881326789],
                  [118.52827311085319, 9.783339008556151],
                  [118.5976021, 9.6664947],
                  [118.684728, 9.8214131],
                  [118.56850932800012, 9.845669529000077]
                ]
              ]
            },
            barangayIds: [
              '0305404016' // Selected Barangay San Antonio
            ],
            facilityId: sna.id
          })

          const { sector: recipientSector } =
            await app.prisma.barangay.findUniqueOrThrow({
              where: { id: recipientDetails.barangayId },
              include: { sector: true }
            })

          expect(recipientSector).toBeDefined()
        })
      })

      describe('Step 2: Find the Route', () => {
        describe('2 Ways of Searching Route Pipeline for Two Coordinates', () => {
          describe('Under the Same Root Node (Vertical Search)', async () => {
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

              const pipeline = await calculateRoutingPipeline(
                app,
                smp.id,
                marHub.id
              )

              expect(pipeline).toBe('BR-SMP-01 > GW-MNL-01 > BR-MAR-01')
            })
          })
          describe('Interconnected Root Nodes (Horizontal Search)', () => {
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

              const pipeline = await calculateRoutingPipeline(
                app,
                pga.id,
                prc.id
              )

              expect(pipeline).toBe(
                'DC-PGA-01 > DC-LPA-01 > GW-MNL-02 > GW-SFD-01 > BR-PRC-01'
              )
            })
          })
        })
      })
    })

    test.skip('fetches route between two facilities and identifies ferry segments', async () => {
      // Facility A: Cebu City Pier area [lon, lat]
      const origin = [123.9054, 10.2926]
      // Facility B: Tubigon Port area, Bohol [lon, lat]
      const destination = [123.9619, 9.9522]

      const baseUrl = 'https://router.project-osrm.org'
      const url = `${baseUrl}/route/v1/driving/${origin.join(',')};${destination.join(',')}?steps=true&geometries=geojson&overview=full`

      const response = await fetch(url)
      console.log(response)
      expect(response.ok).toBe(true)

      const data = await response.json()

      // 1. Inspect the full OSRM response in your terminal
      // console.log('Full OSRM Response:', JSON.stringify(data, null, 2))

      expect(data.code).toBe('Ok')
      expect(data.routes.length).toBeGreaterThan(0)

      // 2. Extract steps and inspect modes (driving vs. ferry)
      const steps = data.routes[0].legs[0].steps
      console.log({ steps })
      const ferrySteps = steps.filter((step: any) => step.mode === 'ferry')

      console.log(
        'Detected Ferry Steps:',
        ferrySteps.map((s: any) => ({
          name: s.name,
          mode: s.mode,
          distance: s.distance,
          duration: s.duration,
          geometry: s.geometry
        }))
      )

      expect(ferrySteps.length).toBeGreaterThan(0)
    })
  })
})
