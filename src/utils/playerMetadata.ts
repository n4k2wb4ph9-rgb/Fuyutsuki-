import type { ClientStreamResult } from '../api/stream';

export interface ContentWarningItem {
  label: string;
  severity: string;
}

const KNOWN_SEVERITIES = /^(mild|moderate|severe|strong|high|low|brief|occasional|frequent)$/i;

/**
 * Parses actual advisory strings into structured `{ label, severity }` rows.
 * Returns an empty array when no real advisory data is available so the player
 * hides the Content Warnings overlay cleanly.
 */
export function parseContentWarnings(
  advisories?: string[]
): ContentWarningItem[] {
  if (!advisories || advisories.length === 0) return [];

  const result: ContentWarningItem[] = [];
  const seen = new Set<string>();

  for (const raw of advisories) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) continue;

    // Pattern: "Violence · Moderate" or "Violence - Mild" or "Violence: Moderate"
    const sepMatch = trimmed.match(/^(.+?)\s*[·:\-–—]\s*(.+)$/);
    let label = trimmed;
    let severity = '';

    if (sepMatch) {
      label = sepMatch[1].trim();
      severity = sepMatch[2].trim();
    } else {
      // Pattern: "Mild language" / "Moderate violence"
      const prefixMatch = trimmed.match(
        /^(Mild|Moderate|Severe|Strong|Brief|Occasional|Frequent)\s+(.+)$/i
      );
      if (prefixMatch) {
        severity =
          prefixMatch[1].charAt(0).toUpperCase() +
          prefixMatch[1].slice(1).toLowerCase();
        label =
          prefixMatch[2].charAt(0).toUpperCase() + prefixMatch[2].slice(1);
      } else {
        // Pattern: "Violence (Moderate)"
        const parenMatch = trimmed.match(/^(.+?)\s*\(([^)]+)\)$/);
        if (parenMatch && KNOWN_SEVERITIES.test(parenMatch[2].trim())) {
          label = parenMatch[1].trim();
          const sevRaw = parenMatch[2].trim();
          severity = sevRaw.charAt(0).toUpperCase() + sevRaw.slice(1).toLowerCase();
        }
      }
    }

    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    result.push({
      label,
      severity,
    });
    if (result.length >= 4) break;
  }

  return result;
}

export interface StreamVideoMetrics {
  width?: number;
  height?: number;
  bitrateBps?: number;
  videoCodec?: string;
  audioCodec?: string;
  frameRate?: number;
  audioChannels?: string;
  sampleRateHz?: number;
  audioLanguage?: string;
  container?: string;
  sourceType?: string;
}

export interface TechnicalInfoData {
  providerName: string;
  providerDetail: string;
  summaryLine: string;
  videoRows: Array<{ label: string; value: string }>;
  audioRows: Array<{ label: string; value: string }>;
}

function normalizeCodecName(raw?: string): string | undefined {
  if (!raw) return undefined;
  const lower = raw.toLowerCase();
  if (lower.includes('hvc1') || lower.includes('hev1') || lower.includes('hevc') || lower.includes('265')) {
    return 'HEVC';
  }
  if (lower.includes('avc1') || lower.includes('h264') || lower.includes('x264') || lower.includes('264')) {
    return 'x264';
  }
  if (lower.includes('av01') || lower.includes('av1')) {
    return 'AV1';
  }
  if (lower.includes('vp09') || lower.includes('vp9')) {
    return 'VP9';
  }
  if (lower.includes('mp4a.40') || lower.includes('aac')) {
    return 'AAC';
  }
  if (lower.includes('ec-3') || lower.includes('eac3')) {
    return 'Dolby Digital+';
  }
  if (lower.includes('ac-3') || lower.includes('ac3')) {
    return 'Dolby Digital';
  }
  if (lower.includes('opus')) {
    return 'Opus';
  }
  if (lower.includes('flac')) {
    return 'FLAC';
  }
  return raw.toUpperCase();
}

function detectContainerFromUrl(url?: string, isHls?: boolean): string | undefined {
  if (url) {
    const clean = url.split('?')[0].toLowerCase();
    if (clean.endsWith('.mkv')) return 'MKV';
    if (clean.endsWith('.mp4') || clean.endsWith('.m4v')) return 'MP4';
    if (clean.endsWith('.webm')) return 'WebM';
    if (clean.endsWith('.m3u8')) return 'HLS';
  }
  if (isHls) return 'HLS';
  return undefined;
}

function formatBitrateMbps(bps?: number): string | undefined {
  if (!bps || !Number.isFinite(bps) || bps <= 0) return undefined;
  const mbps = bps / 1_000_000;
  return mbps >= 0.1 ? `~${mbps.toFixed(1)} Mbps` : undefined;
}

export function formatResolutionLabel(height?: number): string | undefined {
  if (!height || !Number.isFinite(height) || height <= 0) return undefined;
  if (height >= 2000) return '4K';
  if (height >= 1400) return '1440p';
  if (height >= 1000) return '1080p';
  if (height >= 700) return '720p';
  if (height >= 450) return '480p';
  return `${height}p`;
}

