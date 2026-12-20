import { compilePath } from '#commons/utils/path-compiler.js'

const createPath = (path: string) => {
  const fn = (id: string | number) => compilePath(path, { id })
  fn.url = path
  return fn
}

export const containerBarcodes = {
  index: '/api/v1/container-barcodes',
  store: '/api/v1/container-barcodes',
  show: createPath('/api/v1/container-barcodes/:id'),
  update: createPath('/api/v1/container-barcodes/:id'),
  delete: createPath('/api/v1/container-barcodes/:id'),
  full: createPath('/api/v1/container-barcodes/:id/full'),
  seal: createPath('/api/v1/container-barcodes/:id/seal'),
  inCargo: createPath('/api/v1/container-barcodes/:id/in-cargo'),
  deliver: createPath('/api/v1/container-barcodes/:id/deliver'),
  unbag: createPath('/api/v1/container-barcodes/:id/unbag'),
  label: createPath('/api/v1/container-barcodes/:id/label')
} as const
