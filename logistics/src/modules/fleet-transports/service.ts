import { FastifyInstance } from 'fastify'
import {
  TelemetryFleetTransportBody,
  UpdateFleetTransportBody
} from './schema.js'
import {
  UserRole,
  CourierStatus,
  ContainerStatus,
  FleetTransportType,
  PhysicalVehicleStatus,
  ParcelStatus,
  PipelineStatus,
  ManifestStatus,
  Prisma,
  LinehaulStatus
} from '@prisma/client'
import { generateParcelEventDescription } from '../parcels/state-machine.js'
import { dispatchHandlers } from './strategies/registry.strategy.js'

export async function indexFleetTransport(fastify: FastifyInstance, facilityId: number) {
  const fleetTransports = await fastify.prisma.fleetTransport.findMany({
    where: { facilityId },
    include: {
      facility: true,
      courier: { include: { user: true } },
      vehicle: { include: { vehicleProfile: true } },
      manifest: {
        include: {
          parcels: {
            include: { store: true }
          }
        }
      },
      delivery: {
        include: {
          parcels: {
            include: { store: true }
          }
        }
      },
      barcodes: true
    },
    orderBy: { scheduledTime: 'asc' }
  })

  const allStoreIds = [
    ...new Set(
      fleetTransports.flatMap(
        (ft) => ft.manifest?.parcels.map((p) => p.storeId).filter(Boolean) || []
      )
    )
  ]
  const storeCoordsMap: Record<number, { lng: number; lat: number }> = {}

  if (allStoreIds.length > 0) {
    const storesRaw: any = await fastify.prisma.$queryRaw`
          SELECT id, ST_X(location::geometry) as lng, ST_Y(location::geometry) as lat 
          FROM stores WHERE id = ANY(${allStoreIds})
        `.catch(() => [])

    storesRaw.forEach((s: any) => {
      storeCoordsMap[s.id] = { lng: s.lng, lat: s.lat }
    })
  }

  const allDeliveryParcelIds = [
    ...new Set(
      fleetTransports.flatMap(
        (ft) => ft.delivery?.parcels.map((p) => p.id) || []
      )
    )
  ]
  const customerCoordsMap: Record<number, { lng: number; lat: number }> = {}

  if (allDeliveryParcelIds.length > 0) {
    const customersRaw: any = await fastify.prisma.$queryRaw`
          SELECT id, ST_X(customer_location::geometry) as lng, ST_Y(customer_location::geometry) as lat 
          FROM parcels WHERE id = ANY(${allDeliveryParcelIds})
        `.catch(() => [])

    customersRaw.forEach((c: any) => {
      customerCoordsMap[c.id] = { lng: c.lng, lat: c.lat }
    })
  }

  const formattedData = fleetTransports.map((ft) => {
    const isDelivery = ft.scheduledFor === 'Delivery'
    const targetParcels = isDelivery
      ? ft.delivery?.parcels || []
      : ft.manifest?.parcels || []

    return {
      ...ft,
      parcels: targetParcels.map((p) => ({
        ...p,
        ...(isDelivery
          ? {
              customerLocation: {
                coordinates: customerCoordsMap[p.id]
                  ? [customerCoordsMap[p.id].lng, customerCoordsMap[p.id].lat]
                  : null
              }
            }
          : {
              store:
                p.storeId && storeCoordsMap[p.storeId]
                  ? {
                      ...p.store,
                      location: {
                        coordinates: [
                          storeCoordsMap[p.storeId].lng,
                          storeCoordsMap[p.storeId].lat
                        ]
                      }
                    }
                  : null
            })
      }))
    }
  })

  return formattedData
}

