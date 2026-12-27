import {
  FleetTransportType,
  CourierStatus,
  FacilityType,
  UserRole,
  PhysicalVehicleStatus,
  ContainerStatus,
  PrismaClient
} from '@prisma/client'
import { FastifyInstance } from 'fastify'
import { facilityTypeMap } from './facility-type-map.js'
import {
  AssignCourierData,
  CreateFacilityBody,
  UpdateFacilityBody
} from './schema.js'

export async function generateCode(
  prisma: PrismaClient,
  type: FacilityType,
  name: string
) {
  if (type === FacilityType.MegaGateway) {
    return await generateMegaGatewayCode(
      prisma,
      type,
      generateFacilityCode(name)
    )
  } else if (type === FacilityType.DistributionCenter) {
    return await generateDistributionCenterCode(
      prisma,
      type,
      generateFacilityCode(name)
    )
  } else {
    return await generateLocalBranchCode(
      prisma,
      type,
      generateFacilityCode(name)
    )
  }
}

function generateFacilityCode(name: string): string {
  const clean = name
    .replace(/(province of|city of|municipality of)/gi, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .trim()
    .toUpperCase()
  return clean.substring(0, 3)
}

async function generateMegaGatewayCode(
  prisma: PrismaClient,
  type: FacilityType,
  code: string
): Promise<string> {
  const count = await prisma.facility.count({
    where: { type }
  })

  const sequence = String(count + 1).padStart(2, '0')
  return `GW-${code}-${sequence}` // ➔ GW-NCR-01
}

async function generateDistributionCenterCode(
  prisma: PrismaClient,
  type: FacilityType,
  code: string
): Promise<string> {
  const count = await prisma.facility.count({
    where: { type }
  })

  const sequence = String(count + 1).padStart(2, '0')
  return `DC-${code}-${sequence}` // ➔ DC-R03-BUL-01
}

async function generateLocalBranchCode(
  prisma: PrismaClient,
  type: FacilityType,
  code: string
): Promise<string> {
  const count = await prisma.facility.count({
    where: { type }
  })

  // Branches use 4-digit serial ranges starting at 1001 for enterprise scannability
  const sequence = 1001 + count
  return `BR-${code}-${sequence}` // ➔ BR-SJD-1001
}

export async function indexFacility(fastify: FastifyInstance) {
  const facilities = await fastify.prisma.facility.findMany()

  return {
    facilities,
    facilityTypes: Object.values(FacilityType)
  }
}

export async function getFacilityCouriers(
  fastify: FastifyInstance,
  id: number
) {
  return await fastify.prisma.user.findMany({
    where: { assignedFacilityId: id, role: UserRole.Courier },
    include: { courier: true }
  })
}

interface FacilityInsertRow {
  id: number
  name: string
  type: string
  code: string
  address: string
  parent_id: number | null
}

export async function storeFacility(
  fastify: FastifyInstance,
  data: CreateFacilityBody
) {
  const facilityType = facilityTypeMap[data.type as FacilityType]
  const facilityCode = await generateCode(fastify.prisma, data.type, data.name)
  const parentId = data.parentId ?? null

  const [facility] = await fastify.prisma.$queryRaw<FacilityInsertRow[]>`
    INSERT INTO "facilities" (
      "name",
      "type",
      "code",
      "address",
      "location",
      "parent_id",
      "updated_at"
    ) VALUES (
      ${data.name},
      ${facilityType}::facility_type,
      ${facilityCode},
      ${data.address},
      ST_SetSRID(ST_MakePoint(${data.longitude}, ${data.latitude}), 4326),
      ${parentId},
      NOW()
    )
    RETURNING
      "id",
      "name",
      "type",
      "code",
      "address",
      "parent_id"
  `

  return facility
}

interface FacilityRow {
  id: number
  name: string
  code: string
  address: string
  type: FacilityType
  parentId: number | null
  createdAt: Date
  updatedAt: Date
}

export async function updateFacility(
  fastify: FastifyInstance,
  id: number,
  data: UpdateFacilityBody
) {
  const facilityType = data.type
    ? facilityTypeMap[data.type as FacilityType]
    : undefined

  const shouldUpdateParent = data.parentId !== undefined

  if (data.latitude !== undefined && data.longitude !== undefined) {
    const [updated] = await fastify.prisma.$queryRaw<FacilityRow[]>`
      UPDATE "facilities"
      SET 
        "name" = COALESCE(${data.name ?? null}, "name"),
        "address" = COALESCE(${data.address ?? null}, "address"),
        "type" = COALESCE(${facilityType ?? null}::facility_type, "type"),
        "parent_id" = CASE
          WHEN ${shouldUpdateParent} THEN ${data.parentId ?? null}
          ELSE "parent_id"
        END,
        "location" = ST_SetSRID(ST_MakePoint(${data.longitude}, ${data.latitude}), 4326),
        "updated_at" = NOW()
      WHERE "id" = ${id}
      RETURNING
        "id",
        "name",
        "code",
        "address",
        "type",
        "parent_id" AS "parentId",
        "created_at" AS "createdAt",
        "updated_at" AS "updatedAt"
    `
    if (!updated) throw new Error('FacilityNotFound')

    return updated
  }

  return await fastify.prisma.facility.update({
    where: { id },
    data: {
      name: data.name,
      address: data.address,
      type: data.type,
      parentId: data.parentId
    }
  })
}

export async function deleteFacility(fastify: FastifyInstance, id: number) {
  return await fastify.prisma.$transaction(async (tx) => {
    // Unassign users (managers, clerks, couriers) assigned to this facility
    await tx.user.updateMany({
      where: { assignedFacilityId: id },
      data: { assignedFacilityId: null }
    })

    // Unassign physical vehicles assigned to this facility
    await tx.physicalVehicle.updateMany({
      where: { assignedFacilityId: id },
      data: { assignedFacilityId: null }
    })

    // Unassign or clear child facility parent references
    await tx.facility.updateMany({
      where: { parentId: id },
      data: { parentId: null }
    })

    // Delete associated sectors (which blocks deletion due to 'sectors_local_branch_id_fkey')
    await tx.sector.deleteMany({
      where: { facilityId: id }
    })

    // Delete network legs connected to this facility
    await tx.networkLeg.deleteMany({
      where: {
        OR: [{ sourceFacilityId: id }, { destinationFacilityId: id }]
      }
    })

    // Finally, delete the facility itself
    return await tx.facility.delete({
      where: { id }
    })
  })
}

export async function assignCourierToFacility(
  fastify: FastifyInstance,
  data: AssignCourierData
) {
  return fastify.prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: data.userId, role: UserRole.Courier },
      data: { assignedFacilityId: data.id }
    })

    return await tx.facility.findUniqueOrThrow({
      where: { id: data.id },
      include: { users: true }
    })
  })
}

