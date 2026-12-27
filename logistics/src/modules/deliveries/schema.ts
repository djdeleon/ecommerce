import { Type, type Static } from '@sinclair/typebox'

// ============================================================================
// Shared Domain Primitives & Value Objects
// ============================================================================
const PositiveIntId = Type.Integer({ minimum: 1 })

export const DeliveryStatusSchema = Type.Union([
  Type.Literal('Scheduled'),
  Type.Literal('Distributing'),
  Type.Literal('Completed'),
  Type.Literal('Cancelled')
])

// ============================================================================
// Core Entity Schema
// ============================================================================
export const DeliverySchema = Type.Object({
  id: PositiveIntId,
  sectorId: PositiveIntId,
  fleetTransportId: PositiveIntId,
  code: Type.String({ minLength: 1, maxLength: 50 }),
  status: DeliveryStatusSchema,
  totalWeightGrams: Type.Integer({ minimum: 0 }),
  totalVolumeCbm: Type.Number({ minimum: 0 }),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' })
})

// ============================================================================
// Action-Specific Request Schemas
// ============================================================================
// --- Store ---
export const StoreDeliveryBodySchema = Type.Object({
  sectorId: PositiveIntId,
  courierId: Type.Optional(Type.Integer({ minimum: 0 })),
  vehicleId: PositiveIntId,
  scheduledTime: Type.String({ format: 'date-time' })
})
export const StoreDeliverySchema = {
  body: StoreDeliveryBodySchema
}

// --- Show ---
export const ShowDeliveryParamsSchema = Type.Object({
  code: Type.String({ minLength: 1, maxLength: 50 })
})
export const ShowDeliverySchema = {
  params: ShowDeliveryParamsSchema
}

// --- Update ---
export const UpdateDeliveryParamsSchema = Type.Object({
  code: Type.String({ minLength: 1, maxLength: 50 })
})
export const UpdateDeliveryBodySchema = Type.Partial(
  Type.Object({
    sectorId: PositiveIntId,
    status: DeliveryStatusSchema,
    totalWeightGrams: Type.Integer({ minimum: 0 }),
    totalVolumeCbm: Type.Number({ minimum: 0 })
  }),
  {
    minProperties: 1 // Reject empty `{}` payloads on update
  }
)
export const UpdateDeliverySchema = {
  params: UpdateDeliveryParamsSchema,
  body: UpdateDeliveryBodySchema
}

// --- Delete ---
export const DeleteDeliveryParamsSchema = Type.Object({
  code: Type.String({ minLength: 1, maxLength: 50 })
})
export const DeleteDeliverySchema = {
  params: DeleteDeliveryParamsSchema
}

// --- Distribute ---
export const DistributeDeliveryParamsSchema = Type.Object({
  code: Type.String({ minLength: 1, maxLength: 50 })
})
export const DistributeDeliverySchema = {
  params: DistributeDeliveryParamsSchema
}

// --- Complete ---
export const CompleteDeliveryParamsSchema = Type.Object({
  code: Type.String({ minLength: 1, maxLength: 50 })
})
export const CompleteDeliverySchema = {
  params: CompleteDeliveryParamsSchema
}

// --- Cancel ---
export const CancelDeliveryParamsSchema = Type.Object({
  code: Type.String({ minLength: 1, maxLength: 50 })
})
export const CancelDeliveryBodySchema = Type.Optional(
  Type.Object({
    reason: Type.Optional(Type.String({ minLength: 1, maxLength: 255 }))
  })
)
export const CancelDeliverySchema = {
  params: CancelDeliveryParamsSchema,
  body: CancelDeliveryBodySchema
}

// --- Allocate ---
export const AllocateDeliveryBodySchema = Type.Object({
  sectorId: PositiveIntId,
  vehicleId: PositiveIntId
})
export const AllocateDeliverySchema = {
  body: AllocateDeliveryBodySchema
}

// ============================================================================
// Inferred Static Types
// ============================================================================
export type Delivery = Static<typeof DeliverySchema>
export type DeliveryStatus = Static<typeof DeliveryStatusSchema>
export type StoreDeliveryBody = Static<typeof StoreDeliveryBodySchema>
export type ShowDeliveryParams = Static<typeof ShowDeliveryParamsSchema>
export type UpdateDeliveryParams = Static<typeof UpdateDeliveryParamsSchema>
export type UpdateDeliveryBody = Static<typeof UpdateDeliveryBodySchema>
export type DeleteDeliveryParams = Static<typeof DeleteDeliveryParamsSchema>
export type DistributeDeliveryParams = Static<
  typeof DistributeDeliveryParamsSchema
>
export type CompleteDeliveryParams = Static<typeof CompleteDeliveryParamsSchema>
export type CancelDeliveryParams = Static<typeof CancelDeliveryParamsSchema>
export type CancelDeliveryBody = Static<typeof CancelDeliveryBodySchema>
export type AllocateDeliveryBody = Static<typeof AllocateDeliveryBodySchema>
