import { renderIconSvg } from './icons.mjs';
import { rasterizeText5x7 } from './pixelFont.mjs';
import { getPortraitShades } from './portrait.mjs';
import {
  escapeXml,
  renderSampleBadge,
  seededRng,
  shortHash,
  wrapSvg,
  wrapText,
} from './svg.mjs';

const LANGUAGE_COLORS = {
  TypeScript: '#3178C6',
  JavaScript: '#EAB308',
  Python: '#3572A5',
  'C++': '#F34B7D',
  C: '#555555',
  Java: '#B07219',
  HTML: '#E34C26',
  CSS: '#563D7C',
};

function computeContributionStats(weeks) {
  const days = [];
  for (let w = 0; w < weeks.length; w++) {
    const weekDays = weeks[w]?.contributionDays ?? [];
    for (let d = 0; d < weekDays.length; d++) {
      days.push({
        w,
        d,
        date: weekDays[d].date,
        count: weekDays[d].contributionCount ?? 0,
        level: weekDays[d].contributionLevel ?? 'NONE',
      });
    }
  }

  let longest = { length: 0, start: '', end: '', coords: [] };
  let curRun = { length: 0, start: '', end: '', coords: [] };

  for (const day of days) {
    if (day.count > 0) {
      if (curRun.length === 0) curRun.start = day.date;
      curRun.end = day.date;
      curRun.length += 1;
      curRun.coords.push(`${day.w}-${day.d}`);
      if (curRun.length >= longest.length) {
        longest = {
          length: curRun.length,
          start: curRun.start,
          end: curRun.end,
          coords: [...curRun.coords],
        };
      }
    } else {
      curRun = { length: 0, start: '', end: '', coords: [] };
    }
  }

  // Current streak: trailing consecutive days with count > 0 (allowing today to be 0 if yesterday > 0).
  let current = { length: 0, start: '', end: '' };
  if (days.length > 0) {
    let idx = days.length - 1;
    if (days[idx].count === 0 && idx > 0 && days[idx - 1].count > 0) {
      idx -= 1;
    }
    while (idx >= 0 && days[idx].count > 0) {
      if (current.length === 0) current.end = days[idx].date;
      current.start = days[idx].date;
      current.length += 1;
      idx -= 1;
    }
  }

  const firstDate = days[0]?.date ?? '';
  const lastDate = days[days.length - 1]?.date ?? '';

  return { days, longest, current, firstDate, lastDate };
}

