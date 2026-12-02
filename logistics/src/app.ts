import fastifyJwt from '@fastify/jwt'
import fastifyBcrypt from 'fastify-bcrypt'
import autoLoad from '@fastify/autoload'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'
import fp from 'fastify-plugin'
import cors from '@fastify/cors'
import { UserRole } from '@prisma/client'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { FastifyPluginCallback } from 'fastify'

const main: FastifyPluginAsyncTypebox = async (fastify) => {
  const __filename = fileURLToPath(import.meta.url)
  const __dirname = dirname(__filename)
  const isTsRuntime = __filename.endsWith('.ts')
  const scriptExtension = isTsRuntime ? 'ts' : 'js'

  await fastify.register(fastifyJwt, {
    secret: process.env.JWT_SECRET || 'jwt_logistics_development'
  })

  await fastify.register(
    fastifyBcrypt as unknown as FastifyPluginCallback<{
      saltWorkFactor?: number
    }>,
    {
      saltWorkFactor: 10
    }
  )

  await fastify.register(cors, {
    origin: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    credentials: true
  })

  fastify.get('/', async () => {
    return {
      status: 'success',
      message: 'Hello from the Logistics Fastify Backend microservice!',
      timestamp: new Date().toISOString(),
      system: 'Mock 3PL Engine active'
    }
  })

  fastify.get('/managers', async (request, reply) => {
    const data = await fastify.prisma.user.findMany({
      where: { role: UserRole.Manager }
    })

    return reply.status(200).send({
      message: 'Managers retrieved.',
      data
    })
  })

  await fastify.register(autoLoad, {
    dir: join(__dirname, 'commons/plugins'),
    matchFilter: (path) => path.endsWith(`.${scriptExtension}`)
  })

  await fastify.register(autoLoad, {
    dir: join(__dirname, 'commons/errors'),
    matchFilter: (path) => path.endsWith(`.${scriptExtension}`)
  })

  await fastify.register(autoLoad, {
    dir: join(__dirname, 'modules'),
    maxDepth: 1,
    matchFilter: (path) => path.endsWith(`.${scriptExtension}`),
    dirNameRoutePrefix: false
  })
}

export default fp(main)
