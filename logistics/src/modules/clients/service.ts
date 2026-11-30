import { encryptSecret } from '#commons/utils/crypto.js'
import crypto from 'crypto'
import { prisma } from '#commons/database/prisma.js'
import { FastifyInstance } from 'fastify'

export async function indexClient() {
  return await prisma.client.findMany()
}

export async function storeClient(fastify: FastifyInstance, name: string) {
  const webhookUrl = 'http://reverse-proxy/api/v1/logistics/webhook'
  const apiKey = 'apk_' + crypto.randomBytes(16).toString('hex')
  const plainTextSecret = crypto.randomBytes(32).toString('hex')
  const webhookTextSecret = crypto.randomBytes(32).toString('hex')
  const encryptedApiSecret = encryptSecret(plainTextSecret)
  const encryptedWebhookSecret = encryptSecret(webhookTextSecret)

  console.log(`SAVE: ${plainTextSecret}`)

  const client = await fastify.prisma.client.create({
    data: {
      name,
      apiKey,
      apiSecret: encryptedApiSecret,
      webhookUrl: webhookUrl,
      webhookSecret: encryptedWebhookSecret
    }
  })

  return { client, plainTextSecret }
}

export async function showClient(fastify: FastifyInstance, clientId: number) {
  return await fastify.prisma.client.findUniqueOrThrow({
    where: { id: clientId }
  })
}

export async function updateClient(
  fastify: FastifyInstance,
  clientId: number,
  data: { name?: string; webhookUrl?: string; isActive?: boolean }
) {
  return await fastify.prisma.client.update({
    where: { id: clientId },
    data
  })
}

export async function deleteClient(fastify: FastifyInstance, clientId: number) {
  const parcelsCount = await fastify.prisma.parcel.count({
    where: {
      trackingNumberRel: {
        clientId: clientId
      }
    }
  })

  if (parcelsCount > 0) {
    throw {
      statusCode: 400,
      error: 'Conflict',
      message:
        'Cannot delete client with existing shipment records. Please deactivate the client instead to preserve history.'
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.trackingNumber.deleteMany({
      where: { clientId }
    })
    await tx.client.delete({
      where: { id: clientId }
    })
  })
}
