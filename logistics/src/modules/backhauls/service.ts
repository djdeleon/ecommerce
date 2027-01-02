import { FleetTransportType } from "@prisma/client";
import { FastifyInstance } from "fastify";

export async function indexBackhauls(
  fastify: FastifyInstance,
  facilityId: number
) {
  return await fastify.prisma.fleetTransport.findMany({
    where: { facilityId, scheduledFor: FleetTransportType.Backhaul }
  })
}

export async function showBackhaul(fastify: FastifyInstance, id: number) {
  const backhaul = await fastify.prisma.fleetTransport.findUnique({
    where: { id, scheduledFor: FleetTransportType.Backhaul }
  })

  if (!backhaul) {
    const error = new Error(
      `Backhaul with id '${id}' not found.`
    ) as Error & { statusCode: number }
    error.statusCode = 404
    throw error
  }

  return backhaul
}