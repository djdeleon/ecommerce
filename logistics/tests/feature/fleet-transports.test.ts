import { describe, test, expect, beforeEach } from 'vitest'
import { fleetTransports } from '#modules/fleet-transports/paths.js'
import { createNetworkLeg } from '#factory/network-leg.factory.js'
import { FastifyInstance } from 'fastify'
import { createUser } from '#factory/user.factory.js'
import {
  CourierStatus,
  DeliveryStatus,
  Facility,
  FacilityType,
  FleetTransportType,
  LinehaulStatus,
  ManifestStatus,
  MasterBagStatus,
  ParcelStatus,
  PhysicalVehicle,
  PhysicalVehicleStatus,
  Sector,
  SortingBatchStatus,
  UserRole,
  VehicleType
} from '@prisma/client'
import { createFleetTransport } from '#factory/fleet-transport.factory.js'
import { createPhysicalVehicle } from '#factory/vehicles.factory.js'
import { createCourier, createFacility, createParcel } from '#factory'
import { createManifest } from '#factory/manifest.factory.js'
import { createSector } from '#factory/sector.factory.js'
import { createDelivery } from '#factory/delivery.factory.js'

describe('Fleet Transport Domain', () => {
  let app: FastifyInstance
  let facility: Facility
  let sector: Sector
  let vehicle: PhysicalVehicle
  let headers: Record<string, string> = {}

  beforeEach(async () => {
    app = globalThis.app

    facility = await createFacility(app, {
      name: 'Manila Sorting Gateway',
      code: 'GW-MNL-01',
      address:
        '659 A. Antonio Villegas St, Ermita, Manila, 1000 Metro Manila, Philippines',
      type: FacilityType.MegaGateway,
      longitude: 120.981105,
      latitude: 14.590152,
      parentId: null
    })

    const { token: adminToken } = await createUser(app, UserRole.Admin, {
      assignedFacilityId: facility.id
    })
    headers = { authorization: `Bearer ${adminToken}` }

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
    await app.prisma.barangay.create({
      data: {
        id: '1380601148',
        name: 'Barangay 148',
        code: 'NCR-MTR-MNL-148',
        cityId: origCity.id
      }
    })

    sector = await createSector(app, {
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
      facilityId: facility.id
    })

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
        assignedFacilityId: facility.id,
        status: PhysicalVehicleStatus.Available,
        plateNumber: 'ABC-1234'
      }
    })
  })

  describe('Fleet Transport Domain - Module Management', () => {
    test('GET /api/v1/fleet-transports (Index): successfully retrieves all fleet transports with relations', async () => {
      await createFleetTransport(app)
      await createFleetTransport(app)

      const response = await app.inject({
        method: 'GET',
        url: fleetTransports.index,
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Fleet Transports retrieved successfully.')
      expect(Array.isArray(body.data)).toBe(true)
      expect(body.data.length).toBeGreaterThanOrEqual(2)
    })

    test('GET /api/v1/fleet-transports/create (Create): successfully returns form metadata options', async () => {
      const response = await app.inject({
        method: 'GET',
        url: `${fleetTransports.index}/create`,
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.data).toHaveProperty('fleetTransportTypes')
      expect(body.data).toHaveProperty('couriers')
      expect(body.data).toHaveProperty('vehicles')
      expect(body.data).toHaveProperty('legs')
      expect(body.data).toHaveProperty('masterBags')
    })

    test('POST /api/v1/fleet-transports (Store): successfully creates a fleet transport schedule', async () => {
      const physicalVehicle = await createPhysicalVehicle(app)
      const networkLeg = await createNetworkLeg(app)

      const payload = {
        vehicleId: physicalVehicle.id,
        networkLegId: networkLeg.id,
        scheduledTime: '2026-10-21T08:00:00.000Z'
      }

      const response = await app.inject({
        method: 'POST',
        url: fleetTransports.store,
        headers,
        body: payload
      })

      const body = response.json()

      expect(response.statusCode).toBe(201)
      expect(body.message).toBe('Fleet Transport created successfully.')
      expect(body.data).toMatchObject({
        id: expect.any(Number),
        vehicleId: payload.vehicleId,
        networkLegId: payload.networkLegId
      })
    })

    test('GET /api/v1/fleet-transports/:id (Show): successfully retrieves a single fleet transport with all relations', async () => {
      const fleetTransport = await createFleetTransport(app)

      const response = await app.inject({
        method: 'GET',
        url: fleetTransports.show(fleetTransport.id),
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Fleet Transport retrieved successfully.')
      expect(body.data).toMatchObject({
        id: fleetTransport.id,
        vehicleId: fleetTransport.vehicleId
      })
    })

    test('PUT /api/v1/fleet-transports/:id (Update): successfully updates fleet transport schedule data', async () => {
      const physicalVehicle = await createPhysicalVehicle(app)
      const fleetTransport = await createFleetTransport(app)

      const updatePayload = {
        vehicleId: physicalVehicle.id
      }

      const response = await app.inject({
        method: 'PUT',
        url: fleetTransports.update(fleetTransport.id),
        headers,
        body: updatePayload
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Fleet Transport updated successfully.')
      expect(body.data).toMatchObject({
        id: fleetTransport.id,
        vehicleId: updatePayload.vehicleId
      })
    })

    test('DELETE /api/v1/fleet-transports/:id (Delete): successfully deletes a fleet transport schedule', async () => {
      const fleetTransport = await createFleetTransport(app)

      const response = await app.inject({
        method: 'DELETE',
        url: fleetTransports.delete(fleetTransport.id),
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Fleet Transport deleted successfully.')

      const deletedRecord = await app.prisma.fleetTransport.findUnique({
        where: { id: fleetTransport.id }
      })
      expect(deletedRecord).toBeNull()
    })
  })

  describe('Fleet Transport Domain - State Transitions', () => {
    describe('State Transition: Dispatched', () => {
      describe('State Transition: Dispatched (For Manifest)', () => {
        test('PATCH /api/v1/fleet-transports/:id/dispatch: successfully dispatches a Manifest fleet transport and validates all side effects', async () => {
          const { courier } = await createCourier(app, {
            currentFacilityId: facility.id
          })

          // Create a manifest with scheduledFor = Manifest (Accumulation)
          const { manifest, fleetTransport, parcelIds } = await createManifest(
            app,
            {
              facilityId: facility.id,
              parcelOverrides: { status: ParcelStatus.ReadyForPickup },
              manifestOverrides: { status: ManifestStatus.Scheduled },
              fleetTransportOverrides: {
                courierId: courier.id,
                scheduledFor: FleetTransportType.Manifest,
                route: {
                  code: 'Ok',
                  trips: [
                    {
                      geometry: {
                        coordinates: [
                          [121.0437, 14.8136],
                          [121.0452, 14.8148],
                          [121.0489, 14.8162],
                          [121.051, 14.8125],
                          [121.0475, 14.8098],
                          [121.0437, 14.8136]
                        ],
                        type: 'LineString'
                      },
                      legs: [
                        {
                          steps: [],
                          summary: 'Quirino Highway, Pecsonville',
                          weight: 142.5,
                          duration: 142.5,
                          distance: 1120.4
                        },
                        {
                          steps: [],
                          summary: 'Tungkong Mangga - Quirino Highway',
                          weight: 195.0,
                          duration: 195.0,
                          distance: 1540.2
                        },
                        {
                          steps: [],
                          summary: 'Quirino Highway',
                          weight: 110.2,
                          duration: 110.2,
                          distance: 890.0
                        }
                      ],
                      weight_name: 'routability',
                      weight: 447.7,
                      duration: 447.7,
                      distance: 3550.6
                    }
                  ],
                  waypoints: [
                    {
                      waypoint_index: 0,
                      trips_index: 0,
                      hint: 'K9sAgP___38AAAAAGgAAAAAAAAAAAAAA...',
                      distance: 4.21,
                      name: 'Quirino Highway',
                      location: [121.0437, 14.8136]
                    },
                    {
                      waypoint_index: 2,
                      trips_index: 0,
                      hint: 'L9sAgP___38AAAAAHwAAAAAAAAAAAAAA...',
                      distance: 12.85,
                      name: 'Pecsonville Subdivision Road',
                      location: [121.0475, 14.8098]
                    },
                    {
                      waypoint_index: 1,
                      trips_index: 0,
                      hint: 'M9sAgP___38AAAAAJAAAAAAAAAAAAAAA...',
                      distance: 8.14,
                      name: 'Tungkong Mangga Road',
                      location: [121.051, 14.8125]
                    }
                  ]
                }
              }
            }
          )

          const response = await app.inject({
            method: 'PATCH',
            url: fleetTransports.dispatch(fleetTransport.id),
            headers
          })

          const body = response.json()

          expect(response.statusCode).toBe(200)
          expect(body.message).toBe('Fleet Transport dispatched successfully.')

          // Verify Fleet Transport side effects
          const dbTransport = await app.prisma.fleetTransport.findUniqueOrThrow(
            {
              where: { id: fleetTransport.id }
            }
          )
          expect(dbTransport.dispatchedAt).not.toBeNull()

          // Verify Physical Vehicle side effects
          const dbVehicle = await app.prisma.physicalVehicle.findUniqueOrThrow({
            where: { id: fleetTransport.vehicleId }
          })
          expect(dbVehicle.status).toBe(PhysicalVehicleStatus.InTransit)

          const vehicleLog = await app.prisma.physicalVehicleLog.findFirst({
            where: { physicalVehicleId: fleetTransport.vehicleId },
            orderBy: { loggedAt: 'desc' }
          })
          expect(vehicleLog?.status).toBe(PhysicalVehicleStatus.InTransit)

          // Verify Manifest side effects
          const dbManifest = await app.prisma.manifest.findUniqueOrThrow({
            where: { id: manifest.id },
            include: { logs: { orderBy: { recordedAt: 'desc' } } }
          })
          expect(dbManifest.status).toBe(ManifestStatus.Accumulating)
          expect(dbManifest.logs[0].status).toBe(ManifestStatus.Accumulating)

          // Verify Parcel side effects (manifestId stamped)
          const dbParcels = await app.prisma.parcel.findMany({
            where: { id: { in: parcelIds } }
          })
          for (const parcel of dbParcels) {
            expect(parcel.manifestId).toBe(manifest.id)
          }

          // Verify Courier side effects
          const courierLog = await app.prisma.courierLog.findFirst({
            where: { courierId: courier.id },
            orderBy: { loggedAt: 'desc' }
          })
          expect(courierLog?.status).toBe(CourierStatus.Busy)
        })
      })

      describe('State Transition: Dispatched (For Linehaul)', () => {
        describe('State Transition: Dispatched (For Linehaul - Outbound: Origin Root to Intermediate Root (Inbound))', () => {
          test('PATCH /api/v1/fleet-transports/:id/dispatch: successfully dispatches an origin root line-haul transport and transitions parcels to DepartedFromOriginHub', async () => {
            const { courier } = await createCourier(app, {
              currentFacilityId: facility.id
            })

            const intermediateFacility = await createFacility(app, {
              name: 'Cebu Distribution Center',
              code: 'DC-CEB-01',
              type: FacilityType.DistributionCenter,
              parentId: facility.id
            })

            const networkLeg = await createNetworkLeg(app, {
              sourceFacilityId: facility.id,
              destinationFacilityId: intermediateFacility.id,
              laneCode: 'MNL-CEB',
              distanceMtr: 500000,
              vehicleProfile: 'Truck',
              baseTransitDuration: 18000,
              mode: 'HighwayLinehaul',
              cutOffTime: '17:00:00'
            })

            const sortingBatch = await app.prisma.sortingBatch.create({
              data: {
                code: 'SB-LH-OUT-01',
                facilityId: facility.id,
                status: SortingBatchStatus.Active,
                cutOffTime: new Date()
              }
            })

            const masterBag = await app.prisma.masterBag.create({
              data: {
                code: 'MB-LH-OUT-001',
                sortingBatchId: sortingBatch.id,
                currentFacilityId: facility.id,
                nextFacilityId: intermediateFacility.id,
                status: MasterBagStatus.Sealed,
                totalWeight: 4000,
                totalCbm: 0.12
              }
            })

            const parcel = await createParcel(app, {
              status: ParcelStatus.DepartedFromOriginHub,
              masterBagId: masterBag.id,
              originFacilityId: facility.id,
              destinationFacilityId: intermediateFacility.id,
              currentFacilityId: facility.id
            })

            const fleetTransport = await app.prisma.fleetTransport.create({
              data: {
                facilityId: facility.id,
                vehicleId: vehicle.id,
                courierId: courier.id,
                networkLegId: networkLeg.id,
                scheduledFor: FleetTransportType.Linehaul,
                scheduledTime: new Date()
              }
            })

            // Create the associated Linehaul record matching module structure
            await app.prisma.linehaul.create({
              data: {
                code: 'LNH-20261005-ORIG',
                fleetTransportId: fleetTransport.id,
                currentWeightGrams: 4000,
                currentVolumeCbm: 0.12,
                status: LinehaulStatus.Scheduled
              }
            })

            await app.prisma.masterBag.update({
              where: { id: masterBag.id },
              data: {
                fleetTransportId: fleetTransport.id,
                status: MasterBagStatus.Dispatched
              }
            })

            const response = await app.inject({
              method: 'PATCH',
              url: fleetTransports.dispatch(fleetTransport.id),
              headers
            })

            const body = response.json()

            expect(response.statusCode).toBe(200)
            expect(body.message).toBe(
              'Fleet Transport dispatched successfully.'
            )
            expect(body.data.scheduledFor).toBe(FleetTransportType.Linehaul)

            const dbTransport =
              await app.prisma.fleetTransport.findUniqueOrThrow({
                where: { id: fleetTransport.id }
              })
            expect(dbTransport.dispatchedAt).not.toBeNull()

            const dbMasterBag = await app.prisma.masterBag.findUniqueOrThrow({
              where: { id: masterBag.id }
            })
            expect(dbMasterBag.status).toBe(MasterBagStatus.Dispatched)

            const dbParcel = await app.prisma.parcel.findUniqueOrThrow({
              where: { id: parcel.id },
              include: { parcelLogs: { orderBy: { createdAt: 'desc' } } }
            })
            expect(dbParcel.status).toBe(ParcelStatus.DepartedFromOriginHub)
            expect(dbParcel.parcelLogs[0].status).toBe(
              ParcelStatus.DepartedFromOriginHub
            )
          })
        })

        describe('State Transition: Dispatched (For Linehaul - Outbound: Intermediate Hub to Next Hub (inbound))', () => {
          test('PATCH /api/v1/fleet-transports/:id/dispatch: successfully dispatches an intermediate hub line-haul transport and transitions parcels to DepartedFromHub', async () => {
            const { courier } = await createCourier(app)

            // Create a true Origin Gateway
            const originGateway = await createFacility(app, {
              name: 'Manila Mega Gateway',
              code: 'GW-MNL-ORIG',
              type: FacilityType.MegaGateway,
              parentId: null
            })

            // Create the Intermediate Hub (where the transport dispatches from)
            const intermediateHub = await createFacility(app, {
              name: 'Clark Distribution Center',
              code: 'DC-CLK-01',
              type: FacilityType.DistributionCenter,
              parentId: originGateway.id
            })

            // Create the Final Destination Branch
            const destinationBranch = await createFacility(app, {
              name: 'Baguio Local Branch',
              code: 'BR-BAG-01',
              type: FacilityType.LocalBranch,
              parentId: intermediateHub.id
            })

            const networkLeg = await createNetworkLeg(app, {
              sourceFacilityId: intermediateHub.id,
              destinationFacilityId: destinationBranch.id,
              laneCode: 'CLK-BAG',
              distanceMtr: 200000,
              vehicleProfile: 'Truck',
              baseTransitDuration: 7200,
              mode: 'HighwayLinehaul',
              cutOffTime: '17:00:00'
            })

            const sortingBatch = await app.prisma.sortingBatch.create({
              data: {
                code: 'SB-LH-INT-01',
                facilityId: intermediateHub.id,
                status: SortingBatchStatus.Active,
                cutOffTime: new Date()
              }
            })

            const masterBag = await app.prisma.masterBag.create({
              data: {
                code: 'MB-LH-INT-001',
                sortingBatchId: sortingBatch.id,
                currentFacilityId: intermediateHub.id,
                nextFacilityId: destinationBranch.id,
                status: MasterBagStatus.Sealed,
                totalWeight: 3000,
                totalCbm: 0.1
              }
            })

            // Parcel whose origin is originGateway, but is currently at intermediateHub
            const parcel = await createParcel(app, {
              status: ParcelStatus.DepartedFromHub,
              masterBagId: masterBag.id,
              originFacilityId: originGateway.id,
              destinationFacilityId: destinationBranch.id,
              currentFacilityId: intermediateHub.id
            })

            const fleetTransport = await app.prisma.fleetTransport.create({
              data: {
                facilityId: intermediateHub.id,
                vehicleId: vehicle.id,
                courierId: courier.id,
                networkLegId: networkLeg.id,
                scheduledFor: FleetTransportType.Linehaul,
                scheduledTime: new Date()
              }
            })

            // Create the associated Linehaul record using our module logic
            await app.prisma.linehaul.create({
              data: {
                code: 'LNH-20261005-REF',
                fleetTransportId: fleetTransport.id,
                currentWeightGrams: 3000,
                currentVolumeCbm: 0.1,
                status: LinehaulStatus.Scheduled
              }
            })

            await app.prisma.masterBag.update({
              where: { id: masterBag.id },
              data: {
                fleetTransportId: fleetTransport.id,
                status: MasterBagStatus.Dispatched
              }
            })

            const response = await app.inject({
              method: 'PATCH',
              url: fleetTransports.dispatch(fleetTransport.id),
              headers
            })

            const body = response.json()

            expect(response.statusCode).toBe(200)
            expect(body.message).toBe(
              'Fleet Transport dispatched successfully.'
            )
            expect(body.data.scheduledFor).toBe(FleetTransportType.Linehaul)

            const dbMasterBag = await app.prisma.masterBag.findUniqueOrThrow({
              where: { id: masterBag.id }
            })
            expect(dbMasterBag.status).toBe(MasterBagStatus.Dispatched)

            const dbParcel = await app.prisma.parcel.findUniqueOrThrow({
              where: { id: parcel.id },
              include: { parcelLogs: { orderBy: { createdAt: 'desc' } } }
            })
            expect(dbParcel.status).toBe(ParcelStatus.DepartedFromHub)
            expect(dbParcel.parcelLogs[0].status).toBe(
              ParcelStatus.DepartedFromHub
            )
          })
        })
      })

      describe('State Transition: Dispatched (For Delivery)', () => {
        test('PATCH /api/v1/fleet-transports/:id/dispatch: successfully dispatches a Delivery transport and transitions parcels to OutForDelivery', async () => {
          const { courier } = await createCourier(app, {
            currentFacilityId: facility.id
          })

          const mockedRoute = {
            code: 'Ok',
            trips: [
              {
                geometry: {
                  coordinates: [
                    [121.0437, 14.8136],
                    [121.0452, 14.8148],
                    [121.0489, 14.8162],
                    [121.051, 14.8125],
                    [121.0475, 14.8098],
                    [121.0437, 14.8136]
                  ],
                  type: 'LineString'
                },
                legs: [],
                weight_name: 'routability',
                weight: 447.7,
                duration: 447.7,
                distance: 3550.6
              }
            ],
            waypoints: []
          }

          const { fleetTransport, parcelIds } = await createDelivery(app, {
            parcelAmount: 1,
            parcelOverrides: {
              status: ParcelStatus.ArrivedAtDestinationHub,
              originFacilityId: facility.id,
              destinationFacilityId: facility.id,
              currentFacilityId: facility.id,
              originSectorId: sector.id,
              destinationSectorId: sector.id
            },
            fleetTransportOverrides: {
              courierId: courier.id,
              scheduledFor: FleetTransportType.Delivery,
              route: mockedRoute
            },
            deliveryOverrides: {
              code: 'DLV-20261005-001',
              status: DeliveryStatus.Scheduled
            }
          })

          const response = await app.inject({
            method: 'PATCH',
            url: fleetTransports.dispatch(fleetTransport.id),
            headers
          })

          const body = response.json()

          expect(response.statusCode).toBe(200)
          expect(body.message).toBe('Fleet Transport dispatched successfully.')
          expect(body.data.scheduledFor).toBe(FleetTransportType.Delivery)

          const dbTransport = await app.prisma.fleetTransport.findUniqueOrThrow(
            {
              where: { id: fleetTransport.id }
            }
          )
          expect(dbTransport.dispatchedAt).not.toBeNull()

          const dbVehicle = await app.prisma.physicalVehicle.findUniqueOrThrow({
            where: { id: fleetTransport.vehicleId }
          })
          expect(dbVehicle.status).toBe(PhysicalVehicleStatus.InTransit)

          const dbParcel = await app.prisma.parcel.findUniqueOrThrow({
            where: { id: parcelIds[0] },
            include: { parcelLogs: { orderBy: { createdAt: 'desc' } } }
          })
          expect(dbParcel.status).toBe(ParcelStatus.OutForDelivery)
          expect(dbParcel.parcelLogs[0].status).toBe(
            ParcelStatus.OutForDelivery
          )
        })
      })
    })

    describe('State Transition: Arrived', () => {
      test('PATCH /api/v1/fleet-transports/:id/arrive: successfully marks a dispatched transport as arrived', async () => {
        const { courier } = await createCourier(app, {
          currentFacilityId: facility.id
        })

        const { fleetTransport } = await createDelivery(app, {
          parcelAmount: 1,
          fleetTransportOverrides: {
            courierId: courier.id,
            scheduledFor: FleetTransportType.Delivery,
            dispatchedAt: new Date() // Already dispatched
          }
        })

        const response = await app.inject({
          method: 'PATCH',
          url: fleetTransports.arrive(fleetTransport.id),
          headers
        })

        const body = response.json()

        expect(response.statusCode).toBe(200)
        expect(body.data.arrivedAt).not.toBeNull()

        const dbTransport = await app.prisma.fleetTransport.findUniqueOrThrow({
          where: { id: fleetTransport.id }
        })
        expect(dbTransport.arrivedAt).not.toBeNull()
      })

      test('PATCH /api/v1/fleet-transports/:id/arrive: blocks arrival if transport has not been dispatched', async () => {
        const { fleetTransport } = await createDelivery(app, {
          parcelAmount: 1,
          fleetTransportOverrides: {
            scheduledFor: FleetTransportType.Delivery,
            dispatchedAt: null // Not dispatched
          }
        })

        const response = await app.inject({
          method: 'PATCH',
          url: fleetTransports.arrive(fleetTransport.id),
          headers
        })

        const body = response.json()

        expect(response.statusCode).toBe(400)
        expect(body.message).toBe(
          "Cannot arrive a run that hasn't been dispatched."
        )
      })
    })

    describe('State Transition: Returned', () => {
      test('PATCH /api/v1/fleet-transports/:id/return: successfully marks an arrived transport as returned, freeing vehicle and courier', async () => {
        const { courier } = await createCourier(app, {
          currentFacilityId: facility.id
        })

        const { fleetTransport } = await createDelivery(app, {
          parcelAmount: 1,
          fleetTransportOverrides: {
            courierId: courier.id,
            scheduledFor: FleetTransportType.Delivery,
            dispatchedAt: new Date(),
            arrivedAt: new Date()
          }
        })

        const response = await app.inject({
          method: 'PATCH',
          url: fleetTransports.return(fleetTransport.id),
          headers
        })

        const body = response.json()

        expect(response.statusCode).toBe(200)
        expect(body.data.returnedAt).not.toBeNull()

        const dbTransport = await app.prisma.fleetTransport.findUniqueOrThrow({
          where: { id: fleetTransport.id }
        })
        expect(dbTransport.returnedAt).not.toBeNull()

        const dbVehicle = await app.prisma.physicalVehicle.findUniqueOrThrow({
          where: { id: fleetTransport.vehicleId }
        })
        expect(dbVehicle.status).toBe(PhysicalVehicleStatus.Available)

        const dbCourier = await app.prisma.courier.findUniqueOrThrow({
          where: { id: courier.id }
        })
        expect(dbCourier.status).toBe(CourierStatus.Available)
      })

      test('PATCH /api/v1/fleet-transports/:id/return: blocks return if transport has not arrived yet', async () => {
        const { courier } = await createCourier(app, {
          currentFacilityId: facility.id
        })

        const { fleetTransport } = await createDelivery(app, {
          parcelAmount: 1,
          fleetTransportOverrides: {
            courierId: courier.id,
            scheduledFor: FleetTransportType.Delivery,
            dispatchedAt: new Date(),
            arrivedAt: null // Not arrived yet
          }
        })

        const response = await app.inject({
          method: 'PATCH',
          url: fleetTransports.return(fleetTransport.id),
          headers
        })

        const body = response.json()

        expect(response.statusCode).toBe(400)
        expect(body.message).toBe(
          "Cannot arrive a run that hasn't been arrived."
        )
      })
    })
  })

  test('telemetry can be recorded for a fleet transport', async () => {
    const fleetTransport = await createFleetTransport(app)

    const telemetryPayload = {
      longitude: 120.9842,
      latitude: 14.5995,
      speed: 40,
      heading: 90
    }

    const response = await app.inject({
      method: 'POST',
      url: fleetTransports.telemetry.url.replace(
        ':id',
        String(fleetTransport.id)
      ),
      headers,
      body: telemetryPayload
    })

    const body = response.json()

    expect(response.statusCode).toBe(201)
    expect(body.message).toBe(
      'Fleet Transport Telemetry recorded successfully.'
    )
    expect(body.data).toMatchObject({
      id: expect.any(Number),
      physicalVehicleId: fleetTransport.vehicleId,
      longitude: telemetryPayload.longitude,
      latitude: telemetryPayload.latitude,
      speed: telemetryPayload.speed,
      heading: telemetryPayload.heading
    })
  })
})
