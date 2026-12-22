import { compilePath } from '#commons/utils/path-compiler.js'

const createPath = (path: string) => {
  const fn = (code: string | number) => compilePath(path, { code })
  fn.url = path
  return fn
}

export const linehauls = {
  index: '/api/v1/linehauls',
  store: '/api/v1/linehauls',
  show: createPath('/api/v1/linehauls/:code'),
  update: createPath('/api/v1/linehauls/:code'),
  delete: createPath('/api/v1/linehauls/:code'),
  allocate: '/api/v1/linehauls/allocate'
} as const