/**
 * Builds crisp plain-text badges for Line 3 of the bottom player HUD.
 * Only displays values derived from real stream metrics or explicit anime badges.
 */
export function buildPlayerMetadataBadges(params: {
  metrics: StreamVideoMetrics;
  fallbackBadges?: string[];
  networkOrGroup?: string;
}): string[] {
  const { metrics, fallbackBadges = [], networkOrGroup } = params;
  const items: string[] = [];

  const res = formatResolutionLabel(metrics.height);
  if (res) items.push(res);

  if (metrics.sourceType) items.push(metrics.sourceType);

  const audioCodec = normalizeCodecName(metrics.audioCodec);
  if (audioCodec) items.push(audioCodec);

  if (metrics.audioChannels) items.push(metrics.audioChannels);

  const videoCodec = normalizeCodecName(metrics.videoCodec);
  if (videoCodec) items.push(videoCodec);

  if (networkOrGroup) items.push(networkOrGroup);

  if (items.length === 0) {
    return fallbackBadges.slice(0, 5);
  }

  return Array.from(new Set(items)).slice(0, 6);
}

/**
 * Builds structured metadata for the Technical Info overlay (Image 10).
 * Only actual values are returned; unknown fields are omitted or shown as `—`.
 */
export function buildTechnicalInfoData(params: {
  title: string;
  releaseYear?: string;
  seasonNumber: number;
  episodeNumber: number;
  stream: ClientStreamResult | null;
  metrics: StreamVideoMetrics;
}): TechnicalInfoData {
  const { title, releaseYear, seasonNumber, episodeNumber, stream, metrics } = params;
  const providerName = stream?.providerName || 'Direct Stream';
  const resShort = formatResolutionLabel(metrics.height);
  const container = metrics.container ?? detectContainerFromUrl(stream?.m3u8Url || stream?.videoUrl, stream?.isHls);
  const videoCodec = normalizeCodecName(metrics.videoCodec);
  const audioCodec = normalizeCodecName(metrics.audioCodec);
  const bitrate = formatBitrateMbps(metrics.bitrateBps);

  const epTag = `S${String(seasonNumber).padStart(2, '0')}E${String(episodeNumber).padStart(2, '0')}`;
  const providerParts = [providerName, resShort, container].filter(Boolean);

  const summaryParts = [
    releaseYear ? `${title} (${releaseYear})` : title,
    epTag,
    resShort,
    container,
    metrics.sourceType,
    videoCodec,
    bitrate,
    stream?.providerId ? `Source: ${providerName}` : undefined,
  ].filter(Boolean);

  const videoRows: Array<{ label: string; value: string }> = [];
  if (videoCodec) {
    videoRows.push({ label: 'Codec', value: videoCodec });
  }
  const resolutionValue =
    metrics.width && metrics.height
      ? `${metrics.width}×${metrics.height}${resShort ? ` (${resShort})` : ''}`
      : resShort;
  if (resolutionValue) {
    videoRows.push({ label: 'Resolution', value: resolutionValue });
  }
  if (metrics.frameRate && Number.isFinite(metrics.frameRate) && metrics.frameRate > 0) {
    videoRows.push({
      label: 'Frame Rate',
      value: `${metrics.frameRate.toFixed(3).replace(/\.?0+$/, '')} fps`,
    });
  }
  if (bitrate) {
    videoRows.push({ label: 'Bitrate', value: bitrate });
  }

  const audioRows: Array<{ label: string; value: string }> = [];
  if (audioCodec) {
    audioRows.push({ label: 'Codec', value: audioCodec });
  }
  if (metrics.audioChannels) {
    audioRows.push({ label: 'Channels', value: metrics.audioChannels });
  }
  if (metrics.sampleRateHz && metrics.sampleRateHz > 0) {
    audioRows.push({
      label: 'Sample Rate',
      value: `${(metrics.sampleRateHz / 1000).toFixed(1)} kHz`,
    });
  }
  if (metrics.audioLanguage) {
    audioRows.push({ label: 'Language', value: metrics.audioLanguage });
  }

  return {
    providerName,
    providerDetail: providerParts.join(' · '),
    summaryLine: summaryParts.join(' · '),
    videoRows,
    audioRows,
  };
}

export function formatEpisodeAirDate(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const parsed = new Date(trimmed);
  if (!Number.isFinite(parsed.getTime())) return trimmed;
  try {
    return parsed.toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return trimmed;
  }
}

export function formatReleaseYearRange(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/[–-]/.test(trimmed)) return trimmed;
  if (/^\d{4}$/.test(trimmed)) return `${trimmed}–`;
  return trimmed;
}

export function formatSeasonEpisodeShort(seasonNumber: number, episodeNumber: number): string {
  return `S${seasonNumber} E${episodeNumber}`;
}
