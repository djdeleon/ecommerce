import { FastifyInstance } from 'fastify'
import {
  ContainerProfile,
  Container,
  ContainerBarcode,
  ContainerStatus
} from '@prisma/client'
import { createFacility } from './facility.factory.js'
import { storeContainerProfile } from '#modules/containers/services/container-profile.service.js'
import { storeContainer } from '#modules/containers/services/container.service.js'
import { StoreContainerProfileBody } from '#modules/containers/schema/container-profile.schema.js'
import { StoreContainerBody } from '#modules/containers/schema/container.schema.js'
import { StoreContainerBarcodeBody } from '#modules/containers/schema/container-barcode.schema.js'
import { storeContainerBarcode } from '#modules/containers/services/container-barcode.service.js'

export async function createContainerProfile(
  fastify: FastifyInstance,
  overrides: Partial<StoreContainerProfileBody> = {}
): Promise<ContainerProfile> {
  const payload: StoreContainerProfileBody = {
    brand: 'Orbis',
    type: 'Gaylord Box',
    variant: 'Single-Wall Standard',
    maxWeightGrams: 150000,
    maxVolumeCbm: 1.51,
    lengthCm: 121.9,
    widthCm: 101.6,
    heightCm: 121.9,
    ...overrides
  }

  return await storeContainerProfile(fastify, payload)
}

export async function createContainer(
  fastify: FastifyInstance,
  overrides: Partial<StoreContainerBody> = {}
): Promise<Container> {
  const profileId =
    overrides.profileId ?? (await createContainerProfile(fastify)).id

  const currentFacilityId =
    overrides.currentFacilityId ?? (await createFacility(fastify)).id

  const nextFacilityId =
    overrides.nextFacilityId ?? (await createFacility(fastify)).id

  const payload: StoreContainerBody = {
    profileId,
    currentFacilityId,
    nextFacilityId,
    ...overrides
  }

  return await storeContainer(fastify, payload)
}

export async function createContainerBarcode(
  fastify: FastifyInstance,
  overrides: Partial<StoreContainerBarcodeBody> = {}
): Promise<ContainerBarcode> {
  const containerId =
    overrides.containerId ?? (await createContainer(fastify)).id

  const code =
    overrides.code ?? `CB-${Math.floor(100000 + Math.random() * 900000)}`

  const status = overrides.status ?? ContainerStatus.Open

  const payload: StoreContainerBarcodeBody = {
    containerId,
    code,
    status,
    totalWeightGrams: 0,
    totalVolumeCbm: 0,
    totalDeclaredValue: 0,
    totalParcels: 0,
    ...overrides
  }

  return await storeContainerBarcode(fastify, payload)
}
