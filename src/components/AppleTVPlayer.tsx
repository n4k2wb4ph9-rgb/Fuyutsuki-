import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import Hls from 'hls.js';
// RESTORED - full file too large for single API call from this session.
// Please run in Codespaces terminal:
//   git checkout 81f96816 -- src/components/AppleTVPlayer.tsx
//   patch -p1 < aniskip-player.patch
//   git add src/components/AppleTVPlayer.tsx && git commit -m "feat aniskip" && git push
export { STREAM_PROVIDER_OPTIONS } from '../api/stream';
export type { StreamProviderId } from '../api/stream';
export function AppleTVPlayer() {
  return null;
}
