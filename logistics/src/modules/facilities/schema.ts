import { Type, type Static } from 'typebox'

// ============================================================================
// Shared Domain Primitives & Value Objects
// ============================================================================
const PositiveIntId = Type.Integer({ minimum: 1 })

export const FacilityTypeSchema = Type.Union([
  Type.Literal('MegaGateway'),
  Type.Literal('DistributionCenter'),
  Type.Literal('LocalBranch')
])

// ============================================================================
// Core Entity Schema
// ============================================================================
export const FacilitySchema = Type.Object({
  id: PositiveIntId,
  name: Type.String({
    minLength: 3,
    maxLength: 100,
    description: 'Official name of the logistics facility or hub',
    examples: ['Bulacan Mega Gateway']
  }),
  code: Type.String({ minLength: 1, maxLength: 15 }),
  type: FacilityTypeSchema,
  address: Type.String({
    minLength: 5,
    description: 'Physical street address of the facility'
  }),
  longitude: Type.Number({
    minimum: -180,
    maximum: 180,
    description: 'Geographic longitude coordinate',
    examples: [120.9842]
  }),
  latitude: Type.Number({
    minimum: -90,
    maximum: 90,
    description: 'Geographic latitude coordinate',
    examples: [14.5995]
  }),
  parentId: Type.Optional(
    Type.Union([
      Type.Integer({
        minimum: 1,
        description:
          'ID of the parent facility in the logistics network hierarchy'
      }),
      Type.Null()
    ])
  ),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' })
})

// ============================================================================
// Action-Specific Request Schemas (Action + Module + Body / Params / Schema)
// ============================================================================
// --- Index ---
export const IndexFacilitySchema = {}

// --- Create ---
export const CreateFacilityBodySchema = Type.Omit(FacilitySchema, [
  'id',
  'code',
  'createdAt',
  'updatedAt'
])
export const CreateFacilitySchema = {
  body: CreateFacilityBodySchema,
  response: {
    201: Type.Object({
      message: Type.String(),
      data: Type.Object({
        id: Type.Number(),
        name: Type.String(),
        type: Type.String(),
        code: Type.String(),
        address: Type.String(),
        parent_id: Type.Union([Type.Number(), Type.Null()])
      })
    }),
    401: Type.Object({
      error: Type.String()
    })
  }
}

// --- Show ---
export const ShowFacilityParamsSchema = Type.Object({
  id: PositiveIntId
})
export const ShowFacilitySchema = {
  params: ShowFacilityParamsSchema
}

// --- Update ---
export const UpdateFacilityParamsSchema = Type.Object({
  id: PositiveIntId
})
export const UpdateFacilityBodySchema = Type.Partial(CreateFacilityBodySchema, {
  minProperties: 1 // Reject empty `{}` payloads on update
})
export const UpdateFacilitySchema = {
  params: UpdateFacilityParamsSchema,
  body: UpdateFacilityBodySchema
}

// --- Delete ---
export const DeleteFacilityParamsSchema = Type.Object({
  id: PositiveIntId
})
export const DeleteFacilitySchema = {
  params: DeleteFacilityParamsSchema
}

// --- Assign Courier ---
export const AssignFacilityParamsSchema = Type.Object({
  id: PositiveIntId
})
export const AssignFacilityBodySchema = Type.Object({
  userId: Type.Integer({
    minimum: 1,
    description: 'ID of the courier being assigned'
  })
})
export const AssignFacilitySchema = {
  params: AssignFacilityParamsSchema,
  body: AssignFacilityBodySchema,
  response: {
    200: Type.Object({
      message: Type.String(),
      data: Type.Any()
    }),
    400: Type.Object({
      error: Type.String()
    }),
    404: Type.Object({
      error: Type.String()
    })
  }
}

// ============================================================================
// Service Helpers & Inferred Static Types (1-to-1 with Handlers & Services)
// ============================================================================
export const CreateFacilityDataSchema = Type.Omit(CreateFacilityBodySchema, [
  'parentId'
])

export interface AssignCourierData {
  id: number
  userId: number
}

export type Facility = Static<typeof FacilitySchema>
export type FacilityType = Static<typeof FacilityTypeSchema>
export type CreateFacilityBody = Static<typeof CreateFacilityBodySchema>
export type CreateFacilityData = Static<typeof CreateFacilityDataSchema>
export type ShowFacilityParams = Static<typeof ShowFacilityParamsSchema>
export type UpdateFacilityParams = Static<typeof UpdateFacilityParamsSchema>
export type UpdateFacilityBody = Static<typeof UpdateFacilityBodySchema>
export type DeleteFacilityParams = Static<typeof DeleteFacilityParamsSchema>
export type AssignFacilityParams = Static<typeof AssignFacilityParamsSchema>
export type AssignFacilityBody = Static<typeof AssignFacilityBodySchema>
