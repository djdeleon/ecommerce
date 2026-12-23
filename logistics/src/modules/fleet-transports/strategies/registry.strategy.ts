import { FleetTransportType } from '@prisma/client'
import { DispatchHandler } from './dispatch.strategy.js'
import { handleManifestDispatch } from './manifest-dispatch.strategy.js'
import { handleLinehaulDispatch } from './linehaul-dispatch.strategy.js'
import { handleDeliveryDispatch } from './delivery-dispatch.strategy.js'

export const dispatchHandlers: Record<FleetTransportType, DispatchHandler> = {
  [FleetTransportType.Manifest]: handleManifestDispatch,
  [FleetTransportType.Linehaul]: handleLinehaulDispatch,
  [FleetTransportType.Delivery]: handleDeliveryDispatch
}
