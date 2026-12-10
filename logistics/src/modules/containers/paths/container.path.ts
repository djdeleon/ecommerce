import { compilePath } from '#commons/utils/path-compiler.js'

const createPath = (path: string) => {
  const fn = (id: string | number) => compilePath(path, { id })
  fn.url = path
  return fn
}

export const containers = {
  index: '/api/v1/containers',
  store: '/api/v1/containers',
  show: createPath('/api/v1/containers/:id'),
  update: createPath('/api/v1/containers/:id'),
  delete: createPath('/api/v1/containers/:id')
} as const
