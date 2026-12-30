import {
  FleetTransportType,
  ManifestStatus,
  Prisma,
  ParcelStatus,
  PhysicalVehicleStatus,
  VehicleType,
  UserRole
} from '@prisma/client'
import { FastifyInstance } from 'fastify'
import {
  assertManifestTransition,
  generateManifestEventDescription
} from './state-machine.js'
import {
  AllocateManifestBody,
  CreateManifestBody,
  UpdateManifestBody
} from './schema.js'
import {
  calculateOsrmRoundtripRoute,
  CoordinatePoint
} from '#modules/routing/service.js'
import { allocateParcels } from '#modules/parcels/utils/allocate-parcels.js'

export async function generateManifestCode(
  handler: Prisma.TransactionClient | FastifyInstance
): Promise<string> {
  const db = 'prisma' in handler ? handler.prisma : handler

  const today = new Date()
  const year = today.getFullYear()
  const month = String(today.getMonth() + 1).padStart(2, '0')
  const day = String(today.getDate()).padStart(2, '0')

  const datePrefix = `MNF-${year}${month}${day}`

  const countToday = await db.manifest.count({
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

// export async function indexManifest(
//   fastify: FastifyInstance,
//   facilityId: number
// ) {
//   const [facilityRaw]: any[] = await fastify.prisma.$queryRaw`
//     SELECT id, name, code, address, type, parent_id AS "parentId", ST_AsGeoJSON(location)::json AS location
//     FROM facilities WHERE id = ${facilityId}
//   `

//   const sectorsRaw: any[] = await fastify.prisma.$queryRaw`
//     SELECT id, code, facility_id AS "facilityId", ST_AsGeoJSON(zone)::json AS zone
//     FROM sectors WHERE facility_id = ${facilityId}
//   `

//   const facility = { ...facilityRaw, sectors: sectorsRaw }
//   const sectorIds = sectorsRaw.map((s) => s.id)

//   if (sectorIds.length === 0) {
//     return {
//       facility,
//       availableVehicles: [],
//       queue: [],
//       pendingParcels: []
//     }
//   }

//   // Fetch available physical vehicles sorted by capacity (smallest first or largest first based on strategy)
//   const physicalVehicles = await fastify.prisma.physicalVehicle.findMany({
//     where: {
//       assignedFacilityId: facilityId,
//       status: PhysicalVehicleStatus.Available,
//       vehicleProfile: {
//         type: VehicleType.Van
//       }
//     },
//     include: { vehicleProfile: true }
//   })

//   // Sort vehicles by capacity ascending so smaller vehicles are utilized first if appropriate
//   physicalVehicles.sort(
//     (a, b) =>
//       a.vehicleProfile.maxWeightCapacityG - b.vehicleProfile.maxWeightCapacityG
//   )

//   // Fetch all eligible ReadyForPickup parcels across these sectors, prioritized by FIFO (created_at ASC)
//   const eligibleParcelsRaw: any[] = await fastify.prisma.$queryRaw`
//     SELECT
//       p.id,
//       p.tracking_number AS "trackingNumber",
//       p.origin_sector_id AS "originSectorId",
//       p.weight_grams AS "weightGrams",
//       p.calculated_cbm AS "calculatedCbm",
//       p.declared_value AS "declaredValue",
//       p.status,
//       p.created_at AS "createdAt",
//       s.name AS "storeName",
//       ST_AsGeoJSON(s.location)::json AS "location"
//     FROM parcels p
//     JOIN stores s ON p.store_id = s.id
//     WHERE p.status = 'ready_for_pickup'::parcel_status
//       AND p.current_facility_id IS NULL
//       AND p.origin_sector_id = ANY(${sectorIds})
//       AND p.manifest_id IS NULL
//     ORDER BY p.origin_sector_id ASC, p.created_at ASC
//   `

//   // Group parcels by sector
//   const parcelsBySector: Record<number, any[]> = {}
//   eligibleParcelsRaw.forEach((p) => {
//     if (!parcelsBySector[p.originSectorId]) {
//       parcelsBySector[p.originSectorId] = []
//     }
//     parcelsBySector[p.originSectorId].push(p)
//   })

//   const queue = queueAllocatorManifest(parcelsBySector, physicalVehicles)

//   const pendingParcels = eligibleParcelsRaw.map((p) => ({
//     ...p,
//     location: p.location?.coordinates || null
//   }))

//   return {
//     facility,
//     availableVehicles: physicalVehicles,
//     queue,
//     pendingParcels
//   }
// }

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

export interface FacilitySectorParcelResult {
  facility: {
    id: number
    name: string
    code: string
    address: string
    type: string
    parentId: number | null
    location: object
  }
  sectors: Array<{
    id: number
    code: string
    parcels: Array<{
      id: number
      trackingNumber: string
      status: string
      location: object
    }>
  }>
}

export async function getFacilityWithSectorsAndParcels(
  fastify: FastifyInstance,
  facilityId: number
) {
  const [result] = await fastify.prisma.$queryRaw<
    Array<FacilitySectorParcelResult>
  >`
    SELECT 
      json_build_object(
        'id', f.id,
        'name', f.name,
        'code', f.code,
        'address', f.address,
        'type', f.type,
        'parentId', f.parent_id,
        'location', ST_AsGeoJSON(f.location)::json
      ) AS facility,
      COALESCE(
        json_agg(
          json_build_object(
            'id', s.id,
            'code', s.code,
            'zone', ST_AsGeoJSON(s.zone)::json,
            'barangays', COALESCE(
              (
                SELECT json_agg(
                  json_build_object(
                    'id', b.id,
                    'name', b.name,
                    'stores', COALESCE(
                      (
                        SELECT json_agg(
                          json_build_object(
                            'id', st.id,
                            'name', st.name,
                            'location', ST_AsGeoJSON(st.location)::json,
                            'parcels', COALESCE(
                              (
                                SELECT json_agg(
                                  json_build_object(
                                    'id', p.id,
                                    'trackingNumber', p.tracking_number,
                                    'status', p.status::text,
                                    'weightGrams', p.weight_grams,
                                    'declaredValue', p.declared_value,
                                    'originLocation', ST_AsGeoJSON(st.location)::json
                                  )
                                )
                                FROM parcels p
                                WHERE p.store_id = st.id
                                  AND p.manifest_id IS null
                                  AND p.status = 'ready_for_pickup'::parcel_status
                              ),
                              '[]'
                            )
                          )
                        )
                        FROM stores st
                        WHERE st.barangay_id = b.id
                      ),
                      '[]'
                    ),
                    'customers', COALESCE(
                      (
                        SELECT json_agg(
                          json_build_object(
                            'id', c.id,
                            'location', ST_AsGeoJSON(c.location)::json,
                            'parcels', COALESCE(
                              (
                                SELECT json_agg(
                                  json_build_object(
                                    'id', p.id,
                                    'trackingNumber', p.tracking_number,
                                    'status', p.status::text,
                                    'weightGrams', p.weight_grams,
                                    'declaredValue', p.declared_value,
                                    'originLocation', ST_AsGeoJSON(c.location)::json
                                  )
                                )
                                FROM parcels p
                                WHERE p.customer_id = c.id
                                  AND p.manifest_id IS null
                                  AND p.status = 'ready_for_pickup'::parcel_status
                              ),
                              '[]'
                            )
                          )
                        )
                        FROM customers c
                        WHERE c.barangay_id = b.id
                      ),
                      '[]'
                    )
                  )
                )
                FROM barangays b
                WHERE b.sector_id = s.id
              ),
              '[]'
            )
          )
        ) FILTER (WHERE s.id IS NOT NULL),
        '[]'
      ) AS sectors
    FROM facilities f
    LEFT JOIN sectors s ON f.id = s.facility_id
    WHERE f.id = ${facilityId}
    GROUP BY f.id, f.name, f.code, f.address, f.type, f.parent_id, f.location
  `

  return result || null
}

export async function indexManifest(
  fastify: FastifyInstance,
  facilityId: number
) {
  const facility = await getFacilityWithSectorsAndParcels(fastify, facilityId)

  if (!facility) {
    throw new Error(`Facility with ID ${facilityId} not found.`)
  }

  const sectorIds = facility.sectors.map((s) => s.id)

  const manifests = await fastify.prisma.manifest.findMany({
    where: { sectorId: { in: sectorIds } }
  })

  return {
    facility,
    manifests
  }
}

export async function createManifest(
  fastify: FastifyInstance,
  facilityId: number
) {
  const facility = await fastify.prisma.facility.findUniqueOrThrow({
    where: { id: facilityId },
    include: {
      sectors: true,
      vehicles: {
        where: {
          status: PhysicalVehicleStatus.Available,
          vehicleProfile: { type: VehicleType.Motorcycle }
        }
      },
      users: {
        where: { assignedFacilityId: facilityId, role: UserRole.Courier },
        include: { courier: true }
      }
    }
  })

  return {
    sectors: facility.sectors,
    availableMotorcycles: facility.vehicles,
    availableCouriers: facility.users
  }
}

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

    const metric = await tx.parcel.aggregate({
      where: { id: { in: data.parcelIds } },
      _sum: { weightGrams: true, calculatedCbm: true, declaredValue: true }
    })
    const totalWeightGrams = metric._sum.weightGrams ?? 0
    const totalVolumeCbm = metric._sum.calculatedCbm ?? 0
    const totalDeclaredValue = metric._sum.declaredValue ?? 0

    const manifest = await tx.manifest.create({
      data: {
        sectorId: data.sectorId,
        fleetTransportId: fleetTransport.id,
        code,
        status: ManifestStatus.Scheduled,
        totalWeightGrams,
        totalVolumeCbm,
        totalDeclaredValue,
        totalParcels: data.parcelIds.length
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

    const customerIds = [
      ...new Set(
        updatedParcels
          .map((p) => p.customerId)
          .filter((id): id is number => Boolean(id))
      )
    ]

    const stops: CoordinatePoint[] = []

    if (storeIds.length > 0) {
      const storesRaw: any = await tx.$queryRaw`
        SELECT id, ST_X(location::geometry) as lng, ST_Y(location::geometry) as lat 
        FROM stores WHERE id = ANY(${storeIds})
      `.catch(() => [])

      const storeStops = storesRaw
        .filter((s: any) => s.lng != null && s.lat != null)
        .map((s: any) => ({ lng: Number(s.lng), lat: Number(s.lat) }))

      stops.push(...storeStops)
    }

    if (customerIds.length > 0) {
      const customersRaw: any = await tx.$queryRaw`
        SELECT id, ST_X(location::geometry) as lng, ST_Y(location::geometry) as lat 
        FROM customers WHERE id = ANY(${customerIds})
      `.catch(() => [])

      const customerStops = customersRaw
        .filter((c: any) => c.lng != null && c.lat != null)
        .map((c: any) => ({ lng: Number(c.lng), lat: Number(c.lat) }))

      stops.push(...customerStops)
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
    ...txResult.manifest,
    fleetTransport: finalFleetTransport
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
  return await fastify.prisma.manifest.update({
    where: { code },
    data: {
      ...(data.status !== undefined && { status: data.status }),
      ...(data.totalWeightGrams !== undefined && {
        totalWeightGrams: data.totalWeightGrams
      }),
      ...(data.totalVolumeCbm !== undefined && {
        totalVolumeCbm: data.totalVolumeCbm
      }),
      ...(data.totalDeclaredValue !== undefined && {
        totalDeclaredValue: data.totalDeclaredValue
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

export async function completeManifest(
  handler: Prisma.TransactionClient | FastifyInstance,
  code: string
) {
  const db = 'prisma' in handler ? handler.prisma : handler

  const manifest = await db.manifest.findUniqueOrThrow({
    where: { code },
    include: { parcels: true, fleetTransport: true }
  })

  assertManifestTransition(
    manifest.status,
    ManifestStatus.Completed,
    manifest.code
  )

  const totalParcels = await db.parcel.aggregate({
    where: { manifestId: manifest.id },
    _count: { id: true }
  })
  const totalPickedUpParcels = await db.parcel.aggregate({
    where: { manifestId: manifest.id, status: ParcelStatus.PickedUp },
    _count: { id: true }
  })
  const remainingParcels =
    totalParcels._count.id - totalPickedUpParcels._count.id
  if (remainingParcels > 0) {
    const error = new Error(
      `Delivery cannot be completed. There are ${remainingParcels} parcels left...`
    ) as Error & { statusCode: number }
    error.statusCode = 400
    throw error
  }

  return await db.$transaction(async (tx) => {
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

export async function allocateManifest(
  fastify: FastifyInstance,
  facilityId: number,
  body: AllocateManifestBody
) {
  const { sectorId, vehicleId } = body

  return await fastify.prisma.$transaction(async (tx) => {
    const sectorParcels = await tx.sector.findUniqueOrThrow({
      where: { id: sectorId, facilityId },
      include: {
        originParcels: { where: { status: ParcelStatus.ReadyForPickup } }
      }
    })
    const { originParcels, ...sector } = sectorParcels

    const motorcycle = await tx.physicalVehicle.findUniqueOrThrow({
      where: { id: vehicleId, assignedFacilityId: facilityId },
      include: { vehicleProfile: true }
    })

    const {
      totalWeightGrams,
      totalVolumeCbm,
      totalDeclaredValue,
      totalParcels,
      allocatedParcels
    } = allocateParcels(originParcels, motorcycle)

    const maxWeight = motorcycle.vehicleProfile.maxWeightCapacityG
    const maxVolume =
      motorcycle.vehicleProfile.maxUsableVolumeCbm *
      (motorcycle.vehicleProfile.allocationVolumeTarget ?? 1.0)

    const weightPercentage = (totalWeightGrams / maxWeight) * 100
    const volumePercentage = (totalVolumeCbm / maxVolume) * 100
    const maxPercentage = Math.max(weightPercentage, volumePercentage)

    let thresholdStatus: 'PARTIAL' | 'FULL' = 'PARTIAL'
    if (maxPercentage >= 100) {
      thresholdStatus = 'FULL'
    } else if (maxPercentage >= 85) {
      thresholdStatus = 'PARTIAL' // or close to full
    }

    const totalWeightKg = totalWeightGrams / 1000
    const totalMaxWeightKg = maxWeight / 1000

    const displayBar = `${totalWeightKg.toLocaleString()}kg / ${totalMaxWeightKg.toLocaleString()}kg (${maxPercentage.toFixed(1)}%)`

    return {
      status: thresholdStatus,
      metrics: {
        totalWeightGrams,
        maxWeightCapacityG: maxWeight,
        currentCbm: Number(totalVolumeCbm.toFixed(4)),
        maxCbm: Number(maxVolume.toFixed(4)),
        utilizationPercentage: Number(maxPercentage.toFixed(1))
      },
      sector,
      totalParcels,
      totalDeclaredValue,
      displayBar,
      parcels: allocatedParcels
    }
  })
}
