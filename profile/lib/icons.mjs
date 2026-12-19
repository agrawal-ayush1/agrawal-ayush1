import * as simpleIcons from 'simple-icons';

function toSimpleIconExportName(slug) {
  const clean = String(slug ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  if (!clean) return '';
  return 'si' + clean[0].toUpperCase() + clean.slice(1);
}

// Clean fallback line icons (viewBox 0 0 24 24) when simple-icons does not include a brand.
const CUSTOM_LINE_ICONS = {
  linkedin: [
    '<rect x="3" y="3" width="18" height="18" rx="3" fill="none" stroke="currentColor" stroke-width="2"/>',
    '<line x1="8" y1="10.5" x2="8" y2="16.5" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>',
    '<rect x="7" y="6.8" width="2" height="2" fill="currentColor"/>',
    '<path d="M12 16.5v-6m0 2c0-1.5 1.2-2.2 2.4-2.2 1.3 0 2.1.8 2.1 2.4v3.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>',
  ].join(''),
  email: [
    '<rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="2"/>',
    '<polyline points="4,6.5 12,13 20,6.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>',
  ].join(''),
  mail: [
    '<rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="2"/>',
    '<polyline points="4,6.5 12,13 20,6.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>',
  ].join(''),
  default: [
    '<rect x="3" y="4" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="2"/>',
    '<polyline points="8,9.5 11,12 8,14.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>',
    '<line x1="12.5" y1="14.5" x2="16" y2="14.5" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>',
  ].join(''),
};

/**
 * Returns SVG markup inside a 24x24 viewBox (positioned at x, y, size) using `simple-icons`
 * or a crisp line-icon fallback when missing.
 */
export function renderIconSvg(slug, { x, y, size, color }) {
  const normalized = String(slug ?? '').trim().toLowerCase();
  const exportName = toSimpleIconExportName(normalized);
  const icon = exportName ? simpleIcons[exportName] : null;

  if (icon && icon.path) {
    const scale = size / 24;
    return `<g transform="translate(${x}, ${y}) scale(${scale.toFixed(4)})"><path d="${icon.path}" fill="${color}"/></g>`;
  }

  const lineContent = CUSTOM_LINE_ICONS[normalized] || CUSTOM_LINE_ICONS.default;
  const scale = size / 24;
  return `<g transform="translate(${x}, ${y}) scale(${scale.toFixed(4)})" color="${color}">${lineContent}</g>`;
}
