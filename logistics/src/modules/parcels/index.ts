import { FastifyInstance } from 'fastify'
import adminParcelRoutes from './routes/parcel.admin.routes.js'
import parcelRoutes from './routes/parcel.routes.js'
import { clientParcelRoutes } from './routes/parcel.client.routes.js'

export default async function parcelModule(fastify: FastifyInstance) {
  fastify.register(clientParcelRoutes)
  fastify.register(adminParcelRoutes)
  fastify.register(parcelRoutes)
}
