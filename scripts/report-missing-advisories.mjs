import fs from 'node:fs/promises';
import path from 'node:path';

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';
const KITSU_MAPPINGS = 'https://kitsu.io/api/edge/mappings';

const QUERY = `
  query ($page: Int, $perPage: Int) {
    Page(page: $page, perPage: $perPage) {
      media(type: ANIME, isAdult: false, sort: POPULARITY_DESC) {
        id
        title { english romaji }
        tags { name rank isMediaSpoiler }
      }
    }
  }
`;

function whitelistTags(tags = []) {
  const out = [];
  const seen = new Set();
  for (const tag of tags) {
    if (!tag?.name || tag.isMediaSpoiler) continue;
    if (typeof tag.rank === 'number' && tag.rank < 40) continue;
    const lower = tag.name.trim().toLowerCase();
    let label = null;
    if (/\bgore\b/.test(lower)) label = 'Gore';
    else if (/\b(violence|graphic violence|brutal)\b/.test(lower)) label = 'Violence';
    else if (/\b(profanity|swearing|vulgar)\b/.test(lower)) label = 'Profanity';
    else if (/\b(nudity|sexual content|sexual abuse|ecchi)\b/.test(lower)) label = 'Nudity/Sexual';
    else if (/\b(alcohol|drug|drugs|substance|smoking)\b/.test(lower)) label = 'Alcohol/Drugs';
    else if (/\b(frightening|horror|body horror|psychological horror|threat)\b/.test(lower)) label = 'Frightening/Horror';
    if (label && !seen.has(label)) {
      seen.add(label);
      out.push(label);
    }
  }
  return out;
}

async function resolveKitsuId(anilistId) {
  try {
    const res = await fetch(
      `${KITSU_MAPPINGS}?filter[externalSite]=anilist/anime&filter[externalId]=${anilistId}&include=item&fields[mappings]=id&fields[anime]=id`
    );
    if (!res.ok) return null;
    const json = await res.json();
    const included = Array.isArray(json?.included) ? json.included : [];
    const anime = included.find((item) => item?.type === 'anime');
    if (anime?.id) return Number(anime.id);
    const relId = json?.data?.[0]?.relationships?.item?.data?.id;
    return relId ? Number(relId) : null;
  } catch {
    return null;
  }
}

async function main() {
  const overridePath = path.resolve(process.cwd(), 'src/data/contentAdvisories.override.json');
  const overrides = JSON.parse(await fs.readFile(overridePath, 'utf8'));

  const res = await fetch(ANILIST_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query: QUERY, variables: { page: 1, perPage: 25 } }),
  });
  if (!res.ok) {
    throw new Error(`AniList HTTP ${res.status}`);
  }
  const json = await res.json();
  const list = json?.data?.Page?.media ?? [];

  const rows = [];
  for (const media of list) {
    const tags = whitelistTags(media.tags ?? []);
    if (tags.length === 0) continue;
    const kitsuId = await resolveKitsuId(media.id);
    const key = kitsuId ? `kitsu:${kitsuId}` : `anilist:${media.id}`;
    if (overrides[key] || (kitsuId && overrides[String(kitsuId)])) continue;
    rows.push({
      kitsuId: kitsuId ?? null,
      title: media.title?.english || media.title?.romaji || `AniList #${media.id}`,
      tags,
    });
  }

  await fs.mkdir(path.resolve(process.cwd(), 'tmp'), { recursive: true });
  const outPath = path.resolve(process.cwd(), 'tmp/missing-advisory-levels.json');
  await fs.writeFile(outPath, JSON.stringify(rows, null, 2) + '\n', 'utf8');
  console.table(rows.map((r) => ({ kitsuId: r.kitsuId ?? 'unmapped', title: r.title, tags: r.tags.join(', ') })));
  console.log(`Wrote ${rows.length} entries to ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