export async function courierTasks(fastify: FastifyInstance, courierId: number) {
  const fleetTransports = await fastify.prisma.fleetTransport.findMany({
    where: { courierId }, 
    include: {
      facility: true,
      courier: { include: { user: true } },
      vehicle: { include: { vehicleProfile: true } },
      manifest: {
        include: {
          parcels: {
            include: { store: true, customer: true }
          }
        }
      },
      delivery: {
        include: {
          parcels: {
            include: { store: true, customer: true }
          }
        }
      },
      barcodes: true,
      networkLeg: { include: { destinationFacility: true } }
    },
    orderBy: { scheduledAt: 'desc' }
  })

  // Fetch Destination Facility coordinates using PostGIS ST_X and ST_Y
  const destinationFacilityIds = [
    ...new Set(
      fleetTransports
        .map((ft) => ft.networkLeg?.destinationFacilityId)
        .filter(Boolean)
    )
  ]

  const destinationFacilityCoordsMap: Record<number, { lng: number; lat: number }> = {}

  if (destinationFacilityIds.length > 0) {
    const facilitiesRaw: any = await fastify.prisma.$queryRaw`
      SELECT id, ST_X(location::geometry) as lng, ST_Y(location::geometry) as lat 
      FROM facilities WHERE id = ANY(${destinationFacilityIds})
    `.catch(() => [])

    facilitiesRaw.forEach((f: any) => {
      destinationFacilityCoordsMap[f.id] = { lng: f.lng, lat: f.lat }
    })
  }

  // Fetch NetworkLeg GeoJSON routes using ST_AsGeoJSON
  const networkLegIds = [...new Set(fleetTransports.map((ft) => ft.networkLegId).filter(Boolean))]
  const networkLegRoutesMap: Record<number, any> = {}

  if (networkLegIds.length > 0) {
    const legsRaw: any = await fastify.prisma.$queryRaw`
      SELECT id, ST_AsGeoJSON(route)::json as route_geojson 
      FROM network_legs WHERE id = ANY(${networkLegIds})
    `.catch(() => [])

    legsRaw.forEach((l: any) => {
      networkLegRoutesMap[l.id] = l.route_geojson
    })
  }

  const allStoreIds = [
    ...new Set(
      fleetTransports.flatMap(
        (ft) => ft.manifest?.parcels.map((p) => p.storeId).filter(Boolean) || []
      )
    )
  ]
  const storeCoordsMap: Record<number, { lng: number; lat: number }> = {}
  if (allStoreIds.length > 0) {
    const storesRaw: any = await fastify.prisma.$queryRaw`
      SELECT id, ST_X(location::geometry) as lng, ST_Y(location::geometry) as lat 
      FROM stores WHERE id = ANY(${allStoreIds})
    `.catch(() => [])
    storesRaw.forEach((s: any) => {
      storeCoordsMap[s.id] = { lng: s.lng, lat: s.lat }
    })
  }
  const allCustomerIds = [
    ...new Set(
      fleetTransports.flatMap(
        (ft) =>
          ft.manifest?.parcels.map((p) => p.customerId).filter(Boolean) || []
      )
    )
  ]
  const customerCoordsMap: Record<number, { lng: number; lat: number }> = {}
  if (allCustomerIds.length > 0) {
    const customersRaw: any = await fastify.prisma.$queryRaw`
      SELECT id, ST_X(location::geometry) as lng, ST_Y(location::geometry) as lat 
      FROM customers WHERE id = ANY(${allCustomerIds})
    `.catch(() => [])
    customersRaw.forEach((c: any) => {
      customerCoordsMap[c.id] = { lng: c.lng, lat: c.lat }
    })
  }

  // Fetch Delivery Recipient Location coordinates using PostGIS ST_X and ST_Y
  const allDeliveryParcelIds = [
    ...new Set(
      fleetTransports.flatMap(
        (ft) => ft.delivery?.parcels.map((p) => p.id) || []
      )
    )
  ]
  const recipientCoordsMap: Record<number, { lng: number; lat: number }> = {}
  if (allDeliveryParcelIds.length > 0) {
    const recipientsRaw: any = await fastify.prisma.$queryRaw`
      SELECT id, ST_X(recipient_location::geometry) as lng, ST_Y(recipient_location::geometry) as lat 
      FROM parcels WHERE id = ANY(${allDeliveryParcelIds})
    `.catch(() => [])
    recipientsRaw.forEach((r: any) => {
      recipientCoordsMap[r.id] = { lng: r.lng, lat: r.lat }
    })
  }

  const formattedData = fleetTransports.map((ft) => {
    const formattedManifest = ft.manifest
      ? {
          ...ft.manifest,
          parcels: ft.manifest.parcels.map((p: any) => ({
            ...p,
            store:
              p.storeId && storeCoordsMap[p.storeId]
                ? {
                    ...p.store,
                    location: {
                      coordinates: [
                        storeCoordsMap[p.storeId].lng,
                        storeCoordsMap[p.storeId].lat
                      ]
                    }
                  }
                : null,
            customer:
              p.customerId && customerCoordsMap[p.customerId]
                ? {
                    ...p.customer,
                    location: {
                      coordinates: [
                        customerCoordsMap[p.customerId].lng,
                        customerCoordsMap[p.customerId].lat
                      ]
                    }
                  }
                : null
          }))
        }
      : null

    const destId = ft.networkLeg?.destinationFacilityId
    const formattedDestinationFacility = ft.networkLeg?.destinationFacility
      ? {
          ...ft.networkLeg.destinationFacility,
          location:
            destId && destinationFacilityCoordsMap[destId]
              ? {
                  type: 'Point',
                  coordinates: [
                    destinationFacilityCoordsMap[destId].lng,
                    destinationFacilityCoordsMap[destId].lat
                  ]
                }
              : null
        }
      : null

    const formattedNetworkLeg = ft.networkLeg
      ? {
          ...ft.networkLeg,
          destinationFacility: formattedDestinationFacility,
          route: ft.networkLegId && networkLegRoutesMap[ft.networkLegId] ? networkLegRoutesMap[ft.networkLegId] : null
        }
      : null

    const formattedDelivery = ft.delivery
      ? {
          ...ft.delivery,
          parcels: ft.delivery.parcels.map((p: any) => ({
            ...p,
            recipientLocation:
              recipientCoordsMap[p.id]
                ? {
                    type: 'Point',
                    coordinates: [
                      recipientCoordsMap[p.id].lng,
                      recipientCoordsMap[p.id].lat
                    ]
                  }
                : null
          }))
        }
      : null

    return {
      ...ft,
      manifest: formattedManifest,
      delivery: formattedDelivery,
      networkLeg: formattedNetworkLeg,
      route: formattedNetworkLeg?.route || ft.route, // Make route accessible directly on ft for linehauls
      facilityName: ft.facility.name,
      email: ft.courier?.user.email || '-',
      courierName: ft.courier
        ? `${ft.courier.user.firstName} ${ft.courier.user.lastName}`
        : 'Unassigned',
      vehicleDetail: ft.vehicle
        ? `${ft.vehicle.vehicleProfile.modelName} (${ft.vehicle.plateNumber})`
        : 'Unassigned'
    }
  })

  return formattedData
}

