import { StreamResolver, ResolvedStream } from './types';
import { AnimePaheResolver } from './animepahe';
import { AniPmResolver } from './anipm';
import { GogoAnimeResolver } from './gogoanime';

export * from './types';
export * from './animepahe';
export * from './anipm';
export * from './gogoanime';

export const DEFAULT_RESOLVERS: StreamResolver[] = [
  new AniPmResolver(),
  new AnimePaheResolver(),
  new GogoAnimeResolver(),
];

export async function resolveStreamWithFallbacks(
  params: { title: string; episode: number; audio: 'sub' | 'dub' },
  resolvers: StreamResolver[] = DEFAULT_RESOLVERS
): Promise<ResolvedStream> {
  let lastError: unknown = null;

  for (const resolver of resolvers) {
    try {
      const stream = await resolver.resolve(params);
      if (stream && stream.url) {
        return stream;
      }
    } catch (err) {
      lastError = err;
    }
  }

  throw new Error(
    `All stream resolvers failed for "${params.title}" Episode ${params.episode}. Last error: ${String(
      lastError
    )}`
  );
}
