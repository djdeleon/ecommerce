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
