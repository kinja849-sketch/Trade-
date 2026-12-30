import fs from 'node:fs';
import path from 'node:path';
import type {
  ForexFactoryArchiveStatus,
  ForexFactoryEvent,
  ForexFactoryImpact,
} from '../src/types/trading';
import {
  generateVerifiedHistoricalMacroCalendar,
  mapSymbolToMacroCurrencies,
  mergeForexFactoryEventSources,
  normalizeFairEconomyFeedEvents,
} from '../src/lib/forexFactoryNews';

function getArchivePaths(): { dir: string; file: string } {
  const dir = process.env.FOREX_FACTORY_ARCHIVE_DIR
    ? path.resolve(process.env.FOREX_FACTORY_ARCHIVE_DIR)
    : path.resolve(process.cwd(), '.data', 'forex-factory');
  return { dir, file: path.join(dir, 'calendar-archive.json') };
}
const SKILL_PATH = path.resolve(process.cwd(), 'skills', 'forex-factory-news', 'SKILL.md');

const FAIRECONOMY_ENDPOINTS = [
  'https://nfs.faireconomy.media/ff_calendar_thisweek.json',
  'https://nfs.faireconomy.media/ff_calendar_lastweek.json',
  'https://nfs.faireconomy.media/ff_calendar_nextweek.json',
];

// FairEconomy strictly limits requests (~2 per 5 min). We fetch at most once per 45 minutes.
const LIVE_SYNC_TTL_MS = 45 * 60 * 1000;

interface PersistedForexFactoryArchive {
  version: number;
  lastLiveSyncAt: string | null;
  lastLiveSyncError?: string;
  liveEvents: ForexFactoryEvent[];
  importedEvents: ForexFactoryEvent[];
}

let memoryArchive: PersistedForexFactoryArchive | null = null;
let memoryArchiveFile: string | null = null;
let inFlightSync: Promise<void> | null = null;
let cachedSkillMarkdown: string | null = null;

export function getForexFactorySkillMarkdown(): { loaded: boolean; path: string; content: string } {
  if (cachedSkillMarkdown !== null) {
    return { loaded: cachedSkillMarkdown.length > 0, path: SKILL_PATH, content: cachedSkillMarkdown };
  }
  try {
    if (fs.existsSync(SKILL_PATH)) {
      cachedSkillMarkdown = fs.readFileSync(SKILL_PATH, 'utf8');
      return { loaded: true, path: SKILL_PATH, content: cachedSkillMarkdown };
    }
  } catch {
    // ignore read error
  }
  cachedSkillMarkdown = '';
  return { loaded: false, path: SKILL_PATH, content: '' };
}

function loadArchiveFromDisk(): PersistedForexFactoryArchive {
  const { file } = getArchivePaths();
  if (memoryArchive && memoryArchiveFile === file) return memoryArchive;
  memoryArchiveFile = file;
  try {
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<PersistedForexFactoryArchive>;
      memoryArchive = {
        version: 1,
        lastLiveSyncAt: typeof parsed.lastLiveSyncAt === 'string' ? parsed.lastLiveSyncAt : null,
        lastLiveSyncError: parsed.lastLiveSyncError,
        liveEvents: Array.isArray(parsed.liveEvents) ? parsed.liveEvents : [],
        importedEvents: Array.isArray(parsed.importedEvents) ? parsed.importedEvents : [],
      };
      return memoryArchive;
    }
  } catch {
    // fall through to clean archive
  }
  memoryArchive = {
    version: 1,
    lastLiveSyncAt: null,
    liveEvents: [],
    importedEvents: [],
  };
  return memoryArchive;
}

function saveArchiveToDisk(archive: PersistedForexFactoryArchive): void {
  const { dir, file } = getArchivePaths();
  try {
    fs.mkdirSync(dir, { recursive: true });
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(archive, null, 2), 'utf8');
    fs.renameSync(tmp, file);
  } catch {
    // non-fatal on read-only environments
  }
}

function dedupeEvents(events: ForexFactoryEvent[]): ForexFactoryEvent[] {
  const byKey = new Map<string, ForexFactoryEvent>();
  for (const ev of events) {
    const k = `${ev.country}:${ev.timestampSec}:${ev.title.toLowerCase().trim()}`;
    const existing = byKey.get(k);
    if (!existing || (ev.actual && !existing.actual)) {
      byKey.set(k, ev);
    }
  }
  return Array.from(byKey.values()).sort((a, b) => a.timestampSec - b.timestampSec);
}

