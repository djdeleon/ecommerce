import { Type, type Static } from 'typebox'

// ============================================================================
// Shared Domain Primitives & Value Objects
// ============================================================================
const PositiveIntId = Type.Integer({ minimum: 1 })

/** GeoJSON coordinate pair: [longitude, latitude] */
export const GeoJsonCoordinateSchema = Type.Tuple([
  Type.Number({ minimum: -180, maximum: 180 }),
  Type.Number({ minimum: -90, maximum: 90 })
])

/** GeoJSON LineString geometry (requires at least 2 points for a valid leg) */
export const GeoJsonLineStringSchema = Type.Object({
  type: Type.Literal('LineString'),
  coordinates: Type.Array(GeoJsonCoordinateSchema, { minItems: 2 })
})

export const TransitModeSchema = Type.Union([
  Type.Literal('LandShuttle'),
  Type.Literal('HighwayLinehaul'),
  Type.Literal('MaritimeRoro'),
  Type.Literal('AirFreight')
])

// ============================================================================
// Core Entity Schema
// ============================================================================
export const NetworkLegSchema = Type.Object({
  id: PositiveIntId,
  sourceFacilityId: PositiveIntId,
  destinationFacilityId: PositiveIntId,
  laneCode: Type.String({ minLength: 2, maxLength: 20 }),
  route: GeoJsonLineStringSchema,
  distanceMtr: Type.Integer({ minimum: 1 }),
  vehicleProfile: Type.String({ minLength: 1, maxLength: 50 }),
  baseTransitDuration: Type.Integer({
    minimum: 1,
    description: 'Duration in seconds'
  }),
  mode: TransitModeSchema,
  cutOffTime: Type.String({
    pattern: '^([01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d$',
    description: '24-hour time format (HH:mm:ss)'
  }),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' })
})

// ============================================================================
// Action-Specific Request Schemas (Action + Module + Body / Params / Schema)
// ============================================================================
// --- Create ---
export const CreateNetworkLegBodySchema = Type.Omit(NetworkLegSchema, [
  'id',
  'createdAt',
  'updatedAt'
])
export const CreateNetworkLegSchema = {
  body: CreateNetworkLegBodySchema
}

// --- Show ---
export const ShowNetworkLegParamsSchema = Type.Object({
  id: PositiveIntId
})
export const ShowNetworkLegSchema = {
  params: ShowNetworkLegParamsSchema
}

// --- Update ---
export const UpdateNetworkLegParamsSchema = Type.Object({
  id: PositiveIntId
})
export const UpdateNetworkLegBodySchema = Type.Partial(
  CreateNetworkLegBodySchema,
  {
    minProperties: 1 // Reject empty `{}` payloads on update
  }
)
export const UpdateNetworkLegSchema = {
  params: UpdateNetworkLegParamsSchema,
  body: UpdateNetworkLegBodySchema
}

// --- Delete ---
export const DeleteNetworkLegParamsSchema = Type.Object({
  id: PositiveIntId
})
export const DeleteNetworkLegSchema = {
  params: DeleteNetworkLegParamsSchema
}

// ============================================================================
// Inferred Static Types (1-to-1 with Handlers & Services)
// ============================================================================
export type NetworkLeg = Static<typeof NetworkLegSchema>
export type TransitMode = Static<typeof TransitModeSchema>
export type CreateNetworkLegBody = Static<typeof CreateNetworkLegBodySchema>
export type ShowNetworkLegParams = Static<typeof ShowNetworkLegParamsSchema>
export type UpdateNetworkLegParams = Static<typeof UpdateNetworkLegParamsSchema>
export type UpdateNetworkLegBody = Static<typeof UpdateNetworkLegBodySchema>
export type DeleteNetworkLegParams = Static<typeof DeleteNetworkLegParamsSchema>
