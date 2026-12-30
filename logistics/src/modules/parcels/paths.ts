import { compilePath } from '#commons/utils/path-compiler.js'

const createPath = <T extends Record<string, string | number>>(
  path: string
) => {
  const fn = (params: T | string | number) => {
    const paramObj =
      typeof params === 'object' ? params : { trackingNumber: params }
    return compilePath(path, paramObj as Record<string, string | number>)
  }
  fn.url = path
  return fn
}

export const parcels = {
  //   getArrivedAtOriginHub: createPath('/parcels/arrived-at-origin-hub'),
  store: '/parcels',
  //   waybill: createPath('/parcels/:trackingNumber/waybill'),
  //   pickedUp: createPath('/parcels/:trackingNumber/picked-up'),
  //   bagged: createPath('/parcels/:trackingNumber/bagged'),
  //   departedFromHub: createPath('/parcels/:trackingNumber/departed-from-hub'),
  //   arrivedAtHub: createPath('/parcels/:trackingNumber/arrived-at-hub'),
  //   delivered: createPath('/parcels/:trackingNumber/delivered'),
  //   outForDelivery: createPath('/parcels/:trackingNumber/out-for-delivery'),
  //   journey: createPath('/parcels/:trackingNumber/journey'),

  getParcelsByCustomerId: createPath('/api/v1/parcels/:customerId'),

  readyForPickup: createPath(
    '/api/v1/parcels/:trackingNumber/ready-for-pickup'
  ),
  pickUp: createPath('/api/v1/parcels/:trackingNumber/pick-up'),
  droppedAtOriginHub: createPath(
    '/api/v1/parcels/:trackingNumber/dropped-at-origin-hub'
  ),
  departedFromOriginHub: createPath(
    '/api/v1/parcels/:trackingNumber/departed-from-origin-hub'
  ),
  arrivedAtHub: createPath('/api/v1/parcels/:trackingNumber/arrived-at-hub'),
  offload: createPath('/api/v1/parcels/:trackingNumber/offload'),
  bagged: createPath('/api/v1/parcels/:trackingNumber/bagged'),
  inCargo: createPath('/api/v1/parcels/:trackingNumber/in-cargo'),
  departedFromHub: createPath(
    '/api/v1/parcels/:trackingNumber/departed-from-hub'
  ),
  arrivedAtDestinationHub: createPath(
    '/api/v1/parcels/:trackingNumber/arrived-at-destination-hub'
  ),
  outForDelivery: createPath(
    '/api/v1/parcels/:trackingNumber/out-for-delivery'
  ),
  deliver: createPath('/api/v1/parcels/:trackingNumber/deliver'),
  failedDelivery: createPath('/api/v1/parcels/:trackingNumber/failed-delivery'),
  rejected: createPath('/api/v1/parcels/:trackingNumber/rejected'),
  bag: createPath('/api/v1/parcels/:trackingNumber/bag/:containerBarcodeId'),
  delivery: createPath('/api/v1/parcels/:trackingNumber/delivery/:deliveryId')
} as const

export const adminParcels = {
  index: '/api/v1/admin/parcels',
  store: '/api/v1/admin/parcels',
  show: createPath('/api/v1/admin/parcels/:trackingNumber'),
  update: createPath('/api/v1/admin/parcels/:trackingNumber'),
  pickedUp: createPath('/parcels/:trackingNumber/picked-up'),
  delete: createPath('/api/v1/admin/parcels/:trackingNumber')
} as const

export const clientParcels = {
  index: '/api/v1/client/parcels',
  store: '/api/v1/client/parcels',
  show: createPath('/api/v1/client/parcels/:trackingNumber'),
  update: createPath('/api/v1/client/parcels/:trackingNumber'),
  delete: createPath('/api/v1/client/parcels/:trackingNumber'),
  handoffType: createPath('/api/v1/client/parcels/:trackingNumber/handoff-type')
} as const