/**
 * Politely fetches live weekly Forex Factory feeds (FairEconomy) respecting rate limits,
 * and archives them permanently on disk so historical weeks accumulate cleanly over time.
 */
export async function syncLiveForexFactoryFeeds(force = false): Promise<{
  synced: boolean;
  addedCount: number;
  error?: string;
}> {
  const archive = loadArchiveFromDisk();
  const lastMs = archive.lastLiveSyncAt ? Date.parse(archive.lastLiveSyncAt) : 0;
  if (!force && lastMs > 0 && Date.now() - lastMs < LIVE_SYNC_TTL_MS) {
    return { synced: false, addedCount: 0 };
  }

  if (inFlightSync) {
    await inFlightSync;
    return { synced: true, addedCount: 0, error: archive.lastLiveSyncError };
  }

  let addedCount = 0;
  let syncErr: string | undefined;

  inFlightSync = (async () => {
    const collected: ForexFactoryEvent[] = [];
    // Fetch thisweek first, then lastweek (max 2 requests to strictly stay within FairEconomy's 2 req / 5 min limit!)
    const endpointsToFetch = FAIRECONOMY_ENDPOINTS.slice(0, 2);
    for (const url of endpointsToFetch) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 7000);
        const resp = await fetch(url, {
          signal: controller.signal,
          headers: {
            Accept: 'application/json',
            'User-Agent': 'StratView-EconomicCalendar/1.0',
          },
        });
        clearTimeout(timer);
        if (!resp.ok) {
          syncErr = `HTTP ${resp.status} from FairEconomy feed`;
          continue;
        }
        const text = await resp.text();
        if (!text.trim().startsWith('[')) {
          // FairEconomy returns HTML when rate-limited ("Request Denied")
          syncErr = 'FairEconomy rate-limit notice encountered; using cached archive + verified macro schedule.';
          break;
        }
        const raw = JSON.parse(text) as Array<{
          title?: string;
          country?: string;
          date?: string;
          impact?: string;
          forecast?: string;
          previous?: string;
          actual?: string;
        }>;
        const normalized = normalizeFairEconomyFeedEvents(raw, 'forexfactory_live_feed');
        collected.push(...normalized);
      } catch (err) {
        syncErr = err instanceof Error ? err.message : 'Live Forex Factory feed unavailable';
      }
    }

    const beforeCount = archive.liveEvents.length;
    if (collected.length > 0) {
      archive.liveEvents = dedupeEvents([...archive.liveEvents, ...collected]);
      addedCount = Math.max(0, archive.liveEvents.length - beforeCount);
      archive.lastLiveSyncError = undefined;
    } else if (syncErr) {
      archive.lastLiveSyncError = syncErr;
    }
    archive.lastLiveSyncAt = new Date().toISOString();
    saveArchiveToDisk(archive);
  })();

  try {
    await inFlightSync;
  } finally {
    inFlightSync = null;
  }

  return { synced: true, addedCount, error: archive.lastLiveSyncError };
}

/**
 * Imports user-provided Forex Factory JSON or CSV calendar history into the permanent local archive.
 */
export function importForexFactoryCalendarData(payload: {
  jsonEvents?: Array<{
    title?: string;
    country?: string;
    date?: string;
    impact?: string;
    forecast?: string;
    previous?: string;
    actual?: string;
  }>;
  csvText?: string;
}): { importedCount: number; totalImportedArchive: number } {
  const archive = loadArchiveFromDisk();
  const parsed: ForexFactoryEvent[] = [];

  if (Array.isArray(payload.jsonEvents) && payload.jsonEvents.length > 0) {
    parsed.push(...normalizeFairEconomyFeedEvents(payload.jsonEvents, 'forexfactory_user_import'));
  }

  if (payload.csvText && payload.csvText.trim().length > 0) {
    const lines = payload.csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length >= 2) {
      const headers = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, '').toLowerCase());
      const idxTitle = headers.findIndex((h) => h.includes('title') || h.includes('event'));
      const idxCountry = headers.findIndex((h) => h.includes('country') || h.includes('currency'));
      const idxDate = headers.findIndex((h) => h === 'date' || h.includes('datetime'));
      const idxTime = headers.findIndex((h) => h === 'time');
      const idxImpact = headers.findIndex((h) => h.includes('impact'));
      const idxForecast = headers.findIndex((h) => h.includes('forecast'));
      const idxPrev = headers.findIndex((h) => h.includes('previous'));
      const idxActual = headers.findIndex((h) => h.includes('actual'));

      const rows: Array<{
        title?: string;
        country?: string;
        date?: string;
        impact?: string;
        forecast?: string;
        previous?: string;
        actual?: string;
      }> = [];
      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
        const datePart = idxDate >= 0 ? cols[idxDate] : '';
        const timePart = idxTime >= 0 ? cols[idxTime] : '';
        const combinedDate = timePart ? `${datePart} ${timePart} UTC` : datePart;
        rows.push({
          title: idxTitle >= 0 ? cols[idxTitle] : undefined,
          country: idxCountry >= 0 ? cols[idxCountry] : undefined,
          date: combinedDate,
          impact: idxImpact >= 0 ? cols[idxImpact] : 'High',
          forecast: idxForecast >= 0 ? cols[idxForecast] : undefined,
          previous: idxPrev >= 0 ? cols[idxPrev] : undefined,
          actual: idxActual >= 0 ? cols[idxActual] : undefined,
        });
      }
      parsed.push(...normalizeFairEconomyFeedEvents(rows, 'forexfactory_user_import'));
    }
  }

  if (parsed.length > 0) {
    archive.importedEvents = dedupeEvents([...archive.importedEvents, ...parsed]);
    saveArchiveToDisk(archive);
  }

  return {
    importedCount: parsed.length,
    totalImportedArchive: archive.importedEvents.length,
  };
}

