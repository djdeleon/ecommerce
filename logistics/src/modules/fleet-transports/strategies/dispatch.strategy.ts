import { FastifyInstance } from 'fastify'
import { Prisma } from '@prisma/client'

export type FleetTransportWithRelations = Prisma.FleetTransportGetPayload<{
  include: {
    facility: true
    barcodes: {
      include: {
        parcels: true
      }
    }
    manifest: {
      include: {
        parcels: true
      }
    }
    linehaul: {
      include: {
        parcels: true
      }
    }
    delivery: {
      include: {
        parcels: true
      }
    }
    networkLeg: true
    courier: {
      include: {
        user: true
      }
    }
  }
}>

export interface DispatchContext {
  fastify: FastifyInstance
  tx: Prisma.TransactionClient
  fleetTransport: FleetTransportWithRelations
}

export type DispatchHandler = (context: DispatchContext) => Promise<void>
