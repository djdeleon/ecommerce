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
import {
  getFacilityAscendants,
  getFacilityRootNode,
  getInterRootNetworkPath
} from '#modules/routing/service.js'
import { generateSortingCode } from '#commons/utils/sorting-code.js'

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
         * - Prioritize the #2 Barangay ID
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
          test.skip('Under the Same Root Node (Vertical Search)', async () => {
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
            if (!senderSector) {
              throw Error('No available supported branch.')
            }
            const senderRootNode = await getFacilityRootNode(
              app,
              senderSector?.facilityId
            )
            console.log(senderRootNode)

            const recipientDetails = {
              barangayId: '1380700001',
              coordinates: [121.0819224, 14.6318152]
            }

            const marHub = await createFacility(app, {
              name: 'FSTFY Marikina Hub',
              code: 'BR-MAR-01',
              address:
                'Sumulong Highway cor. Shoe Avenue, Barangay Santo Niño / Santa Elena, Marikina City, 1800 Metro Manila, Philippines',
              type: FacilityType.LocalBranch,
              longitude: 121.09961,
              latitude: 14.633084,
              parentId: mnl.id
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
            const mar = await app.prisma.city.create({
              data: {
                id: '1380700000',
                name: 'City of Marikina',
                code: 'MAR',
                provinceId: null
              }
            })
            // Barangay
            await app.prisma.barangay.create({
              data: {
                id: '1380700001',
                name: 'Barangka',
                code: 'NCR-MTR-MAR-001',
                cityId: mar.id
              }
            })

            await createSector(app, {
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
              facilityId: marHub.id
            })

            const { sector: recipientSector } =
              await app.prisma.barangay.findUniqueOrThrow({
                where: { id: recipientDetails.barangayId },
                include: { sector: true }
              })
            expect(recipientSector).toBeDefined()
            if (!recipientSector) {
              throw Error('No available supported branch.')
            }
            const recipientRootNode = await getFacilityRootNode(
              app,
              recipientSector?.facilityId
            )

            console.log(
              'The Sender and Recipient Coordinates are Under the Same Root Node'
            )

            expect(senderRootNode.id).toBe(recipientRootNode.id)

            const senderAscendants = await getFacilityAscendants(
              app,
              senderSector.facilityId
            )
            const senderAscendantCodes = senderAscendants.map((asc) => asc.code)

            const recipientAscendants = await getFacilityAscendants(
              app,
              recipientSector.facilityId
            )
            const recipientAscendantCodes = recipientAscendants
              .map((asc) => asc.code)
              .sort((a, b) => b.localeCompare(a))

            const senderPath = senderAscendantCodes
            const recipientPath = recipientAscendantCodes.slice(1)
            const routingPipeline = [...senderPath, ...recipientPath].join(
              ' > '
            )
            console.log(routingPipeline)

            expect(routingPipeline).toBe(
              `${smp.code} > ${mnl.code} > ${marHub.code}`
            )
          })
          describe('Interconnected Root Nodes (Horizontal Search)', () => {
            test.only('Scenario 1: Root Node A to Root Node B', async () => {
              /**
               * Sender
               */
              const senderDetails = {
                barangayId: '1731500056',
                coordinates: [118.5516837, 9.80815]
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

              const prc = await createFacility(app, {
                name: 'FSTFY Porac Hub',
                code: 'BR-PRC-01',
                type: FacilityType.LocalBranch,
                longitude: 120.5400916,
                latitude: 15.0739767,
                parentId: sfd.id
              })
              const senderRootNode = await getFacilityRootNode(app, prc.id)

              /**
               * Recipient
               */
              const recipientDetails = {
                barangayId: '1380700001',
                coordinates: [121.0819224, 14.6318152]
              }

              /**
               * Manila Root Node
               */
              const mnl = await createFacility(app, {
                name: 'Manila Sorting Gateway',
                code: 'GW-MNL-02',
                address:
                  '659 A. Antonio Villegas St, Ermita, Manila, 1000 Metro Manila, Philippines',
                type: FacilityType.MegaGateway,
                longitude: 120.981105,
                latitude: 14.590152
              })
              const mar = await createFacility(app, {
                name: 'FSTFY Marikina Hub',
                code: 'BR-MAR-01',
                address:
                  'Sumulong Highway cor. Shoe Avenue, Barangay Santo Niño / Santa Elena, Marikina City, 1800 Metro Manila, Philippines',
                type: FacilityType.LocalBranch,
                longitude: 121.09961,
                latitude: 14.633084,
                parentId: mnl.id
              })

              const recipientRootNode = await getFacilityRootNode(app, mar.id)

              console.log({ senderRootNode, recipientRootNode })
              if (senderRootNode.id === recipientRootNode.id) {
                console.log(
                  'The Sender and Recipient Coordinates are Under the Same Root Node'
                )
              }
              console.log(
                "Sender and Recipient Root Node don't share the same Root."
              )
              console.log('execute Interconnected Root Node Search...')

              const networkLeg = await createNetworkLeg(app, {
                sourceFacilityId: sfd.id,
                destinationFacilityId: mnl.id
              })
              console.log({ networkLeg })

              // get the sender root node.
              // sender root node is the one we are going to use to look up its network legs for the Recipient Root Node
              const dbNetworkLeg = await app.prisma.networkLeg.findFirst({
                where: {
                  sourceFacilityId: senderRootNode.id,
                  destinationFacilityId: recipientRootNode.id
                }
              })
              if (!dbNetworkLeg) {
                throw Error('No edge built between the two facilities.')
              }
              console.log({ dbNetworkLeg })

              // Relying on Network Legs won't suffice, because what if the Point A to Point B involves 3 Root Nodes?

              console.log(
                await getInterRootNetworkPath(
                  app,
                  senderRootNode.id,
                  recipientRootNode.id
                )
              )
            })

            test.only('Scenario 2: Root Node A to Root Node C...,', async () => {
              /**
               * Sender
               */
              const senderDetails = {
                barangayId: '1731500056',
                coordinates: [118.5516837, 9.80815]
              }

              /**
               * Lipa Root Node (A)
               */
              const lpa = await createFacility(app, {
                name: 'Lipa DC',
                code: 'DC-LPA-01',
                type: FacilityType.DistributionCenter,
                longitude: 121.1635443,
                latitude: 13.9421668
              })

              const pga = await createFacility(app, {
                name: 'FSTFY Padre Garcia Hub',
                code: 'DC-PGA-01',
                type: FacilityType.LocalBranch,
                longitude: 121.2133693,
                latitude: 13.8798035,
                parentId: lpa.id
              })
              const senderRootNode = await getFacilityRootNode(app, pga.id)

              /**
               * Manila Root Node (B)
               */
              const mnl = await createFacility(app, {
                name: 'Manila Sorting Gateway',
                code: 'GW-MNL-02',
                address:
                  '659 A. Antonio Villegas St, Ermita, Manila, 1000 Metro Manila, Philippines',
                type: FacilityType.MegaGateway,
                longitude: 120.981105,
                latitude: 14.590152
              })

              await createFacility(app, {
                name: 'FSTFY Marikina Hub',
                code: 'BR-MAR-01',
                address:
                  'Sumulong Highway cor. Shoe Avenue, Barangay Santo Niño / Santa Elena, Marikina City, 1800 Metro Manila, Philippines',
                type: FacilityType.LocalBranch,
                longitude: 121.09961,
                latitude: 14.633084,
                parentId: mnl.id
              })

              await createNetworkLeg(app, {
                sourceFacilityId: lpa.id,
                destinationFacilityId: mnl.id,
                laneCode: 'LEG-LPA-MNL'
              })

              /**
               * Recipient
               */
              const recipientDetails = {
                barangayId: '1731500056',
                coordinates: [118.5516837, 9.80815]
              }

              /**
               * San Fernando Root Node (C)
               */
              const sfd = await createFacility(app, {
                name: 'San Fernando Sorting Gateway',
                code: 'GW-SFD-01',
                type: FacilityType.MegaGateway,
                longitude: 120.6876035,
                latitude: 15.0314592
              })

              const prc = await createFacility(app, {
                name: 'FSTFY Porac Hub',
                code: 'BR-PRC-01',
                type: FacilityType.LocalBranch,
                longitude: 120.5400916,
                latitude: 15.0739767,
                parentId: sfd.id
              })
              const recipientRootNode = await getFacilityRootNode(app, prc.id)

              await createNetworkLeg(app, {
                sourceFacilityId: mnl.id,
                destinationFacilityId: sfd.id,
                laneCode: 'LEG-MNL-SFD'
              })

              console.log({ senderRootNode, recipientRootNode })

              const networkPath = await getInterRootNetworkPath(
                app,
                senderRootNode.id,
                recipientRootNode.id
              )

              console.log(networkPath)

              const senderAscendants = await getFacilityAscendants(app, pga.id)

              const recipientAscendants = await getFacilityAscendants(
                app,
                prc.id
              )

              const allFacilityIds = [
                pga.id,
                ...networkPath.flatMap((hop) => [
                  hop.current_facility_id,
                  hop.next_facility_id
                ]),
                prc.id
              ]
              console.log({ allFacilityIds })

              const uniqueFacilityIds = [...new Set(allFacilityIds)]
              console.log({ uniqueFacilityIds })

              const facilitiesInPath = await app.prisma.facility.findMany({
                where: { id: { in: uniqueFacilityIds } },
                select: { id: true, code: true }
              })

              const codeMap = new Map(
                facilitiesInPath.map((f) => [f.id, f.code])
              )
              console.log({ codeMap })

              const routingPipelineArray = uniqueFacilityIds
                .map((id) => codeMap.get(id))
                .filter(Boolean)
              console.log({ routingPipelineArray })

              const routingPipelineString = routingPipelineArray.join(' > ')
              console.log('Full Routing Pipeline:', routingPipelineString)

              /**
               * I think this is only needed for sortingCodeCache.
               * - Because Sector is not a facility that has coordinates to be routed.
               */
              // Sector -> Facility
              const origS01 = 'PMC-S01'

              // Facility -> Sector
              const destS01 = 'PRC-S01'

              const routingPipelineCache = await calculateRoutingPipeline(
                fastify,
                originFacilityId,
                destinationFacilityId
              )
              const sortingCodeCache = generateSortingCode(
                routingPipelineCache,
                sectorCode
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