export async function schedules(fastify: FastifyInstance, facilityId: number) {
  const fleetTransports = await fastify.prisma.fleetTransport.findMany({
    where: {
      facilityId
    },
    include: {
      facility: true,
      courier: { include: { user: true } },
      vehicle: { include: { vehicleProfile: true } },
      manifest: true,
      delivery: true
    },
    orderBy: { scheduledTime: 'asc' }
  })

  const formattedData = fleetTransports.map((ft) => {
    return {
      id: ft.id,
      facilityName: ft.facility.name,
      email: ft.courier?.user.email || '-',
      courierName: ft.courier
        ? `${ft.courier.user.firstName} ${ft.courier.user.lastName}`
        : 'Unassigned',
      vehicleDetail: ft.vehicle
        ? `${ft.vehicle.vehicleProfile.modelName} (${ft.vehicle.plateNumber})`
        : 'Unassigned',
      scheduledFor: ft.scheduledFor,
      type: ft.scheduledFor,
      scheduledTime: ft.scheduledTime,
      manifestCodes: ft.manifest?.code,
      manifestStatus: ft.manifest?.status,
      deliveryCode: ft.delivery?.code,
      deliveryStatus: ft.delivery?.status
    }
  })

  return formattedData
}

export async function createFleetTransport(
  fastify: FastifyInstance,
  facilityId?: number
) {
  const fleetTransportTypes = Object.values(FleetTransportType)

  const facilityFilter = facilityId ? { assignedFacilityId: facilityId } : {}
  const vehicleFacilityFilter = facilityId
    ? { assignedFacilityId: facilityId }
    : {}
  const legFacilityFilter = facilityId ? { sourceFacilityId: facilityId } : {}
  const containerFacilityFilter = facilityId
    ? { currentFacilityId: facilityId }
    : {}

  const [couriers, vehicles, legs, containerBarcodes] = await Promise.all([
    fastify.prisma.user.findMany({
      where: { ...facilityFilter, role: UserRole.Courier },
      include: { courier: true }
    }),
    fastify.prisma.physicalVehicle.findMany({
      where: { ...vehicleFacilityFilter, status: CourierStatus.Available },
      include: { vehicleProfile: true }
    }),
    fastify.prisma.networkLeg.findMany({
      where: { ...legFacilityFilter },
      include: { destinationFacility: true }
    }),
    fastify.prisma.containerBarcode.findMany({
      where: {
        status: ContainerStatus.Sealed,
        container: { ...containerFacilityFilter }
      },
      include: { container: { include: { nextFacility: true } } }
    })
  ])

  return { fleetTransportTypes, couriers, vehicles, legs, containerBarcodes }
}

export async function storeFleetTransport(
  handler: FastifyInstance | Prisma.TransactionClient,
  data: any
) {
  const { containerBarcodeIds, ...scheduleData } = data

  const db = 'prisma' in handler ? handler.prisma : handler

  return await db.$transaction(async (tx) => {
    const fleetTransport = await tx.fleetTransport.create({
      data: { ...scheduleData },
      include: { facility: true, networkLeg: true }
    })

    if (containerBarcodeIds && containerBarcodeIds.length > 0) {
      await tx.containerBarcode.updateMany({
        where: { id: { in: containerBarcodeIds } },
        data: { courierScheduleId: fleetTransport.id }
      })
    }

    return fleetTransport
  })
}

