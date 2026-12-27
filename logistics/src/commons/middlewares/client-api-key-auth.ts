import { FastifyReply, FastifyRequest } from 'fastify'

export async function clientApiKeyAuth(req: FastifyRequest, rep: FastifyReply) {
  const { prisma } = req.server
  const apiKey = req.headers['x-api-key'] as string

  if (!apiKey) {
    return rep
      .status(401)
      .send({ error: 'Unauthorized: Missing API Key header.' })
  }

  const client = await prisma.client.findUnique({
    where: { apiKey }
  })

  if (!client || !client.isActive) {
    return rep
      .status(401)
      .send({ error: 'Unauthorized: Invalid or deactivated API Client.' })
  }

  req.clientId = client.id
  req.apiKey = apiKey
}
