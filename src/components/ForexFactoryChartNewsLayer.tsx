import { useEffect, useMemo, useState } from 'react';
import { Calendar, Flame, X } from 'lucide-react';
import { mapSymbolToMacroCurrencies } from '../lib/forexFactoryNews';
import { getPrimarySessionAtTime } from '../lib/sessionsShared';
import type { ForexFactoryEvent } from '../types/trading';

interface NewsCluster {
  id: string;
  x: number;
  primaryEvent: ForexFactoryEvent;
  events: ForexFactoryEvent[];
  isOnLatestReplayBar: boolean;
}

interface ForexFactoryChartNewsLayerProps {
  symbol: string;
  events: ForexFactoryEvent[];
  visible: boolean;
  onToggleVisible?: () => void;
  plotRight: number;
  plotBottom: number;
  barStepSec: number;
  latestBarTime: number | null;
  replayActive: boolean;
  timezone: string;
  darkMode: boolean;
  compact?: boolean;
  timeToX: (time: number) => number | null;
  renderTick: number;
}

/**
 * Pure helper exported for unit tests: filters & projects Forex Factory High-Impact
 * events strictly for the active traded asset (and causally during Bar Replay).
 */
export function filterChartHighImpactNewsForSymbol(params: {
  symbol: string;
  events: ForexFactoryEvent[];
  replayActive?: boolean;
  replayTimeSec?: number | null;
}): {
  currencies: string[];
  events: ForexFactoryEvent[];
} {
  const mapped = mapSymbolToMacroCurrencies(params.symbol);
  const currencies = mapped.relevantCurrencies;
  const currencySet = new Set(currencies.map((c) => c.toUpperCase()));
  const filtered: ForexFactoryEvent[] = [];

  for (const ev of params.events) {
    if (ev.impact !== 'High') continue;
    const ctry = (ev.country || '').toUpperCase().trim();
    if (!currencySet.has(ctry)) continue;

    if (params.replayActive && params.replayTimeSec && Number.isFinite(params.replayTimeSec)) {
      // Strictly causal in Bar Replay: show historical events + up to 24h upcoming notice,
      // and NEVER leak future `actual` prints before their release timestamp!
      if (ev.timestampSec > params.replayTimeSec + 86400) continue;
      if (ev.timestampSec > params.replayTimeSec) {
        filtered.push({ ...ev, actual: undefined });
        continue;
      }
    }
    filtered.push(ev);
  }

  filtered.sort((a, b) => a.timestampSec - b.timestampSec);
  return { currencies, events: filtered };
}

function formatEventDateTime(unixSec: number, timezone: string): { local: string; utc: string } {
  const d = new Date(unixSec * 1000);
  let local = d.toISOString().slice(0, 16).replace('T', ' ');
  try {
    local = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);
  } catch {
    // fallback ISO UTC
  }
  const utc = `${d.toISOString().slice(11, 16)} UTC`;
  return { local, utc };
}

function formatSessionLabel(unixSec: number): string {
  const sess = getPrimarySessionAtTime(unixSec, 'institutional', false);
  if (sess === 'new_york') return 'New York Session';
  if (sess === 'london') return 'London Session';
  if (sess === 'asian') return 'Asian Session';
  return 'Global Session';
}

/**
 * Crisp circular country-flag / currency emblem styled identically to TradingView's
 * bottom-axis Economic Calendar icons.
 */