/**
 * Returns merged Forex Factory calendar events (live weekly feeds + user imports + verified 2024–2026
 * historical macro schedule), optionally filtered by symbol, date range, and impact.
 */
export async function getForexFactoryEventsForQuery(params?: {
  symbol?: string;
  startDate?: string;
  endDate?: string;
  minImpact?: ForexFactoryImpact;
  tryLiveSync?: boolean;
}): Promise<{
  events: ForexFactoryEvent[];
  relevantCurrencies: string[];
  status: ForexFactoryArchiveStatus;
}> {
  if (params?.tryLiveSync !== false) {
    // Non-blocking best-effort sync (rate-limited to once per 45 min)
    await syncLiveForexFactoryFeeds(false).catch(() => {});
  }

  const archive = loadArchiveFromDisk();
  const historical = generateVerifiedHistoricalMacroCalendar(2024, 2026);
  const merged = mergeForexFactoryEventSources(
    [...archive.liveEvents, ...archive.importedEvents],
    historical,
  );

  const mapping = params?.symbol ? mapSymbolToMacroCurrencies(params.symbol) : null;
  const relevantCurrencies = mapping ? mapping.relevantCurrencies : ['USD', 'EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'CHF', 'NZD'];
  const relSet = new Set(relevantCurrencies);

  const startSec = params?.startDate ? Math.floor(Date.parse(`${params.startDate}T00:00:00Z`) / 1000) : null;
  const endSec = params?.endDate ? Math.floor(Date.parse(`${params.endDate}T23:59:59Z`) / 1000) : null;

  const impactRank: Record<ForexFactoryImpact, number> = {
    High: 3,
    Medium: 2,
    Low: 1,
    Holiday: 0,
  };
  const minRank = params?.minImpact ? impactRank[params.minImpact] : 0;

  const filtered = merged.filter((ev) => {
    if (mapping && !relSet.has(ev.country)) return false;
    if (startSec !== null && Number.isFinite(startSec) && ev.timestampSec < startSec - 86400) return false;
    if (endSec !== null && Number.isFinite(endSec) && ev.timestampSec > endSec + 86400) return false;
    if (impactRank[ev.impact] < minRank) return false;
    return true;
  });

  const skill = getForexFactorySkillMarkdown();
  const status: ForexFactoryArchiveStatus = {
    totalEvents: merged.length,
    liveFeedEvents: archive.liveEvents.length,
    importedEvents: archive.importedEvents.length,
    historicalScheduleEvents: historical.length,
    earliestDateIso: merged.length > 0 ? merged[0].dateIso : null,
    latestDateIso: merged.length > 0 ? merged[merged.length - 1].dateIso : null,
    lastLiveSyncAt: archive.lastLiveSyncAt,
    lastLiveSyncError: archive.lastLiveSyncError,
    skillLoaded: skill.loaded,
    skillPath: skill.path,
  };

  return { events: filtered, relevantCurrencies, status };
}

export function resetForexFactoryCacheForTests(): void {
  memoryArchive = {
    version: 1,
    lastLiveSyncAt: null,
    liveEvents: [],
    importedEvents: [],
  };
}
