import { UserRole } from '@prisma/client'
import { registerUser } from '#modules/users/service.js'
import { FastifyInstance } from 'fastify'
import { createFacility } from './facility.factory.js'
import { RegisterBody } from '#modules/users/schemas.js'

export async function createUser(
  fastify: FastifyInstance,
  role: UserRole,
  overrides?: Partial<RegisterBody>
) {
  const randomSuffix = Math.floor(Math.random() * 10000)

  let assignedFacilityId = overrides?.assignedFacilityId
  if (!assignedFacilityId) {
    const facility = await createFacility(fastify)
    assignedFacilityId = facility.id
  }

  return await registerUser(fastify, {
    firstName: overrides?.firstName ?? 'Test',
    lastName: overrides?.lastName ?? 'User',
    email: overrides?.email ?? `user-${randomSuffix}@example.com`,
    password: overrides?.password ?? 'secretPassword123',
    role: overrides?.role ?? role,
    assignedFacilityId: assignedFacilityId!,
    ...overrides
  })
}
