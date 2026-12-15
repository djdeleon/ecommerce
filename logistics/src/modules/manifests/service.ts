import {
  FleetTransportType,
  ManifestStatus,
  Prisma,
  ParcelStatus,
  PhysicalVehicleStatus,
  VehicleType
} from '@prisma/client'
import { FastifyInstance } from 'fastify'
import {
  assertManifestTransition,
  generateManifestEventDescription
} from './state-machine.js'
import { CreateManifestBody, UpdateManifestBody } from './schema.js'
import { queueAllocatorManifest } from './utils/queue-allocator.js'
import {
  calculateOsrmRoundtripRoute,
  CoordinatePoint
} from '#modules/routing/service.js'
import { PrismaClient } from '@prisma/client/extension'

export async function generateManifestCode(
  fastify: FastifyInstance
): Promise<string> {
  const today = new Date()
  const year = today.getFullYear()
  const month = String(today.getMonth() + 1).padStart(2, '0')
  const day = String(today.getDate()).padStart(2, '0')

  const datePrefix = `MNF-${year}${month}${day}`

  const countToday = await fastify.prisma.manifest.count({
    where: {
      code: {
        startsWith: datePrefix
      }
    }
  })

  const sequenceNumber = String(countToday + 1).padStart(3, '0')

  return `${datePrefix}-${sequenceNumber}`
}

async function updateAndLogManifest(
  tx: Prisma.TransactionClient,
  manifestId: number,
  newStatus: ManifestStatus
) {
  await tx.manifestLog.create({
    data: {
      manifestId,
      status: newStatus,
      description: generateManifestEventDescription({ status: newStatus }),
      recordedAt: new Date()
    }
  })

  return await tx.manifest.update({
    where: { id: manifestId },
    data: { status: newStatus }
  })
}

// export async function indexManifest(
//   fastify: FastifyInstance,
//   facilityId: number
// ) {
//   console.log({ facilityId })
//   const [facilityRaw]: any[] = await fastify.prisma.$queryRaw`
//     SELECT id, name, code, address, type, parent_id AS "parentId", ST_AsGeoJSON(location)::json AS location
//     FROM facilities WHERE id = ${facilityId}
//   `

//   const sectorsRaw: any[] = await fastify.prisma.$queryRaw`
//     SELECT id, code, facility_id AS "facilityId", ST_AsGeoJSON(zone)::json AS zone
//     FROM sectors WHERE facility_id = ${facilityId}
//   `
//   console.log({ facilityRaw, sectorsRaw })

//   const facility = { ...facilityRaw, sectors: sectorsRaw }
//   const sectorIds = sectorsRaw.map((s) => s.id)
//   console.log({ sectorIds })

//   const sectorAggregates: any[] = await fastify.prisma.$queryRaw`
//     SELECT
//       "origin_sector_id" AS "originSectorId",
//       COUNT(id)::int AS "totalCount",
//       SUM(weight_grams)::int AS "totalWeightGrams",
//       SUM(calculated_cbm)::float AS "totalCbm",
//       SUM(declared_value)::float AS "totalDeclaredValue",
//       array_agg(id) AS "parcelIds"
//     FROM parcels
//     WHERE status = 'ready_for_pickup'::parcel_status
//     AND current_facility_id IS NULL
//     AND origin_sector_id = ANY(${sectorIds})
//     AND manifest_id IS NULL
//     GROUP BY "origin_sector_id"
//   `
//   console.log({ sectorAggregates })

//   const physicalVehicles = await fastify.prisma.physicalVehicle.findMany({
//     where: {
//       assignedFacilityId: facilityId,
//       status: 'Available'
//     },
//     include: { vehicleProfile: true }
//   })

//   const assignedVehicleIds = new Set<number>()
//   const manifestsBySector = sectorAggregates.map((sectorAgg) => {
//     const sectorWeight = sectorAgg.totalWeightGrams ?? 0
//     const sectorVolume = sectorAgg.totalCbm ?? 0

//     const eligibleVehicles = physicalVehicles.filter((vehicle) => {
//       if (assignedVehicleIds.has(vehicle.id)) return false
//       const profile = vehicle.vehicleProfile
//       return (
//         profile.maxWeightCapacityG >= sectorWeight &&
//         profile.maxUsableVolumeCbm >= sectorVolume
//       )
//     })

//     eligibleVehicles.sort(
//       (a, b) =>
//         a.vehicleProfile.maxWeightCapacityG -
//         b.vehicleProfile.maxWeightCapacityG
//     )
//     const selectedVehicle = eligibleVehicles[0] || null

