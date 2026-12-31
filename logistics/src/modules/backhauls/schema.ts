import { Type, type Static } from '@sinclair/typebox'

const PositiveIntId = Type.Integer({ minimum: 1 })

export const BackhaulStatusSchema = Type.Union([
  Type.Literal('Scheduled'),
  Type.Literal('InTransit'),
  Type.Literal('Returned'),
  Type.Literal('Cancelled')
])

export const BackhaulSchema = Type.Object({
  id: PositiveIntId,
  networkLegId: PositiveIntId,
  fleetTransportId: PositiveIntId,
  code: Type.String({ minLength: 1, maxLength: 50 }),
  status: BackhaulStatusSchema,
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' })
})

// --- Show ---
export const ShowBackhaulParamsSchema = Type.Object({
  id: PositiveIntId
})
export const ShowBackhaulSchema = {
  params: ShowBackhaulParamsSchema
}

export type Backhaul = Static<typeof BackhaulSchema>
export type BackhaulStatus = Static<typeof BackhaulStatusSchema>
export type ShowBackhaulParams = Static<typeof ShowBackhaulParamsSchema>
