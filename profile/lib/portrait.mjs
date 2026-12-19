import sharp from 'sharp';

/**
 * Reads the avatar photo, crops squarely to the face, downsamples to 40x40,
 * flood-fills the plain background from borders as empty, and quantizes the
 * face pixels into 7 shade indices (0 = darkest features, 6 = brightest skin).
 */
export async function buildPortraitGrid(avatarPath, gridSize = 40) {
  const image = sharp(avatarPath);
  const meta = await image.metadata();
  const srcW = meta.width || gridSize;
  const srcH = meta.height || gridSize;

  const cropSize = Math.min(srcW, srcH);
  const left = Math.max(0, Math.round((srcW - cropSize) / 2));
  const top = Math.max(0, Math.min(srcH - cropSize, Math.round((srcH - cropSize) * 0.06)));

  const { data } = await image
    .extract({ left, top, width: cropSize, height: cropSize })
    .resize(gridSize, gridSize, { kernel: 'lanczos3' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const total = gridSize * gridSize;
  const lum = new Float32Array(total);
  const chroma = new Float32Array(total);

  for (let i = 0; i < total; i++) {
    const r = data[i * 3];
    const g = data[i * 3 + 1];
    const b = data[i * 3 + 2];
    lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    chroma[i] = Math.max(r, g, b) - Math.min(r, g, b);
  }

  // Flood-fill plain light background starting from the top, left, and right edges.
  const isBg = new Uint8Array(total);
  const queue = [];
  const tryEnqueue = (x, y, thresh = 210) => {
    if (x < 0 || x >= gridSize || y < 0 || y >= gridSize) return;
    const idx = y * gridSize + x;
    if (isBg[idx]) return;
    if (lum[idx] >= thresh && chroma[idx] <= 38) {
      isBg[idx] = 1;
      queue.push(idx);
    }
  };

  for (let x = 0; x < gridSize; x++) {
    tryEnqueue(x, 0, 145);
  }
  for (let y = 0; y < gridSize - 4; y++) {
    tryEnqueue(0, y);
    tryEnqueue(gridSize - 1, y);
  }

  while (queue.length > 0) {
    const idx = queue.shift();
    const x = idx % gridSize;
    const y = Math.floor(idx / gridSize);
    tryEnqueue(x + 1, y);
    tryEnqueue(x - 1, y);
    tryEnqueue(x, y + 1);
    tryEnqueue(x, y - 1);
  }

  // Peel 1px of bright anti-aliased edge pixels touching the background
  // so dark hair borders don't produce bright dots in dark mode.
  const haloDrops = [];
  for (let y = 0; y < gridSize; y++) {
    for (let x = 0; x < gridSize; x++) {
      const idx = y * gridSize + x;
      if (isBg[idx]) continue;
      const touchesBg =
        (x > 0 && isBg[idx - 1]) ||
        (x < gridSize - 1 && isBg[idx + 1]) ||
        (y > 0 && isBg[idx - gridSize]) ||
        (y < gridSize - 1 && isBg[idx + gridSize]);
      if (touchesBg && lum[idx] >= 145 && chroma[idx] <= 35) {
        haloDrops.push(idx);
      }
    }
  }
  for (const idx of haloDrops) {
    isBg[idx] = 1;
  }

  const fgLums = [];
  for (let i = 0; i < total; i++) {
    if (!isBg[i]) fgLums.push(lum[i]);
  }
  fgLums.sort((a, b) => a - b);

  const pLow = fgLums[Math.floor(fgLums.length * 0.06)] ?? 20;
  const pHigh = fgLums[Math.floor(fgLums.length * 0.94)] ?? 215;
  const span = Math.max(1, pHigh - pLow);

  // Return a 2D array of -1 (empty background) or 0..6 (darkest -> brightest).
  const grid = [];
  for (let y = 0; y < gridSize; y++) {
    const row = [];
    for (let x = 0; x < gridSize; x++) {
      const idx = y * gridSize + x;
      if (isBg[idx]) {
        row.push(-1);
      } else {
        const norm = Math.max(0, Math.min(1, (lum[idx] - pLow) / span));
        const shade = Math.min(6, Math.floor(norm * 7));
        row.push(shade);
      }
    }
    grid.push(row);
  }

  return grid;
}

/**
 * Produces 7 shades of the accent for light & dark mode, flipped so the portrait
 * always reads clearly as a face on both light and dark card backgrounds.
 */
export function getPortraitShades(mode, palette) {
  if (mode === 'light') {
    // 0 = darkest features (hair/eyes), 6 = lightest skin tones (still distinct from empty #F1E2DD).
    return [
      '#74060A',
      palette.squares[4], // #9A0B10
      palette.squares[3], // #E1141A
      '#EB5E58',
      palette.squares[2], // #F08A80
      palette.squares[1], // #F7C6BF
      '#FADCD6',
    ];
  }
  // Dark mode: flipped brightness order (dark hair/eyes -> deeper red, lit skin -> brighter red),
  // kept clearly distinguishable from the dark empty square #24100F.
  return [
    '#4A0B0F',
    palette.squares[1], // #5A0D12
    palette.squares[2], // #9A1218
    '#C4141A',
    palette.squares[3], // #E1141A
    palette.squares[4], // #FF5A5E
    '#FF9E9F',
  ];
}