//     if (selectedVehicle) {
//       assignedVehicleIds.add(selectedVehicle.id)
//     }

//     return {
//       originSectorId: sectorAgg.originSectorId,
//       totalCount: sectorAgg.totalCount,
//       totalWeightGrams: sectorWeight,
//       totalCbm: Number(sectorVolume.toFixed(4)),
//       totalDeclaredValue: sectorAgg.totalDeclaredValue,
//       parcelIds: sectorAgg.parcelIds,
//       selectedVehicle
//     }
//   })

//   const pendingParcelsRaw: any[] = await fastify.prisma.$queryRaw`
//     SELECT
//       p.id,
//       p.tracking_number AS "trackingNumber",
//       p.origin_sector_id AS "originSectorId",
//       p.status,
//       p.weight_grams AS "weightGrams",
//       p.calculated_cbm AS "calculatedCbm",
//       s.name AS "storeName",
//       ST_AsGeoJSON(s.location)::json AS "location"
//     FROM parcels p
//     JOIN stores s ON p.store_id = s.id
//     WHERE p.status = 'ready_for_pickup'::parcel_status
//     AND p.current_facility_id IS NULL
//     AND p.origin_facility_id = ${facilityId}
//     AND p.manifest_id IS NULL
//   `

//   const pendingParcels = pendingParcelsRaw.map((p) => ({
//     ...p,
//     location: p.location?.coordinates || null
//   }))

//   return {
//     facility,
//     availableVehicles: physicalVehicles,
//     queue: manifestsBySector,
//     pendingParcels
//   }
// }

export async function indexManifest(
  fastify: FastifyInstance,
  facilityId: number
) {
  const [facilityRaw]: any[] = await fastify.prisma.$queryRaw`
    SELECT id, name, code, address, type, parent_id AS "parentId", ST_AsGeoJSON(location)::json AS location
    FROM facilities WHERE id = ${facilityId}
  `

  const sectorsRaw: any[] = await fastify.prisma.$queryRaw`
    SELECT id, code, facility_id AS "facilityId", ST_AsGeoJSON(zone)::json AS zone
    FROM sectors WHERE facility_id = ${facilityId}
  `

  const facility = { ...facilityRaw, sectors: sectorsRaw }
  const sectorIds = sectorsRaw.map((s) => s.id)

  if (sectorIds.length === 0) {
    return {
      facility,
      availableVehicles: [],
      queue: [],
      pendingParcels: []
    }
  }

  // Fetch available physical vehicles sorted by capacity (smallest first or largest first based on strategy)
  const physicalVehicles = await fastify.prisma.physicalVehicle.findMany({
    where: {
      assignedFacilityId: facilityId,
      status: PhysicalVehicleStatus.Available,
      vehicleProfile: {
        type: VehicleType.Van
      }
    },
    include: { vehicleProfile: true }
  })

  // Sort vehicles by capacity ascending so smaller vehicles are utilized first if appropriate
  physicalVehicles.sort(
    (a, b) =>
      a.vehicleProfile.maxWeightCapacityG - b.vehicleProfile.maxWeightCapacityG
  )

  // Fetch all eligible ReadyForPickup parcels across these sectors, prioritized by FIFO (created_at ASC)
  const eligibleParcelsRaw: any[] = await fastify.prisma.$queryRaw`
    SELECT 
      p.id,
      p.tracking_number AS "trackingNumber",
      p.origin_sector_id AS "originSectorId",
      p.weight_grams AS "weightGrams",
      p.calculated_cbm AS "calculatedCbm",
      p.declared_value AS "declaredValue",
      p.status,
      p.created_at AS "createdAt",
      s.name AS "storeName",
      ST_AsGeoJSON(s.location)::json AS "location"
    FROM parcels p
    JOIN stores s ON p.store_id = s.id
    WHERE p.status = 'ready_for_pickup'::parcel_status
      AND p.current_facility_id IS NULL
      AND p.origin_sector_id = ANY(${sectorIds})
      AND p.manifest_id IS NULL
    ORDER BY p.origin_sector_id ASC, p.created_at ASC
  `

  // Group parcels by sector
  const parcelsBySector: Record<number, any[]> = {}
  eligibleParcelsRaw.forEach((p) => {
    if (!parcelsBySector[p.originSectorId]) {
      parcelsBySector[p.originSectorId] = []
    }
    parcelsBySector[p.originSectorId].push(p)
  })

  const queue = queueAllocatorManifest(parcelsBySector, physicalVehicles)

  const pendingParcels = eligibleParcelsRaw.map((p) => ({
    ...p,
    location: p.location?.coordinates || null
  }))

  return {
    facility,
    availableVehicles: physicalVehicles,
    queue,
    pendingParcels
  }
}

