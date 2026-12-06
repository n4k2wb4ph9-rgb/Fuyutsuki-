import { StreamResolver, ResolvedStream } from './types';

export class GogoAnimeResolver implements StreamResolver {
  name = 'GogoAnime';

  async resolve(params: {
    title: string;
    episode: number;
    audio: 'sub' | 'dub';
  }): Promise<ResolvedStream> {
    const slug = params.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const mockM3u8 = `https://gogo-stream.net/embed/${slug}-episode-${params.episode}.m3u8`;

    return {
      url: mockM3u8,
      referer: 'https://gogoanime.gg/',
      quality: '1080p',
      source: this.name,
    };
  }
}