function CurrencyFlagCircle({ country, size = 18 }: { country: string; size?: number }) {
  const code = (country || 'USD').toUpperCase();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      className="block rounded-full shrink-0"
      aria-hidden="true"
    >
      <defs>
        <clipPath id={`ff-flag-clip-${code}-${size}`}>
          <circle cx="10" cy="10" r="9" />
        </clipPath>
      </defs>
      <g clipPath={`url(#ff-flag-clip-${code}-${size})`}>
        {code === 'USD' ? (
          <>
            <rect x="0" y="0" width="20" height="20" fill="#FFFFFF" />
            <rect x="0" y="0" width="20" height="2.4" fill="#D80027" />
            <rect x="0" y="4.4" width="20" height="2.2" fill="#D80027" />
            <rect x="0" y="8.6" width="20" height="2.2" fill="#D80027" />
            <rect x="0" y="12.8" width="20" height="2.2" fill="#D80027" />
            <rect x="0" y="17" width="20" height="3" fill="#D80027" />
            <rect x="0" y="0" width="10.2" height="10.6" fill="#0052B4" />
            <circle cx="3.2" cy="3.2" r="0.8" fill="#FFFFFF" />
            <circle cx="6.8" cy="3.2" r="0.8" fill="#FFFFFF" />
            <circle cx="5" cy="5.5" r="0.8" fill="#FFFFFF" />
            <circle cx="3.2" cy="7.8" r="0.8" fill="#FFFFFF" />
            <circle cx="6.8" cy="7.8" r="0.8" fill="#FFFFFF" />
          </>
        ) : code === 'EUR' ? (
          <>
            <rect x="0" y="0" width="20" height="20" fill="#003399" />
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
              const rad = (deg * Math.PI) / 180;
              return (
                <circle
                  key={deg}
                  cx={10 + Math.cos(rad) * 5.2}
                  cy={10 + Math.sin(rad) * 5.2}
                  r="1.05"
                  fill="#FFCC00"
                />
              );
            })}
          </>
        ) : code === 'GBP' ? (
          <>
            <rect x="0" y="0" width="20" height="20" fill="#012169" />
            <path d="M0 0 L20 20 M20 0 L0 20" stroke="#FFFFFF" strokeWidth="3.2" />
            <path d="M0 0 L20 20 M20 0 L0 20" stroke="#C8102E" strokeWidth="1.4" />
            <path d="M10 0 V20 M0 10 H20" stroke="#FFFFFF" strokeWidth="5" />
            <path d="M10 0 V20 M0 10 H20" stroke="#C8102E" strokeWidth="2.8" />
          </>
        ) : code === 'JPY' ? (
          <>
            <rect x="0" y="0" width="20" height="20" fill="#FFFFFF" />
            <circle cx="10" cy="10" r="4.8" fill="#BC002D" />
          </>
        ) : code === 'CHF' ? (
          <>
            <rect x="0" y="0" width="20" height="20" fill="#D52B1E" />
            <rect x="8.2" y="4.5" width="3.6" height="11" fill="#FFFFFF" />
            <rect x="4.5" y="8.2" width="11" height="3.6" fill="#FFFFFF" />
          </>
        ) : code === 'CAD' ? (
          <>
            <rect x="0" y="0" width="5.5" height="20" fill="#D80621" />
            <rect x="5.5" y="0" width="9" height="20" fill="#FFFFFF" />
            <rect x="14.5" y="0" width="5.5" height="20" fill="#D80621" />
            <circle cx="10" cy="10" r="2.7" fill="#D80621" />
          </>
        ) : code === 'AUD' || code === 'NZD' ? (
          <>
            <rect x="0" y="0" width="20" height="20" fill="#00247D" />
            <rect x="0" y="0" width="9.5" height="9.5" fill="#012169" />
            <path d="M4.75 0 V9.5 M0 4.75 H9.5" stroke="#FFFFFF" strokeWidth="2.2" />
            <path d="M4.75 0 V9.5 M0 4.75 H9.5" stroke="#CF142B" strokeWidth="1.2" />
            <circle cx="14.5" cy="7.5" r="1.2" fill={code === 'NZD' ? '#CF142B' : '#FFFFFF'} />
            <circle cx="13.5" cy="13.5" r="1.3" fill={code === 'NZD' ? '#CF142B' : '#FFFFFF'} />
            <circle cx="16.2" cy="11.5" r="1" fill="#FFFFFF" />
          </>
        ) : code === 'CNY' ? (
          <>
            <rect x="0" y="0" width="20" height="20" fill="#DE2910" />
            <circle cx="6.2" cy="6.6" r="2.3" fill="#FFDE00" />
            <circle cx="11.2" cy="4.8" r="0.8" fill="#FFDE00" />
            <circle cx="12.4" cy="7.4" r="0.8" fill="#FFDE00" />
            <circle cx="11.2" cy="10" r="0.8" fill="#FFDE00" />
          </>
        ) : (
          <>
            <rect x="0" y="0" width="20" height="20" fill="#2962FF" />
            <text
              x="10"
              y="13"
              textAnchor="middle"
              fontSize="7"
              fontWeight="700"
              fill="#FFFFFF"
              fontFamily="system-ui, sans-serif"
            >
              {code.slice(0, 3)}
            </text>
          </>
        )}
      </g>
    </svg>
  );
}