function formatShortDate(iso) {
  if (!iso) return '—';
  const dt = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function levelIndex(day) {
  const lvl = day.contributionLevel ?? day.level;
  const count = day.contributionCount ?? day.count ?? 0;
  switch (lvl) {
    case 'NONE':
      return 0;
    case 'FIRST_QUARTILE':
      return 1;
    case 'SECOND_QUARTILE':
      return 2;
    case 'THIRD_QUARTILE':
      return 3;
    case 'FOURTH_QUARTILE':
      return 4;
    default:
      if (count <= 0) return 0;
      if (count <= 2) return 1;
      if (count <= 5) return 2;
      if (count <= 9) return 3;
      return 4;
  }
}

export async function renderHeaderCard({ config, portraitGrid, mode, palette, fonts }) {
  const width = 1280;
  const height = 420;
  const shades = getPortraitShades(mode, palette);

  // Left: 40x40 portrait grid
  const pCols = portraitGrid[0]?.length ?? 40;
  const pRows = portraitGrid.length ?? 40;
  const pPitch = 9;
  const pSize = 7.4;
  const pOriginX = 34;
  const pOriginY = 30.5;

  const portraitRects = [];
  for (let y = 0; y < pRows; y++) {
    for (let x = 0; x < pCols; x++) {
      const shade = portraitGrid[y][x];
      const rx = (pOriginX + x * pPitch).toFixed(1);
      const ry = (pOriginY + y * pPitch).toFixed(1);
      if (shade < 0) {
        portraitRects.push(
          `<rect x="${rx}" y="${ry}" width="${pSize}" height="${pSize}" rx="1.6" fill="${palette.squares[0]}" opacity="0.55"/>`
        );
      } else {
        const bucket = Math.min(39, Math.floor((x + y) / 2));
        portraitRects.push(
          `<rect class="psq d${bucket}" x="${rx}" y="${ry}" width="${pSize}" height="${pSize}" rx="1.6" fill="${shades[shade]}"/>`
        );
      }
    }
  }

  // Right: 5x7 pixel font name on contribution square grid
  const nameMatrix = rasterizeText5x7(config.name || 'Ayush');
  const gridCols = Math.max(37, nameMatrix.width + 8);
  const gridRows = 11;
  const colOffset = Math.floor((gridCols - nameMatrix.width) / 2);
  const rowOffset = Math.floor((gridRows - nameMatrix.height) / 2);

  const cellPitch = 19;
  const cellSize = 15.2;
  const nOriginX = 456 + Math.max(0, Math.round((780 - gridCols * cellPitch) / 2));
  const nOriginY = 56;
  const rng = seededRng(`name-grid-${config.username}`);

  const bgSquares = [];
  const nameSquares = [];
  const nameClipRects = [];
  const litFill = mode === 'light' ? palette.squares[4] : palette.squares[4];
  const litPeakFill = mode === 'light' ? palette.squares[3] : '#FF8C8E';

  for (let r = 0; r < gridRows; r++) {
    for (let c = 0; c < gridCols; c++) {
      const gx = nOriginX + c * cellPitch;
      const gy = nOriginY + r * cellPitch;
      const randLevel = Math.floor(Math.pow(rng(), 1.35) * 5);
      const startColor = palette.squares[randLevel];

      const mr = r - rowOffset;
      const mc = c - colOffset;
      const isName =
        mr >= 0 &&
        mr < nameMatrix.height &&
        mc >= 0 &&
        mc < nameMatrix.width &&
        nameMatrix.rows[mr][mc];

      if (isName) {
        const delayIdx = Math.min(39, mc);
        nameSquares.push(
          `<rect class="nsq nc${delayIdx}" x="${gx}" y="${gy}" width="${cellSize}" height="${cellSize}" rx="3" fill="${litFill}" style="--start-fill:${startColor}; --lit-fill:${litFill}; --peak-fill:${litPeakFill};"/>`
        );
        nameClipRects.push(
          `<rect x="${gx}" y="${gy}" width="${cellSize}" height="${cellSize}" rx="3"/>`
        );
      } else {
        const bgDelay = Math.min(39, c);
        bgSquares.push(
          `<rect class="bsq bc${bgDelay}" x="${gx}" y="${gy}" width="${cellSize}" height="${cellSize}" rx="3" fill="${palette.squares[0]}" style="--start-fill:${startColor};"/>`
        );
      }
    }
  }

  const gridWidth = gridCols * cellPitch;
  const gridHeight = gridRows * cellPitch;

  const subParts = [];
  if (config.role && config.role.trim()) subParts.push(config.role.trim());
  if (config.location && config.location.trim()) subParts.push(config.location.trim());
  const subText = subParts.join('  ·  ');

  const delayRules = Array.from({ length: 40 }, (_, i) => {
    const pDelay = (i * 0.038).toFixed(3);
    const nDelay = (i * 0.042).toFixed(3);
    return `.d${i}{animation-delay:${pDelay}s;} .nc${i}{animation-delay:${nDelay}s;} .bc${i}{animation-delay:${(i * 0.025).toFixed(3)}s;}`;
  }).join('\n');

  const css = `
    .psq {
      transform-box: fill-box;
      transform-origin: center;
      animation: sqPop 12s cubic-bezier(0.22, 1, 0.36, 1) backwards infinite;
    }
    .nsq {
      transform-box: fill-box;
      transform-origin: center;
      animation: nameLight 12s ease-in-out backwards infinite;
    }
    .bsq {
      animation: bgFade 12s ease-in-out backwards infinite;
    }
    .sweep-overlay {
      animation: lightSweep 12s ease-in-out infinite;
    }
    .meta-row {
      animation: fadeHold 12s ease-out backwards infinite;
    }
    @keyframes sqPop {
      0% { opacity: 0; transform: scale(0.3); }
      5% { opacity: 1; transform: scale(1.08); }
      8% { opacity: 1; transform: scale(1); }
      80% { opacity: 1; transform: scale(1); }
      86% { opacity: 0; transform: scale(0.3); }
      100% { opacity: 0; transform: scale(0.3); }
    }
    @keyframes bgFade {
      0% { fill: var(--start-fill); opacity: 0.9; }
      12% { fill: var(--start-fill); opacity: 0.9; }
      22% { fill: ${palette.squares[0]}; opacity: 0.72; }
      82% { fill: ${palette.squares[0]}; opacity: 0.72; }
      91% { fill: var(--start-fill); opacity: 0.9; }
      100% { fill: var(--start-fill); opacity: 0.9; }
    }
    @keyframes nameLight {
      0% { fill: var(--start-fill); transform: scale(0.92); }
      10% { fill: var(--start-fill); transform: scale(0.92); }
      16% { fill: var(--peak-fill); transform: scale(1.1); }
      21% { fill: var(--lit-fill); transform: scale(1); }
      82% { fill: var(--lit-fill); transform: scale(1); }
      90% { fill: var(--start-fill); transform: scale(0.92); }
      100% { fill: var(--start-fill); transform: scale(0.92); }
    }
    @keyframes lightSweep {
      0%, 20% { transform: translateX(-260px); opacity: 0; }
      24% { opacity: 0.95; }
      38% { transform: translateX(${gridWidth + 200}px); opacity: 0.95; }
      42%, 100% { transform: translateX(${gridWidth + 200}px); opacity: 0; }
    }
    @keyframes fadeHold {
      0% { opacity: 0; transform: translateY(6px); }
      10%, 82% { opacity: 1; transform: translateY(0); }
      88%, 100% { opacity: 0; transform: translateY(4px); }
    }
    ${delayRules}
  `;

  const defs = `
    <clipPath id="name-squares-clip">
      ${nameClipRects.join('\n')}
    </clipPath>
    <linearGradient id="sweep-grad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0"/>
      <stop offset="45%" stop-color="#FFFFFF" stop-opacity="0.55"/>
      <stop offset="55%" stop-color="#FFFFFF" stop-opacity="0.55"/>
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
    </linearGradient>
  `;

  const metaY = 304;
  const handleText = `@${config.username}`;
  const handlePillW = Math.max(148, handleText.length * 8 + 38);
  const handlePillX = 1234 - handlePillW;
  const body = `
    <rect x="26" y="22.5" width="375" height="375" rx="10" fill="${palette.card}" stroke="${palette.border}" stroke-width="1"/>
    ${portraitRects.join('\n')}
    ${bgSquares.join('\n')}
    ${nameSquares.join('\n')}
    <g clip-path="url(#name-squares-clip)">
      <rect class="sweep-overlay" x="${nOriginX - 120}" y="${nOriginY}" width="180" height="${gridHeight}" fill="url(#sweep-grad)"/>
    </g>

    <line x1="456" y1="286" x2="1234" y2="286" stroke="${palette.border}" stroke-width="1"/>
    <g class="meta-row">
      <rect x="456" y="${metaY + 6}" width="12" height="12" rx="2.5" fill="${palette.squares[3]}"/>
      <rect x="460" y="${metaY + 10}" width="4" height="4" rx="1" fill="${palette.card}"/>
      <text x="480" y="${metaY + 17}" font-size="18" font-weight="700" fill="${palette.text}">${escapeXml(subText || config.username)}</text>

      <rect x="456" y="${metaY + 38}" width="8" height="8" rx="1.5" fill="${palette.squares[2]}"/>
      <text x="474" y="${metaY + 46}" font-size="14" fill="${palette.secondary}">github.com/${escapeXml(config.username)}</text>

      <rect x="${handlePillX}" y="${metaY + 6}" width="${handlePillW}" height="34" rx="6" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1"/>
      <rect x="${handlePillX + 12}" y="${metaY + 17}" width="10" height="10" rx="2" fill="${palette.squares[3]}"/>
      <text x="${handlePillX + 30}" y="${metaY + 27}" font-size="13" font-weight="700" fill="${palette.text}">${escapeXml(handleText)}</text>
    </g>
  `;

  return wrapSvg({
    width,
    height,
    title: `${config.name} — GitHub Profile Header`,
    desc: `Pixel portrait and animated contribution name grid for ${config.name} (${config.username}).`,
    palette,
    css,
    defs,
    body,
    fonts,
  });
}

export async function renderAboutCard({ config, palette, fonts }) {
  const width = 1280;
  const height = 258;
  const commits = (config.about ?? []).slice(0, 4);
  const startY = 78;
  const rowPitch = 44;
  const lineLen = Math.max(44, (commits.length - 1) * rowPitch);

  const rowsMarkup = commits
    .map((item, idx) => {
      const y = startY + idx * rowPitch;
      const hash = shortHash(`${item.message}|${item.date}|${idx}`);
      const isHead = idx === 0;
      const nodeColor = isHead ? palette.squares[3] : palette.squares[2];
      const badge = isHead
        ? `<rect x="148" y="${y - 12}" width="118" height="22" rx="4" fill="${palette.squares[0]}" stroke="${palette.squares[3]}" stroke-width="1"/>
           <text x="157" y="${y + 3}" font-size="12" font-weight="700" fill="${palette.squares[modeColorKey(palette)]}">(HEAD -&gt; main)</text>`
        : '';
      const msgX = isHead ? 280 : 148;

      return `
        <g class="commit-row crow-${idx}">
          <rect x="40" y="${y - 7}" width="14" height="14" rx="3" fill="${nodeColor}" stroke="${palette.card}" stroke-width="2"/>
          <text x="70" y="${y + 4}" font-size="14" font-weight="700" fill="${palette.squares[3]}">${hash}</text>
          ${badge}
          <text x="${msgX}" y="${y + 4}" font-size="14.5" fill="${palette.text}">${escapeXml(item.message)}</text>
          <text x="1238" y="${y + 4}" font-size="13" text-anchor="end" fill="${palette.secondary}">${escapeXml(item.date)}</text>
        </g>
      `;
    })
    .join('\n');

  const css = `
    .branch-line {
      stroke-dasharray: ${lineLen};
      stroke-dashoffset: 0;
      animation: drawBranch 12s ease-out backwards infinite;
    }
    .commit-row {
      transform-box: fill-box;
      transform-origin: left center;
      animation: rowPop 12s cubic-bezier(0.22, 1, 0.36, 1) backwards infinite;
    }
    .crow-0 { animation-delay: 0.05s; }
    .crow-1 { animation-delay: 0.40s; }
    .crow-2 { animation-delay: 0.75s; }
    .crow-3 { animation-delay: 1.10s; }

    @keyframes drawBranch {
      0% { stroke-dashoffset: ${lineLen}; }
      14%, 82% { stroke-dashoffset: 0; }
      89%, 100% { stroke-dashoffset: ${lineLen}; }
    }
    @keyframes rowPop {
      0% { opacity: 0; transform: translateX(-10px); }
      6%, 82% { opacity: 1; transform: translateX(0); }
      88%, 100% { opacity: 0; transform: translateX(6px); }
    }
  `;

  const body = `
    <rect x="24" y="18" width="1232" height="34" rx="6" fill="${palette.squares[0]}"/>
    <rect x="38" y="29" width="10" height="10" rx="2" fill="${palette.squares[3]}"/>
    <rect x="54" y="29" width="10" height="10" rx="2" fill="${palette.squares[2]}"/>
    <rect x="70" y="29" width="10" height="10" rx="2" fill="${palette.squares[1]}"/>
    <text x="94" y="40" font-size="13" font-weight="700" fill="${palette.secondary}">$ git log --graph --oneline -n ${commits.length}</text>

    <line class="branch-line" x1="47" y1="${startY}" x2="47" y2="${startY + lineLen}" stroke="${palette.squares[2]}" stroke-width="2.5" stroke-linecap="square"/>
    ${rowsMarkup}
  `;

  return wrapSvg({
    width,
    height,
    title: 'About Me — Git Log',
    desc: 'Recent milestones and background formatted as git commit history.',
    palette,
    css,
    body,
    fonts,
  });
}

function modeColorKey(palette) {
  return palette.card.toLowerCase() === '#140a0b' ? 4 : 4;
}

export async function renderStackCard({ config, palette, fonts }) {
  const width = 1280;
  const height = 358;
  const stack = (config.stack ?? []).slice(0, 16);
  const cols = 8;
  const tileSize = 132;
  const gap = 16;
  const startX = (width - (cols * tileSize + (cols - 1) * gap)) / 2;
  const startY = 66;

  const tiles = stack
    .map((item, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = startX + col * (tileSize + gap);
      const y = startY + row * (tileSize + gap);
      const iconSvg = renderIconSvg(item.icon, {
        x: x + 46,
        y: y + 28,
        size: 40,
        color: palette.text,
      });
      const accentDot = palette.squares[(idx % 3) + 2];

      return `
        <g class="stack-tile st-${idx}">
          <rect x="${x}" y="${y}" width="${tileSize}" height="${tileSize}" rx="10" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1.2"/>
          <rect x="${x + tileSize - 16}" y="${y + 10}" width="6" height="6" rx="1.5" fill="${accentDot}"/>
          ${iconSvg}
          <text x="${x + tileSize / 2}" y="${y + 104}" font-size="13" font-weight="700" text-anchor="middle" fill="${palette.text}">${escapeXml(item.name)}</text>
        </g>
      `;
    })
    .join('\n');

  const delays = stack
    .map((_, idx) => `.st-${idx}{animation-delay:${(idx * 0.085).toFixed(3)}s;}`)
    .join('\n');

  const css = `
    .stack-tile {
      transform-box: fill-box;
      transform-origin: center;
      animation: tileFlip 12s cubic-bezier(0.22, 1, 0.36, 1) backwards infinite;
    }
    @keyframes tileFlip {
      0% { opacity: 0; transform: scale(0.75) rotateY(90deg); }
      6% { opacity: 1; transform: scale(1.03) rotateY(0deg); }
      9% { opacity: 1; transform: scale(1) rotateY(0deg); }
      82% { opacity: 1; transform: scale(1) rotateY(0deg); }
      88% { opacity: 0; transform: scale(0.8) rotateY(-90deg); }
      100% { opacity: 0; transform: scale(0.75) rotateY(90deg); }
    }
    ${delays}
  `;

  const body = `
    <rect x="28" y="24" width="12" height="12" rx="2.5" fill="${palette.squares[3]}"/>
    <text x="50" y="35" font-size="15" font-weight="700" fill="${palette.text}">TECH STACK</text>
    <text x="1252" y="35" font-size="12.5" text-anchor="end" fill="${palette.secondary}">${stack.length} TOOLS</text>
    ${tiles}
  `;

  return wrapSvg({
    width,
    height,
    title: 'Tech Stack',
    desc: `Grid of ${stack.length} tools and technologies.`,
    palette,
    css,
    body,
    fonts,
  });
}

export async function renderStatsCard({ data, palette, fonts }) {
  const width = 630;
  const height = 360;
  const s = data.stats;
  const metrics = [
    { label: 'Commits', value: s.commits },
    { label: 'PRs', value: s.pullRequests },
    { label: 'Issues', value: s.issues },
    { label: 'Stars', value: s.stars },
    { label: 'Repos', value: s.repos },
  ];

  const maxBlocks = 10;
  const blockW = 46;
  const blockH = 16;
  const blockGap = 4;
  const pitch = blockH + blockGap;
  const baseY = 298;
  const centers = [88, 201, 315, 429, 542];
  const refMax = Math.max(500, ...metrics.map((m) => m.value));

  const towers = [];
  const blockDelayCss = [];
  let delayCounter = 0;

  metrics.forEach((m, colIdx) => {
    const cx = centers[colIdx];
    const x = cx - blockW / 2;
    const count =
      m.value <= 0
        ? 0
        : Math.min(
            maxBlocks,
            Math.max(2, Math.round((Math.log10(m.value + 1) / Math.log10(refMax + 1)) * maxBlocks))
          );

    if (count === 0) {
      towers.push(
        `<rect x="${x}" y="${baseY - blockH}" width="${blockW}" height="${blockH}" rx="3" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1"/>`
      );
      const topY = baseY - blockH - 12;
      towers.push(
        `<text class="stat-num sn-${colIdx}" x="${cx}" y="${topY}" font-size="16" font-weight="700" text-anchor="middle" fill="${palette.text}">0</text>`
      );
      blockDelayCss.push(`.sn-${colIdx}{animation-delay:${(colIdx * 0.14 + 0.15).toFixed(3)}s;}`);
    } else {
      for (let b = 0; b < count; b++) {
        const y = baseY - (b + 1) * blockH - b * blockGap;
        const shadeIdx = Math.min(4, 1 + Math.floor((b / maxBlocks) * 4));
        const cls = `bk-${delayCounter}`;
        const delay = (colIdx * 0.14 + b * 0.065).toFixed(3);
        blockDelayCss.push(`.${cls}{animation-delay:${delay}s;}`);
        delayCounter++;

        towers.push(
          `<rect class="stat-block ${cls}" x="${x}" y="${y}" width="${blockW}" height="${blockH}" rx="3" fill="${palette.squares[shadeIdx]}"/>`
        );
      }

      const topY = baseY - count * pitch - 10;
      const numDelay = (colIdx * 0.14 + count * 0.065 + 0.1).toFixed(3);
      blockDelayCss.push(`.sn-${colIdx}{animation-delay:${numDelay}s;}`);
      towers.push(
        `<text class="stat-num sn-${colIdx}" x="${cx}" y="${topY}" font-size="16" font-weight="700" text-anchor="middle" fill="${palette.text}">${m.value}</text>`
      );
    }

    towers.push(
      `<text x="${cx}" y="326" font-size="13" font-weight="700" text-anchor="middle" fill="${palette.secondary}">${m.label}</text>`
    );
  });

  const css = `
    .stat-block {
      transform-box: fill-box;
      transform-origin: center;
      animation: blockDrop 12s cubic-bezier(0.22, 1, 0.36, 1) backwards infinite;
    }
    .stat-num {
      animation: numPop 12s ease-out backwards infinite;
    }
    @keyframes blockDrop {
      0% { opacity: 0; transform: translateY(-34px) scale(0.85); }
      7% { opacity: 1; transform: translateY(2px) scale(1); }
      10%, 82% { opacity: 1; transform: translateY(0) scale(1); }
      88%, 100% { opacity: 0; transform: translateY(10px) scale(0.85); }
    }
    @keyframes numPop {
      0% { opacity: 0; transform: translateY(-8px); }
      6%, 82% { opacity: 1; transform: translateY(0); }
      88%, 100% { opacity: 0; transform: translateY(-4px); }
    }
    ${blockDelayCss.join('\n')}
  `;

  const badge = data.isSample
    ? renderSampleBadge(508, 18, palette)
    : `<text x="602" y="34" font-size="12" text-anchor="end" fill="${palette.secondary}">${s.followers} ${s.followers === 1 ? 'follower' : 'followers'} · log scale</text>`;

  const body = `
    <rect x="24" y="22" width="12" height="12" rx="2.5" fill="${palette.squares[3]}"/>
    <text x="44" y="33" font-size="15" font-weight="700" fill="${palette.text}">GITHUB STATS</text>
    ${badge}
    <line x1="36" y1="304" x2="594" y2="304" stroke="${palette.border}" stroke-width="1"/>
    ${towers.join('\n')}
  `;

  return wrapSvg({
    width,
    height,
    title: 'GitHub Stats',
    desc: 'Commits, pull requests, issues, stars, and repositories on a logarithmic block scale.',
    palette,
    css,
    body,
    fonts,
  });
}

function allocate100Squares(languages) {
  const valid = (languages ?? []).filter((l) => l.size > 0);
  if (valid.length === 0) {
    return [{ name: 'TypeScript', pct: 100 }];
  }
  const top = valid.slice(0, 4);
  const restSize = valid.slice(4).reduce((sum, l) => sum + l.size, 0);
  const slices = [...top];
  if (restSize > 0) {
    slices.push({ name: 'Other', size: restSize });
  }

  const totalSize = slices.reduce((sum, s) => sum + s.size, 0);
  const exact = slices.map((s) => ({
    name: s.name,
    raw: (s.size / totalSize) * 100,
    pct: Math.floor((s.size / totalSize) * 100),
  }));

  let remainder = 100 - exact.reduce((sum, s) => sum + s.pct, 0);
  const byFrac = [...exact].sort((a, b) => (b.raw - b.pct) - (a.raw - a.pct));
  for (let i = 0; i < remainder; i++) {
    byFrac[i % byFrac.length].pct += 1;
  }

  return exact.filter((s) => s.pct > 0);
}

export async function renderLanguagesCard({ data, mode, palette, fonts }) {
  const width = 630;
  const height = 360;
  const slices = allocate100Squares(data.languages);
  const swatchColors =
    mode === 'light'
      ? [palette.squares[4], palette.squares[3], palette.squares[2], palette.squares[1], '#B89B96']
      : [palette.squares[4], palette.squares[3], palette.squares[2], palette.squares[1], '#7A5E5A'];

  const cellColors = [];
  slices.forEach((slice, idx) => {
    const color = swatchColors[idx % swatchColors.length];
    for (let k = 0; k < slice.pct; k++) {
      cellColors.push(color);
    }
  });
  while (cellColors.length < 100) cellColors.push(palette.squares[0]);

  const sqSize = 21;
  const gap = 4;
  const pitch = sqSize + gap;
  const gridX = 34;
  const gridY = 74;

  const gridRects = [];
  const delayRules = [];
  for (let i = 0; i < 100; i++) {
    const col = i % 10;
    const row = Math.floor(i / 10);
    const x = gridX + col * pitch;
    const y = gridY + row * pitch;
    const cls = `ls-${i}`;
    delayRules.push(`.${cls}{animation-delay:${(i * 0.017).toFixed(3)}s;}`);
    gridRects.push(
      `<rect class="lang-sq ${cls}" x="${x}" y="${y}" width="${sqSize}" height="${sqSize}" rx="3.5" fill="${cellColors[i]}"/>`
    );
  }

  const legendX = 316;
  const legendY = 88;
  const legendRows = slices
    .map((slice, idx) => {
      const y = legendY + idx * 46;
      const color = swatchColors[idx % swatchColors.length];
      const barWidth = Math.max(8, Math.round((slice.pct / 100) * 260));
      return `
        <g class="legend-row lr-${idx}">
          <rect x="${legendX}" y="${y}" width="16" height="16" rx="3" fill="${color}"/>
          <text x="${legendX + 26}" y="${y + 13}" font-size="14" font-weight="700" fill="${palette.text}">${escapeXml(slice.name)}</text>
          <text x="594" y="${y + 13}" font-size="14" font-weight="700" text-anchor="end" fill="${palette.secondary}">${slice.pct}%</text>
          <rect x="${legendX}" y="${y + 24}" width="278" height="6" rx="2" fill="${palette.squares[0]}"/>
          <rect x="${legendX}" y="${y + 24}" width="${barWidth}" height="6" rx="2" fill="${color}"/>
        </g>
      `;
    })
    .join('\n');

  const legendDelays = slices
    .map((_, idx) => `.lr-${idx}{animation-delay:${(0.2 + idx * 0.14).toFixed(3)}s;}`)
    .join('\n');

  const css = `
    .lang-sq {
      transform-box: fill-box;
      transform-origin: center;
      animation: sqFill 12s cubic-bezier(0.22, 1, 0.36, 1) backwards infinite;
    }
    .legend-row {
      animation: legendPop 12s ease-out backwards infinite;
    }
    @keyframes sqFill {
      0% { opacity: 0; transform: scale(0.35); }
      5% { opacity: 1; transform: scale(1.08); }
      8%, 82% { opacity: 1; transform: scale(1); }
      88%, 100% { opacity: 0; transform: scale(0.35); }
    }
    @keyframes legendPop {
      0% { opacity: 0; transform: translateX(8px); }
      7%, 82% { opacity: 1; transform: translateX(0); }
      88%, 100% { opacity: 0; transform: translateX(8px); }
    }
    ${delayRules.join('\n')}
    ${legendDelays}
  `;

  const badge = data.isSample
    ? renderSampleBadge(508, 18, palette)
    : `<text x="602" y="34" font-size="12" text-anchor="end" fill="${palette.secondary}">1 square = 1%</text>`;

  const body = `
    <rect x="24" y="22" width="12" height="12" rx="2.5" fill="${palette.squares[3]}"/>
    <text x="44" y="33" font-size="15" font-weight="700" fill="${palette.text}">LANGUAGES</text>
    ${badge}
    ${gridRects.join('\n')}
    ${legendRows}
  `;

  return wrapSvg({
    width,
    height,
    title: 'Top Languages',
    desc: '10x10 percentage grid where each square represents 1% of code.',
    palette,
    css,
    body,
    fonts,
  });
}

export async function renderStreakCard({ data, mode, palette, fonts }) {
  const width = 1280;
  const height = 250;
  const weeks = data.contributions?.weeks ?? [];
  const total = data.contributions?.totalContributions ?? 0;
  const { longest, current, firstDate, lastDate } = computeContributionStats(weeks);

  const sqSize = 12;
  const gap = 3;
  const pitch = sqSize + gap;
  const gridX = 64;
  const gridY = 82;

  const longestOrderMap = new Map();
  longest.coords.forEach((key, idx) => {
    longestOrderMap.set(key, idx);
  });

  // Month labels above columns
  const monthLabels = [];
  let lastMonth = '';
  for (let w = 0; w < weeks.length; w++) {
    const firstDay = weeks[w]?.contributionDays?.[0];
    if (!firstDay?.date) continue;
    const m = new Date(`${firstDay.date}T00:00:00Z`).toLocaleDateString('en-US', {
      month: 'short',
      timeZone: 'UTC',
    });
    if (m !== lastMonth) {
      lastMonth = m;
      if (w === 0 || w < weeks.length - 1) {
        monthLabels.push(
          `<text x="${gridX + w * pitch}" y="${gridY - 10}" font-size="11" fill="${palette.secondary}">${m}</text>`
        );
      }
    }
  }

  const streakGlow = mode === 'light' ? '#9A0B10' : '#FF8A8D';
  const streakStroke = mode === 'light' ? '#1E0B0C' : '#FBF3EC';

  const calSquares = [];
  const weekBuckets = new Set();
  const streakOrderSet = new Set();

  for (let w = 0; w < weeks.length; w++) {
    const weekDays = weeks[w]?.contributionDays ?? [];
    for (let d = 0; d < weekDays.length; d++) {
      const day = weekDays[d];
      const x = gridX + w * pitch;
      const y = gridY + d * pitch;
      const lvl = levelIndex(day);
      const baseFill = palette.squares[lvl];
      const key = `${w}-${d}`;
      const streakIdx = longestOrderMap.get(key);

      weekBuckets.add(w);
      if (streakIdx !== undefined) {
        const sBucket = Math.min(45, streakIdx);
        streakOrderSet.add(sBucket);
        calSquares.push(
          `<rect class="cal-sq cw-${w}" x="${x}" y="${y}" width="${sqSize}" height="${sqSize}" rx="2.5" fill="${baseFill}"/>`
        );
        calSquares.push(
          `<rect class="streak-sq ss-${sBucket}" x="${x}" y="${y}" width="${sqSize}" height="${sqSize}" rx="2.5" fill="${streakGlow}" stroke="${streakStroke}" stroke-width="1.2"/>`
        );
      } else {
        calSquares.push(
          `<rect class="cal-sq cw-${w}" x="${x}" y="${y}" width="${sqSize}" height="${sqSize}" rx="2.5" fill="${baseFill}"/>`
        );
      }
    }
  }

  const weekDelays = Array.from(weekBuckets)
    .map((w) => `.cw-${w}{animation-delay:${(w * 0.02).toFixed(3)}s;}`)
    .join('\n');

  const streakDelays = Array.from(streakOrderSet)
    .map((s) => `.ss-${s}{animation-delay:${(1.45 + s * 0.065).toFixed(3)}s;}`)
    .join('\n');

  const css = `
    .cal-sq {
      transform-box: fill-box;
      transform-origin: center;
      animation: calPop 13s cubic-bezier(0.22, 1, 0.36, 1) backwards infinite;
    }
    .streak-sq {
      transform-box: fill-box;
      transform-origin: center;
      animation: streakLight 13s cubic-bezier(0.22, 1, 0.36, 1) backwards infinite;
    }
    .stat-panel {
      animation: panelIn 13s ease-out backwards infinite;
    }
    .sp-0 { animation-delay: 0.25s; }
    .sp-1 { animation-delay: 0.45s; }
    .sp-2 { animation-delay: 0.65s; }
    @keyframes calPop {
      0% { opacity: 0; transform: scale(0.35); }
      5% { opacity: 1; transform: scale(1.06); }
      8%, 83% { opacity: 1; transform: scale(1); }
      89%, 100% { opacity: 0; transform: scale(0.35); }
    }
    @keyframes streakLight {
      0% { opacity: 0; transform: scale(0.5); }
      4% { opacity: 1; transform: scale(1.22); }
      8%, 83% { opacity: 1; transform: scale(1); }
      89%, 100% { opacity: 0; transform: scale(0.5); }
    }
    @keyframes panelIn {
      0% { opacity: 0; transform: translateX(10px); }
      7%, 83% { opacity: 1; transform: translateX(0); }
      89%, 100% { opacity: 0; transform: translateX(10px); }
    }
    ${weekDelays}
    ${streakDelays}
  `;

  const badge = data.isSample
    ? renderSampleBadge(1158, 18, palette)
    : `<text x="1252" y="34" font-size="12" text-anchor="end" fill="${palette.secondary}">${formatShortDate(firstDate)} – ${formatShortDate(lastDate)}</text>`;

  const rightX = 890;
  const panelW = 362;
  const body = `
    <rect x="24" y="22" width="12" height="12" rx="2.5" fill="${palette.squares[3]}"/>
    <text x="44" y="33" font-size="15" font-weight="700" fill="${palette.text}">CONTRIBUTION STREAK</text>
    ${badge}

    <text x="26" y="${gridY + 23}" font-size="10.5" fill="${palette.secondary}">Mon</text>
    <text x="26" y="${gridY + 53}" font-size="10.5" fill="${palette.secondary}">Wed</text>
    <text x="26" y="${gridY + 83}" font-size="10.5" fill="${palette.secondary}">Fri</text>
    ${monthLabels.join('\n')}
    ${calSquares.join('\n')}

    <g transform="translate(64, 206)">
      <text x="0" y="11" font-size="10.5" fill="${palette.secondary}">Less</text>
      ${palette.squares
        .map(
          (c, idx) =>
            `<rect x="${34 + idx * 15}" y="1" width="11" height="11" rx="2" fill="${c}"/>`
        )
        .join('')}
      <text x="114" y="11" font-size="10.5" fill="${palette.secondary}">More</text>
      <rect x="174" y="1" width="11" height="11" rx="2" fill="${streakGlow}" stroke="${streakStroke}" stroke-width="1"/>
      <text x="192" y="11" font-size="10.5" fill="${palette.secondary}">Longest streak</text>
    </g>

    <g class="stat-panel sp-0">
      <rect x="${rightX}" y="58" width="${panelW}" height="52" rx="8" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1"/>
      <text x="${rightX + 14}" y="79" font-size="11" font-weight="700" fill="${palette.secondary}">TOTAL CONTRIBUTIONS</text>
      <text x="${rightX + 14}" y="99" font-size="11" fill="${palette.secondary}">${formatShortDate(firstDate)} – ${formatShortDate(lastDate)}</text>
      <text x="${rightX + panelW - 14}" y="92" font-size="22" font-weight="700" text-anchor="end" fill="${palette.text}">${total}</text>
    </g>

    <g class="stat-panel sp-1">
      <rect x="${rightX}" y="118" width="${panelW}" height="52" rx="8" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1"/>
      <text x="${rightX + 14}" y="139" font-size="11" font-weight="700" fill="${palette.secondary}">CURRENT STREAK</text>
      <text x="${rightX + 14}" y="159" font-size="11" fill="${palette.secondary}">${current.length > 0 ? `${formatShortDate(current.start)} – ${formatShortDate(current.end)}` : 'No active streak'}</text>
      <text x="${rightX + panelW - 14}" y="152" font-size="22" font-weight="700" text-anchor="end" fill="${palette.text}">${current.length}d</text>
    </g>

    <g class="stat-panel sp-2">
      <rect x="${rightX}" y="178" width="${panelW}" height="52" rx="8" fill="${palette.squares[0]}" stroke="${palette.squares[3]}" stroke-width="1.3"/>
      <text x="${rightX + 14}" y="199" font-size="11" font-weight="700" fill="${palette.squares[3]}">LONGEST STREAK</text>
      <text x="${rightX + 14}" y="219" font-size="11" fill="${palette.secondary}">${longest.length > 0 ? `${formatShortDate(longest.start)} – ${formatShortDate(longest.end)}` : '—'}</text>
      <text x="${rightX + panelW - 14}" y="212" font-size="22" font-weight="700" text-anchor="end" fill="${palette.squares[mode === 'light' ? 4 : 4]}">${longest.length}d</text>
    </g>
  `;

  return wrapSvg({
    width,
    height,
    title: 'Contribution Streak',
    desc: `Yearly contribution graph with longest streak highlighted (${longest.length} days).`,
    palette,
    css,
    body,
    fonts,
  });
}

export async function renderProjectsHeadingCard({ config, palette, fonts }) {
  const width = 1280;
  const height = 68;
  const count = (config.projects ?? []).length;

  const trail = Array.from({ length: 12 }, (_, idx) => {
    const x = 940 + idx * 18;
    const shade = palette.squares[(idx % 4) + 1];
    return `<rect class="trail-sq ts-${idx}" x="${x}" y="28" width="12" height="12" rx="2.5" fill="${shade}"/>`;
  }).join('\n');

  const delays = Array.from({ length: 12 }, (_, idx) => `.ts-${idx}{animation-delay:${(idx * 0.08).toFixed(3)}s;}`).join('\n');

  const css = `
    .trail-sq {
      transform-box: fill-box;
      transform-origin: center;
      animation: trailPop 11s ease-out backwards infinite;
    }
    @keyframes trailPop {
      0% { opacity: 0; transform: scale(0.3); }
      7%, 82% { opacity: 1; transform: scale(1); }
      88%, 100% { opacity: 0; transform: scale(0.3); }
    }
    ${delays}
  `;

  const body = `
    <rect x="24" y="28" width="12" height="12" rx="2.5" fill="${palette.squares[3]}"/>
    <text x="46" y="39" font-size="16" font-weight="700" fill="${palette.text}">FEATURED PROJECTS</text>
    ${trail}
    <text x="1252" y="39" font-size="13" font-weight="700" text-anchor="end" fill="${palette.secondary}">${count} REPOS</text>
  `;

  return wrapSvg({
    width,
    height,
    title: 'Featured Projects',
    desc: 'Section heading for selected GitHub repositories.',
    palette,
    css,
    body,
    fonts,
  });
}

export async function renderProjectCard({ project, index, palette, fonts }) {
  const width = 630;
  const height = 205;
  const descLines = wrapText(project.description, 52, 2);
  const langColor = LANGUAGE_COLORS[project.language] || palette.squares[3];
  const tags = (project.tags ?? []).slice(0, 3);

  // Measure tag pills right-aligned from x = 602
  let cursorX = 602;
  const tagNodes = [];
  for (let i = tags.length - 1; i >= 0; i--) {
    const label = tags[i];
    const pillW = Math.max(52, label.length * 7.8 + 20);
    cursorX -= pillW;
    tagNodes.unshift({ label, x: cursorX, w: pillW, idx: i });
    cursorX -= 8;
  }

  const pillsSvg = tagNodes
    .map(
      (t) => `
      <g class="proj-tag pt-${t.idx}">
        <rect x="${t.x}" y="152" width="${t.w}" height="24" rx="5" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1"/>
        <text x="${t.x + t.w / 2}" y="168" font-size="11.5" font-weight="700" text-anchor="middle" fill="${palette.secondary}">${escapeXml(t.label)}</text>
      </g>
    `
    )
    .join('\n');

  const cornerSquares = Array.from({ length: 4 }, (_, i) => {
    const x = 528 + i * 16;
    const fill = palette.squares[i + 1];
    return `<rect class="proj-sq ps-${i}" x="${x}" y="27" width="11" height="11" rx="2.5" fill="${fill}"/>`;
  }).join('\n');

  const css = `
    .proj-sq {
      transform-box: fill-box;
      transform-origin: center;
      animation: pSqPop 11s ease-out backwards infinite;
    }
    .proj-tag {
      animation: pTagIn 11s ease-out backwards infinite;
    }
    .ps-0 { animation-delay: 0.05s; }
    .ps-1 { animation-delay: 0.16s; }
    .ps-2 { animation-delay: 0.27s; }
    .ps-3 { animation-delay: 0.38s; }
    .pt-0 { animation-delay: 0.22s; }
    .pt-1 { animation-delay: 0.38s; }
    .pt-2 { animation-delay: 0.54s; }
    @keyframes pSqPop {
      0% { opacity: 0; transform: scale(0.3); }
      7%, 82% { opacity: 1; transform: scale(1); }
      88%, 100% { opacity: 0; transform: scale(0.3); }
    }
    @keyframes pTagIn {
      0% { opacity: 0; transform: translateY(6px); }
      7%, 82% { opacity: 1; transform: translateY(0); }
      88%, 100% { opacity: 0; transform: translateY(4px); }
    }
  `;

  const descSvg = descLines
    .map(
      (line, idx) =>
        `<text x="28" y="${90 + idx * 24}" font-size="14" fill="${palette.secondary}">${escapeXml(line)}</text>`
    )
    .join('\n');

  const body = `
    <rect x="28" y="25" width="16" height="16" rx="3" fill="${palette.squares[0]}" stroke="${palette.squares[3]}" stroke-width="1.5"/>
    <rect x="33" y="30" width="6" height="6" rx="1" fill="${palette.squares[3]}"/>
    <text x="54" y="38" font-size="17" font-weight="700" fill="${palette.text}">${escapeXml(project.name)}</text>
    ${cornerSquares}
    <text x="602" y="38" font-size="16" font-weight="700" text-anchor="end" fill="${palette.squares[3]}">↗</text>

    ${descSvg}

    <line x1="28" y1="138" x2="602" y2="138" stroke="${palette.border}" stroke-width="1"/>
    <rect x="28" y="158" width="12" height="12" rx="2.5" fill="${langColor}"/>
    <text x="48" y="168.5" font-size="13" font-weight="700" fill="${palette.text}">${escapeXml(project.language)}</text>
    ${pillsSvg}
  `;

  return wrapSvg({
    width,
    height,
    title: `${project.name} — Project Card`,
    desc: `${project.description} Main language: ${project.language}.`,
    palette,
    css,
    body,
    fonts,
  });
}

export async function renderLinkCard({ link, index, palette, fonts }) {
  const width = 296;
  const height = 84;
  const iconMarkup = renderIconSvg(link.icon, {
    x: 28,
    y: 28,
    size: 28,
    color: palette.text,
  });

  const css = `
    .lnk-icon {
      transform-box: fill-box;
      transform-origin: center;
      animation: lnkPop 11s cubic-bezier(0.22, 1, 0.36, 1) backwards infinite;
      animation-delay: ${(index * 0.14).toFixed(2)}s;
    }
    .lnk-txt {
      animation: lnkSlide 11s ease-out backwards infinite;
      animation-delay: ${(index * 0.14 + 0.12).toFixed(2)}s;
    }
    @keyframes lnkPop {
      0% { opacity: 0; transform: scale(0.45); }
      7%, 82% { opacity: 1; transform: scale(1); }
      88%, 100% { opacity: 0; transform: scale(0.45); }
    }
    @keyframes lnkSlide {
      0% { opacity: 0; transform: translateX(-6px); }
      7%, 82% { opacity: 1; transform: translateX(0); }
      88%, 100% { opacity: 0; transform: translateX(4px); }
    }
  `;

  const body = `
    <g class="lnk-icon">
      <rect x="16" y="16" width="52" height="52" rx="9" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1.2"/>
      ${iconMarkup}
    </g>
    <g class="lnk-txt">
      <text x="82" y="38" font-size="15" font-weight="700" fill="${palette.text}">${escapeXml(link.label)}</text>
      <text x="82" y="58" font-size="11.5" fill="${palette.secondary}">${escapeXml(link.handle || link.url)}</text>
      <text x="278" y="38" font-size="15" font-weight="700" text-anchor="end" fill="${palette.squares[3]}">↗</text>
    </g>
  `;

  return wrapSvg({
    width,
    height,
    title: `${link.label} Link`,
    desc: `${link.label}: ${link.handle || link.url}`,
    palette,
    css,
    body,
    fonts,
  });
}

export async function renderFooterCard({ palette, fonts }) {
  const width = 1280;
  const height = 92;
  const barCount = 24;
  const barX = 336;
  const barSq = 16;
  const barGap = 8;

  const barSquares = [];
  const barDelays = [];
  for (let i = 0; i < barCount; i++) {
    const x = barX + i * (barSq + barGap);
    const shadeIdx = Math.min(4, 1 + Math.floor((i / barCount) * 4));
    barDelays.push(`.fb-${i}{animation-delay:${(0.2 + i * 0.065).toFixed(3)}s;}`);
    barSquares.push(
      `<rect x="${x}" y="38" width="${barSq}" height="${barSq}" rx="3" fill="${palette.squares[0]}"/>`
    );
    barSquares.push(
      `<rect class="foot-sq fb-${i}" x="${x}" y="38" width="${barSq}" height="${barSq}" rx="3" fill="${palette.squares[shadeIdx]}"/>`
    );
  }

  const css = `
    .foot-sq {
      transform-box: fill-box;
      transform-origin: center;
      animation: footFill 11s cubic-bezier(0.22, 1, 0.36, 1) backwards infinite;
    }
    .foot-done {
      animation: footDone 11s ease-out backwards infinite;
    }
    @keyframes footFill {
      0% { opacity: 0; transform: scale(0.3); }
      5% { opacity: 1; transform: scale(1.1); }
      8%, 82% { opacity: 1; transform: scale(1); }
      88%, 100% { opacity: 0; transform: scale(0.3); }
    }
    @keyframes footDone {
      0%, 16% { opacity: 0; transform: translateX(6px); }
      21%, 82% { opacity: 1; transform: translateX(0); }
      88%, 100% { opacity: 0; transform: translateX(6px); }
    }
    ${barDelays.join('\n')}
  `;

  const body = `
    <rect x="28" y="40" width="12" height="12" rx="2.5" fill="${palette.squares[3]}"/>
    <text x="50" y="51" font-size="14.5" font-weight="700" fill="${palette.text}">$ git push origin main</text>

    ${barSquares.join('\n')}

    <g class="foot-done">
      <rect x="1032" y="39" width="14" height="14" rx="3" fill="${palette.squares[3]}"/>
      <path d="M1035.5 46 L1038 48.5 L1042.5 43.5" fill="none" stroke="${palette.card}" stroke-width="2" stroke-linecap="square"/>
      <text x="1056" y="51" font-size="14.5" font-weight="700" fill="${palette.squares[modeColorKey(palette)]}">Everything up-to-date</text>
    </g>
  `;

  return wrapSvg({
    width,
    height,
    title: 'Footer — git push origin main',
    desc: 'Animated git push progress bar finishing with Everything up-to-date.',
    palette,
    css,
    body,
    fonts,
  });
}
