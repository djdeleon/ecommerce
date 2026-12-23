import { compilePath } from '#commons/utils/path-compiler.js'

const createPath = (path: string) => {
  const fn = (code: string | number) => compilePath(path, { code })
  fn.url = path
  return fn
}

export const deliveries = {
  index: '/api/v1/deliveries',
  create: '/api/v1/deliveries/create',
  store: '/api/v1/deliveries',
  show: createPath('/api/v1/deliveries/:code'),
  update: createPath('/api/v1/deliveries/:code'),
  delete: createPath('/api/v1/deliveries/:code'),
  distribute: createPath('/api/v1/deliveries/:code/distribute'),
  complete: createPath('/api/v1/deliveries/:code/complete'),
  cancel: createPath('/api/v1/deliveries/:code/cancel'),
  link: createPath('/api/v1/deliveries/:code/link'),
  allocate: '/api/v1/deliveries/allocate'
} as const