export function ForexFactoryChartNewsLayer({
  symbol,
  events,
  visible,
  onToggleVisible,
  plotRight,
  plotBottom,
  barStepSec,
  latestBarTime,
  replayActive,
  timezone,
  darkMode,
  compact = false,
  timeToX,
  renderTick,
}: ForexFactoryChartNewsLayerProps) {
  const [hoveredClusterId, setHoveredClusterId] = useState<string | null>(null);
  const [pinnedClusterId, setPinnedClusterId] = useState<string | null>(null);

  // Close pinned card cleanly when symbol changes
  useEffect(() => {
    setPinnedClusterId(null);
    setHoveredClusterId(null);
  }, [symbol]);

  const filtered = useMemo(
    () =>
      filterChartHighImpactNewsForSymbol({
        symbol,
        events,
        replayActive,
        replayTimeSec: latestBarTime,
      }),
    [symbol, events, replayActive, latestBarTime],
  );

  const clusters = useMemo<NewsCluster[]>(() => {
    if (!visible || plotRight <= 40 || plotBottom <= 40 || filtered.events.length === 0) return [];
    const projected: Array<{ x: number; ev: ForexFactoryEvent }> = [];
    for (const ev of filtered.events) {
      // Snap event to its containing candle start on higher timeframes (>= 1H) just like TradingView
      const snappedTs =
        barStepSec >= 3600 ? Math.floor(ev.timestampSec / barStepSec) * barStepSec : ev.timestampSec;
      const x = timeToX(snappedTs) ?? timeToX(ev.timestampSec);
      if (x === null || !Number.isFinite(x)) continue;
      if (x < 14 || x > plotRight - 14) continue;
      projected.push({ x, ev });
    }
    if (projected.length === 0) return [];
    projected.sort((a, b) => a.x - b.x || a.ev.timestampSec - b.ev.timestampSec);

    const out: NewsCluster[] = [];
    const mergePx = 22;
    for (const item of projected) {
      const prev = out[out.length - 1];
      if (prev && Math.abs(item.x - prev.x) <= mergePx) {
        prev.events.push(item.ev);
        if (
          latestBarTime !== null &&
          Math.abs(item.ev.timestampSec - latestBarTime) <= Math.max(barStepSec, 3600)
        ) {
          prev.isOnLatestReplayBar = true;
        }
      } else {
        const isCurrentReplayHit =
          replayActive &&
          latestBarTime !== null &&
          Math.abs(item.ev.timestampSec - latestBarTime) <= Math.max(barStepSec, 3600);
        out.push({
          id: `${item.ev.id}-${Math.round(item.x)}`,
          x: item.x,
          primaryEvent: item.ev,
          events: [item.ev],
          isOnLatestReplayBar: isCurrentReplayHit,
        });
      }
    }
    return out;
  }, [visible, plotRight, plotBottom, filtered.events, timeToX, replayActive, latestBarTime, barStepSec, renderTick]);

  const activeCluster = useMemo(() => {
    const id = pinnedClusterId ?? hoveredClusterId;
    if (!id) return null;
    return clusters.find((c) => c.id === id) ?? null;
  }, [clusters, pinnedClusterId, hoveredClusterId]);

  const shortTicker = symbol.includes(':') ? symbol.split(':')[1] : symbol;
  const currencyPairLabel = filtered.currencies.join('/');
  const badgeY = Math.max(24, plotBottom - 16);

  if (plotRight <= 40 || plotBottom <= 40) return null;

  return (
    <>
      {/* Vertical dashed High-Impact highlight guideline for hovered/pinned OR active replay-bar news */}
      {visible && (activeCluster || clusters.some((c) => c.isOnLatestReplayBar)) && (
        <svg
          className="pointer-events-none absolute inset-0 w-full h-full z-20"
          width="100%"
          height="100%"
        >
          {clusters
            .filter((c) => c.id === activeCluster?.id || c.isOnLatestReplayBar)
            .map((c) => {
              const isSelected = c.id === activeCluster?.id;
              return (
                <g key={`guide-${c.id}`}>
                  <line
                    x1={c.x}
                    y1={0}
                    x2={c.x}
                    y2={Math.max(0, badgeY - 12)}
                    stroke="#F23645"
                    strokeWidth={isSelected ? 1.25 : 1}
                    strokeDasharray="3 3"
                    opacity={isSelected ? 0.65 : 0.42}
                  />
                  {/* Subtle top red tag indicating the High-Impact release on this exact candle */}
                  <rect
                    x={Math.max(4, Math.min(plotRight - 96, c.x - 44))}
                    y={6}
                    width={88}
                    height={16}
                    rx={3}
                    fill="#F23645"
                    opacity={isSelected ? 0.94 : 0.78}
                  />
                  <text
                    x={Math.max(48, Math.min(plotRight - 52, c.x))}
                    y={17}
                    textAnchor="middle"
                    fontSize={9}
                    fontWeight={700}
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    fill="#FFFFFF"
                  >
                    {`${c.primaryEvent.country} ${c.primaryEvent.title.slice(0, 10)}`}
                  </text>
                </g>
              );
            })}
        </svg>
      )}

      {/* TradingView-exact bottom-axis circular High-Impact Forex Factory news badges */}
      {visible && clusters.length > 0 && (
        <div
          className="pointer-events-none absolute inset-0 z-[26] overflow-hidden"
          aria-label="Forex Factory High-Impact Economic Calendar Events"
        >
          {clusters.map((cluster) => {
            const isActive =
              activeCluster?.id === cluster.id || cluster.isOnLatestReplayBar;
            const count = cluster.events.length;
            const country = cluster.primaryEvent.country;
            return (
              <button
                key={cluster.id}
                type="button"
                data-ff-news-marker="true"
                data-ff-country={country}
                data-ff-count={count}
                title={`${country} High-Impact News: ${cluster.events.map((e) => e.title).join(' · ')}`}
                onPointerDown={(e) => e.stopPropagation()}
                onMouseEnter={() => setHoveredClusterId(cluster.id)}
                onMouseLeave={() =>
                  setHoveredClusterId((curr) => (curr === cluster.id ? null : curr))
                }
                onClick={(e) => {
                  e.stopPropagation();
                  setPinnedClusterId((curr) => (curr === cluster.id ? null : cluster.id));
                }}
                style={{
                  left: `${cluster.x}px`,
                  top: `${badgeY}px`,
                  transform: 'translate(-50%, -50%)',
                }}
                className={`pointer-events-auto absolute w-[22px] h-[22px] rounded-full flex items-center justify-center transition-transform cursor-pointer select-none ${
                  isActive
                    ? 'scale-115 ring-2 ring-[#F23645] shadow-[0_0_10px_rgba(242,54,69,0.55)] z-30'
                    : 'ring-[1.75px] ring-[#F23645]/90 hover:scale-115 shadow-sm'
                } ${darkMode ? 'bg-[#1E222D]' : 'bg-white'}`}
              >
                <CurrencyFlagCircle country={country} size={17} />
                {count > 1 ? (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[13px] h-[13px] px-0.5 rounded-full bg-[#F23645] text-white text-[8.5px] font-bold leading-none flex items-center justify-center border border-white dark:border-[#131722]">
                    {count}
                  </span>
                ) : (
                  <span
                    className="absolute -bottom-0.5 -right-0.5 w-[7px] h-[7px] rounded-full bg-[#F23645] border border-white dark:border-[#131722]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Interactive TradingView-style Economic Event Popover Card */}
      {visible && activeCluster && (
        <div
          data-ff-news-popover="true"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          onMouseEnter={() => setHoveredClusterId(activeCluster.id)}
          onMouseLeave={() => setHoveredClusterId(null)}
          style={{
            left: `${Math.max(10, Math.min(plotRight - 322, activeCluster.x - 156))}px`,
            top: `${Math.max(12, badgeY - 18)}px`,
            transform: 'translateY(-100%)',
          }}
          className={`absolute z-[45] w-[312px] rounded-lg border shadow-2xl overflow-hidden text-[11px] ${
            darkMode
              ? 'bg-[#1E222D]/98 border-[#2A2E39] text-[#D1D4DC]'
              : 'bg-white/98 border-[#E0E3EB] text-[#131722]'
          }`}
        >
          {/* Popover Header */}
          <div
            className={`px-3 py-2 border-b flex items-center justify-between gap-2 ${
              darkMode ? 'border-[#2A2E39] bg-[#131722]/70' : 'border-[#E0E3EB] bg-[#F8FAFD]'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <CurrencyFlagCircle country={activeCluster.primaryEvent.country} size={18} />
              <span className="font-bold text-[12px] tracking-tight">
                {activeCluster.primaryEvent.country}
              </span>
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#F23645]/15 text-[#F23645] text-[9.5px] font-bold uppercase tracking-wide">
                <Flame className="w-2.5 h-2.5" />
                High Impact
              </span>
            </div>
            {pinnedClusterId && (
              <button
                type="button"
                onClick={() => {
                  setPinnedClusterId(null);
                  setHoveredClusterId(null);
                }}
                aria-label="Close economic event details"
                className="p-0.5 rounded text-[#787B86] hover:text-[#131722] dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Events List */}
          <div className="max-h-[230px] overflow-y-auto divide-y divide-[#E0E3EB] dark:divide-[#2A2E39]">
            {activeCluster.events.map((ev) => {
              const dt = formatEventDateTime(ev.timestampSec, timezone);
              const sessionLabel = formatSessionLabel(ev.timestampSec);
              const isUpcoming =
                replayActive && latestBarTime !== null
                  ? ev.timestampSec > latestBarTime
                  : ev.timestampSec > Math.floor(Date.now() / 1000);
              const sourceTag =
                ev.source === 'forexfactory_live_feed'
                  ? 'Live Feed'
                  : ev.source === 'forexfactory_user_import'
                    ? 'User Import'
                    : 'Macro Schedule';
              return (
                <div key={ev.id} className="px-3 py-2 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-[12px] leading-snug text-[#131722] dark:text-white">
                      {ev.title}
                    </div>
                    <span className="shrink-0 text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#2962FF]/10 text-[#2962FF]">
                      {ev.country}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-[#787B86] font-mono">
                    <span>
                      {dt.local} ({dt.utc})
                    </span>
                    <span>{sessionLabel}</span>
                  </div>
                  <div
                    className={`grid grid-cols-3 gap-1.5 rounded px-2 py-1.5 text-center font-mono ${
                      darkMode ? 'bg-[#131722]' : 'bg-[#F4F6FA]'
                    }`}
                  >
                    <div>
                      <div className="text-[9px] uppercase text-[#787B86]">Actual</div>
                      <div
                        className={`text-[11px] font-bold ${
                          ev.actual
                            ? 'text-[#089981]'
                            : isUpcoming
                              ? 'text-[#F59E0B]'
                              : 'text-[#787B86]'
                        }`}
                      >
                        {ev.actual || (isUpcoming ? 'Upcoming' : '—')}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] uppercase text-[#787B86]">Forecast</div>
                      <div className="text-[11px] font-semibold text-[#131722] dark:text-[#D1D4DC]">
                        {ev.forecast || '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] uppercase text-[#787B86]">Previous</div>
                      <div className="text-[11px] font-semibold text-[#131722] dark:text-[#D1D4DC]">
                        {ev.previous || '—'}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[9.5px] text-[#787B86]">
                    <span>AI Guard: -45m/+30m Red-Folder Blackout</span>
                    <span className="font-mono">{sourceTag}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Popover Footer */}
          <div
            className={`px-3 py-1.5 border-t text-[9.5px] text-[#787B86] flex items-center justify-between ${
              darkMode ? 'border-[#2A2E39] bg-[#131722]/60' : 'border-[#E0E3EB] bg-[#F8FAFD]'
            }`}
          >
            <span>
              Filtered for <strong className="text-[#131722] dark:text-white">{shortTicker}</strong> ({currencyPairLabel})
            </span>
            <span className="font-mono">Forex Factory</span>
          </div>
        </div>
      )}

      {/* Compact Top-Right Asset-Filtered Forex Factory High-Impact News Toggle Pill */}
      {!compact && onToggleVisible && (
        <button
          type="button"
          data-ff-news-toggle="true"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onToggleVisible();
          }}
          title={
            visible
              ? `Showing High-Impact Forex Factory news filtered for ${shortTicker} (${currencyPairLabel}). Click to hide.`
              : `Click to highlight High-Impact Forex Factory news for ${shortTicker} (${currencyPairLabel}) on chart.`
          }
          className={`absolute top-2.5 right-[76px] z-30 h-[24px] px-2 rounded border text-[10.5px] font-mono flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm ${
            visible
              ? darkMode
                ? 'bg-[#1E222D]/95 border-[#F23645]/50 text-[#D1D4DC] hover:border-[#F23645]'
                : 'bg-white/95 border-[#F23645]/45 text-[#131722] hover:border-[#F23645]'
              : darkMode
                ? 'bg-[#1E222D]/85 border-[#2A2E39] text-[#787B86] hover:text-white'
                : 'bg-white/85 border-[#E0E3EB] text-[#787B86] hover:text-[#131722]'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${visible ? 'bg-[#F23645]' : 'bg-[#787B86]/50'}`}
          />
          <Calendar className="w-3 h-3 text-[#F23645]" />
          <span className="font-semibold">FF News</span>
          <span className="text-[#787B86]">{currencyPairLabel}</span>
          {visible && clusters.length > 0 && (
            <span className="px-1 rounded bg-[#F23645]/15 text-[#F23645] font-bold text-[9.5px]">
              {clusters.length}
            </span>
          )}
        </button>
      )}
    </>
  );
}
