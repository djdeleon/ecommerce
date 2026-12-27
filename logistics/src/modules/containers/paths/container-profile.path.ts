import { compilePath } from '#commons/utils/path-compiler.js'

const createPath = (path: string) => {
  const fn = (id: string | number) => compilePath(path, { id })
  fn.url = path
  return fn
}

export const containerProfiles = {
  index: '/api/v1/container-profiles',
  store: '/api/v1/container-profiles',
  show: createPath('/api/v1/container-profiles/:id'),
  update: createPath('/api/v1/container-profiles/:id'),
  delete: createPath('/api/v1/container-profiles/:id')
} as const