// export async function storeManifest(
//   fastify: FastifyInstance,
//   facilityId: number,
//   data: CreateManifestBody
// ) {
//   const sanitizedCourierId =
//     data.courierId === 0 || !data.courierId ? null : data.courierId
//   const code = await generateManifestCode(fastify)

//   const result = await fastify.prisma.$transaction(async (tx) => {
//     const fleetTransport = await tx.fleetTransport.create({
//       data: {
//         facilityId,
//         courierId: sanitizedCourierId,
//         vehicleId: data.vehicleId,
//         scheduledTime: new Date(data.scheduledTime),
//         scheduledFor: FleetTransportType.Manifest
//       }
//     })

//     const manifest = await tx.manifest.create({
//       data: {
//         sectorId: data.sectorId,
//         fleetTransportId: fleetTransport.id,
//         code,
//         status: ManifestStatus.Scheduled,
//         totalWeight: data.totalWeight,
//         totalCbm: data.totalCbm
//       },
//       include: { parcels: true }
//     })

//     await tx.manifestLog.create({
//       data: {
//         manifestId: manifest.id,
//         status: ManifestStatus.Scheduled,
//         description: generateManifestEventDescription({
//           status: ManifestStatus.Scheduled
//         }),
//         recordedAt: new Date()
//       }
//     })

//     const updatedParcels = await tx.parcel.updateManyAndReturn({
//       where: { id: { in: data.parcelIds } },
//       data: { manifestId: manifest.id }
//     })

//     console.log({ fleetTransport })
//     if (!fleetTransport.route) {
//       const facilityLoc: any = await tx.$queryRaw`
//         SELECT ST_X(location::geometry) as lng, ST_Y(location::geometry) as lat
//         FROM facilities WHERE id = ${facilityId}
//       `.catch(() => [])

//       const facLng = facilityLoc[0]?.lng || 121.04
//       const facLat = facilityLoc[0]?.lat || 14.5

//       console.log({ facLng, facLat })

//       const updatedManifest = await tx.manifest.findUniqueOrThrow({
//         where: { id: manifest.id },
//         include: { parcels: true }
//       })
//       console.log({ updatedManifest })
//       console.log({ updatedParcels })

//       const coordsMap: Record<
//         number,
//         { lng: number; lat: number; name?: string }
//       > = {}

//       const storeIds = [
//         ...new Set(updatedParcels.map((p) => p.storeId).filter(Boolean))
//       ]
//       if (storeIds.length > 0) {
//         const storesRaw: any = await fastify.prisma.$queryRaw`
//             SELECT id, name, ST_X(location::geometry) as lng, ST_Y(location::geometry) as lat
//             FROM stores WHERE id = ANY(${storeIds})
//           `.catch(() => [])

//         storesRaw.forEach((s: any) => {
//           coordsMap[s.id] = { lng: s.lng, lat: s.lat, name: s.name }
//         })
//       }
//       console.log({ storeIds })

//       const coordinatesList: string[] = [`${facLng},${facLat}`]
//       const stopDetails: any[] = []

//       updatedParcels.forEach((p) => {
//         const key = p.storeId
//         if (!key) throw new Error('ParcelKeyNotFound')

//         const targetCoord = coordsMap[key]

//         if (targetCoord && targetCoord.lng && targetCoord.lat) {
//           coordinatesList.push(`${targetCoord.lng},${targetCoord.lat}`)
//           stopDetails.push({
//             parcelId: p.id,
//             trackingNumber: p.trackingNumber,
//             ...{ storeId: p.storeId, storeName: targetCoord.name },
//             lng: targetCoord.lng,
//             lat: targetCoord.lat
//           })
//         }
//       })

//       coordinatesList.push(`${facLng},${facLat}`)
//       console.log({ coordinatesList })
//       const coordsString = coordinatesList.join(';')
//       console.log({ coordsString })

//       let osrmRouteData = null
//       try {
//         const coordsString = coordinatesList.join(';')
//         const osrmRes: any = await fetch(
//           `https://router.project-osrm.org/trip/v1/driving/${coordsString}?source=first&roundtrip=true&overview=full&geometries=geojson`
//         ).then((res) => res.json())
//         console.log({ osrmRes })

