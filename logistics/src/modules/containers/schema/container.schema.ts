import { Type, type Static } from 'typebox'
import { ContainerProfileSchema } from './container-profile.schema.js'

// ============================================================================
// Shared Domain Primitives & Value Objects
// ============================================================================
const PositiveIntId = Type.Integer({ minimum: 1 })

// Minimal Facility representation for nested relations
const FacilitySummarySchema = Type.Object({
  id: PositiveIntId,
  name: Type.String(),
  code: Type.String()
})

// ============================================================================
// Core Entity Schema
// ============================================================================
export const ContainerSchema = Type.Object({
  id: PositiveIntId,
  profileId: PositiveIntId,
  profile: Type.Optional(ContainerProfileSchema),
  currentFacilityId: PositiveIntId,
  currentFacility: Type.Optional(FacilitySummarySchema),
  nextFacilityId: PositiveIntId,
  nextFacility: Type.Optional(FacilitySummarySchema),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' })
})

// ============================================================================
// Action-Specific Request Schemas
// ============================================================================
// --- Index ---
export const IndexContainerResponseSchema = Type.Object({
  message: Type.String(),
  data: Type.Array(ContainerSchema)
})

// --- Store ---
export const StoreContainerBodySchema = Type.Omit(ContainerSchema, [
  'id',
  'profile',
  'currentFacility',
  'nextFacility',
  'createdAt',
  'updatedAt'
])
export const StoreContainerSchema = {
  body: StoreContainerBodySchema
}

// --- Show ---
export const ShowContainerParamsSchema = Type.Object({
  id: PositiveIntId
})
export const ShowContainerSchema = {
  params: ShowContainerParamsSchema
}

// --- Update ---
export const UpdateContainerParamsSchema = Type.Object({
  id: PositiveIntId
})
export const UpdateContainerBodySchema = Type.Partial(
  StoreContainerBodySchema,
  {
    minProperties: 1
  }
)
export const UpdateContainerSchema = {
  params: UpdateContainerParamsSchema,
  body: UpdateContainerBodySchema
}

// --- Delete ---
export const DeleteContainerParamsSchema = Type.Object({
  id: PositiveIntId
})
export const DeleteContainerSchema = {
  params: DeleteContainerParamsSchema
}

// ============================================================================
// Inferred Static Types
// ============================================================================
export type Container = Static<typeof ContainerSchema>
export type StoreContainerBody = Static<typeof StoreContainerBodySchema>
export type ShowContainerParams = Static<typeof ShowContainerParamsSchema>
export type UpdateContainerBody = Static<typeof UpdateContainerBodySchema>
export type DeleteContainerParams = Static<typeof DeleteContainerParamsSchema>
