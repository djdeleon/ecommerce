import { Type, type Static } from 'typebox'

// ============================================================================
// Shared Domain Primitives & Value Objects
// ============================================================================
const PositiveIntId = Type.Integer({ minimum: 1 })
const BagCode = Type.String({ minLength: 1, maxLength: 50 })

export const MasterBagStatusSchema = Type.Union([
  Type.Literal('Open'),
  Type.Literal('Full'),
  Type.Literal('Sealed'),
  Type.Literal('Dispatched'),
  Type.Literal('Delivered'),
  Type.Literal('Unbagged')
])

// ============================================================================
// Core Entity Schema
// ============================================================================
export const MasterBagSchema = Type.Object({
  id: PositiveIntId,
  code: BagCode,
  fleetTransportId: Type.Optional(PositiveIntId),
  sortingBatchId: PositiveIntId,
  currentFacilityId: PositiveIntId,
  nextFacilityId: PositiveIntId,
  totalWeight: Type.Integer({ minimum: 0 }),
  totalCbm: Type.Number({ minimum: 0 }),
  totalParcels: Type.Integer({ minimum: 0 }),
  status: Type.Optional(MasterBagStatusSchema),
  sealedAt: Type.Optional(Type.String({ format: 'date-time' })),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' })
})

// ============================================================================
// Action-Specific Request Schemas (Action + Module + Body / Params / Schema)
// ============================================================================
// --- Create ---
export const CreateMasterBagBodySchema = Type.Omit(MasterBagSchema, [
  'id',
  'code',
  'sealedAt',
  'createdAt',
  'updatedAt'
])
export const CreateMasterBagSchema = {
  body: CreateMasterBagBodySchema
}

// --- Show ---
export const ShowMasterBagParamsSchema = Type.Object({
  code: BagCode
})
export const ShowMasterBagSchema = {
  params: ShowMasterBagParamsSchema
}

// --- Update ---
export const UpdateMasterBagParamsSchema = Type.Object({
  code: BagCode
})
export const UpdateMasterBagBodySchema = Type.Partial(
  Type.Omit(MasterBagSchema, ['id', 'code', 'createdAt', 'updatedAt']),
  {
    minProperties: 1 // Reject empty `{}` payloads on update
  }
)
export const UpdateMasterBagSchema = {
  params: UpdateMasterBagParamsSchema,
  body: UpdateMasterBagBodySchema
}

// --- Delete ---
export const DeleteMasterBagParamsSchema = Type.Object({
  code: BagCode
})
export const DeleteMasterBagSchema = {
  params: DeleteMasterBagParamsSchema
}

// --- Seal ---
export const SealMasterBagParamsSchema = Type.Object({
  code: BagCode
})
export const SealMasterBagSchema = {
  params: SealMasterBagParamsSchema
}

// --- Dispatch ---
export const DispatchMasterBagParamsSchema = Type.Object({
  code: BagCode
})
export const DispatchMasterBagSchema = {
  params: DispatchMasterBagParamsSchema
}

// --- Deliver ---
export const DeliverMasterBagParamsSchema = Type.Object({
  code: BagCode
})
export const DeliverMasterBagSchema = {
  params: DeliverMasterBagParamsSchema
}

// --- Unbag ---
export const UnbagMasterBagParamsSchema = Type.Object({
  code: BagCode
})
export const UnbagMasterBagSchema = {
  params: UnbagMasterBagParamsSchema
}

// --- Label ---
export const LabelMasterBagParamsSchema = Type.Object({
  code: BagCode
})
export const LabelMasterBagSchema = {
  params: LabelMasterBagParamsSchema
}

// ============================================================================
// Inferred Static Types (1-to-1 with Handlers & Services)
// ============================================================================
export type MasterBag = Static<typeof MasterBagSchema>
export type MasterBagStatus = Static<typeof MasterBagStatusSchema>
export type CreateMasterBagBody = Static<typeof CreateMasterBagBodySchema>
export type ShowMasterBagParams = Static<typeof ShowMasterBagParamsSchema>
export type UpdateMasterBagParams = Static<typeof UpdateMasterBagParamsSchema>
export type UpdateMasterBagBody = Static<typeof UpdateMasterBagBodySchema>
export type DeleteMasterBagParams = Static<typeof DeleteMasterBagParamsSchema>
export type SealMasterBagParams = Static<typeof SealMasterBagParamsSchema>
export type DispatchMasterBagParams = Static<
  typeof DispatchMasterBagParamsSchema
>
export type DeliverMasterBagParams = Static<typeof DeliverMasterBagParamsSchema>
export type UnbagMasterBagParams = Static<typeof UnbagMasterBagParamsSchema>
export type LabelMasterBagParams = Static<typeof LabelMasterBagParamsSchema>
