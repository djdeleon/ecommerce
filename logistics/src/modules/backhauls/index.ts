import { FastifyInstance } from 'fastify'
import { routes } from './routes.js'

export default async function linehaulModule(fastify: FastifyInstance) {
  await fastify.register(routes)
}