export async function showFacility(fastify: FastifyInstance, id: number) {
  return await fastify.prisma.facility.findUniqueOrThrow({
    where: { id }
  })
}

interface FacilityGeoRow {
  id: number
  name: string
  code: string
  address: string
  type: FacilityType
  parentId: number | null
  location: unknown
  createdAt?: Date
  updatedAt?: Date
}

interface SectorGeoRow {
  id: number
  code: string
  localBranchId: number
  zone: unknown
  createdAt?: Date
  updatedAt?: Date
}

interface FacilityParcelRow {
  id: number
  trackingNumber: string
  status: string
  weightGrams: number
  originFacilityId: number
  currentFacilityId: number
  customerName: string
  customerPhone: string
  customerAddress: string
  customerLocation: unknown
  store: {
    id: number
    name: string
    address: string
    contactNumber: string
    location: unknown
  } | null
  contextualStatus: 'At Hub' | 'Pending Pickup' | 'Incoming' | 'In Transit'
  createdAt: Date
  updatedAt: Date
}

interface FacilityCourierUserRow {
  id: number
  firstName: string
  lastName: string
  email: string
  role: string
  courier: {
    id: number | null
    phoneNumber: string | null
    vehicleType: string | null
    status: string | null
  } | null
}

export async function getFacility(fastify: FastifyInstance, id: number) {
  const [facility] = await fastify.prisma.$queryRaw<FacilityGeoRow[]>`
    SELECT 
      id, 
      name, 
      code, 
      address, 
      type, 
      parent_id AS "parentId",
      ST_AsGeoJSON(location)::json AS location,
      created_at AS "createdAt",
      updated_at AS "updatedAt"
    FROM facilities
    WHERE id = ${id}
  `

  if (!facility) {
    throw new Error('FacilityNotFound')
  }

  const [
    sectors,
    parcels,
    childrenRaw,
    parentFacility,
    users,
    vehicles,
    sourceLegs,
    masterBags
  ] = await Promise.all([
    // Sectors belonging to this facility
    fastify.prisma.$queryRaw<SectorGeoRow[]>`
      SELECT 
        id, 
        code, 
        local_branch_id AS "localBranchId", 
        ST_AsGeoJSON(zone)::json AS zone,
        created_at AS "createdAt",
        updated_at AS "updatedAt"
      FROM sectors
      WHERE local_branch_id = ${id}
    `,

    // Active & pipeline parcels for Manager UI
    fastify.prisma.$queryRaw<FacilityParcelRow[]>`
      SELECT 
        p.id, 
        p.tracking_number AS "trackingNumber",
        p.status,
        p.weight_grams AS "weightGrams",
        p.origin_facility_id AS "originFacilityId",
        p.current_facility_id AS "currentFacilityId",
        p.customer_name AS "customerName",
        p.customer_phone AS "customerPhone",
        p.customer_address AS "customerAddress",
        ST_AsGeoJSON(p.customer_location)::json AS "customerLocation",
        json_build_object(
          'id', s.id,
          'name', s.name,
          'address', s.address,
          'contactNumber', s.contact_number,
          'location', ST_AsGeoJSON(s.location)::json
        ) AS store,
        CASE 
          WHEN p.current_facility_id = ${id} THEN 'At Hub'
          WHEN p.origin_facility_id = ${id} AND p.status = 'ready_for_pickup' THEN 'Pending Pickup'
          WHEN EXISTS (
            SELECT 1 FROM parcel_facility_pipelines pfp 
            WHERE pfp.parcel_id = p.id AND pfp.facility_id = ${id} AND pfp.status = 'incoming'
          ) THEN 'Incoming'
          ELSE 'In Transit'
        END AS "contextualStatus",
        p.created_at AS "createdAt",
        p.updated_at AS "updatedAt"
      FROM parcels p
      LEFT JOIN stores s ON p.store_id = s.id
      WHERE 
        p.current_facility_id = ${id}
        OR (p.origin_facility_id = ${id} AND p.status = 'ready_for_pickup')
        OR EXISTS (
          SELECT 1 FROM parcel_facility_pipelines pfp 
          WHERE pfp.parcel_id = p.id AND pfp.facility_id = ${id}
        )
      ORDER BY p.updated_at DESC
    `,

    // Direct child facilities
    fastify.prisma.$queryRaw<FacilityGeoRow[]>`
      SELECT 
        id, 
        name, 
        code, 
        address, 
        type, 
        parent_id AS "parentId",
        ST_AsGeoJSON(location)::json AS location
      FROM facilities
      WHERE parent_id = ${id}
    `,

    // Parent facility + its sectors (if parentId exists)
    facility.parentId
      ? (async () => {
          const [[parent], parentSectors] = await Promise.all([
            fastify.prisma.$queryRaw<FacilityGeoRow[]>`
              SELECT 
                id, 
                name, 
                code, 
                address, 
                type, 
                parent_id AS "parentId",
                ST_AsGeoJSON(location)::json AS location
              FROM facilities
              WHERE id = ${facility.parentId}
            `,
            fastify.prisma.$queryRaw<SectorGeoRow[]>`
              SELECT 
                id, 
                code, 
                local_branch_id AS "localBranchId", 
                ST_AsGeoJSON(zone)::json AS zone
              FROM sectors
              WHERE local_branch_id = ${facility.parentId}
            `
          ])

          return parent ? { ...parent, sectors: parentSectors } : null
        })()
      : Promise.resolve(null),

    // Assigned couriers at this facility
    fastify.prisma.$queryRaw<FacilityCourierUserRow[]>`
      SELECT 
        u.id, 
        u.first_name AS "firstName", 
        u.last_name AS "lastName", 
        u.email,
        u.role,
        json_build_object(
          'id', c.id,
          'phoneNumber', c.phone_number,
          'vehicleType', c.vehicle_type,
          'status', c.status
        ) AS courier
      FROM users u
      LEFT JOIN couriers c ON u.id = c.user_id
      WHERE u.assigned_facility_id = ${id}
      AND u.role = 'courier'::"UserRole"
    `,

    // Available physical vehicles
    fastify.prisma.physicalVehicle.findMany({
      where: {
        assignedFacilityId: id,
        status: PhysicalVehicleStatus.Available
      },
      include: { vehicleProfile: true }
    }),

    // Outgoing network legs
    fastify.prisma.networkLeg.findMany({
      where: { sourceFacilityId: id },
      include: { destinationFacility: true }
    }),

    // Sealed master bags awaiting fleet transport assignment
    fastify.prisma.masterBag.findMany({
      where: {
        currentFacilityId: id,
        status: ContainerStatus.Sealed,
        fleetTransportId: null
      },
      include: { nextFacility: true }
    })
  ])

  // Batch-fetch all child sectors in a single query instead of N+1 queries
  const childIds = childrenRaw.map((c) => c.id)
  const allChildSectors =
    childIds.length > 0
      ? await fastify.prisma.$queryRaw<SectorGeoRow[]>`
          SELECT 
            id, 
            code, 
            local_branch_id AS "localBranchId", 
            ST_AsGeoJSON(zone)::json AS zone
          FROM sectors
          WHERE local_branch_id = ANY(${childIds}::int[])
        `
      : []

  const sectorsByBranchId = new Map<number, SectorGeoRow[]>()
  for (const sector of allChildSectors) {
    const group = sectorsByBranchId.get(sector.localBranchId) ?? []
    group.push(sector)
    sectorsByBranchId.set(sector.localBranchId, group)
  }

  const children = childrenRaw.map((child) => ({
    ...child,
    sectors: sectorsByBranchId.get(child.id) ?? []
  }))

  return {
    ...facility,
    sectors,
    parcels,
    children,
    users,
    parent: parentFacility,
    vehicles,
    sourceLegs,
    fleetTransportTypes: Object.values(FleetTransportType),
    masterBags
  }
}

export async function availableCouriers(fastify: FastifyInstance) {
  return await fastify.prisma.courier.findMany({
    where: {
      status: CourierStatus.Available
    }
  })
}
