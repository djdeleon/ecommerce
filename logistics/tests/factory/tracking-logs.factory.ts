import { ParcelStatus } from '@prisma/client'
import { FastifyInstance } from 'fastify'

export async function createTrackingLog(
  fastify: FastifyInstance,
  parcelId: number,
  status: ParcelStatus = ParcelStatus.PendingPickup
) {
  const parcel = await fastify.prisma.parcel.update({
    where: { id: parcelId },
    data: {
      status
    }
  })

  return await fastify.prisma.parcelLog.create({
    data: {
      parcelId: parcel.id,
      status,
      description: 'sample'
    }
  })
}
