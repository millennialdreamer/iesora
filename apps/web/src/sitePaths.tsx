import type { ComponentPropsWithoutRef } from 'react'

// The full app and the independent preview use "/", while project sites can have a path prefix.
const base = import.meta.env.BASE_URL.replace(/\/+$/, '')
export function siteAsset(path: string) {
  return base + path
}
export function sitePath(path: string) {
  if (!base || !path.startsWith('/') || path.startsWith('//')) return path
  const i = path.search(/[?#]/)
  const route = i < 0 ? path : path.slice(0, i)
  // Generated static pages have a directory index. Preserve the query even on redirect-free cold visits.
  return base + route + (route.endsWith('/') ? '' : '/') + (i < 0 ? '' : path.slice(i))
}
export function appPath(path: string) {
  if (!base) return path
  return path === base ? '/' : path.startsWith(base + '/') ? path.slice(base.length) : path
}
export function SiteLink({ href, ...props }: ComponentPropsWithoutRef<'a'>) {
  return <a {...props} href={href ? sitePath(href) : href} />
}
