import { Type, type Static } from 'typebox'

// ============================================================================
// Shared Domain Primitives & Value Objects
// ============================================================================
const PositiveIntId = Type.Integer({ minimum: 1 })

export const VehicleStatusSchema = Type.Union([
  Type.Literal('Available'),
  Type.Literal('InTransit'),
  Type.Literal('Maintenance')
])

// ============================================================================
// Core Entity Schema
// ============================================================================
export const PhysicalVehicleSchema = Type.Object({
  id: PositiveIntId,
  vehicleProfileId: PositiveIntId,
  assignedFacilityId: Type.Optional(PositiveIntId),
  plateNumber: Type.String({ minLength: 1, maxLength: 20 }),
  status: Type.Optional(VehicleStatusSchema),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' })
})

// ============================================================================
// Action-Specific Request Schemas (Action + Module + Body / Params / Schema)
// ============================================================================
// --- Store ---
export const StorePhysicalVehicleBodySchema = Type.Omit(PhysicalVehicleSchema, [
  'id',
  'createdAt',
  'updatedAt'
])
export const StorePhysicalVehicleSchema = {
  body: StorePhysicalVehicleBodySchema
}

// --- Show ---
export const ShowPhysicalVehicleParamsSchema = Type.Object({
  id: PositiveIntId
})
export const ShowPhysicalVehicleSchema = {
  params: ShowPhysicalVehicleParamsSchema
}

// --- Update ---
export const UpdatePhysicalVehicleParamsSchema = Type.Object({
  id: PositiveIntId
})
export const UpdatePhysicalVehicleBodySchema = Type.Partial(
  StorePhysicalVehicleBodySchema,
  {
    minProperties: 1 // Reject empty `{}` payloads on update
  }
)
export const UpdatePhysicalVehicleSchema = {
  params: UpdatePhysicalVehicleParamsSchema,
  body: UpdatePhysicalVehicleBodySchema
}

// --- Delete ---
export const DeletePhysicalVehicleParamsSchema = Type.Object({
  id: PositiveIntId
})
export const DeletePhysicalVehicleSchema = {
  params: DeletePhysicalVehicleParamsSchema
}

// --- States ---
export const StatePhysicalVehicleParamsSchema = Type.Object({
  id: PositiveIntId
})
export const StatePhysicalVehicleSchema = {
  params: StatePhysicalVehicleParamsSchema
}

// ============================================================================
// Inferred Static Types (1-to-1 with Handlers & Services)
// ============================================================================
export type PhysicalVehicle = Static<typeof PhysicalVehicleSchema>
export type VehicleStatus = Static<typeof VehicleStatusSchema>
export type StorePhysicalVehicleBody = Static<
  typeof StorePhysicalVehicleBodySchema
>
export type ShowPhysicalVehicleParams = Static<
  typeof ShowPhysicalVehicleParamsSchema
>
export type UpdatePhysicalVehicleParams = Static<
  typeof UpdatePhysicalVehicleParamsSchema
>
export type UpdatePhysicalVehicleBody = Static<
  typeof UpdatePhysicalVehicleBodySchema
>
export type DeletePhysicalVehicleParams = Static<
  typeof DeletePhysicalVehicleParamsSchema
>
export type StatePhysicalVehicleParams = Static<
  typeof StatePhysicalVehicleParamsSchema
>
