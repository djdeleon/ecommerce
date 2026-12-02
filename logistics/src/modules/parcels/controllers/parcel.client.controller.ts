import { FastifyReply, FastifyRequest } from 'fastify'
import { HandoffType, ParcelStatus, ShippingServiceType } from '@prisma/client'
import { createParcel } from '../domain/parcel.service.js'
import { CreateClientParcelBody } from '../dto/parcel.client.dto.js'

export async function createClientParcelController(
  request: FastifyRequest<{ Body: CreateClientParcelBody }>,
  reply: FastifyReply
) {
  const body = request.body

  const senderRef = {
    storeId: body.storeId,
    externalOrderId: body.externalOrderId
  }

  const handoffType = body.handoffType ?? HandoffType.Undecided

  const shippingServiceType =
    body.shippingServiceType === 'E'
      ? ShippingServiceType.E
      : ShippingServiceType.R

  const data = await createParcel(request.server, {
    ...senderRef,
    weightGrams: body.weightGrams,
    lengthCm: body.lengthCm,
    widthCm: body.widthCm,
    heightCm: body.heightCm,
    declaredValue: body.declaredValue,
    shippingServiceType,
    recipientName: body.recipientName,
    recipientPhone: body.recipientPhone,
    recipientAddress: body.recipientAddress,
    recipientBarangayId: body.recipientBarangayId,
    recipientCoordinates: body.recipientCoordinates,
    handoffType,
    status: ParcelStatus.Booked,
    originFacilityId: body.originFacilityId,
    actor: {
      role: 'System',
      storeId: body.storeId
    }
  })

  return reply.code(201).send({
    message: 'Parcel created successfully.',
    data
  })
}
