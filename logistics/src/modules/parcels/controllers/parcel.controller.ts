import { FastifyReply, FastifyRequest } from 'fastify'
import {
  HandoffType,
  ParcelStatus,
  ShippingServiceType,
  UserRole
} from '@prisma/client'
import {
  arrivedAtDestinationHubParcel,
  arrivedAtHubParcel,
  baggedParcel,
  bagParcel,
  createParcel,
  deliverParcel,
  deliveryParcel,
  departedFromHubParcel,
  departedFromOriginHubParcel,
  droppedAtOriginHubParcel,
  failedDeliveryParcel,
  getParcelsByCustomerId,
  inCargoParcel,
  looseParcels,
  offloadedParcel,
  outForDeliveryParcel,
  pickUpParcel,
  readyForPickupParcel,
  rejectedParcel
} from '../domain/parcel.service.js'
import {
  CreateParcelBody,
  FailedDeliveryBody,
  ParcelBagParams,
  ParcelCustomerIdParams,
  ParcelDeliveryParams,
  ParcelTrackingParams,
  RejectedBody
} from '../dto/parcel.dto.js'

export async function looseParcelHandler(
  request: FastifyRequest,
  reply: FastifyReply
) {
  return reply.code(200).send({
    message: 'Loose Parcels retrieved successfully.',
    data: await looseParcels(reply.server, request.user.assignedFacilityId)
  })
}

export async function createParcelHandler(
  req: FastifyRequest<{ Body: CreateParcelBody }>,
  rep: FastifyReply
) {
  const body = req.body

  const senderRef = { customerId: body.customerId }

  const handoffType =
    body.handoffType === HandoffType.SenderDropoff
      ? HandoffType.SenderDropoff
      : HandoffType.CourierPickup

  const shippingServiceType =
    body.shippingServiceType === 'E'
      ? ShippingServiceType.E
      : ShippingServiceType.R

  const isDropoff = body.handoffType === HandoffType.SenderDropoff

  const initialStatus = isDropoff
    ? ParcelStatus.ArrivedAtOriginHub
    : ParcelStatus.ReadyForPickup

  const data = await createParcel(req.server, {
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
    status: initialStatus,
    originFacilityId: body.originFacilityId,
    actor: {
      role: UserRole.Customer,
      customerId: body.customerId
    }
  })

  return rep.code(201).send({
    message: 'Parcel created successfully.',
    data
  })
}

export async function getParcelsByCustomerIdHandler(
  req: FastifyRequest<{ Params: ParcelCustomerIdParams }>,
  rep: FastifyReply
) {
  return rep.code(200).send({
    message: 'Parcel marked as ready for pickup successfully.',
    data: await getParcelsByCustomerId(req.server, req.params.customerId)
  })
}

export async function readyForPickupParcelHandler(
  req: FastifyRequest<{ Params: ParcelTrackingParams }>,
  rep: FastifyReply
) {
  return rep.code(200).send({
    message: 'Parcel marked as ready for pickup successfully.',
    data: await readyForPickupParcel(req.server, req.params.trackingNumber)
  })
}

export async function pickUpParcelHandler(
  req: FastifyRequest<{ Params: ParcelTrackingParams }>,
  rep: FastifyReply
) {
  return rep.code(200).send({
    message: 'Parcel picked up successfully.',
    data: await pickUpParcel(req.server, req.params.trackingNumber)
  })
}

export async function droppedAtOriginHubParcelHandler(
  req: FastifyRequest<{ Params: ParcelTrackingParams }>,
  rep: FastifyReply
) {
  return rep.code(200).send({
    message: 'Parcel dropped at origin hub successfully.',
    data: await droppedAtOriginHubParcel(req.server, req.params.trackingNumber)
  })
}

export async function departedFromOriginHubParcelHandler(
  req: FastifyRequest<{ Params: ParcelTrackingParams }>,
  rep: FastifyReply
) {
  return rep.code(200).send({
    message: 'Parcel departed from origin hub successfully.',
    data: await departedFromOriginHubParcel(
      req.server,
      req.params.trackingNumber
    )
  })
}

