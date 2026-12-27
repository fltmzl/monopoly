export function withAssetVersion(url: string): string {
  if (!url || typeof url !== 'string') return url
  if (url.includes('?v=')) return url
  const hashes =
    typeof __PUBLIC_ASSET_HASHES__ !== 'undefined' && __PUBLIC_ASSET_HASHES__
      ? __PUBLIC_ASSET_HASHES__
      : null
  if (!hashes) return url
  for (const [prefix, hash] of Object.entries(hashes)) {
    if (url.startsWith(prefix) && hash) {
      const sep = url.includes('?') ? '&' : '?'
      return `${url}${sep}v=${hash}`
    }
  }
  return url
}
