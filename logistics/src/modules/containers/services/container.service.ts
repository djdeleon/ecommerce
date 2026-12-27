import { FastifyInstance } from 'fastify'
import {
  StoreContainerBody,
  UpdateContainerBody
} from '../schema/container.schema.js'

export async function indexContainer(fastify: FastifyInstance) {
  return await fastify.prisma.container.findMany({
    include: {
      profile: true,
      currentFacility: true,
      nextFacility: true
    },
    orderBy: { createdAt: 'desc' }
  })
}

export async function storeContainer(
  fastify: FastifyInstance,
  data: StoreContainerBody
) {
  return await fastify.prisma.container.create({
    data,
    include: {
      profile: true,
      currentFacility: true,
      nextFacility: true
    }
  })
}

export async function showContainer(fastify: FastifyInstance, id: number) {
  return await fastify.prisma.container.findUniqueOrThrow({
    where: { id },
    include: {
      profile: true,
      currentFacility: true,
      nextFacility: true
    }
  })
}

export async function updateContainer(
  fastify: FastifyInstance,
  id: number,
  data: UpdateContainerBody
) {
  return await fastify.prisma.container.update({
    where: { id },
    data,
    include: {
      profile: true,
      currentFacility: true,
      nextFacility: true
    }
  })
}

export async function deleteContainer(fastify: FastifyInstance, id: number) {
  return await fastify.prisma.container.delete({
    where: { id }
  })
}
