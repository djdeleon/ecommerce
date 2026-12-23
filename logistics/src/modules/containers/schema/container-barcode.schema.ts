import { Type, type Static } from 'typebox'
import { ContainerSchema } from './container.schema.js'

// ============================================================================
// Shared Domain Primitives & Value Objects
// ============================================================================
const PositiveIntId = Type.Integer({ minimum: 1 })

export const ContainerStatusSchema = Type.Union([
  Type.Literal('Open'),
  Type.Literal('Full'),
  Type.Literal('Sealed'),
  Type.Literal('Delivered'),
  Type.Literal('Unbagged')
])

// ============================================================================
// Core Entity Schema
// ============================================================================
export const ContainerBarcodeSchema = Type.Object({
  id: PositiveIntId,
  code: Type.String({ minLength: 1, maxLength: 50 }),
  containerId: PositiveIntId,
  container: Type.Optional(ContainerSchema),
  sortingBatchId: Type.Optional(Type.Integer({ minimum: 1 })),
  fleetTransportId: Type.Optional(Type.Integer({ minimum: 1 })),
  status: ContainerStatusSchema,
  totalWeightGrams: Type.Integer({ minimum: 0 }),
  totalVolumeCbm: Type.Number({ minimum: 0 }),
  totalDeclaredValue: Type.Number({ minimum: 0 }),
  totalParcels: Type.Integer({ minimum: 0 }),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' })
})

// ============================================================================
// Action-Specific Request Schemas
// ============================================================================
// --- Index ---
export const IndexContainerBarcodeResponseSchema = Type.Object({
  message: Type.String(),
  data: Type.Array(ContainerBarcodeSchema)
})

// --- Store ---
export const StoreContainerBarcodeBodySchema = Type.Omit(
  ContainerBarcodeSchema,
  ['id', 'container', 'createdAt', 'updatedAt']
)
export const StoreContainerBarcodeSchema = {
  body: StoreContainerBarcodeBodySchema
}

// --- Show ---
export const ShowContainerBarcodeParamsSchema = Type.Object({
  id: PositiveIntId
})
export const ShowContainerBarcodeSchema = {
  params: ShowContainerBarcodeParamsSchema
}

// --- Update ---
export const UpdateContainerBarcodeParamsSchema = Type.Object({
  id: PositiveIntId
})
export const UpdateContainerBarcodeBodySchema = Type.Partial(
  StoreContainerBarcodeBodySchema,
  {
    minProperties: 1
  }
)
export const UpdateContainerBarcodeSchema = {
  params: UpdateContainerBarcodeParamsSchema,
  body: UpdateContainerBarcodeBodySchema
}

// --- Delete ---
export const DeleteContainerBarcodeParamsSchema = Type.Object({
  id: PositiveIntId
})
export const DeleteContainerBarcodeSchema = {
  params: DeleteContainerBarcodeParamsSchema
}

// --- Full ---
export const FullContainerBarcodeParamsSchema = Type.Object({
  id: PositiveIntId
})
export const FullContainerBarcodeSchema = {
  params: FullContainerBarcodeParamsSchema
}

// --- Seal ---
export const SealContainerBarcodeParamsSchema = Type.Object({
  id: PositiveIntId
})
export const SealContainerBarcodeSchema = {
  params: SealContainerBarcodeParamsSchema
}

// --- InCargo ---
export const InCargoContainerBarcodeParamsSchema = Type.Object({
  id: PositiveIntId
})
export const InCargoContainerBarcodeSchema = {
  params: InCargoContainerBarcodeParamsSchema
}

// --- Deliver ---
export const DeliverContainerBarcodeParamsSchema = Type.Object({
  id: PositiveIntId
})
export const DeliverContainerBarcodeSchema = {
  params: DeliverContainerBarcodeParamsSchema
}

// --- Unbag ---
export const UnbagContainerBarcodeParamsSchema = Type.Object({
  id: PositiveIntId
})
export const UnbagContainerBarcodeSchema = {
  params: UnbagContainerBarcodeParamsSchema
}

// --- Label ---
export const LabelContainerBarcodeParamsSchema = Type.Object({
  id: PositiveIntId
})
export const LabelContainerBarcodeSchema = {
  params: LabelContainerBarcodeParamsSchema
}

// ============================================================================
// Inferred Static Types
// ============================================================================
export type ContainerBarcode = Static<typeof ContainerBarcodeSchema>
export type ContainerStatus = Static<typeof ContainerStatusSchema>
export type StoreContainerBarcodeBody = Static<
  typeof StoreContainerBarcodeBodySchema
>
export type ShowContainerBarcodeParams = Static<
  typeof ShowContainerBarcodeParamsSchema
>
export type UpdateContainerBarcodeParams = Static<
  typeof UpdateContainerBarcodeParamsSchema
>
export type UpdateContainerBarcodeBody = Static<
  typeof UpdateContainerBarcodeBodySchema
>
export type DeleteContainerBarcodeParams = Static<
  typeof DeleteContainerBarcodeParamsSchema
>
export type FullContainerBarcodeParams = Static<
  typeof FullContainerBarcodeParamsSchema
>
export type SealContainerBarcodeParams = Static<
  typeof SealContainerBarcodeParamsSchema
>
export type InCargoContainerBarcodeParams = Static<
  typeof InCargoContainerBarcodeParamsSchema
>
export type DeliverContainerBarcodeParams = Static<
  typeof DeliverContainerBarcodeParamsSchema
>
export type UnbagContainerBarcodeParams = Static<
  typeof UnbagContainerBarcodeParamsSchema
>
export type LabelContainerBarcodeParams = Static<
  typeof LabelContainerBarcodeParamsSchema
>
