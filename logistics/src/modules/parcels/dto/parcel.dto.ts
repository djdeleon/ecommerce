import { Type, Static } from '@sinclair/typebox'
import { BaseParcelBodySchema } from './parcel.shared.dto.js'

// ============================================================================
// Shared Domain Primitives & Value Objects
// ============================================================================
const PositiveIntId = Type.Integer({ minimum: 1 })

export const ParcelTrackingParamsSchema = Type.Object({
  trackingNumber: Type.String({ minLength: 1 })
})

export const ParcelCustomerIdParamsSchema = Type.Object({
  customerId: PositiveIntId
})

export const ParcelBagParamsSchema = Type.Object({
  trackingNumber: Type.String({ minLength: 1 }),
  containerBarcodeId: Type.Integer({ minimum: 1 })
})

export const ParcelDeliveryParamsSchema = Type.Object({
  trackingNumber: Type.String({ minLength: 1 }),
  deliveryId: Type.Integer({ minimum: 1 })
})

// ============================================================================
// Action-Specific Request Schemas (Action + Module + Body / Params / Schema)
// ============================================================================

// --- Store ---
export const CreateParcelBodySchema = Type.Intersect([
  BaseParcelBodySchema,
  Type.Object({
    customerId: PositiveIntId,
    originFacilityId: Type.Optional(PositiveIntId)
  })
])

export const CreateParcelSchema = {
  body: CreateParcelBodySchema
}

// --- getParcelsByCustomerId---
export const GetParcelsByCustomerIdSchema = {
  params: ParcelCustomerIdParamsSchema
}

// --- ReadyForPickup State ---
export const ReadyForPickupSchema = {
  params: ParcelTrackingParamsSchema
}

// --- PickedUp State ---
export const PickedUpSchema = {
  params: ParcelTrackingParamsSchema
}

// --- DroppedAtOriginHub State ---
export const DroppedAtOriginHubSchema = {
  params: ParcelTrackingParamsSchema
}

// --- DepartedFromOriginHub State ---
export const DepartedFromOriginHubSchema = {
  params: ParcelTrackingParamsSchema
}

// --- ArrivedAtHub State ---
export const ArrivedAtHubSchema = {
  params: ParcelTrackingParamsSchema
}

// --- Offloaded State ---
export const OffloadedSchema = {
  params: ParcelTrackingParamsSchema
}

// --- Bagged State ---
export const BaggedSchema = {
  params: ParcelTrackingParamsSchema
}

// --- InCargo State ---
export const InCargoSchema = {
  params: ParcelTrackingParamsSchema
}

// --- DepartedFromHub State ---
export const DepartedFromHubSchema = {
  params: ParcelTrackingParamsSchema
}

// --- ArrivedAtDestinationHub State ---
export const ArrivedAtDestinationHubSchema = {
  params: ParcelTrackingParamsSchema
}

// --- OutForDelivery State ---
export const OutForDeliverySchema = {
  params: ParcelTrackingParamsSchema
}

// --- Delivered State ---
export const DeliverSchema = {
  params: ParcelTrackingParamsSchema
}

// --- FailedDelivery State ---
export const FailedDeliveryBodySchema = Type.Object({
  reason: Type.Optional(Type.String({ minLength: 1 }))
})

// --- Bag Route (Multiple Params) ---
export const BagSchema = {
  params: ParcelBagParamsSchema
}

// --- Delivery Route (Multiple Params) ---
export const DeliverySchema = {
  params: ParcelDeliveryParamsSchema
}

export const FailedDeliverySchema = {
  params: ParcelTrackingParamsSchema,
  body: FailedDeliveryBodySchema
}

// --- Rejected State ---
export const RejectedBodySchema = Type.Object({
  reason: Type.Optional(Type.String({ minLength: 1 }))
})

export const RejectedSchema = {
  params: ParcelTrackingParamsSchema,
  body: RejectedBodySchema
}

// ============================================================================
// Inferred Static Types (1-to-1 with Handlers & Services)
// ============================================================================
export type CreateParcelBody = Static<typeof CreateParcelBodySchema>
export type ParcelCustomerIdParams = Static<typeof ParcelCustomerIdParamsSchema>
export type ParcelTrackingParams = Static<typeof ParcelTrackingParamsSchema>
export type ParcelBagParams = Static<typeof ParcelBagParamsSchema>
export type ParcelDeliveryParams = Static<typeof ParcelDeliveryParamsSchema>
export type FailedDeliveryBody = Static<typeof FailedDeliveryBodySchema>
export type RejectedBody = Static<typeof RejectedBodySchema>
