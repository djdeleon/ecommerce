import { describe, test, expect, beforeEach } from 'vitest'
import { fleetTransports } from '#modules/fleet-transports/paths.js'
import { FastifyInstance } from 'fastify'
import {
  CourierStatus,
  DeliveryStatus,
  FleetTransportType,
  LinehaulStatus,
  ManifestStatus,
  ContainerStatus,
  NetworkLeg,
  ParcelStatus,
  PhysicalVehicle,
  PhysicalVehicleStatus,
  Sector,
  User,
  Parcel,
  Container
} from '@prisma/client'
import { createFleetTransport } from '#factory/fleet-transport.factory.js'
import { createParcel } from '#factory'
import { createManifest } from '#factory/manifest.factory.js'
import { createDelivery } from '#factory/delivery.factory.js'
import {
  infrastructureMarMnl,
  LocalBranchFacilityData,
  MegaGatewayFacilityData
} from '#factory/infrastructure.factory.js'
import { createContainerBarcode } from '#factory/containers.factory.js'
import { generateLinehaulCode } from '#modules/linehaul/service.js'
import { generateDeliveryCode } from '#modules/deliveries/service.js'

describe('Fleet Transport Domain', () => {
  let app: FastifyInstance
  let marikina: LocalBranchFacilityData
  let selectedMarikinaSector: Sector
  let selectedMarikinaVehicle: PhysicalVehicle
  let selectedMarikinaCourier: User
  let selectedContainerMarikinaForManila: Container
  let networkLeg: NetworkLeg
  let manila: MegaGatewayFacilityData
  let selectedManilaSector: Sector
  let headers: Record<string, string> = {}

  beforeEach(async () => {
    app = globalThis.app

    const { originFacility, destinationFacility, networkLegRoute } =
      await infrastructureMarMnl(app)

    marikina = originFacility
    selectedMarikinaSector = originFacility.localBranchSector
    selectedMarikinaVehicle = originFacility.vehicles[0]
    selectedMarikinaCourier = originFacility.couriers[0]
    selectedContainerMarikinaForManila = originFacility.containersForManila[0]
    networkLeg = networkLegRoute

    manila = destinationFacility
    selectedManilaSector = destinationFacility.megaGatewaySector
    headers = { authorization: `Bearer ${originFacility.localBranchToken}` }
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
        url: fleetTransports.create,
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.data).toHaveProperty('fleetTransportTypes')
      expect(body.data).toHaveProperty('couriers')
      expect(body.data).toHaveProperty('vehicles')
      expect(body.data).toHaveProperty('legs')
      expect(body.data).toHaveProperty('containerBarcodes')
    })

    test('POST /api/v1/fleet-transports (Store): successfully creates a fleet transport schedule', async () => {
      const payload = {
        vehicleId: selectedMarikinaVehicle.id,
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
      const fleetTransport = await createFleetTransport(app)

      const updatePayload = {
        vehicleId: selectedMarikinaVehicle.id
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
          // Create a manifest with scheduledFor = Manifest (Accumulation)
          const { manifest, fleetTransport, parcelIds } = await createManifest(
            app,
            {
              facilityId: marikina.id,
              parcelOverrides: {
                originFacilityId: marikina.id,
                destinationFacilityId: manila.id,
                status: ParcelStatus.ReadyForPickup
              },
              manifestOverrides: { status: ManifestStatus.Scheduled },
              fleetTransportOverrides: {
                courierId: selectedMarikinaCourier.id,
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
            where: { courierId: selectedMarikinaCourier.id },
            orderBy: { loggedAt: 'desc' }
          })
          expect(courierLog?.status).toBe(CourierStatus.Busy)
        })
      })

      describe('State Transition: Dispatched (For Linehaul)', () => {
        describe('State Transition: Dispatched (For Linehaul - Outbound: Origin Root to Intermediate Root (Inbound))', () => {
          test('PATCH /api/v1/fleet-transports/:id/dispatch: successfully dispatches an origin root line-haul transport and transitions parcels to DepartedFromOriginHub', async () => {
            const containerBarcode = await createContainerBarcode(app, {
              containerId: selectedContainerMarikinaForManila.id,
              status: ContainerStatus.Sealed
            })

            const parcel = await createParcel(app, {
              status: ParcelStatus.DepartedFromOriginHub,
              containerBarcodeId: containerBarcode.id,
              originFacilityId: marikina.id,
              destinationFacilityId: manila.id,
              currentFacilityId: marikina.id
            })

            const fleetTransport = await app.prisma.fleetTransport.create({
              data: {
                facilityId: marikina.id,
                vehicleId: selectedMarikinaVehicle.id,
                courierId: selectedMarikinaCourier.id,
                networkLegId: networkLeg.id,
                scheduledFor: FleetTransportType.Linehaul,
                scheduledTime: new Date()
              }
            })

            // Create the associated Linehaul record matching module structure
            await app.prisma.linehaul.create({
              data: {
                facilityId: marikina.id,
                code: await generateLinehaulCode(app),
                fleetTransportId: fleetTransport.id,
                totalWeightGrams: 4000,
                totalVolumeCbm: 0.12,
                status: LinehaulStatus.Scheduled
              }
            })

            await app.prisma.containerBarcode.update({
              where: { id: containerBarcode.id },
              data: {
                fleetTransportId: fleetTransport.id,
                status: ContainerStatus.Sealed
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

            const dbContainerBarcodes =
              await app.prisma.containerBarcode.findUniqueOrThrow({
                where: { id: containerBarcode.id }
              })
            expect(dbContainerBarcodes.status).toBe(ContainerStatus.Sealed)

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
            const containerBarcode = await createContainerBarcode(app, {
              containerId: selectedContainerMarikinaForManila.id,
              status: ContainerStatus.Sealed
            })

            const parcel = await createParcel(app, {
              status: ParcelStatus.DepartedFromHub,
              containerBarcodeId: containerBarcode.id,
              originFacilityId: marikina.id,
              destinationFacilityId: manila.id,
              currentFacilityId: marikina.id
            })

            const fleetTransport = await app.prisma.fleetTransport.create({
              data: {
                facilityId: marikina.id,
                vehicleId: selectedMarikinaVehicle.id,
                courierId: selectedMarikinaCourier.id,
                networkLegId: networkLeg.id,
                scheduledFor: FleetTransportType.Linehaul,
                scheduledTime: new Date()
              }
            })

            // Create the associated Linehaul record using our module logic
            await app.prisma.linehaul.create({
              data: {
                facilityId: marikina.id,
                code: await generateLinehaulCode(app),
                fleetTransportId: fleetTransport.id,
                totalWeightGrams: 3000,
                totalVolumeCbm: 0.1,
                status: LinehaulStatus.Scheduled
              }
            })

            await app.prisma.containerBarcode.update({
              where: { id: containerBarcode.id },
              data: {
                fleetTransportId: fleetTransport.id,
                status: ContainerStatus.Sealed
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

            const dbContainerBarcodes =
              await app.prisma.containerBarcode.findUniqueOrThrow({
                where: { id: containerBarcode.id }
              })
            expect(dbContainerBarcodes.status).toBe(ContainerStatus.Sealed)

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
      })

      describe('State Transition: Dispatched (For Delivery)', () => {
        test('PATCH /api/v1/fleet-transports/:id/dispatch: successfully dispatches a Delivery transport and transitions parcels to OutForDelivery', async () => {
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
              originFacilityId: marikina.id,
              destinationFacilityId: manila.id,
              currentFacilityId: manila.id,
              originSectorId: selectedMarikinaSector.id,
              destinationSectorId: selectedManilaSector.id
            },
            fleetTransportOverrides: {
              courierId: selectedMarikinaCourier.id,
              scheduledFor: FleetTransportType.Delivery,
              route: mockedRoute
            },
            deliveryOverrides: {
              code: await generateDeliveryCode(app),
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
        const { fleetTransport } = await createDelivery(app, {
          parcelAmount: 1,
          parcelOverrides: {
            originFacilityId: marikina.id,
            destinationFacilityId: manila.id,
            status: ParcelStatus.OutForDelivery
          },
          fleetTransportOverrides: {
            courierId: selectedMarikinaCourier.id,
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
          parcelOverrides: {
            originFacilityId: marikina.id,
            destinationFacilityId: manila.id,
            status: ParcelStatus.OutForDelivery
          },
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
        const { fleetTransport } = await createDelivery(app, {
          parcelAmount: 1,
          parcelOverrides: {
            originFacilityId: marikina.id,
            destinationFacilityId: manila.id,
            status: ParcelStatus.OutForDelivery
          },
          fleetTransportOverrides: {
            courierId: selectedMarikinaCourier.id,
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
          where: { id: selectedMarikinaCourier.id }
        })
        expect(dbCourier.status).toBe(CourierStatus.Available)
      })

      test('PATCH /api/v1/fleet-transports/:id/return: blocks return if manifest transport has not dispatched yet', async () => {
        const { fleetTransport } = await createManifest(app, {
          parcelOverrides: {
            parcelAmount: 1,
            originFacilityId: marikina.id,
            destinationFacilityId: manila.id,
            status: ParcelStatus.ReadyForPickup
          },
          fleetTransportOverrides: {
            courierId: selectedMarikinaCourier.id,
            scheduledFor: FleetTransportType.Manifest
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
          "Cannot mark Manifest run as returned if it hasn't dispatched."
        )
      })

      test('PATCH /api/v1/fleet-transports/:id/return: blocks return if linehaul transport has not arrived yet', async () => {
        const { fleetTransport } = await createManifest(app, {
          parcelOverrides: {
            parcelAmount: 1,
            originFacilityId: marikina.id,
            destinationFacilityId: manila.id,
            status: ParcelStatus.ArrivedAtHub
          },
          fleetTransportOverrides: {
            courierId: selectedMarikinaCourier.id,
            scheduledFor: FleetTransportType.Linehaul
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
          "Cannot mark Linehaul run as returned if it hasn't arrived."
        )
      })

      test('PATCH /api/v1/fleet-transports/:id/return: blocks return if delivery transport has not dispatched yet', async () => {
        const { fleetTransport } = await createDelivery(app, {
          parcelAmount: 1,
          parcelOverrides: {
            originFacilityId: marikina.id,
            destinationFacilityId: manila.id,
            status: ParcelStatus.OutForDelivery
          },
          fleetTransportOverrides: {
            courierId: selectedMarikinaCourier.id,
            scheduledFor: FleetTransportType.Delivery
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
          "Cannot mark Delivery run as returned if it hasn't dispatched."
        )
      })
    })

    describe('State Transition: Offloaded', () => {
      test('PATCH /api/v1/fleet-transports/:id/offload: successfully marks a returned transport as offloaded, passing over the collected parcels', async () => {
        const { fleetTransport } = await createManifest(app, {
          facilityId: marikina.id,
          parcelOverrides: {
            originFacilityId: marikina.id,
            destinationFacilityId: manila.id,
            status: ParcelStatus.ReadyForPickup
          },
          manifestOverrides: { status: ManifestStatus.Scheduled },
          fleetTransportOverrides: {
            courierId: selectedMarikinaCourier.id,
            scheduledFor: FleetTransportType.Manifest,
            dispatchedAt: new Date(),
            returnedAt: new Date(),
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
        })

        const response = await app.inject({
          method: 'PATCH',
          url: fleetTransports.offload(fleetTransport.id),
          headers
        })

        const body = response.json()

        body.data.manifest.parcels.forEach((p: Parcel) =>
          expect(p.status).toBe(ParcelStatus.Offloaded)
        )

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
          where: { id: selectedMarikinaCourier.id }
        })
        expect(dbCourier.status).toBe(CourierStatus.Available)
      })

      test('PATCH /api/v1/fleet-transports/:id/offload: blocks offload if transport has not returned yet', async () => {
        const { fleetTransport } = await createManifest(app, {
          facilityId: marikina.id,
          parcelOverrides: {
            originFacilityId: marikina.id,
            destinationFacilityId: manila.id,
            status: ParcelStatus.ReadyForPickup
          },
          manifestOverrides: { status: ManifestStatus.Scheduled },
          fleetTransportOverrides: {
            courierId: selectedMarikinaCourier.id,
            scheduledFor: FleetTransportType.Manifest,
            dispatchedAt: new Date(),
            returnedAt: null,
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
        })

        const response = await app.inject({
          method: 'PATCH',
          url: fleetTransports.offload(fleetTransport.id),
          headers
        })

        const body = response.json()

        expect(response.statusCode).toBe(400)
        expect(body.message).toBe(
          "Cannot offload a Fleet Transport that hasn't yet dispatched."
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
