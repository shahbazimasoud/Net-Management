/**
 * Normalizes internal extensions and telephone/mobile numbers into RFC-3966-safe `tel:` links
 * for one-click softphone dialing (MicroSIP, 3CX, Zoiper, Bria, Cisco Jabber, Windows Phone Link).
 */
export function sanitizeTelDialTarget(raw: unknown): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  // Remove spaces, formatting separators, and RTL/LTR directional marks
  const stripped = trimmed.replace(/[\s().\-\u200c\u200e\u200f]+/g, '');
  // Keep strictly dialable telephone characters (+, digits, *, #)
  const dialChars = stripped.replace(/[^0-9+*#]/g, '');
  if (!/\d/.test(dialChars)) return '';
  return dialChars;
}

export function buildTelHref(raw: unknown): string | undefined {
  const target = sanitizeTelDialTarget(raw);
  return target ? `tel:${target}` : undefined;
}

function escapeHtmlAttrAndText(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderHtmlTelLinks(
  values: unknown[] | undefined | null,
  emptyLabel = '—',
  linkClass = 'tel-link'
): string {
  const list = Array.isArray(values)
    ? values.map((v) => String(v ?? '').trim()).filter(Boolean)
    : [];
  if (list.length === 0) return escapeHtmlAttrAndText(emptyLabel);
  return list
    .map((val) => {
      const href = buildTelHref(val);
      const safeVal = escapeHtmlAttrAndText(val);
      if (!href) return safeVal;
      return `<a href="${escapeHtmlAttrAndText(href)}" class="${escapeHtmlAttrAndText(linkClass)}" style="color:#0284c7;text-decoration:none;font-weight:700;" dir="ltr">${safeVal}</a>`;
    })
    .join(', ');
}