export async function showFleetTransport(fastify: FastifyInstance, id: number) {
  const fleetTransport = await fastify.prisma.fleetTransport.findUnique({
    where: { id },
    include: {
      facility: true,
      courier: {
        include: { user: true }
      },
      vehicle: {
        include: { vehicleProfile: true }
      },
      networkLeg: {
        include: {
          sourceFacility: true,
          destinationFacility: true
        }
      },
      manifest: true,
      delivery: true,
      barcodes: true
    }
  })

  if (!fleetTransport) {
    throw { statusCode: 404, message: 'Fleet Transport not found.' }
  }

  return fleetTransport
}

export async function updateFleetTransport(
  fastify: FastifyInstance,
  id: number,
  data: UpdateFleetTransportBody
) {
  const { courierId, vehicleId, networkLegId, scheduledTime, scheduledFor } =
    data

  return await fastify.prisma.fleetTransport.update({
    where: { id },
    data: {
      ...(scheduledFor && { scheduledFor }),
      ...(courierId !== undefined && { courierId: courierId ?? null }),
      ...(vehicleId && { vehicleId }),
      ...(networkLegId !== undefined && { networkLegId: networkLegId ?? null }),
      ...(scheduledTime && { scheduledTime })
    }
  })
}

export async function deleteFleetTransport(
  fastify: FastifyInstance,
  id: number
) {
  return await fastify.prisma.fleetTransport.delete({ where: { id } })
}

export async function dispatchFleetTransport(
  fastify: FastifyInstance,
  id: number
) {
  const fleetTransport = await fastify.prisma.fleetTransport.findUniqueOrThrow({
    where: { id },
    include: {
      vehicle: true,
      courier: { include: { user: true } },
      facility: true,
      manifest: { include: { parcels: true } },
      linehaul: { include: { parcels: true } },
      delivery: { include: { parcels: true } },
      networkLeg: true,
      barcodes: { include: { parcels: true } }
    }
  })

  if (fleetTransport.dispatchedAt) {
    throw Error('Dispatch is already set.')
  }

  if (!fleetTransport.courierId) {
    throw Error(
      'Cannot dispatch as there is no courier assigned to this tranport.'
    )
  }

  if (
    fleetTransport.scheduledFor === FleetTransportType.Linehaul &&
    !fleetTransport.networkLegId
  ) {
    throw Error(
      'Cannot dispatch as there is no selected network leg for this tranport.'
    )
  }

  if (
    fleetTransport.scheduledFor === FleetTransportType.Linehaul &&
    fleetTransport.barcodes.length === 0
  ) {
    throw Error(
      'Cannot dispatch as there is no loaded container barcodes for this tranport.'
    )
  }

  if (
    (fleetTransport.scheduledFor === FleetTransportType.Manifest ||
      fleetTransport.scheduledFor === FleetTransportType.Delivery) &&
    !fleetTransport.route
  ) {
    throw Error('Cannot dispatch as there is no response from the OSRM Route.')
  }

  return await fastify.prisma.$transaction(async (tx) => {
    if (fleetTransport.courierId) {
      const courier = await tx.courier.update({
        where: { id: fleetTransport.courierId },
        data: { status: CourierStatus.Busy }
      })
      await tx.courierLog.create({
        data: { courierId: courier.id, status: CourierStatus.Busy }
      })
    }

    const physicalVehicle = await tx.physicalVehicle.update({
      where: { id: fleetTransport.vehicleId },
      data: { status: PhysicalVehicleStatus.InTransit }
    })
    await tx.physicalVehicleLog.create({
      data: {
        physicalVehicleId: physicalVehicle.id,
        status: PhysicalVehicleStatus.InTransit
      }
    })

    const handler = dispatchHandlers[fleetTransport.scheduledFor]
    if (handler) {
      await handler({ fastify, tx, fleetTransport })
    }

    return await tx.fleetTransport.update({
      where: { id },
      data: { dispatchedAt: new Date() },
      include: {
        vehicle: true,
        courier: true,
        manifest: true,
        linehaul: true,
        delivery: { include: { parcels: true } },
        barcodes: true
      }
    })
  })
}

