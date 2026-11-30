import { Type, type Static } from 'typebox'

// ============================================================================
// Shared Domain Primitives & Value Objects
// ============================================================================
const PositiveIntId = Type.Integer({ minimum: 1 })

export const SortingBatchStatusSchema = Type.Union([
  Type.Literal('Scheduled'),
  Type.Literal('Active'),
  Type.Literal('Completed'),
  Type.Literal('Cancelled')
])

// ============================================================================
// Core Entity Schema
// ============================================================================
export const SortingBatchSchema = Type.Object({
  id: PositiveIntId,
  code: Type.String({ minLength: 1, maxLength: 50 }),
  startTime: Type.Optional(Type.String({ format: 'date-time' })),
  endTime: Type.Optional(Type.String({ format: 'date-time' })),
  cutOffTime: Type.String({ format: 'date-time' }),
  facilityId: PositiveIntId,
  status: Type.Optional(SortingBatchStatusSchema),
  completedAt: Type.Optional(Type.String({ format: 'date-time' })),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' })
})

// ============================================================================
// Action-Specific Request Schemas (Action + Module + Body / Params / Schema)
// ============================================================================
// --- Store ---
export const StoreSortingBatchBodySchema = Type.Omit(SortingBatchSchema, [
  'id',
  'code',
  'completedAt',
  'createdAt',
  'updatedAt'
])
export const StoreSortingBatchSchema = {
  body: StoreSortingBatchBodySchema
}

// --- Show ---
export const ShowSortingBatchParamsSchema = Type.Object({
  id: PositiveIntId
})
export const ShowSortingBatchSchema = {
  params: ShowSortingBatchParamsSchema
}

// --- Update ---
export const UpdateSortingBatchParamsSchema = Type.Object({
  id: PositiveIntId
})
export const UpdateSortingBatchBodySchema = Type.Partial(
  Type.Omit(SortingBatchSchema, ['id', 'code', 'createdAt', 'updatedAt']),
  {
    minProperties: 1 // Reject empty `{}` payloads on update
  }
)
export const UpdateSortingBatchSchema = {
  params: UpdateSortingBatchParamsSchema,
  body: UpdateSortingBatchBodySchema
}

// --- Delete ---
export const DeleteSortingBatchParamsSchema = Type.Object({
  id: PositiveIntId
})
export const DeleteSortingBatchSchema = {
  params: DeleteSortingBatchParamsSchema
}

// --- Tunnel Scan ---
export const TunnelScanSortingBatchParamsSchema = Type.Object({
  trackingNumber: Type.String({ minLength: 1, maxLength: 50 })
})
export const TunnelScanSortingBatchSchema = {
  params: TunnelScanSortingBatchParamsSchema
}

// --- Active ---
export const ActiveSortingBatchParamsSchema = Type.Object({
  id: PositiveIntId
})
export const ActiveSortingBatchSchema = {
  params: ActiveSortingBatchParamsSchema
}

// --- Complete ---
export const CompleteSortingBatchParamsSchema = Type.Object({
  id: PositiveIntId
})
export const CompleteSortingBatchSchema = {
  params: CompleteSortingBatchParamsSchema
}

// --- Cancel ---
export const CancelSortingBatchParamsSchema = Type.Object({
  id: PositiveIntId
})
export const CancelSortingBatchBodySchema = Type.Optional(
  Type.Object({
    reason: Type.Optional(Type.String({ minLength: 1, maxLength: 255 }))
  })
)
export const CancelSortingBatchSchema = {
  params: CancelSortingBatchParamsSchema,
  body: CancelSortingBatchBodySchema
}

// ============================================================================
// Inferred Static Types (1-to-1 with Handlers & Services)
// ============================================================================
export type SortingBatch = Static<typeof SortingBatchSchema>
export type SortingBatchStatus = Static<typeof SortingBatchStatusSchema>
export type StoreSortingBatchBody = Static<typeof StoreSortingBatchBodySchema>
export type ShowSortingBatchParams = Static<typeof ShowSortingBatchParamsSchema>
export type UpdateSortingBatchParams = Static<
  typeof UpdateSortingBatchParamsSchema
>
export type UpdateSortingBatchBody = Static<typeof UpdateSortingBatchBodySchema>
export type DeleteSortingBatchParams = Static<
  typeof DeleteSortingBatchParamsSchema
>
export type TunnelScanSortingBatchParams = Static<
  typeof TunnelScanSortingBatchParamsSchema
>
export type ActiveSortingBatchParams = Static<
  typeof ActiveSortingBatchParamsSchema
>
export type CompletedSortingBatchParams = Static<
  typeof CompleteSortingBatchParamsSchema
>
export type CancelSortingBatchParams = Static<
  typeof CancelSortingBatchParamsSchema
>
export type CancelSortingBatchBody = Static<typeof CancelSortingBatchBodySchema>
