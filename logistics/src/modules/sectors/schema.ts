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

/** GeoJSON Polygon geometry (LinearRing requires at least 4 coordinates with closed ring) */
export const GeoJsonPolygonSchema = Type.Object({
  type: Type.Literal('Polygon'),
  coordinates: Type.Array(
    Type.Array(GeoJsonCoordinateSchema, { minItems: 4 }),
    { minItems: 1 }
  )
})

// ============================================================================
// Core Entity Schema
// ============================================================================
export const SectorSchema = Type.Object({
  id: PositiveIntId,
  code: Type.String({ minLength: 3, maxLength: 15 }),
  facilityId: PositiveIntId,
  zone: GeoJsonPolygonSchema,
  barangayIds: Type.Optional(Type.Array(Type.String({ minLength: 1 }))),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' })
})

// ============================================================================
// Action-Specific Request Schemas (Action + Module + Body / Params / Schema)
// ============================================================================
// --- Create ---
export const CreateSectorBodySchema = Type.Omit(SectorSchema, [
  'id',
  'createdAt',
  'updatedAt'
])
export const CreateSectorSchema = {
  body: CreateSectorBodySchema
}

// --- Show ---
export const ShowSectorParamsSchema = Type.Object({
  id: PositiveIntId
})
export const ShowSectorSchema = {
  params: ShowSectorParamsSchema
}

// --- Update ---
export const UpdateSectorParamsSchema = Type.Object({
  id: PositiveIntId
})
export const UpdateSectorBodySchema = Type.Partial(CreateSectorBodySchema, {
  minProperties: 1 // Reject empty `{}` payloads on update
})
export const UpdateSectorSchema = {
  params: UpdateSectorParamsSchema,
  body: UpdateSectorBodySchema
}

// --- Delete ---
export const DeleteSectorParamsSchema = Type.Object({
  id: PositiveIntId
})
export const DeleteSectorSchema = {
  params: DeleteSectorParamsSchema
}

// ============================================================================
// Inferred Static Types (1-to-1 with Handlers & Services)
// ============================================================================
export type Sector = Static<typeof SectorSchema>
export type GeoJsonPolygon = Static<typeof GeoJsonPolygonSchema>
export type CreateSectorBody = Static<typeof CreateSectorBodySchema>
export type ShowSectorParams = Static<typeof ShowSectorParamsSchema>
export type UpdateSectorParams = Static<typeof UpdateSectorParamsSchema>
export type UpdateSectorBody = Static<typeof UpdateSectorBodySchema>
export type DeleteSectorParams = Static<typeof DeleteSectorParamsSchema>
