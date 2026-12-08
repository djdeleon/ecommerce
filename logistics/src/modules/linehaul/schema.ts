import { Type, type Static } from '@sinclair/typebox'

const PositiveIntId = Type.Integer({ minimum: 1 })

export const LinehaulStatusSchema = Type.Union([
  Type.Literal('Scheduled'),
  Type.Literal('InTransit'),
  Type.Literal('Completed'),
  Type.Literal('Cancelled')
])

export const LinehaulSchema = Type.Object({
  id: PositiveIntId,
  networkLegId: PositiveIntId,
  fleetTransportId: PositiveIntId,
  code: Type.String({ minLength: 1, maxLength: 50 }),
  status: LinehaulStatusSchema,
  currentWeightGrams: Type.Integer({ minimum: 0 }),
  currentVolumeCbm: Type.Number({ minimum: 0 }),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' })
})

// --- Store ---
export const StoreLinehaulBodySchema = Type.Object({
  networkLegId: PositiveIntId,
  courierId: Type.Optional(Type.Integer({ minimum: 0 })),
  vehicleId: PositiveIntId,
  scheduledTime: Type.String({ format: 'date-time' }),
  masterBagIds: Type.Array(PositiveIntId, { minItems: 1 }),
  currentWeightGrams: Type.Integer({ minimum: 0 }),
  currentVolumeCbm: Type.Number({ minimum: 0 })
})

export const StoreLinehaulSchema = {
  body: StoreLinehaulBodySchema
}

// --- Show ---
export const ShowLinehaulParamsSchema = Type.Object({
  code: Type.String({ minLength: 1, maxLength: 50 })
})
export const ShowLinehaulSchema = {
  params: ShowLinehaulParamsSchema
}

// --- Update ---
export const UpdateLinehaulParamsSchema = Type.Object({
  code: Type.String({ minLength: 1, maxLength: 50 })
})
export const UpdateLinehaulBodySchema = Type.Partial(
  Type.Object({
    networkLegId: PositiveIntId,
    status: LinehaulStatusSchema,
    currentWeightGrams: Type.Integer({ minimum: 0 }),
    currentVolumeCbm: Type.Number({ minimum: 0 })
  }),
  {
    minProperties: 1 // Reject empty `{}` payloads on update
  }
)
export const UpdateLinehaulSchema = {
  params: UpdateLinehaulParamsSchema,
  body: UpdateLinehaulBodySchema
}

// --- Delete ---
export const DeleteLinehaulParamsSchema = Type.Object({
  code: Type.String({ minLength: 1, maxLength: 50 })
})
export const DeleteLinehaulSchema = {
  params: DeleteLinehaulParamsSchema
}

export type Linehaul = Static<typeof LinehaulSchema>
export type LinehaulStatus = Static<typeof LinehaulStatusSchema>
export type StoreLinehaulBody = Static<typeof StoreLinehaulBodySchema>
export type ShowLinehaulParams = Static<typeof ShowLinehaulParamsSchema>
export type UpdateLinehaulParams = Static<typeof UpdateLinehaulParamsSchema>
export type UpdateLinehaulBody = Static<typeof UpdateLinehaulBodySchema>
export type DeleteLinehaulParams = Static<typeof DeleteLinehaulParamsSchema>