export async function arrivedAtHubParcelHandler(
  req: FastifyRequest<{ Params: ParcelTrackingParams }>,
  rep: FastifyReply
) {
  return rep.code(200).send({
    message: 'Parcel arrived at hub successfully.',
    data: await arrivedAtHubParcel(req.server, req.params.trackingNumber)
  })
}

export async function offloadedParcelHandler(
  req: FastifyRequest<{ Params: ParcelTrackingParams }>,
  rep: FastifyReply
) {
  return rep.code(200).send({
    message: 'Parcel offloaded successfully.',
    data: await offloadedParcel(req.server, req.params.trackingNumber)
  })
}

export async function baggedParcelHandler(
  req: FastifyRequest<{ Params: ParcelTrackingParams }>,
  rep: FastifyReply
) {
  return rep.code(200).send({
    message: 'Parcel bagged successfully.',
    data: await baggedParcel(req.server, req.params.trackingNumber)
  })
}

export async function inCargoParcelHandler(
  req: FastifyRequest<{ Params: ParcelTrackingParams }>,
  rep: FastifyReply
) {
  return rep.code(200).send({
    message: 'Parcel loaded into cargo successfully.',
    data: await inCargoParcel(req.server, req.params.trackingNumber)
  })
}

export async function departedFromHubParcelHandler(
  req: FastifyRequest<{ Params: ParcelTrackingParams }>,
  rep: FastifyReply
) {
  return rep.code(200).send({
    message: 'Parcel departed from hub successfully.',
    data: await departedFromHubParcel(req.server, req.params.trackingNumber)
  })
}

export async function arrivedAtDestinationHubParcelHandler(
  req: FastifyRequest<{ Params: ParcelTrackingParams }>,
  rep: FastifyReply
) {
  return rep.code(200).send({
    message: 'Parcel arrived at destination hub successfully.',
    data: await arrivedAtDestinationHubParcel(
      req.server,
      req.params.trackingNumber
    )
  })
}

export async function outForDeliveryParcelHandler(
  req: FastifyRequest<{ Params: ParcelTrackingParams }>,
  rep: FastifyReply
) {
  return rep.code(200).send({
    message: 'Parcel is now out for delivery.',
    data: await outForDeliveryParcel(req.server, req.params.trackingNumber)
  })
}

export async function deliverParcelHandler(
  req: FastifyRequest<{ Params: ParcelTrackingParams }>,
  rep: FastifyReply
) {
  return rep.code(200).send({
    message: 'Parcel delivered successfully.',
    data: await deliverParcel(req.server, req.params.trackingNumber)
  })
}

export async function failedDeliveryParcelHandler(
  req: FastifyRequest<{
    Params: ParcelTrackingParams
    Body: FailedDeliveryBody
  }>,
  rep: FastifyReply
) {
  return rep.code(200).send({
    message: 'Parcel delivery attempt marked as failed.',
    data: await failedDeliveryParcel(
      req.server,
      req.params.trackingNumber,
      req.body.reason
    )
  })
}

export async function rejectedParcelHandler(
  req: FastifyRequest<{ Params: ParcelTrackingParams; Body: RejectedBody }>,
  rep: FastifyReply
) {
  return rep.code(200).send({
    message: 'Parcel marked as rejected successfully.',
    data: await rejectedParcel(
      req.server,
      req.params.trackingNumber,
      req.body.reason
    )
  })
}

export async function bagParcelHandler(
  req: FastifyRequest<{ Params: ParcelBagParams }>,
  rep: FastifyReply
) {
  return rep.code(200).send({
    message: 'Parcel assigned to bag successfully.',
    data: await bagParcel(
      req.server,
      req.params.trackingNumber,
      req.params.containerBarcodeId
    )
  })
}

export async function deliveryParcelHandler(
  req: FastifyRequest<{ Params: ParcelDeliveryParams }>,
  rep: FastifyReply
) {
  return rep.code(200).send({
    message: 'Parcel assigned to delivery successfully.',
    data: await deliveryParcel(
      req.server,
      req.params.trackingNumber,
      req.params.deliveryId
    )
  })
}
