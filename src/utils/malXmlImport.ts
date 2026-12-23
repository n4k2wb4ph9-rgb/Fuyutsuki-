import type { WatchStatus } from './catalog';

export interface MalXmlImportedEntry {
  malId: number;
  title: string;
  status: WatchStatus;
  score: number;
  watchedEpisodes: number;
  totalEpisodes: number;
  startDate?: string;
  finishDate?: string;
  notes?: string;
}

function mapMalStatus(raw: string): WatchStatus {
  const value = raw.trim().toLowerCase();
  if (value === 'watching' || value === '1') return 'watching';
  if (value === 'completed' || value === '2') return 'completed';
  if (value === 'on-hold' || value === 'on hold' || value === '3') return 'paused';
  if (value === 'dropped' || value === '4') return 'dropped';
  return 'planToWatch';
}

function readTagText(parent: Element, tagName: string): string {
  const node = parent.getElementsByTagName(tagName)[0];
  return node?.textContent?.trim() || '';
}

async function readFileAsXmlString(file: File): Promise<string> {
  const isGzip =
    file.name.toLowerCase().endsWith('.gz') ||
    file.type === 'application/gzip' ||
    file.type === 'application/x-gzip';

  if (!isGzip) {
    return file.text();
  }

  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This browser cannot decompress .xml.gz files. Please upload an uncompressed .xml export.');
  }

  const decompressedStream = file
    .stream()
    .pipeThrough(new DecompressionStream('gzip'));
  const response = new Response(decompressedStream);
  return response.text();
}

export async function parseMalXmlExportFile(
  file: File
): Promise<MalXmlImportedEntry[]> {
  const xmlText = await readFileAsXmlString(file);
  if (!xmlText.trim()) {
    throw new Error('The selected file is empty.');
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const parserError = doc.getElementsByTagName('parsererror')[0];
  if (parserError) {
    throw new Error('Invalid XML format. Please select a MyAnimeList export (.xml or .xml.gz).');
  }

  const nodes = Array.from(doc.getElementsByTagName('anime'));
  const entries: MalXmlImportedEntry[] = [];

  for (const node of nodes) {
    const malIdRaw = readTagText(node, 'series_animedb_id');
    const malId = Number(malIdRaw);
    const title = readTagText(node, 'series_title');
    if (!Number.isFinite(malId) || malId <= 0 || !title) continue;

    const status = mapMalStatus(readTagText(node, 'my_status'));
    const scoreRaw = Number(readTagText(node, 'my_score'));
    const watchedRaw = Number(readTagText(node, 'my_watched_episodes'));
    const totalRaw = Number(readTagText(node, 'series_episodes'));

    entries.push({
      malId: Math.floor(malId),
      title,
      status,
      score: Number.isFinite(scoreRaw) && scoreRaw >= 0 ? Math.floor(scoreRaw) : 0,
      watchedEpisodes: Number.isFinite(watchedRaw) && watchedRaw > 0 ? Math.floor(watchedRaw) : 0,
      totalEpisodes: Number.isFinite(totalRaw) && totalRaw > 0 ? Math.floor(totalRaw) : 0,
      startDate: readTagText(node, 'my_start_date') || undefined,
      finishDate: readTagText(node, 'my_finish_date') || undefined,
      notes: readTagText(node, 'my_comments') || undefined,
    });
  }

  if (entries.length === 0) {
    throw new Error('No anime entries were found in this MyAnimeList export.');
  }

  return entries;
}