//         if (osrmRes.trips && osrmRes.trips.length > 0) {
//           osrmRouteData = osrmRes.trips[0]
//         } else if (osrmRes.routes && osrmRes.routes.length > 0) {
//           osrmRouteData = osrmRes.routes[0]
//         }
//       } catch (err) {
//         console.warn('OSRM Route calculation skipped/failed:', err)
//       }
//       console.log({ osrmRouteData })

//       await fastify.prisma.fleetTransport.update({
//         where: { id: fleetTransport.id },
//         data: { route: osrmRouteData ? osrmRouteData.geometry : undefined }
//       })

//       await fastify.prisma.manifest.update({
//         where: { id: manifest.id },
//         data: { status: ManifestStatus.Accumulating }
//       })
//       await fastify.prisma.manifestLog.create({
//         data: {
//           manifestId: manifest.id,
//           status: ManifestStatus.Accumulating,
//           description: generateManifestEventDescription({
//             status: ManifestStatus.Accumulating
//           })
//         }
//       })
//     }

//     return {
//       manifest,
//       fleetTransport,
//       totalParcels: updatedParcels.length
//     }
//   })

//   return {
//     manifestId: result.manifest.id,
//     code: result.manifest.code,
//     fleetTransportId: result.fleetTransport.id,
//     fleetTransport: result.fleetTransport,
//     totalParcels: result.totalParcels,
//     totalWeight: result.manifest.totalWeight,
//     totalCbm: result.manifest.totalCbm
//   }
// }

export async function storeManifest(
  fastify: FastifyInstance,
  facilityId: number,
  data: CreateManifestBody
) {
  const sanitizedCourierId =
    data.courierId === 0 || !data.courierId ? null : data.courierId
  const code = await generateManifestCode(fastify)

  const txResult = await fastify.prisma.$transaction(async (tx) => {
    const fleetTransport = await tx.fleetTransport.create({
      data: {
        facilityId,
        courierId: sanitizedCourierId,
        vehicleId: data.vehicleId,
        scheduledTime: new Date(data.scheduledTime),
        scheduledFor: FleetTransportType.Manifest
      }
    })

    const manifest = await tx.manifest.create({
      data: {
        sectorId: data.sectorId,
        fleetTransportId: fleetTransport.id,
        code,
        status: ManifestStatus.Scheduled,
        totalWeight: data.totalWeight,
        totalCbm: data.totalCbm,
        totalParcels: data.totalParcels
      }
    })

    await tx.manifestLog.create({
      data: {
        manifestId: manifest.id,
        status: ManifestStatus.Scheduled,
        description: generateManifestEventDescription({
          status: ManifestStatus.Scheduled
        }),
        recordedAt: new Date()
      }
    })

    const updatedParcels = await tx.parcel.updateManyAndReturn({
      where: { id: { in: data.parcelIds } },
      data: { manifestId: manifest.id }
    })

    const facilityLoc: any = await tx.$queryRaw`
      SELECT ST_X(location::geometry) as lng, ST_Y(location::geometry) as lat 
      FROM facilities WHERE id = ${facilityId}
    `.catch(() => [])

    const origin: CoordinatePoint = {
      lng: Number(facilityLoc[0]?.lng) || 121.04,
      lat: Number(facilityLoc[0]?.lat) || 14.5
    }

    const storeIds = [
      ...new Set(
        updatedParcels
          .map((p) => p.storeId)
          .filter((id): id is number => Boolean(id))
      )
    ]

    let stops: CoordinatePoint[] = []
    if (storeIds.length > 0) {
      const storesRaw: any = await tx.$queryRaw`
        SELECT id, ST_X(location::geometry) as lng, ST_Y(location::geometry) as lat 
        FROM stores WHERE id = ANY(${storeIds})
      `.catch(() => [])

      stops = storesRaw
        .filter((s: any) => s.lng != null && s.lat != null)
        .map((s: any) => ({ lng: Number(s.lng), lat: Number(s.lat) }))
    }

    return {
      fleetTransport,
      manifest,
      updatedParcels,
      origin,
      stops
    }
  })

  let finalFleetTransport = txResult.fleetTransport

  if (!finalFleetTransport.route && txResult.stops.length > 0) {
    const osrmRoute = await calculateOsrmRoundtripRoute(
      txResult.origin,
      txResult.stops
    )

    if (osrmRoute?.geometry) {
      finalFleetTransport = await fastify.prisma.fleetTransport.update({
        where: { id: finalFleetTransport.id },
        data: { route: osrmRoute.geometry }
      })
    }
  }

  return {
    manifest: txResult.manifest,
    code: txResult.manifest.code,
    fleetTransportId: finalFleetTransport.id,
    fleetTransport: finalFleetTransport,
    totalParcels: txResult.updatedParcels.length,
    totalWeight: txResult.manifest.totalWeight,
    totalCbm: txResult.manifest.totalCbm
  }
}

