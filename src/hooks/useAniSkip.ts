import { useEffect, useRef, useState } from 'react';
import {
  findActiveSkip,
  labelForSkipType,
  loadSkipTimesForEpisode,
  type AniSkipInterval,
} from '../api/aniskip';

export function useAniSkip(params: {
  malId?: number;
  anilistId?: number | string;
  episodeNumber: number;
  autoSkipIntro: boolean;
  currentTime: number;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  streamIntro?: { start: number; end: number } | null;
}) {
  const [skipIntervals, setSkipIntervals] = useState<AniSkipInterval[]>([]);
  const skippedSegmentsRef = useRef<Set<string>>(new Set());
  const autoSkipEnabledRef = useRef(params.autoSkipIntro);
  autoSkipEnabledRef.current = params.autoSkipIntro;

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    setSkipIntervals([]);
    skippedSegmentsRef.current = new Set();

    loadSkipTimesForEpisode({
      malId: params.malId,
      anilistId: params.anilistId,
      episode: params.episodeNumber,
      signal: controller.signal,
    })
      .then((intervals) => {
        if (!cancelled) setSkipIntervals(intervals);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [params.malId, params.anilistId, params.episodeNumber]);

  useEffect(() => {
    if (!autoSkipEnabledRef.current) return;
    const video = params.videoRef.current;
    const tNow = params.currentTime;

    if (skipIntervals.length > 0) {
      const hit = findActiveSkip(skipIntervals, tNow, skippedSegmentsRef.current);
      if (hit && tNow >= hit.start && video) {
        const key = `${hit.type}:${hit.start}:${hit.end}`;
        skippedSegmentsRef.current.add(key);
        try {
          video.currentTime = hit.end;
        } catch {
          /* ignore */
        }
      }
    } else if (
      params.streamIntro &&
      tNow >= params.streamIntro.start &&
      tNow < params.streamIntro.end &&
      video
    ) {
      const key = `provider-intro:${params.streamIntro.start}:${params.streamIntro.end}`;
      if (!skippedSegmentsRef.current.has(key)) {
        skippedSegmentsRef.current.add(key);
        try {
          video.currentTime = params.streamIntro.end;
        } catch {
          /* ignore */
        }
      }
    }
  }, [params.currentTime, skipIntervals, params.streamIntro, params.videoRef]);

  const activeSkip = findActiveSkip(
    skipIntervals,
    params.currentTime,
    skippedSegmentsRef.current
  );

  const providerIntroActive =
    !activeSkip &&
    Boolean(params.streamIntro) &&
    params.currentTime >= (params.streamIntro?.start ?? 0) &&
    params.currentTime < (params.streamIntro?.end ?? 0);

  return {
    skipIntervals,
    activeSkip,
    showSkipButton: Boolean(activeSkip) || providerIntroActive,
    skipButtonLabel: activeSkip ? labelForSkipType(activeSkip.type) : 'Skip Intro',
    skipTargetEnd: activeSkip ? activeSkip.end : (params.streamIntro?.end ?? 0),
    markSkipped: () => {
      if (activeSkip) {
        skippedSegmentsRef.current.add(
          `${activeSkip.type}:${activeSkip.start}:${activeSkip.end}`
        );
      } else if (params.streamIntro) {
        skippedSegmentsRef.current.add(
          `provider-intro:${params.streamIntro.start}:${params.streamIntro.end}`
        );
      }
    },
  };
}
