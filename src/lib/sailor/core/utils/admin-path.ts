/**
 * Whether a path is the admin's: `/sailor` itself or anything under `/sailor/`.
 * A site's own `/sailorcms` or `/sailor-news` is not.
 */
export function isAdminPath(pathname: string): boolean {
  return pathname === '/sailor' || pathname.startsWith('/sailor/');
}
