import { FastifyInstance } from 'fastify'
import containerProfileRoutes from './routes/container-profile.route.js'
import containerRoutes from './routes/container.route.js'
import containerBarcodeRoutes from './routes/container-barcode.route.js'

export default async function vehicleModule(fastify: FastifyInstance) {
  await fastify.register(containerProfileRoutes)
  await fastify.register(containerRoutes)
  await fastify.register(containerBarcodeRoutes)
}
