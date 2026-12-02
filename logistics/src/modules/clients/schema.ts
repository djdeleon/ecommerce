import { Type, type Static } from 'typebox'

// ============================================================================
// Shared Domain Primitives & Value Objects
// ============================================================================
const PositiveIntId = Type.Integer({ minimum: 1 })

// ============================================================================
// Core Entity Schema
// ============================================================================
export const ClientSchema = Type.Object({
  id: PositiveIntId,
  name: Type.String({
    minLength: 2,
    maxLength: 50,
    description: "Client's name"
  }),
  apiKey: Type.String(),
  apiSecret: Type.String(),
  webhookUrl: Type.String({ format: 'uri' }),
  webhookSecret: Type.String(),
  isActive: Type.Boolean(),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' })
})

// ============================================================================
// Action-Specific Request Schemas (Action + Module + Body / Params / Schema)
// ============================================================================
// --- Create ---
export const CreateClientBodySchema = Type.Pick(ClientSchema, ['name'])
export const CreateClientSchema = {
  body: CreateClientBodySchema
}

// --- Show ---
export const ShowClientParamsSchema = Type.Object({
  id: PositiveIntId
})
export const ShowClientSchema = {
  params: ShowClientParamsSchema
}

// --- Update ---
export const UpdateClientParamsSchema = Type.Object({
  id: PositiveIntId
})
export const UpdateClientBodySchema = Type.Partial(
  Type.Pick(ClientSchema, ['name', 'webhookUrl', 'isActive']),
  {
    minProperties: 1 // Reject empty `{}` payloads on update
  }
)
export const UpdateClientSchema = {
  params: UpdateClientParamsSchema,
  body: UpdateClientBodySchema
}

// --- Delete ---
export const DeleteClientParamsSchema = Type.Object({
  id: PositiveIntId
})
export const DeleteClientSchema = {
  params: DeleteClientParamsSchema
}

// ============================================================================
// Inferred Static Types (1-to-1 with Handlers & Services)
// ============================================================================
export type Client = Static<typeof ClientSchema>
export type CreateClientBody = Static<typeof CreateClientBodySchema>
export type ShowClientParams = Static<typeof ShowClientParamsSchema>
export type UpdateClientParams = Static<typeof UpdateClientParamsSchema>
export type UpdateClientBody = Static<typeof UpdateClientBodySchema>
export type DeleteClientParams = Static<typeof DeleteClientParamsSchema>
