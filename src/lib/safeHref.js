// Links built from stored data (documents, uploads, resources) only ever open
// http(s) or same-site paths — never `javascript:` / `data:` URLs.
export function safeHref(u) {
  const s = String(u || '').trim();
  if (/^https?:\/\//i.test(s)) return s;
  if (s.startsWith('/') && !s.startsWith('//')) return s;
  return '#';
}
