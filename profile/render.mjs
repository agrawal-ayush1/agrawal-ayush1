import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  renderAboutCard,
  renderFooterCard,
  renderHeaderCard,
  renderLanguagesCard,
  renderLinkCard,
  renderProjectCard,
  renderProjectsHeadingCard,
  renderStackCard,
  renderStatsCard,
  renderStreakCard,
} from './lib/cards.mjs';
import { buildPortraitGrid } from './lib/portrait.mjs';
import { buildSampleGithubData } from './lib/sampleData.mjs';
import { escapeXml } from './lib/svg.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const DATA_PATH = path.join(__dirname, 'data', 'github.json');
const CARDS_DIR = path.join(__dirname, 'cards');
const README_PATH = path.join(ROOT, 'README.md');

async function exists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

function pictureBlock({ lightPath, darkPath, width, alt }) {
  return [
    '<picture>',
    `  <source media="(prefers-color-scheme: dark)" srcset="${darkPath}">`,
    `  <img src="${lightPath}" width="${width}" alt="${escapeXml(alt)}">`,
    '</picture>',
  ].join('\n');
}

function buildReadme(config) {
  const projects = (config.projects ?? []).slice(0, 4);
  const links = (config.links ?? []).slice(0, 4);

  const projectRows = [];
  for (let i = 0; i < projects.length; i += 2) {
    const pair = projects.slice(i, i + 2);
    const items = pair
      .map((proj, offset) => {
        const idx = i + offset + 1;
        return [
          `<a href="${escapeXml(proj.url)}">`,
          `<picture>`,
          `  <source media="(prefers-color-scheme: dark)" srcset="profile/cards/project-${idx}-dark.svg">`,
          `  <img src="profile/cards/project-${idx}-light.svg" width="49%" alt="${escapeXml(`${proj.name} — ${proj.description}`)}">`,
          `</picture>`,
          `</a>`,
        ].join('\n');
      })
      .join('\n');
    projectRows.push(`<p align="center">\n${items}\n</p>`);
  }

  const linkRowItems = links
    .map((lnk, idx) => {
      const n = idx + 1;
      return [
        `<a href="${escapeXml(lnk.url)}">`,
        `<picture>`,
        `  <source media="(prefers-color-scheme: dark)" srcset="profile/cards/link-${n}-dark.svg">`,
        `  <img src="profile/cards/link-${n}-light.svg" width="23%" alt="${escapeXml(`${lnk.label} (${lnk.handle || lnk.url})`)}">`,
        `</picture>`,
        `</a>`,
      ].join('\n');
    })
    .join('\n');

  return [
    pictureBlock({
      lightPath: 'profile/cards/header-light.svg',
      darkPath: 'profile/cards/header-dark.svg',
      width: '100%',
      alt: `${config.name} GitHub profile header card with pixel portrait and animated name grid`,
    }),
    '',
    pictureBlock({
      lightPath: 'profile/cards/about-light.svg',
      darkPath: 'profile/cards/about-dark.svg',
      width: '100%',
      alt: 'About me git commit log graph',
    }),
    '',
    pictureBlock({
      lightPath: 'profile/cards/stack-light.svg',
      darkPath: 'profile/cards/stack-dark.svg',
      width: '100%',
      alt: 'Tech stack square tile grid',
    }),
    '',
    '<p align="center">',
    '<picture>',
    '  <source media="(prefers-color-scheme: dark)" srcset="profile/cards/stats-dark.svg">',
    '  <img src="profile/cards/stats-light.svg" width="49%" alt="GitHub stats block towers for commits, PRs, issues, stars, and repos">',
    '</picture>',
    '<picture>',
    '  <source media="(prefers-color-scheme: dark)" srcset="profile/cards/languages-dark.svg">',
    '  <img src="profile/cards/languages-light.svg" width="49%" alt="Top programming languages shown as a 10x10 percentage square grid">',
    '</picture>',
    '</p>',
    '',
    pictureBlock({
      lightPath: 'profile/cards/streak-light.svg',
      darkPath: 'profile/cards/streak-dark.svg',
      width: '100%',
      alt: 'Full year GitHub contribution calendar and streak statistics',
    }),
    '',
    pictureBlock({
      lightPath: 'profile/cards/projects-heading-light.svg',
      darkPath: 'profile/cards/projects-heading-dark.svg',
      width: '100%',
      alt: 'Featured projects section heading',
    }),
    '',
    ...projectRows,
    '',
    '<p align="center">',
    linkRowItems,
    '</p>',
    '',
    pictureBlock({
      lightPath: 'profile/cards/footer-light.svg',
      darkPath: 'profile/cards/footer-dark.svg',
      width: '100%',
      alt: 'git push origin main footer animation',
    }),
    '',
  ].join('\n');
}

