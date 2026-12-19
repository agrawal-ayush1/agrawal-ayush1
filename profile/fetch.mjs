import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const DATA_DIR = path.join(__dirname, 'data');
const OUT_PATH = path.join(DATA_DIR, 'github.json');

const GRAPHQL_ENDPOINT = 'https://api.github.com/graphql';

const USER_STATS_QUERY = `
query ($login: String!) {
  user(login: $login) {
    login
    followers {
      totalCount
    }
    repositories(ownerAffiliations: OWNER, privacy: PUBLIC) {
      totalCount
    }
    pullRequests(states: [OPEN, CLOSED, MERGED]) {
      totalCount
    }
    issues(states: [OPEN, CLOSED]) {
      totalCount
    }
    contributionsCollection {
      totalCommitContributions
      restrictedContributionsCount
      totalPullRequestContributions
      totalIssueContributions
      totalPullRequestReviewContributions
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
            contributionLevel
          }
        }
      }
    }
  }
}
`;

const REPOS_PAGE_QUERY = `
query ($login: String!, $cursor: String) {
  user(login: $login) {
    repositories(
      first: 100
      after: $cursor
      ownerAffiliations: OWNER
      privacy: PUBLIC
      orderBy: { field: UPDATED_AT, direction: DESC }
    ) {
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        name
        isFork
        stargazerCount
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node {
              name
              color
            }
          }
        }
      }
    }
  }
}
`;

async function graphql(token, query, variables) {
  const res = await fetch(GRAPHQL_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'agrawal-ayush1-profile-cards',
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`GitHub GraphQL HTTP ${res.status}: ${body}`);
  }

  const json = await res.json();
  if (json.errors && json.errors.length > 0) {
    throw new Error(`GitHub GraphQL errors: ${JSON.stringify(json.errors)}`);
  }
  return json.data;
}

async function main() {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) {
    console.log('GITHUB_TOKEN is not set. Skipping GitHub API fetch (no error).');
    process.exit(0);
  }

  const config = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
  const login = config.username;

  console.log(`Fetching public GitHub GraphQL data for ${login}...`);
  const statsData = await graphql(token, USER_STATS_QUERY, { login });
  const user = statsData?.user;
  if (!user) {
    throw new Error(`GitHub user "${login}" not found.`);
  }

  let cursor = null;
  let hasNextPage = true;
  let totalStars = 0;
  const languageTotals = new Map();

  while (hasNextPage) {
    const pageData = await graphql(token, REPOS_PAGE_QUERY, { login, cursor });
    const repos = pageData?.user?.repositories;
    if (!repos) break;

    for (const repo of repos.nodes) {
      totalStars += repo.stargazerCount ?? 0;
      if (!repo.isFork && repo.languages?.edges) {
        for (const edge of repo.languages.edges) {
          const name = edge.node?.name;
          if (!name) continue;
          const prev = languageTotals.get(name) ?? { name, color: edge.node.color || '#E1141A', size: 0 };
          prev.size += edge.size ?? 0;
          languageTotals.set(name, prev);
        }
      }
    }

    hasNextPage = repos.pageInfo?.hasNextPage ?? false;
    cursor = repos.pageInfo?.endCursor ?? null;
  }

  const languages = Array.from(languageTotals.values())
    .filter((l) => l.size > 0)
    .sort((a, b) => b.size - a.size);

  const calendar = user.contributionsCollection.contributionCalendar;
  const payload = {
    fetchedAt: new Date().toISOString(),
    username: user.login,
    stats: {
      commits:
        (user.contributionsCollection.totalCommitContributions ?? 0) +
        (user.contributionsCollection.restrictedContributionsCount ?? 0),
      pullRequests: user.pullRequests.totalCount ?? user.contributionsCollection.totalPullRequestContributions ?? 0,
      issues: user.issues.totalCount ?? user.contributionsCollection.totalIssueContributions ?? 0,
      stars: totalStars,
      repos: user.repositories.totalCount ?? 0,
      followers: user.followers.totalCount ?? 0,
    },
    contributions: {
      totalContributions: calendar.totalContributions ?? 0,
      weeks: calendar.weeks ?? [],
    },
    languages,
  };

  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(OUT_PATH, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  console.log(`Saved GitHub data to ${path.relative(ROOT, OUT_PATH)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
