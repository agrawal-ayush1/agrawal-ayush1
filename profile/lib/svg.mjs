import { createHash } from 'node:crypto';
import subsetFont from 'subset-font';

const subsetCache = new Map();

export function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function decodeXmlText(value) {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

export function extractUniqueTextChars(svgMarkup) {
  const chars = new Set([' ']);
  const textRegex = /<text\b[^>]*>([\s\S]*?)<\/text>/g;
  let match;
  while ((match = textRegex.exec(svgMarkup)) !== null) {
    const inner = match[1].replace(/<[^>]+>/g, '');
    const decoded = decodeXmlText(inner);
    for (const ch of decoded) {
      chars.add(ch);
    }
  }
  return Array.from(chars).sort().join('');
}

async function getSubsetBase64(fontKey, fontBuffer, chars) {
  const cacheKey = `${fontKey}:${chars}`;
  if (subsetCache.has(cacheKey)) {
    return subsetCache.get(cacheKey);
  }
  const subset = await subsetFont(fontBuffer, chars, { targetFormat: 'woff2' });
  const b64 = Buffer.from(subset).toString('base64');
  subsetCache.set(cacheKey, b64);
  return b64;
}

export function shortHash(input) {
  return createHash('sha256').update(input).digest('hex').slice(0, 7);
}

export function seededRng(seedStr) {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function wrapText(text, maxCharsPerLine, maxLines = 2) {
  const words = String(text ?? '').trim().split(/\s+/);
  const lines = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxCharsPerLine) {
      current += ' ' + word;
    } else {
      lines.push(current);
      current = word;
      if (lines.length === maxLines) break;
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  } else if (current && lines.length === maxLines) {
    const last = lines[maxLines - 1];
    if (last.length > maxCharsPerLine - 1) {
      lines[maxLines - 1] = last.slice(0, maxCharsPerLine - 1) + '…';
    }
  }

  return lines;
}

export function renderSampleBadge(x, y, palette) {
  return `
    <g transform="translate(${x}, ${y})">
      <rect x="0" y="0" width="94" height="22" rx="4" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1"/>
      <rect x="7" y="7" width="8" height="8" rx="1.5" fill="${palette.squares[3]}"/>
      <text x="20" y="14.5" font-size="10.5" font-weight="700" fill="${palette.secondary}">Sample data</text>
    </g>
  `;
}

export async function wrapSvg({
  width,
  height,
  title,
  desc,
  palette,
  css = '',
  defs = '',
  body,
  fonts,
}) {
  const chars = extractUniqueTextChars(body);
  const regularB64 = await getSubsetBase64('regular', fonts.regular, chars);
  const boldB64 = await getSubsetBase64('bold', fonts.bold, chars);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(title)}">
  <title>${escapeXml(title)}</title>
  <desc>${escapeXml(desc)}</desc>
  <defs>
    ${defs}
    <style>
      @font-face {
        font-family: 'JetBrains Mono';
        font-style: normal;
        font-weight: 400;
        src: url(data:font/woff2;base64,${regularB64}) format('woff2');
      }
      @font-face {
        font-family: 'JetBrains Mono';
        font-style: normal;
        font-weight: 700;
        src: url(data:font/woff2;base64,${boldB64}) format('woff2');
      }
      text {
        font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      }
      ${css}
      @media (prefers-reduced-motion: reduce) {
        *, *::before, *::after {
          animation: none !important;
          transition: none !important;
          opacity: 1 !important;
          transform: none !important;
          stroke-dashoffset: 0 !important;
        }
        .sweep-overlay {
          opacity: 0 !important;
        }
      }
    </style>
  </defs>
  <rect x="0.75" y="0.75" width="${width - 1.5}" height="${height - 1.5}" rx="12" fill="${palette.card}" stroke="${palette.border}" stroke-width="1.5"/>
  ${body}
</svg>
`;
}
