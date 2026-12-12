export interface CommunityAniListUser {
  id: number;
  username: string;
  avatarUrl?: string;
  animeCount?: number;
  meanScore?: number;
}

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';
const COMMUNITY_SEED_USERNAMES = [
  'Scarllet',
  'Koyomi',
  'Sakura',
  'Shiro',
  'Miku',
  'Neko',
  'Yuki',
  'Hikari',
];

const USER_FIELDS = `
  id
  name
  avatar { large }
  statistics { anime { count meanScore } }
`;

const ACTIVE_USERS_QUERY = `
  query {
    Page(page: 1, perPage: 40) {
      activities(sort: ID_DESC, isFollowing: false) {
        user {
          ${USER_FIELDS}
        }
      }
    }
  }
`;

function mapCommunityUser(user?: {
  id?: number;
  name?: string;
  avatar?: { large?: string | null } | null;
  statistics?: { anime?: { count?: number; meanScore?: number } | null } | null;
} | null): CommunityAniListUser | null {
  if (!user || typeof user.id !== 'number' || !user.name?.trim()) return null;
  return {
    id: user.id,
    username: user.name,
    avatarUrl: user.avatar?.large || undefined,
    animeCount: user.statistics?.anime?.count,
    meanScore: user.statistics?.anime?.meanScore,
  };
}

async function postAniList<T>(
  query: string,
  variables?: Record<string, string>,
  signal?: AbortSignal
): Promise<T> {
  const response = await fetch(ANILIST_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query, variables }),
    signal,
  });
  if (!response.ok) {
    throw new Error(`AniList request failed (${response.status})`);
  }
  const result = (await response.json()) as {
    data?: T;
    errors?: Array<{ message?: string }>;
  };
  if (result.errors?.length) {
    throw new Error(result.errors[0]?.message || 'AniList returned a GraphQL error');
  }
  if (!result.data) throw new Error('AniList returned no data');
  return result.data;
}

export async function hydrateCommunityUsers(
  usernames: string[],
  signal?: AbortSignal
): Promise<CommunityAniListUser[]> {
  const names = Array.from(
    new Set(usernames.map((username) => username.trim()).filter(Boolean))
  );
  if (names.length === 0) return [];

  const variableDefinitions = names.map((_, index) => `$name${index}: String`).join(', ');
  const aliases = names
    .map((_, index) => `user${index}: User(name: $name${index}) { ${USER_FIELDS} }`)
    .join('\n');
  const variables = Object.fromEntries(names.map((name, index) => [`name${index}`, name]));
  const data = await postAniList<Record<string, Parameters<typeof mapCommunityUser>[0]>>(
    `query (${variableDefinitions}) { ${aliases} }`,
    variables,
    signal
  );
  return names
    .map((_, index) => mapCommunityUser(data[`user${index}`]))
    .filter((user): user is CommunityAniListUser => Boolean(user));
}

export async function fetchActiveAniListUsers(
  limit = 40,
  signal?: AbortSignal
): Promise<CommunityAniListUser[]> {
  const maxUsers = Math.max(1, Math.min(Math.floor(limit), 40));
  let activeUsers: CommunityAniListUser[] = [];

  try {
    const data = await postAniList<{
      Page?: {
        activities?: Array<{
          user?: Parameters<typeof mapCommunityUser>[0];
        } | null>;
      };
    }>(ACTIVE_USERS_QUERY, undefined, signal);
    const unique = new Map<number, CommunityAniListUser>();
    for (const activity of data.Page?.activities ?? []) {
      const user = mapCommunityUser(activity?.user);
      if (user && !unique.has(user.id)) unique.set(user.id, user);
      if (unique.size >= maxUsers) break;
    }
    activeUsers = Array.from(unique.values());
  } catch (error) {
    if (signal?.aborted) throw error;
  }

  if (activeUsers.length >= maxUsers) return activeUsers.slice(0, maxUsers);

  try {
    const seededUsers = await hydrateCommunityUsers(COMMUNITY_SEED_USERNAMES, signal);
    const unique = new Map(activeUsers.map((user) => [user.id, user]));
    for (const user of seededUsers) {
      if (!unique.has(user.id)) unique.set(user.id, user);
      if (unique.size >= maxUsers) break;
    }
    return Array.from(unique.values()).slice(0, maxUsers);
  } catch (error) {
    if (signal?.aborted) throw error;
    return activeUsers;
  }
}
