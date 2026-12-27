import { FastifyInstance } from 'fastify'
import { routes } from './routes.js'

export default async function deiveryModule(fastify: FastifyInstance) {
  await fastify.register(routes)
}
