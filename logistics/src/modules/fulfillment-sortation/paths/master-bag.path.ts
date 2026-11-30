import { compilePath } from '#commons/utils/path-compiler.js'

const createPath = (path: string, paramKey: string) => {
  const fn = (id: string | number) => compilePath(path, { [paramKey]: id })
  fn.url = path
  return fn
}

export const masterBags = {
  index: '/api/v1/master-bags',
  store: '/api/v1/master-bags',
  show: createPath('/api/v1/master-bags/:code', 'code'),
  update: createPath('/api/v1/master-bags/:code', 'code'),
  delete: createPath('/api/v1/master-bags/:code', 'code'),
  label: createPath('/api/v1/master-bags/:code/label', 'code'),
  seal: createPath('/api/v1/master-bags/:code/seal', 'code'),
  dispatch: createPath('/api/v1/master-bags/:code/dispatch', 'code'),
  deliver: createPath('/api/v1/master-bags/:code/deliver', 'code'),
  unbag: createPath('/api/v1/master-bags/:code/unbag', 'code')
} as const
