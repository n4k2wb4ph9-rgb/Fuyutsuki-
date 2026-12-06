export interface StreamResolver {
  name: string;
  // Returns a playable .m3u8 URL or throws
  resolve(params: {
    title: string;
    episode: number;
    audio: 'sub' | 'dub';
  }): Promise<ResolvedStream>;
}

export interface ResolvedStream {
  url: string;        // .m3u8
  referer?: string;   // required Referer header for playback
  quality?: string;
  source: string;     // resolver name
}
