export function generateSortingCode(
  routingPipelineCache: string,
  sectorCode: string,
  excludeFirstOrigin: boolean = true
): string {
  if (!routingPipelineCache) return sectorCode

  const stops = routingPipelineCache.split(' > ')
  const filteredStops = excludeFirstOrigin ? stops.slice(1) : stops

  const shortCodes = filteredStops.map((code) => {
    const parts = code.split('-')
    return parts.length >= 2 ? parts[1] : code
  })

  return [...shortCodes, sectorCode].join('-')
}