export async function arriveFleetTransport(
  fastify: FastifyInstance,
  id: number
) {
  const fleetTransport = await fastify.prisma.fleetTransport.findUniqueOrThrow({
    where: { id },
    include: {
      vehicle: true,
      courier: true,
      manifest: { include: { parcels: true } },
      linehaul: { include: { parcels: true } },
      facility: true,
      networkLeg: { include: { destinationFacility: true } }
    }
  })

  if (!fleetTransport.dispatchedAt) {
    throw {
      statusCode: 400,
      message: "Cannot arrive a run that hasn't been dispatched."
    }
  }

  return await fastify.prisma.$transaction(async (tx) => {
    await tx.fleetTransport.update({
      where: { id },
      data: { arrivedAt: new Date() }
    })

    if (fleetTransport.linehaul) {
      await tx.linehaul.update({
        where: { fleetTransportId: fleetTransport.id},
        data: {
          status: LinehaulStatus.Completed
        }
      })
    }

    for (const parcel of fleetTransport.linehaul?.parcels || []) {
      const targetFacilityId = fleetTransport.networkLeg?.destinationFacilityId

      const isDestinationFacility =
        parcel.destinationFacilityId === targetFacilityId

      const targetStatus = isDestinationFacility
        ? ParcelStatus.ArrivedAtDestinationHub
        : ParcelStatus.ArrivedAtHub

      await tx.parcel.update({
        where: { id: parcel.id },
        data: {
          currentFacilityId: targetFacilityId,
          status: targetStatus
        }
      })

      if (targetStatus === ParcelStatus.ArrivedAtDestinationHub) {
        await tx.parcel.update({
          where: { id: parcel.id },
          data: {
            currentSectorId: parcel.destinationSectorId
          }
        })
      }
    }

    return await tx.fleetTransport.findUniqueOrThrow({
      where: { id: fleetTransport.id },
      include: {
        vehicle: true,
        courier: true,
        manifest: { include: { parcels: true } },
        linehaul: { include: { parcels: true } },
        facility: true
      }
    })
  })
}

export async function returnFleetTransport(
  fastify: FastifyInstance,
  id: number
) {
  const fleetTransport = await fastify.prisma.fleetTransport.findUniqueOrThrow({
    where: { id },
    include: {
      vehicle: true,
      courier: true,
      manifest: { include: { parcels: true } },
      delivery: { include: { parcels: true } },
      facility: true
    }
  })

  if (
    fleetTransport.scheduledFor === FleetTransportType.Manifest &&
    fleetTransport.manifest?.status === ManifestStatus.Accumulating
  ) {
    throw {
      statusCode: 400,
      message:
        "Cannot mark Fleet Transport run as returned if it hasn't completed the manifestion yet."
    }
  }

  if (
    fleetTransport.scheduledFor === FleetTransportType.Manifest &&
    !fleetTransport.dispatchedAt
  ) {
    throw {
      statusCode: 400,
      message: "Cannot mark Manifest run as returned if it hasn't dispatched."
    }
  }

  if (
    fleetTransport.scheduledFor === FleetTransportType.Linehaul &&
    !fleetTransport.arrivedAt
  ) {
    throw {
      statusCode: 400,
      message: "Cannot mark Linehaul run as returned if it hasn't arrived."
    }
  }

  if (
    fleetTransport.scheduledFor === FleetTransportType.Delivery &&
    !fleetTransport.dispatchedAt
  ) {
    throw {
      statusCode: 400,
      message: "Cannot mark Delivery run as returned if it hasn't dispatched."
    }
  }

  if (
    !fleetTransport?.arrivedAt &&
    fleetTransport?.scheduledFor === FleetTransportType.Linehaul
  ) {
    throw {
      statusCode: 400,
      message: "Cannot mark as returned if it hasn't arrived."
    }
  }

  return await fastify.prisma.$transaction(async (tx) => {
    await tx.fleetTransport.update({
      where: { id },
      data: { returnedAt: new Date() }
    })

    const parcelIds = fleetTransport.manifest?.parcels.map((p) => p.id)

    if (parcelIds && parcelIds.length) {
      await tx.parcel.updateMany({
        where: { id: { in: parcelIds } },
        data: {
          currentFacilityId: fleetTransport.facilityId,
          status: ParcelStatus.ArrivedAtOriginHub
        }
      })

      await tx.parcelLog.createMany({
        data: parcelIds.map((parcelId) => ({
          parcelId,
          status: ParcelStatus.ArrivedAtOriginHub,
          facilityId: fleetTransport.facilityId,
          description: generateParcelEventDescription({
            status: ParcelStatus.ArrivedAtOriginHub,
            hubName: fleetTransport.facility.name
          })
        }))
      })

      await tx.parcelFacilityPipeline.createMany({
        data: parcelIds.map((parcelId) => ({
          parcelId,
          facilityId: fleetTransport.facilityId,
          status: PipelineStatus.Arrived,
          arrivedAt: new Date()
        })),
        skipDuplicates: true
      })
    }

    return await tx.fleetTransport.findUniqueOrThrow({
      where: { id: fleetTransport.id },
      include: {
        vehicle: true,
        courier: true,
        manifest: { include: { parcels: true } },
        delivery: { include: { parcels: true } },
        facility: true
      }
    })
  })
}

