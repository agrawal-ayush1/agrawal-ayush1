import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CARDS_DIR = path.join(__dirname, 'cards');

const VOID_OR_SELF_CLOSING = /\/>$/;

function validateXmlBalance(xml, filename) {
  const cleaned = xml
    .replace(/<\?xml[\s\S]*?\?>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<style[\s\S]*?<\/style>/g, '<style></style>');

  const tagRegex = /<\/?([a-zA-Z0-9:_-]+)(?:\s+[^<>]*)?\/?>/g;
  const stack = [];
  let match;
  while ((match = tagRegex.exec(cleaned)) !== null) {
    const full = match[0];
    const tag = match[1];
    if (VOID_OR_SELF_CLOSING.test(full)) continue;
    if (full.startsWith('</')) {
      const open = stack.pop();
      if (open !== tag) {
        throw new Error(`${filename}: mismatched closing tag </${tag}> (expected </${open ?? 'EOF'}>)`);
      }
    } else {
      stack.push(tag);
    }
  }
  if (stack.length > 0) {
    throw new Error(`${filename}: unclosed XML tags: ${stack.join(', ')}`);
  }
}

async function main() {
  const files = (await readdir(CARDS_DIR)).filter((f) => f.endsWith('.svg')).sort();
  if (files.length === 0) {
    throw new Error('No SVG files found in profile/cards');
  }

  for (const file of files) {
    const fullPath = path.join(CARDS_DIR, file);
    const svg = await readFile(fullPath, 'utf8');

    if (!svg.startsWith('<?xml version="1.0" encoding="UTF-8"?>')) {
      throw new Error(`${file}: missing XML declaration`);
    }
    validateXmlBalance(svg, file);

    if (/<script\b/i.test(svg) || /\son[a-z]+\s*=/i.test(svg)) {
      throw new Error(`${file}: forbidden script or inline event handler found`);
    }
    if (/https?:\/\//i.test(svg.replace('http://www.w3.org/2000/svg', ''))) {
      throw new Error(`${file}: external URL reference found inside SVG`);
    }
    if (!svg.includes('data:font/woff2;base64,')) {
      throw new Error(`${file}: missing embedded base64 WOFF2 JetBrains Mono font`);
    }
    if (!svg.includes('@media (prefers-reduced-motion: reduce)')) {
      throw new Error(`${file}: missing prefers-reduced-motion media query`);
    }
  }

  const readme = await readFile(path.join(ROOT, 'README.md'), 'utf8');
  const refs = [...readme.matchAll(/(?:src|srcset)="(profile\/cards\/[^"]+\.svg)"/g)].map((m) => m[1]);
  for (const ref of refs) {
    const basename = path.basename(ref);
    if (!files.includes(basename)) {
      throw new Error(`README.md references missing card: ${ref}`);
    }
  }

  console.log(`Validated ${files.length} SVG cards and ${refs.length} README references — all valid.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
