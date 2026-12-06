import { StreamResolver, ResolvedStream } from './types';

export class AniPmResolver implements StreamResolver {
  name = 'Ani.pm';

  async resolve(params: {
    title: string;
    episode: number;
    audio: 'sub' | 'dub';
  }): Promise<ResolvedStream> {
    const slug = params.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const mockM3u8 = `https://cdn.ani.pm/hls/${slug}/ep${params.episode}/${params.audio}/master.m3u8`;

    return {
      url: mockM3u8,
      referer: 'https://ani.pm/',
      quality: '1080p',
      source: this.name,
    };
  }
}
