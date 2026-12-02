import { FastifyInstance } from 'fastify'
import { type CreateSectorBody, type UpdateSectorBody } from './schema.js'

interface SectorRow {
  id: number
  code: string
  facilityId: number
  createdAt: Date
  updatedAt: Date
}

export async function indexSector(fastify: FastifyInstance) {
  return await fastify.prisma.sector.findMany({
    include: {
      barangays: true,
      facility: true
    },
    orderBy: { createdAt: 'desc' }
  })
}

export async function storeSector(
  fastify: FastifyInstance,
  data: CreateSectorBody
) {
  const { code, facilityId, zone, barangayIds } = data

  return await fastify.prisma.$transaction(async (tx) => {
    const [sector] = await tx.$queryRaw<SectorRow[]>`
      INSERT INTO "sectors" ("code", "facility_id", "zone", "created_at", "updated_at")
      VALUES (
        ${code}, 
        ${facilityId}, 
        ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify(zone)}), 4326),
        NOW(),
        NOW()
      )
      RETURNING 
        "id", 
        "code", 
        "facility_id" AS "facilityId", 
        "created_at" AS "createdAt", 
        "updated_at" AS "updatedAt"
    `

    if (barangayIds && barangayIds.length > 0) {
      await tx.barangay.updateMany({
        where: { id: { in: barangayIds } },
        data: { sectorId: sector.id }
      })
    }

    return sector
  })
}

export async function showSector(fastify: FastifyInstance, id: number) {
  const sector = await fastify.prisma.sector.findUnique({
    where: { id },
    include: {
      barangays: true,
      facility: true
    }
  })

  if (!sector) {
    throw new Error('SectorNotFound')
  }

  return sector
}

export async function updateSector(
  fastify: FastifyInstance,
  id: number,
  data: UpdateSectorBody
) {
  const { code, facilityId, zone, barangayIds } = data

  return await fastify.prisma.$transaction(async (tx) => {
    let updatedSector: SectorRow | undefined

    if (zone) {
      const [row] = await tx.$queryRaw<SectorRow[]>`
        UPDATE "sectors"
        SET 
          "code" = COALESCE(${code ?? null}, "code"),
          "facility_id" = COALESCE(${facilityId ?? null}, "facility_id"),
          "zone" = ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify(zone)}), 4326),
          "updated_at" = NOW()
        WHERE "id" = ${id}
        RETURNING 
          "id", 
          "code", 
          "facility_id" AS "facilityId", 
          "created_at" AS "createdAt", 
          "updated_at" AS "updatedAt"
      `
      updatedSector = row
    } else {
      updatedSector = await tx.sector.update({
        where: { id },
        data: {
          ...(code !== undefined && { code }),
          ...(facilityId !== undefined && { facilityId })
        },
        select: {
          id: true,
          code: true,
          facilityId: true,
          createdAt: true,
          updatedAt: true
        }
      })
    }

    if (!updatedSector) {
      throw new Error('SectorNotFound')
    }

    if (barangayIds !== undefined) {
      // Unassign barangays removed from the sector
      await tx.barangay.updateMany({
        where: {
          sectorId: id,
          ...(barangayIds.length > 0 && { id: { notIn: barangayIds } })
        },
        data: { sectorId: null }
      })

      if (barangayIds.length > 0) {
        await tx.barangay.updateMany({
          where: { id: { in: barangayIds } },
          data: { sectorId: id }
        })
      }
    }

    return updatedSector
  })
}

export async function deleteSector(fastify: FastifyInstance, id: number) {
  return await fastify.prisma.sector.delete({
    where: { id }
  })
}