async function main() {
  const config = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
  const fonts = {
    regular: await readFile(path.join(__dirname, 'fonts', 'JetBrainsMono-Regular.ttf')),
    bold: await readFile(path.join(__dirname, 'fonts', 'JetBrainsMono-Bold.ttf')),
  };

  let githubData;
  if (await exists(DATA_PATH)) {
    githubData = JSON.parse(await readFile(DATA_PATH, 'utf8'));
    githubData.isSample = false;
    console.log('Using fetched GitHub data from profile/data/github.json');
  } else {
    githubData = buildSampleGithubData(config.username);
    console.log('No profile/data/github.json found — using sample data with Sample data labels.');
  }

  const avatarPath = path.resolve(ROOT, config.avatar || 'profile/avatar.jpg');
  const portraitGrid = await buildPortraitGrid(avatarPath, 40);

  await mkdir(CARDS_DIR, { recursive: true });

  const outputs = [];
  for (const mode of ['light', 'dark']) {
    const palette = config.colors[mode];

    outputs.push([
      `header-${mode}.svg`,
      await renderHeaderCard({ config, portraitGrid, mode, palette, fonts }),
    ]);
    outputs.push([
      `about-${mode}.svg`,
      await renderAboutCard({ config, palette, fonts }),
    ]);
    outputs.push([
      `stack-${mode}.svg`,
      await renderStackCard({ config, palette, fonts }),
    ]);
    outputs.push([
      `stats-${mode}.svg`,
      await renderStatsCard({ data: githubData, palette, fonts }),
    ]);
    outputs.push([
      `languages-${mode}.svg`,
      await renderLanguagesCard({ data: githubData, mode, palette, fonts }),
    ]);
    outputs.push([
      `streak-${mode}.svg`,
      await renderStreakCard({ data: githubData, mode, palette, fonts }),
    ]);
    outputs.push([
      `projects-heading-${mode}.svg`,
      await renderProjectsHeadingCard({ config, palette, fonts }),
    ]);

    const projects = (config.projects ?? []).slice(0, 4);
    for (let i = 0; i < projects.length; i++) {
      outputs.push([
        `project-${i + 1}-${mode}.svg`,
        await renderProjectCard({ project: projects[i], index: i, palette, fonts }),
      ]);
    }

    const links = (config.links ?? []).slice(0, 4);
    for (let i = 0; i < links.length; i++) {
      outputs.push([
        `link-${i + 1}-${mode}.svg`,
        await renderLinkCard({ link: links[i], index: i, palette, fonts }),
      ]);
    }

    outputs.push([
      `footer-${mode}.svg`,
      await renderFooterCard({ palette, fonts }),
    ]);
  }

  for (const [filename, content] of outputs) {
    await writeFile(path.join(CARDS_DIR, filename), content, 'utf8');
  }

  await writeFile(README_PATH, buildReadme(config), 'utf8');
  console.log(`Rendered ${outputs.length} SVG cards to profile/cards/ and updated README.md`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
