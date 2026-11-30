import { FastifyInstance } from 'fastify'
import masterBagRoutes from './routes/master-bag.route.js'
import { sortingBatchRoutes } from './routes/sorting-batch.route.js'

export default async function sortationModule(fastify: FastifyInstance) {
  await fastify.register(sortingBatchRoutes)
  await fastify.register(masterBagRoutes)
}
