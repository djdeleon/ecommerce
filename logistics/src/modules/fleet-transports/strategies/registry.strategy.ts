import { FleetTransportType } from '@prisma/client'
import { DispatchHandler } from './dispatch.strategy.js'
import { handleManifestDispatch } from './manifest-dispatch.strategy.js'
import { handleLineHaulDispatch } from './line-haul-dispatch.strategy.js'
import { handleDeliveryDispatch } from './delivery-dispatch.strategy.js'

export const dispatchHandlers: Record<FleetTransportType, DispatchHandler> = {
  [FleetTransportType.Manifest]: handleManifestDispatch,
  [FleetTransportType.LineHaul]: handleLineHaulDispatch,
  [FleetTransportType.Delivery]: handleDeliveryDispatch
}
