import { Type, type Static } from 'typebox'

// ============================================================================
// Shared Domain Primitives & Value Objects
// ============================================================================
const PositiveIntId = Type.Integer({ minimum: 1 })

// ============================================================================
// Core Entity Schema
// ============================================================================
export const ContainerProfileSchema = Type.Object({
  id: PositiveIntId,
  brand: Type.String({ minLength: 1, maxLength: 50 }),
  type: Type.String({ minLength: 1, maxLength: 50 }),
  variant: Type.String({ minLength: 1, maxLength: 50 }),
  maxWeightGrams: Type.Integer({ minimum: 1 }),
  maxVolumeCbm: Type.Number({ minimum: 0.01 }),
  lengthCm: Type.Number({ minimum: 0.01 }),
  widthCm: Type.Number({ minimum: 0.01 }),
  heightCm: Type.Number({ minimum: 0.01 }),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' })
})

// ============================================================================
// Action-Specific Request Schemas (Action + Module + Body / Params / Schema)
// ============================================================================
// --- Index ---
export const IndexContainerProfileResponseSchema = Type.Object({
  message: Type.String(),
  data: Type.Array(ContainerProfileSchema)
})

// --- Store ---
export const StoreContainerProfileBodySchema = Type.Omit(
  ContainerProfileSchema,
  ['id', 'createdAt', 'updatedAt']
)
export const StoreContainerProfileSchema = {
  body: StoreContainerProfileBodySchema
}

// --- Show ---
export const ShowContainerProfileParamsSchema = Type.Object({
  id: PositiveIntId
})
export const ShowContainerProfileSchema = {
  params: ShowContainerProfileParamsSchema
}

// --- Update ---
export const UpdateContainerProfileParamsSchema = Type.Object({
  id: PositiveIntId
})
export const UpdateContainerProfileBodySchema = Type.Partial(
  StoreContainerProfileBodySchema,
  {
    minProperties: 1 // Reject empty `{}` payloads on update
  }
)
export const UpdateContainerProfileSchema = {
  params: UpdateContainerProfileParamsSchema,
  body: UpdateContainerProfileBodySchema
}

// --- Delete ---
export const DeleteContainerProfileParamsSchema = Type.Object({
  id: PositiveIntId
})
export const DeleteContainerProfileSchema = {
  params: DeleteContainerProfileParamsSchema
}

// ============================================================================
// Inferred Static Types (1-to-1 with Handlers & Services)
// ============================================================================
export type ContainerProfile = Static<typeof ContainerProfileSchema>
export type StoreContainerProfileBody = Static<
  typeof StoreContainerProfileBodySchema
>
export type ShowContainerProfileParams = Static<
  typeof ShowContainerProfileParamsSchema
>
export type UpdateContainerProfileParams = Static<
  typeof UpdateContainerProfileParamsSchema
>
export type UpdateContainerProfileBody = Static<
  typeof UpdateContainerProfileBodySchema
>
export type DeleteContainerProfileParams = Static<
  typeof DeleteContainerProfileParamsSchema
>
