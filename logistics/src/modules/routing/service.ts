import { Facility } from '@prisma/client'
import { FastifyInstance } from 'fastify'

export async function getFacilityDescendants(
  fastify: FastifyInstance,
  facilityId: number
): Promise<Facility[]> {
  const descendants = await fastify.prisma.$queryRaw<Facility[]>`
    WITH RECURSIVE facility_tree AS (
      SELECT id, name, code, address, location, type, parent_id, created_at, updated_at, 1 as depth
      FROM facilities
      WHERE id = ${facilityId}
      
      UNION ALL
      
      SELECT f.id, f.name, f.code, f.address, f.location, f.type, f.parent_id, f.created_at, f.updated_at, ft.depth + 1
      FROM facilities f
      INNER JOIN facility_tree ft ON f.parent_id = ft.id
    )
    SELECT * FROM facility_tree;
  `

  return descendants
}

export async function getFacilityAscendants(
  fastify: FastifyInstance,
  facilityId: number
): Promise<Array<Facility & { depth: number }>> {
  const ascendants = await fastify.prisma.$queryRaw<
    Array<Facility & { depth: number }>
  >`
    WITH RECURSIVE facility_ascendant_tree AS (
      SELECT id, name, code, address, location, type, parent_id, created_at, updated_at, 1 as depth
      FROM facilities
      WHERE id = ${facilityId}
      
      UNION ALL
      
      SELECT f.id, f.name, f.code, f.address, f.location, f.type, f.parent_id, f.created_at, f.updated_at, fat.depth + 1
      FROM facilities f
      INNER JOIN facility_ascendant_tree fat ON f.id = fat.parent_id
    )
    SELECT * FROM facility_ascendant_tree;
  `

  return ascendants
}

export async function getFacilityRootNode(
  fastify: FastifyInstance,
  facilityId: number
): Promise<Facility | null> {
  const rootNode = await fastify.prisma.$queryRaw<Facility[]>`
    WITH RECURSIVE facility_root_tree AS (
      SELECT id, name, code, address, location, type, parent_id, created_at, updated_at
      FROM facilities
      WHERE id = ${facilityId}
      
      UNION ALL
      
      SELECT f.id, f.name, f.code, f.address, f.location, f.type, f.parent_id, f.created_at, f.updated_at
      FROM facilities f
      INNER JOIN facility_root_tree frt ON f.id = frt.parent_id
    )
    SELECT * FROM facility_root_tree WHERE parent_id IS NULL LIMIT 1;
  `

  return rootNode[0] || null
}

export type NetworkPathHop = {
  current_facility_id: number
  next_facility_id: number
  lane_code: string
  path: number[]
  hop_count: number
}

export async function getInterRootNetworkPath(
  fastify: FastifyInstance,
  senderFacilityId: number,
  recipientFacilityId: number
): Promise<NetworkPathHop[]> {
  const routePath = await fastify.prisma.$queryRaw<NetworkPathHop[]>`
    WITH RECURSIVE 
    sender_root AS (
      WITH RECURSIVE ascendants AS (
        SELECT id, parent_id FROM facilities WHERE id = ${senderFacilityId}
        UNION ALL
        SELECT f.id, f.parent_id FROM facilities f INNER JOIN ascendants a ON f.id = a.parent_id
      )
      SELECT id FROM ascendants WHERE parent_id IS NULL LIMIT 1
    ),
    recipient_root AS (
      WITH RECURSIVE ascendants AS (
        SELECT id, parent_id FROM facilities WHERE id = ${recipientFacilityId}
        UNION ALL
        SELECT f.id, f.parent_id FROM facilities f INNER JOIN ascendants a ON f.id = a.parent_id
      )
      SELECT id FROM ascendants WHERE parent_id IS NULL LIMIT 1
    ),
    network_path AS (
      -- Anchor: Start at sender's root
      SELECT 
        nl.source_facility_id AS current_facility_id,
        nl.destination_facility_id AS next_facility_id,
        nl.lane_code,
        ARRAY[nl.source_facility_id, nl.destination_facility_id] AS path,
        1 AS hop_count
      FROM network_legs nl
      JOIN sender_root sr ON nl.source_facility_id = sr.id
      -- Ensure source is strictly a root node (parent_id IS NULL)
      JOIN facilities src_f ON nl.source_facility_id = src_f.id AND src_f.parent_id IS NULL

      UNION ALL

      -- Recursive: Step horizontally across network legs
      SELECT 
        nl.source_facility_id,
        nl.destination_facility_id,
        nl.lane_code,
        np.path || nl.destination_facility_id,
        np.hop_count + 1
      FROM network_legs nl
      JOIN network_path np ON nl.source_facility_id = np.next_facility_id
      -- Ensure destination is strictly a root node (parent_id IS NULL)
      JOIN facilities dest_f ON nl.destination_facility_id = dest_f.id AND dest_f.parent_id IS NULL
      WHERE np.hop_count < 15
    )
    SELECT * FROM network_path;
  `

  return routePath
}

export async function getNextFacilityCode(
  currentFacilityCode: string,
  routingPipeline: string
): Promise<string | null> {
  const stops = routingPipeline.split(' > ')
  const currentIndex = stops.indexOf(currentFacilityCode)

  if (currentIndex === -1 || currentIndex >= stops.length - 1) {
    return null
  }

  return stops[currentIndex + 1]
}