export async function offloadFleetTransport(
  fastify: FastifyInstance,
  id: number
) {
  const fleetTransport = await fastify.prisma.fleetTransport.findUniqueOrThrow({
    where: { id },
    include: {
      facility: true,
      vehicle: true,
      courier: true,
      manifest: { include: { parcels: true } },
      linehaul: { include: { parcels: true } },
      barcodes: true,
      networkLeg: { include: { destinationFacility: true } }
    }
  })

  if (
    !fleetTransport?.dispatchedAt ||
    (!fleetTransport.returnedAt &&
      fleetTransport.scheduledFor === FleetTransportType.Manifest)
  ) {
    throw {
      statusCode: 400,
      message: "Cannot offload a Fleet Transport that hasn't yet dispatched."
    }
  }

  return await fastify.prisma.$transaction(async (tx) => {
    if (fleetTransport.linehaul) {
      await tx.fleetTransport.update({
        where: { id },
        data: {
          offloadedAt: new Date(),
          linehaul: { update: { status: LinehaulStatus.Completed } }
        }
      })

      for (const barcode of fleetTransport.barcodes) {
        await tx.containerBarcode.update({
          where: { id: barcode.id },
          data: { status: ContainerStatus.Delivered }
        })
      }
    } else if (fleetTransport.manifest) {
      await tx.fleetTransport.update({
        where: { id },
        data: {
          offloadedAt: new Date(),
          manifest: { update: { status: ManifestStatus.Completed } }
        }
      })
    }

    const parcelIds = fleetTransport.manifest?.parcels.map((p) => p.id)

    await tx.parcel.updateMany({
      where: { id: { in: parcelIds } },
      data: {
        status: ParcelStatus.Offloaded
      }
    })

    if (parcelIds) {
      for (const parcelId of parcelIds) {
        await tx.parcelLog.create({
          data: {
            parcelId,
            status: ParcelStatus.Offloaded,
            description: generateParcelEventDescription({
              status: ParcelStatus.Offloaded,
              hubName: fleetTransport.facility.name
            })
          }
        })
      }
    }

    const physicalVehicle = await tx.physicalVehicle.update({
      where: { id: fleetTransport.vehicleId },
      data: { status: PhysicalVehicleStatus.Available }
    })

    await tx.physicalVehicleLog.create({
      data: {
        physicalVehicleId: physicalVehicle.id,
        status: PhysicalVehicleStatus.Available
      }
    })

    if (fleetTransport.courierId) {
      await tx.courier.update({
        where: { id: fleetTransport.courierId },
        data: { status: CourierStatus.Available }
      })

      await tx.courierLog.create({
        data: {
          courierId: fleetTransport.courierId,
          status: CourierStatus.Available
        }
      })
    }

    if (
      fleetTransport.scheduledFor === FleetTransportType.Linehaul &&
      fleetTransport.networkLeg
    ) {
      const originFacilityId = fleetTransport.facilityId
      const destinationFacilityId = fleetTransport.networkLeg.destinationFacilityId

      const destFacLoc: any = await tx.$queryRaw`
        SELECT ST_X(location::geometry) as lng, ST_Y(location::geometry) as lat 
        FROM facilities WHERE id = ${destinationFacilityId}
      `.catch(() => [])

      const origFacLoc: any = await tx.$queryRaw`
        SELECT ST_X(location::geometry) as lng, ST_Y(location::geometry) as lat 
        FROM facilities WHERE id = ${originFacilityId}
      `.catch(() => [])

      const destLng = destFacLoc[0]?.lng
      const destLat = destFacLoc[0]?.lat
      const origLng = origFacLoc[0]?.lng
      const origLat = origFacLoc[0]?.lat

      let osrmReturnRouteData = null

      if (destLng && destLat && origLng && origLat) {
        try {
          const osrmRes: any = await fetch(
            `https://router.project-osrm.org/route/v1/driving/${destLng},${destLat};${origLng},${origLat}?overview=full&geometries=geojson`
          ).then((res) => res.json())

          if (osrmRes.routes && osrmRes.routes.length > 0) {
            osrmReturnRouteData = osrmRes.routes[0].geometry
          }
        } catch (err) {
          console.warn('OSRM Return Route calculation failed:', err)
        }
      }

      await storeFleetTransport(tx, {
        facilityId: fleetTransport.facilityId,
        courierId: fleetTransport.courierId,
        vehicleId: fleetTransport.vehicleId,
        networkLegId: null,
        route: osrmReturnRouteData,
        scheduledTime: new Date(),
        scheduledFor: FleetTransportType.Backhaul
      })
    }

    return await tx.fleetTransport.findUniqueOrThrow({
      where: { id: fleetTransport.id },
      include: {
        vehicle: true,
        courier: true,
        manifest: { include: { parcels: true } },
        linehaul: { include: { parcels: true } },
        facility: true
      }
    })
  })
}