export async function showManifest(fastify: FastifyInstance, code: string) {
  const manifest = await fastify.prisma.manifest.findUniqueOrThrow({
    where: { code },
    include: {
      sector: true,
      fleetTransport: {
        include: {
          vehicle: { include: { vehicleProfile: true } },
          courier: { include: { user: true } }
        }
      },
      parcels: true,
      logs: {
        orderBy: { recordedAt: 'desc' }
      }
    }
  })

  return manifest
}

export async function updateManifest(
  fastify: FastifyInstance,
  code: string,
  data: UpdateManifestBody
) {
  const updatedManifest = await fastify.prisma.manifest.update({
    where: { code },
    data: {
      ...(data.status !== undefined && { status: data.status }),
      ...(data.totalWeight !== undefined && {
        totalWeight: data.totalWeight
      }),
      ...(data.totalCbm !== undefined && {
        totalCbm: data.totalCbm
      }),
      ...(data.totalParcels !== undefined && {
        totalParcels: data.totalParcels
      })
    },
    include: {
      fleetTransport: {
        include: { vehicle: true, courier: true }
      }
    }
  })

  return updatedManifest
}

export async function deleteManifest(fastify: FastifyInstance, code: string) {
  const manifest = await fastify.prisma.manifest.findUniqueOrThrow({
    where: { code },
    include: { parcels: true }
  })

  return await fastify.prisma.$transaction(async (tx) => {
    if (manifest.parcels.length > 0) {
      await tx.parcel.updateMany({
        where: { manifestId: manifest.id },
        data: { manifestId: null }
      })
    }

    await tx.manifestLog.deleteMany({
      where: { manifestId: manifest.id }
    })

    const deletedManifest = await tx.manifest.delete({
      where: { code }
    })

    if (manifest.fleetTransportId) {
      await tx.fleetTransport
        .delete({
          where: { id: manifest.fleetTransportId }
        })
        .catch(() => {
          // Ignore if fleet transport is referenced elsewhere or handled separately
        })
    }

    return deletedManifest
  })
}

export async function accumulateManifest(
  fastify: FastifyInstance,
  code: string
) {
  const manifest = await fastify.prisma.manifest.findUniqueOrThrow({
    where: { code },
    include: { parcels: true, fleetTransport: true }
  })

  assertManifestTransition(
    manifest.status,
    ManifestStatus.Accumulating,
    manifest.code
  )

  return await fastify.prisma.$transaction(async (tx) => {
    const updatedManifest = await updateAndLogManifest(
      tx,
      manifest.id,
      ManifestStatus.Accumulating
    )

    return updatedManifest
  })
}

export async function completeManifest(prisma: PrismaClient, code: string) {
  const manifest = await prisma.manifest.findUniqueOrThrow({
    where: { code },
    include: { parcels: true, fleetTransport: true }
  })

  assertManifestTransition(
    manifest.status,
    ManifestStatus.Completed,
    manifest.code
  )

  await prisma.$transaction(async (tx) => {
    return await updateAndLogManifest(tx, manifest.id, ManifestStatus.Completed)
  })
}

export async function cancelManifest(fastify: FastifyInstance, code: string) {
  const manifest = await fastify.prisma.manifest.findUniqueOrThrow({
    where: { code },
    include: { parcels: true, fleetTransport: true }
  })

  assertManifestTransition(
    manifest.status,
    ManifestStatus.Cancelled,
    manifest.code
  )

  return await fastify.prisma.$transaction(async (tx) => {
    const updatedManifest = await updateAndLogManifest(
      tx,
      manifest.id,
      ManifestStatus.Cancelled
    )

    // Unlink or update parcels if they were attached to this cancelled manifest
    if (manifest.parcels.length > 0) {
      const parcelIds = manifest.parcels.map((p) => p.id)

      // Detach parcels from the manifest so they can be re-manifested
      await tx.parcel.updateMany({
        where: { id: { in: parcelIds } },
        data: { manifestId: null }
      })

      for (const parcel of manifest.parcels) {
        await tx.parcelLog.create({
          data: {
            parcelId: parcel.id,
            status: ParcelStatus.ArrivedAtOriginHub,
            description: `Manifest ${manifest.code} was cancelled. Parcel unlinked.`
          }
        })
      }
    }

    return updatedManifest
  })
}
