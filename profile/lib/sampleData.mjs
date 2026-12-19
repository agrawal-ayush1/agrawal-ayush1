import { seededRng } from './svg.mjs';

/**
 * Deterministic sample GitHub dataset used ONLY when `profile/data/github.json`
 * has not been fetched (e.g., when GITHUB_TOKEN is unavailable).
 * Cards consuming this data automatically display a "Sample data" badge.
 */
export function buildSampleGithubData(username) {
  const rand = seededRng(`sample-${username}`);
  const weeks = [];
  const end = new Date('2026-12-19T00:00:00Z');
  const start = new Date(end);
  start.setUTCDate(end.getUTCDate() - 52 * 7 - end.getUTCDay());

  let totalContributions = 0;
  const cursor = new Date(start);

  for (let w = 0; w < 53; w++) {
    const days = [];
    for (let d = 0; d < 7; d++) {
      if (cursor > end) {
        cursor.setUTCDate(cursor.getUTCDate() + 1);
        continue;
      }
      const inStreakWindow = w >= 24 && w <= 26;
      const r = rand();
      let count = 0;
      if (inStreakWindow) {
        count = 2 + Math.floor(rand() * 8);
      } else if (w >= 50 && d <= 5) {
        count = 1 + Math.floor(rand() * 5);
      } else if (r > 0.42) {
        count = Math.floor(Math.pow(rand(), 1.6) * 9) + 1;
      }
      totalContributions += count;
      days.push({
        date: cursor.toISOString().slice(0, 10),
        contributionCount: count,
        contributionLevel:
          count === 0 ? 'NONE' : count <= 2 ? 'FIRST_QUARTILE' : count <= 5 ? 'SECOND_QUARTILE' : count <= 8 ? 'THIRD_QUARTILE' : 'FOURTH_QUARTILE',
      });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    weeks.push({ contributionDays: days });
  }

  return {
    isSample: true,
    username,
    stats: {
      commits: 342,
      pullRequests: 18,
      issues: 9,
      stars: 14,
      repos: 8,
      followers: 5,
    },
    contributions: {
      totalContributions,
      weeks,
    },
    languages: [
      { name: 'TypeScript', size: 580000 },
      { name: 'Python', size: 305000 },
      { name: 'C++', size: 165000 },
      { name: 'JavaScript', size: 68000 },
      { name: 'Java', size: 25000 },
    ],
  };
}
