import {
  getAvailablePhysicalVehicles,
  getFacilitySectorsWithGeo,
  getFacilityWithGeo
} from '#modules/deliveries/service.js'
import { queueAllocatorDelivery } from '#modules/deliveries/utils/queue-allocator.js'
import { calculateRoutingPipeline } from '#modules/routing/service.js'
import { FastifyInstance } from 'fastify'

export interface TransitMetrics {
  totalDistanceMtr: number
  totalTransitSeconds: number
  totalTransitHours: number
}

export async function calculateTransitMetrics(
  fastify: FastifyInstance,
  routingPipeline: string
): Promise<TransitMetrics> {
  if (!routingPipeline) {
    return { totalDistanceMtr: 0, totalTransitSeconds: 0, totalTransitHours: 0 }
  }

  const stops = routingPipeline.split(' > ').map((s) => s.trim())
  let totalDistanceMtr = 0
  let totalTransitSeconds = 0

  for (let i = 0; i < stops.length - 1; i++) {
    const sourceCode = stops[i]
    const destinationCode = stops[i + 1]

    // Query the directed NetworkLeg edge between source and destination facilities
    const networkLeg = await fastify.prisma.networkLeg.findFirst({
      where: {
        sourceFacility: { code: sourceCode },
        destinationFacility: { code: destinationCode }
      },
      select: {
        distanceMtr: true,
        baseTransitDuration: true
      }
    })

    if (networkLeg) {
      totalDistanceMtr += networkLeg.distanceMtr
      totalTransitSeconds += networkLeg.baseTransitDuration
    } else {
      throw new Error(
        `Missing network leg between ${sourceCode} and ${destinationCode}`
      )
    }
  }

  const totalTransitHours = totalTransitSeconds / 3600

  return {
    totalDistanceMtr,
    totalTransitSeconds,
    totalTransitHours
  }
}

export async function generateTransitMatrix(fastify: FastifyInstance) {
  const facilities = await fastify.prisma.facility.findMany({
    where: {
      children: { none: {} }
    }
  })

  console.log(
    `[TransitMatrix] Generating matrix for ${facilities.length} endpoints...`
  )

  for (const source of facilities) {
    for (const destination of facilities) {
      if (source.id === destination.id) continue

      try {
        const routingPipeline = await calculateRoutingPipeline(
          fastify,
          source.id,
          destination.id
        )

        const metrics = await calculateTransitMetrics(fastify, routingPipeline)

        await fastify.prisma.transitMatrix.upsert({
          where: {
            originFacilityId_destinationFacilityId: {
              originFacilityId: source.id,
              destinationFacilityId: destination.id
            }
          },
          update: {
            routingPipeline,
            totalDistanceMtr: metrics.totalDistanceMtr,
            totalTransitSeconds: metrics.totalTransitSeconds
          },
          create: {
            originFacilityId: source.id,
            destinationFacilityId: destination.id,
            routingPipeline,
            totalDistanceMtr: metrics.totalDistanceMtr,
            totalTransitSeconds: metrics.totalTransitSeconds
          }
        })
      } catch {
        // Silently skip pairs that do not have a valid routing path or missing legs
        continue
      }
    }
  }

  console.log('[TransitMatrix] Matrix generation complete!')
}

export async function queueAllocatorLineHaul(
  fastify: FastifyInstance,
  facilityId: number
) {
  const facilityRaw = await getFacilityWithGeo(fastify, facilityId)

  const sectorsRaw = await getFacilitySectorsWithGeo(fastify, facilityId)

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
  const physicalVehicles = await getAvailablePhysicalVehicles(
    fastify,
    facilityId
  )

  // Sort vehicles by capacity ascending so smaller vehicles (e.g. Motorcycles) are utilized first
  physicalVehicles.sort(
    (a, b) =>
      a.vehicleProfile.maxWeightCapacityG - b.vehicleProfile.maxWeightCapacityG
  )

  // Fetch all eligible parcels for delivery across these sectors, prioritized by FIFO (created_at ASC)
  const eligibleParcelsRaw: any[] = await fastify.prisma.$queryRaw`
      SELECT 
        p.id,
        p.tracking_number AS "trackingNumber",
        p.destination_sector_id AS "destinationSectorId",
        p.weight_grams AS "weightGrams",
        p.calculated_cbm AS "calculatedCbm",
        p.declared_value AS "declaredValue",
        p.status,
        p.created_at AS "createdAt",
        p.recipient_name AS "customerName",
        ST_AsGeoJSON(p.recipient_location)::json AS "location"
      FROM parcels p
      WHERE p.status = 'bagged'::parcel_status
        AND p.current_facility_id = ${facilityId}
        AND p.manifest_id IS NOT NULL
    `

  // Group parcels by destination sector
  const parcelsBySector: Record<number, any[]> = {}
  eligibleParcelsRaw.forEach((p) => {
    if (!parcelsBySector[p.destinationSectorId]) {
      parcelsBySector[p.destinationSectorId] = []
    }
    parcelsBySector[p.destinationSectorId].push(p)
  })

  const queue = queueAllocatorDelivery(parcelsBySector, physicalVehicles)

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
