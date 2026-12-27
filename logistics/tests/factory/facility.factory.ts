import { generateCode } from '#modules/facilities/service.js'
import { FacilityType, Prisma } from '@prisma/client'
import { FastifyInstance } from 'fastify'

// async function generateGatewayCode(
//   prisma: PrismaClient,
//   coverageCode: string
// ): Promise<string> {
//   // coverageCode is like "NCR" or "R03"
//   const count = await prisma.megaGateway.count({
//     where: { coverageCode }
//   })

//   const sequence = String(count + 1).padStart(2, '0')
//   return `GW-${coverageCode}-${sequence}` // ➔ GW-NCR-01
// }

// async function generateDcCode(
//   prisma: PrismaClient,
//   coverageCode: string
// ): Promise<string> {
//   // coverageCode is like "NCR-CAL" or "R03-BUL"
//   const count = await prisma.distributionCenter.count({
//     where: { coverageCode }
//   })

//   const sequence = String(count + 1).padStart(2, '0')
//   return `DC-${coverageCode}-${sequence}` // ➔ DC-R03-BUL-01
// }

// async function generateBranchCode(
//   prisma: PrismaClient,
//   coverageCode: string
// ): Promise<string> {
//   // coverageCode is like "R03-BUL-SJD" or "NCR-CAL-CAL"
//   const segments = coverageCode.split('-')
//   const cityAbbr = segments[2] || 'UNK' // Extracts "SJD" or "CAL"

//   const count = await prisma.localBranch.count({
//     where: { coverageCode }
//   })

//   // Branches use 4-digit serial ranges starting at 1001 for enterprise scannability
//   const sequence = 1001 + count
//   return `BR-${cityAbbr}-${sequence}` // ➔ BR-SJD-1001
// }

export interface CreateFacilityOverrides extends Partial<Prisma.FacilityUncheckedCreateInput> {
  longitude?: number
  latitude?: number
}

export interface FacilityWithLocation {
  id: number
  name: string
  code: string
  type: FacilityType
  address: string
  parentId: number | null
  createdAt: Date
  updatedAt: Date
  location: string | null
}

export async function createFacility(
  fastify: FastifyInstance,
  overrides: CreateFacilityOverrides = {}
): Promise<FacilityWithLocation> {
  const randomSuffix = Math.floor(Math.random() * 10000)

  const {
    longitude = 121.0673907,
    latitude = 14.7787567,
    name = `Test Facility ${randomSuffix}`,
    code = (await generateCode(
      fastify.prisma,
      overrides.type ?? FacilityType.MegaGateway,
      name
    )) ?? 'FSTFY',
    ...cleanOverrides
  } = overrides

  const facility = await fastify.prisma.facility.create({
    data: {
      name,
      code,
      type: FacilityType.MegaGateway,
      address: `${randomSuffix} Test Street, Northern Caloocan`,
      ...cleanOverrides
    }
  })

  await fastify.prisma.$executeRaw`
    UPDATE facilities
    SET location = ST_SetSRID(ST_MakePoint(${longitude}, ${latitude}), 4326)
    WHERE id = ${facility.id}
  `

  const [facilityWithLocation] = await fastify.prisma.$queryRaw<
    FacilityWithLocation[]
  >`
    SELECT 
      id, 
      name, 
      code,
      type, 
      address, 
      "parent_id" AS "parentId", 
      "created_at" AS "createdAt", 
      "updated_at" AS "updatedAt",
      ST_AsGeoJSON(location) AS location
    FROM "facilities"
    WHERE id = ${facility.id}
  `

  return facilityWithLocation
}
