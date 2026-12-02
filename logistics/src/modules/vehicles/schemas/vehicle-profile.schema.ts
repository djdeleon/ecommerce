import { Type, type Static } from 'typebox'

// ============================================================================
// Shared Domain Primitives & Value Objects
// ============================================================================
const PositiveIntId = Type.Integer({ minimum: 1 })

export const VehicleTypeSchema = Type.Union([
  Type.Literal('Van'),
  Type.Literal('Truck'),
  Type.Literal('Motorcycle')
])

// ============================================================================
// Core Entity Schema
// ============================================================================
export const VehicleProfileSchema = Type.Object({
  id: PositiveIntId,
  brand: Type.String({ minLength: 1, maxLength: 50 }),
  modelName: Type.String({ minLength: 1, maxLength: 50 }),
  variant: Type.String({ minLength: 1, maxLength: 50 }),
  maxWeightCapacityG: Type.Integer({ minimum: 1 }),
  maxUsableVolumeCbm: Type.Number({ minimum: 0.01 }),
  // Utilization target should be between 0 and 1 (e.g., 0.75 for 75%)
  allocationVolumeTarget: Type.Number({ minimum: 0, maximum: 1 }),
  lengthMm: Type.Integer({ minimum: 1 }),
  widthMm: Type.Integer({ minimum: 1 }),
  heightMm: Type.Integer({ minimum: 1 }),
  type: VehicleTypeSchema,
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' })
})

// ============================================================================
// Action-Specific Request Schemas (Action + Module + Body / Params / Schema)
// ============================================================================
// --- Create ---
export const CreateVehicleProfileBodySchema = Type.Omit(VehicleProfileSchema, [
  'id',
  'createdAt',
  'updatedAt'
])
export const CreateVehicleProfileSchema = {
  body: CreateVehicleProfileBodySchema
}

// --- Show ---
export const ShowVehicleProfileParamsSchema = Type.Object({
  id: PositiveIntId
})
export const ShowVehicleProfileSchema = {
  params: ShowVehicleProfileParamsSchema
}

// --- Update ---
export const UpdateVehicleProfileParamsSchema = Type.Object({
  id: PositiveIntId
})
export const UpdateVehicleProfileBodySchema = Type.Partial(
  CreateVehicleProfileBodySchema,
  {
    minProperties: 1 // Reject empty `{}` payloads on update
  }
)
export const UpdateVehicleProfileSchema = {
  params: UpdateVehicleProfileParamsSchema,
  body: UpdateVehicleProfileBodySchema
}

// --- Delete ---
export const DeleteVehicleProfileParamsSchema = Type.Object({
  id: PositiveIntId
})
export const DeleteVehicleProfileSchema = {
  params: DeleteVehicleProfileParamsSchema
}

// ============================================================================
// Inferred Static Types (1-to-1 with Handlers & Services)
// ============================================================================
export type VehicleProfile = Static<typeof VehicleProfileSchema>
export type VehicleType = Static<typeof VehicleTypeSchema>
export type StoreVehicleProfileBody = Static<
  typeof CreateVehicleProfileBodySchema
>
export type ShowVehicleProfileParams = Static<
  typeof ShowVehicleProfileParamsSchema
>
export type UpdateVehicleProfileParams = Static<
  typeof UpdateVehicleProfileParamsSchema
>
export type UpdateVehicleProfileBody = Static<
  typeof UpdateVehicleProfileBodySchema
>
export type DeleteVehicleProfileParams = Static<
  typeof DeleteVehicleProfileParamsSchema
>