export async function getNextFacility(
  fastify: FastifyInstance,
  currentFacilityCode: string,
  routingPipeline: string
) {
  const nextCode = await getNextFacilityCode(
    currentFacilityCode,
    routingPipeline
  )

  if (!nextCode) {
    return null
  }

  return await fastify.prisma.facility.findFirst({
    where: { code: nextCode }
  })
}

export async function calculateRoutingPipeline(
  fastify: FastifyInstance,
  senderFacilityId: number,
  recipientFacilityId: number
): Promise<string> {
  const senderRoot = await getFacilityRootNode(fastify, senderFacilityId)
  const recipientRoot = await getFacilityRootNode(fastify, recipientFacilityId)

  if (!senderRoot || !recipientRoot) {
    throw new Error(
      'Could not resolve root nodes for routing pipeline calculation.'
    )
  }

  // ==========================================
  // VERTICAL SEARCH: Same Root Node
  // ==========================================
  if (senderRoot.id === recipientRoot.id) {
    const senderAscendants = await getFacilityAscendants(
      fastify,
      senderFacilityId
    )
    const recipientAscendants = await getFacilityAscendants(
      fastify,
      recipientFacilityId
    )

    const senderAscendantCodes = senderAscendants.map((asc) => asc.code)
    const recipientAscendantCodes = recipientAscendants
      .map((asc) => asc.code)
      .sort((a, b) => b.localeCompare(a))

    const senderPath = senderAscendantCodes
    const recipientPath = recipientAscendantCodes.slice(1)

    return [...senderPath, ...recipientPath].join(' > ')
  }

  // ==========================================
  // HORIZONTAL SEARCH: Different Root Nodes
  // ==========================================
  const networkPath = await getInterRootNetworkPath(
    fastify,
    senderFacilityId,
    recipientFacilityId
  )

  if (!networkPath || networkPath.length === 0) {
    throw new Error(
      'No valid network route found between different root nodes.'
    )
  }

  const allFacilityIds = [
    senderFacilityId,
    ...networkPath.flatMap((hop) => [
      hop.current_facility_id,
      hop.next_facility_id
    ]),
    recipientFacilityId
  ]
  const uniqueFacilityIds = [...new Set(allFacilityIds)]

  const senderAscendants = await getFacilityAscendants(
    fastify,
    senderFacilityId
  )
  const recipientAscendants = await getFacilityAscendants(
    fastify,
    recipientFacilityId
  )

  const senderPathCodes = senderAscendants.map((asc) => asc.code)
  const recipientPathCodes = recipientAscendants
    .map((asc) => asc.code)
    .reverse()

  const intermediateIds = uniqueFacilityIds.filter(
    (id) =>
      id !== senderRoot.id &&
      id !== recipientRoot.id &&
      id !== senderFacilityId &&
      id !== recipientFacilityId
  )

  const intermediateFacilities = await fastify.prisma.facility.findMany({
    where: { id: { in: intermediateIds } },
    select: { id: true, code: true }
  })

  const combinedPipeline = [
    ...senderPathCodes,
    ...intermediateFacilities.map((f) => f.code),
    ...recipientPathCodes
  ]

  return [...new Set(combinedPipeline)].join(' > ')
}

export type CoordinatePoint = {
  lng: number
  lat: number
}

export type OsrmTripResult = {
  geometry: any
  distance: number
  duration: number
  waypoints: any[]
} | null

function normalizeLngLat(lng: number, lat: number): CoordinatePoint {
  // Valid latitude is [-90, 90]. Also catches swapped Philippine coordinates (lat ~4..22, lng ~116..127)
  if (
    Math.abs(lat) > 90 ||
    (lng >= 4 && lng <= 22 && lat >= 116 && lat <= 127)
  ) {
    return { lng: lat, lat: lng }
  }
  return { lng, lat }
}

export async function calculateOsrmRoundtripRoute(
  origin: CoordinatePoint,
  stops: CoordinatePoint[]
): Promise<OsrmTripResult> {
  if (stops.length === 0) return null

  const normalizedOrigin = normalizeLngLat(origin.lng, origin.lat)
  const normalizedStops = stops.map((s) => normalizeLngLat(s.lng, s.lat))

  // Deduplicate identical consecutive or repeated coordinates
  const uniqueStopStrings = [
    ...new Set(normalizedStops.map((s) => `${s.lng},${s.lat}`))
  ]

  const coordsString = [
    `${normalizedOrigin.lng},${normalizedOrigin.lat}`,
    ...uniqueStopStrings
  ].join(';')

  try {
    const response = await fetch(
      `https://router.project-osrm.org/trip/v1/driving/${coordsString}?source=first&roundtrip=true&overview=full&geometries=geojson`
    )
    const osrmRes: any = await response.json()

    if (osrmRes.code === 'Ok' && osrmRes.trips?.length > 0) {
      const bestTrip = osrmRes.trips[0]
      return {
        geometry: bestTrip.geometry,
        distance: bestTrip.distance,
        duration: bestTrip.duration,
        waypoints: osrmRes.waypoints || []
      }
    }

    console.warn('OSRM returned non-Ok response:', osrmRes)
    return null
  } catch (err) {
    console.warn('OSRM Route calculation skipped/failed:', err)
    return null
  }
}
