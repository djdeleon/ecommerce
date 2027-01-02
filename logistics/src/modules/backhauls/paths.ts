import { compilePath } from '#commons/utils/path-compiler.js'

const createPath = (path: string) => {
  const fn = (id: string | number) => compilePath(path, { id })
  fn.url = path
  return fn
}

export const backhauls = {
  index: '/api/v1/backhauls',
  show: createPath('/api/v1/backhauls/:id'),
} as const