export async function departFleetTransport(
  fastify: FastifyInstance,
  id: number
) {
  const schedule = await fastify.prisma.fleetTransport.findUnique({
    where: { id },
    include: {
      facility: true,
      vehicle: true,
      networkLeg: {
        include: { destinationFacility: true }
      },
      manifest: {
        include: {
          parcels: {
            include: { store: true }
          }
        }
      },
      delivery: {
        include: {
          parcels: true
        }
      },
      containerBarcodes: true
    }
  })

  if (!schedule) {
    throw { statusCode: 404, message: 'Schedule not found.' }
  }

  if (schedule.scheduledFor === 'Linehaul') {
    if (!schedule.networkLeg) {
      throw {
        statusCode: 400,
        message: 'Line-Haul schedule must have an assigned Network Leg route.'
      }
    }

    // Get source facility location (Facility A)
    const sourceFacLoc: any = await fastify.prisma.$queryRaw`
          SELECT ST_X(location::geometry) as lng, ST_Y(location::geometry) as lat 
          FROM facilities WHERE id = ${schedule.facilityId}
        `.catch(() => [])

    const srcLng = sourceFacLoc[0]?.lng || 121.04
    const srcLat = sourceFacLoc[0]?.lat || 14.5

    const routeGeoRaw: any = await fastify.prisma.$queryRaw`
          SELECT ST_AsGeoJSON(route)::json as geo FROM network_legs WHERE id = ${schedule.networkLegId}
        `.catch(() => [])

    const routeGeometry = routeGeoRaw[0]?.geo || null

    await fastify.prisma.fleetTransport.update({
      where: { id: schedule.id },
      data: {
        route: routeGeometry,
        dispatchedAt: new Date()
      }
    })

    const masterBagIds = schedule.containerBarcodes.map((b) => b.id)
    if (masterBagIds.length > 0) {
      for (const bagId of masterBagIds) {
        const containerBarcode =
          await fastify.prisma.containerBarcode.findUniqueOrThrow({
            where: { id: bagId },
            include: { parcels: true }
          })
        const inTransitParcels = containerBarcode.parcels

        for (const parcel of inTransitParcels) {
          await fastify.prisma.parcel.update({
            where: { id: parcel.id },
            data: { status: ParcelStatus.DepartedFromOriginHub }
          })

          await fastify.prisma.parcelLog.create({
            data: {
              parcelId: parcel.id,
              status: ParcelStatus.DepartedFromOriginHub,
              description: generateParcelEventDescription({
                status: ParcelStatus.DepartedFromOriginHub,
                hubName: schedule.facility.name
              })
            }
          })

          await fastify.prisma.parcelFacilityPipeline.create({
            data: {
              parcelId: parcel.id,
              facilityId: schedule.facility.id,
              sequenceOrder: 3,
              status: PipelineStatus.Departed
            }
          })

          await fastify.prisma.parcelFacilityPipeline.create({
            data: {
              parcelId: parcel.id,
              facilityId: schedule.networkLeg.destinationFacilityId
            }
          })
        }
      }
    }

    // Record initial vehicle location log at Facility A
    await fastify.prisma.vehicleLocationLog.create({
      data: {
        physicalVehicleId: schedule.vehicleId,
        longitude: srcLng,
        latitude: srcLat,
        speed: 0,
        heading: 0
      }
    })

    return {
      message: 'Line-Haul departure confirmed and transit route loaded!',
      data: {
        status: 'InTransit',
        type: 'Linehaul',
        route: routeGeometry,
        distanceMeters: schedule.networkLeg.distanceMtr || 0,
        durationSeconds: schedule.networkLeg.baseTransitDuration || 0,
        destinationFacility:
          schedule.networkLeg.destinationFacility?.name || 'Destination Hub'
      }
    }
  }

  if (!schedule.manifest && !schedule.delivery) {
    throw {
      statusCode: 404,
      message: 'Schedule must be associated with a Manifest or Delivery.'
    }
  }

  const facilityLoc: any = await fastify.prisma.$queryRaw`
    SELECT ST_X(location::geometry) as lng, ST_Y(location::geometry) as lat 
    FROM facilities WHERE id = ${schedule.facilityId}
  `.catch(() => [])

  const facLng = facilityLoc[0]?.lng || 121.04
  const facLat = facilityLoc[0]?.lat || 14.5

  const isDelivery = !!schedule.delivery
  const parcels = isDelivery
    ? schedule.delivery!.parcels
    : schedule.manifest!.parcels

  const coordsMap: Record<number, { lng: number; lat: number; name?: string }> =
    {}

  if (isDelivery) {
    const parcelIds = parcels.map((p) => p.id)
    if (parcelIds.length > 0) {
      const customersRaw: any = await fastify.prisma.$queryRaw`
            SELECT id, customer_name AS "name", ST_X(customer_location::geometry) as lng, ST_Y(customer_location::geometry) as lat 
            FROM parcels WHERE id = ANY(${parcelIds})
          `.catch(() => [])

      customersRaw.forEach((c: any) => {
        coordsMap[c.id] = { lng: c.lng, lat: c.lat, name: c.name }
      })
    }
  } else {
    const storeIds = [...new Set(parcels.map((p) => p.storeId).filter(Boolean))]
    if (storeIds.length > 0) {
      const storesRaw: any = await fastify.prisma.$queryRaw`
            SELECT id, name, ST_X(location::geometry) as lng, ST_Y(location::geometry) as lat 
            FROM stores WHERE id = ANY(${storeIds})
          `.catch(() => [])

      storesRaw.forEach((s: any) => {
        coordsMap[s.id] = { lng: s.lng, lat: s.lat, name: s.name }
      })
    }
  }

  const coordinatesList = [`${facLng},${facLat}`]
  const stopDetails: any[] = []

  parcels.forEach((p) => {
    const key = isDelivery ? p.id : p.storeId
    if (!key) throw new Error('ParcelKeyNotFound')

    const targetCoord = coordsMap[key]

    if (targetCoord && targetCoord.lng && targetCoord.lat) {
      coordinatesList.push(`${targetCoord.lng},${targetCoord.lat}`)
      stopDetails.push({
        parcelId: p.id,
        trackingNumber: p.trackingNumber,
        ...(isDelivery
          ? { customerName: targetCoord.name }
          : { storeId: p.storeId, storeName: targetCoord.name }),
        lng: targetCoord.lng,
        lat: targetCoord.lat
      })
    }
  })

  coordinatesList.push(`${facLng},${facLat}`)

  let osrmRouteData = null
  try {
    const coordsString = coordinatesList.join(';')
    const osrmRes: any = await fetch(
      `https://router.project-osrm.org/trip/v1/driving/${coordsString}?source=first&roundtrip=true&overview=full&geometries=geojson`
    ).then((res) => res.json())

    if (osrmRes.trips && osrmRes.trips.length > 0) {
      osrmRouteData = osrmRes.trips[0]
    } else if (osrmRes.routes && osrmRes.routes.length > 0) {
      osrmRouteData = osrmRes.routes[0]
    }
  } catch (err) {
    console.warn('OSRM Route calculation skipped/failed:', err)
  }

  await fastify.prisma.fleetTransport.update({
    where: { id: schedule.id },
    data: { route: osrmRouteData ? osrmRouteData.geometry : undefined }
  })

  if (isDelivery && schedule.delivery) {
    await fastify.prisma.delivery.update({
      where: { id: schedule.delivery.id },
      data: { status: 'Loading' }
    })
    await fastify.prisma.deliveryLog.create({
      data: {
        deliveryId: schedule.delivery.id,
        status: 'Loading'
      }
    })
  } else if (schedule.manifest) {
    await fastify.prisma.manifest.update({
      where: { id: schedule.manifest.id },
      data: { status: ManifestStatus.Accumulating }
    })
    await fastify.prisma.manifestLog.create({
      data: {
        manifestId: schedule.manifest.id,
        status: ManifestStatus.Accumulating
      }
    })
  }

  await fastify.prisma.vehicleLocationLog.create({
    data: {
      physicalVehicleId: schedule.vehicleId,
      longitude: facLng,
      latitude: facLat,
      speed: 0,
      heading: 0
    }
  })

  return {
    message: `${isDelivery ? 'Delivery' : 'Manifest'} multi-stop departure confirmed and route calculated!`,
    data: {
      status: isDelivery ? 'Loading' : 'Accumulating',
      route: osrmRouteData ? osrmRouteData.geometry : null,
      distanceMeters: osrmRouteData ? osrmRouteData.distance : 0,
      durationSeconds: osrmRouteData ? osrmRouteData.duration : 0,
      stops: stopDetails,
      facilityCoordinates: { lng: facLng, lat: facLat }
    }
  }
}

export async function recordTelemetryFleetTransport(
  fastify: FastifyInstance,
  id: number,
  data: TelemetryFleetTransportBody
) {
  const { longitude, latitude, speed = 35, heading = 0 } = data

  const schedule = await fastify.prisma.fleetTransport.findUnique({
    where: { id },
    select: { vehicleId: true }
  })

  if (!schedule) {
    throw { statusCode: 404, message: 'Schedule not found.' }
  }

  return await fastify.prisma.vehicleLocationLog.create({
    data: {
      physicalVehicleId: schedule.vehicleId,
      longitude,
      latitude,
      speed,
      heading
    }
  })
}
