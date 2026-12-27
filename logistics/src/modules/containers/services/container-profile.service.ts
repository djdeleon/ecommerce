import { FastifyInstance } from 'fastify'
import {
  StoreContainerProfileBody,
  UpdateContainerProfileBody
} from '../schema/container-profile.schema.js'

export async function indexContainerProfile(fastify: FastifyInstance) {
  return await fastify.prisma.containerProfile.findMany({
    orderBy: { createdAt: 'desc' }
  })
}

export async function storeContainerProfile(
  fastify: FastifyInstance,
  data: StoreContainerProfileBody
) {
  return await fastify.prisma.containerProfile.create({ data })
}

export async function showContainerProfile(
  fastify: FastifyInstance,
  id: number
) {
  return await fastify.prisma.containerProfile.findUniqueOrThrow({
    where: { id }
  })
}

export async function updateContainerProfile(
  fastify: FastifyInstance,
  id: number,
  data: UpdateContainerProfileBody
) {
  return await fastify.prisma.containerProfile.update({
    where: { id },
    data
  })
}

export async function deleteContainerProfile(
  fastify: FastifyInstance,
  id: number
) {
  return await fastify.prisma.containerProfile.delete({ where: { id } })
}
