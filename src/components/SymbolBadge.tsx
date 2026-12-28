import React from 'react';

interface SymbolBadgeProps {
  symbol: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const CURRENCY_STYLE: Record<string, { bg: string; accent: string; code: string }> = {
  EUR: { bg: '#003399', accent: '#FFCC00', code: '€' },
  USD: { bg: '#1D4ED8', accent: '#DC2626', code: '$' },
  GBP: { bg: '#1E3A8A', accent: '#DC2626', code: '£' },
  JPY: { bg: '#F8FAFC', accent: '#DC2626', code: '¥' },
  AUD: { bg: '#00247D', accent: '#E11D48', code: 'A' },
  CAD: { bg: '#DC2626', accent: '#FFFFFF', code: 'C' },
  CHF: { bg: '#DC2626', accent: '#FFFFFF', code: '+' },
  NZD: { bg: '#0F172A', accent: '#EF4444', code: 'N' },
};

const BRAND_STYLE: Record<string, { bg: string; text: string; label: string }> = {
  SPX: { bg: '#E11D48', text: '#FFFFFF', label: '500' },
  SPY: { bg: '#E11D48', text: '#FFFFFF', label: 'SPY' },
  'ES1!': { bg: '#E11D48', text: '#FFFFFF', label: '500' },
  NDX: { bg: '#0284C7', text: '#FFFFFF', label: '100' },
  QQQ: { bg: '#0284C7', text: '#FFFFFF', label: 'QQQ' },
  'NQ1!': { bg: '#0284C7', text: '#FFFFFF', label: '100' },
  NVDA: { bg: '#76B900', text: '#FFFFFF', label: 'N' },
  AAPL: { bg: '#18181B', text: '#FFFFFF', label: 'A' },
  TSLA: { bg: '#DC2626', text: '#FFFFFF', label: 'T' },
  MSFT: { bg: '#0284C7', text: '#FFFFFF', label: 'M' },
  AMZN: { bg: '#F59E0B', text: '#131722', label: 'a' },
  META: { bg: '#0668E1', text: '#FFFFFF', label: '∞' },
  BTCUSD: { bg: '#F7931A', text: '#FFFFFF', label: '₿' },
  ETHUSD: { bg: '#627EEA', text: '#FFFFFF', label: 'Ξ' },
  SOLUSD: { bg: '#7C3AED', text: '#14F195', label: 'S' },
  XRPUSD: { bg: '#1F2937', text: '#FFFFFF', label: 'X' },
  BNBUSD: { bg: '#F3BA2F', text: '#131722', label: 'B' },
  DOGEUSD: { bg: '#C2A633', text: '#FFFFFF', label: 'Ð' },
  ADAUSD: { bg: '#0033AD', text: '#FFFFFF', label: 'A' },
  AVAXUSD: { bg: '#E84142', text: '#FFFFFF', label: 'A' },
  PAXGUSD: { bg: '#D97706', text: '#FFFFFF', label: 'Au' },
  XAUUSD: { bg: '#EAB308', text: '#131722', label: 'Au' },
  'GC1!': { bg: '#EAB308', text: '#131722', label: 'Au' },
  XAGUSD: { bg: '#94A3B8', text: '#0F172A', label: 'Ag' },
  'SI1!': { bg: '#94A3B8', text: '#0F172A', label: 'Ag' },
  XPTUSD: { bg: '#64748B', text: '#FFFFFF', label: 'Pt' },
  XCUUSD: { bg: '#B45309', text: '#FFFFFF', label: 'Cu' },
  'CL1!': { bg: '#1E293B', text: '#F8FAFC', label: 'CL' },
  'NG1!': { bg: '#0EA5E9', text: '#FFFFFF', label: 'NG' },
};

const FALLBACK_PALETTE = ['#2962FF', '#089981', '#7E57C2', '#E65100', '#0284C7', '#D81B60'];

function hashCode(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

const SIZE_MAP = {
  xs: 16,
  sm: 18,
  md: 22,
  lg: 34,
} as const;

function CurrencyCircle({ code, cx, cy, r }: { code: string; cx: number; cy: number; r: number }) {
  const st = CURRENCY_STYLE[code] ?? { bg: '#2962FF', accent: '#FFFFFF', code: code.slice(0, 1) };
  if (code === 'EUR') {
    return (
      <g>
        <circle cx={cx} cy={cy} r={r} fill="#003399" stroke="#FFFFFF" strokeWidth="1.2" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
          const rad = (deg * Math.PI) / 180;
          return (
            <circle
              key={deg}
              cx={cx + Math.cos(rad) * (r * 0.56)}
              cy={cy + Math.sin(rad) * (r * 0.56)}
              r={Math.max(0.7, r * 0.13)}
              fill="#FFCC00"
            />
          );
        })}
      </g>
    );
  }
  if (code === 'USD') {
    return (
      <g>
        <circle cx={cx} cy={cy} r={r} fill="#FFFFFF" stroke="#FFFFFF" strokeWidth="1.2" />
        <clipPath id={`us-${cx}-${cy}-${r}`}>
          <circle cx={cx} cy={cy} r={r - 0.5} />
        </clipPath>
        <g clipPath={`url(#us-${cx}-${cy}-${r})`}>
          <rect x={cx - r} y={cy - r} width={r * 2} height={r * 2} fill="#FFFFFF" />
          <rect x={cx - r} y={cy - r} width={r * 2} height={r * 0.34} fill="#DC2626" />
          <rect x={cx - r} y={cy - r * 0.32} width={r * 2} height={r * 0.34} fill="#DC2626" />
          <rect x={cx - r} y={cy + r * 0.36} width={r * 2} height={r * 0.34} fill="#DC2626" />
          <rect x={cx - r} y={cy - r} width={r * 1.05} height={r * 1.05} fill="#1E3A8A" />
        </g>
      </g>
    );
  }
  if (code === 'JPY') {
    return (
      <g>
        <circle cx={cx} cy={cy} r={r} fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1" />
        <circle cx={cx} cy={cy} r={r * 0.45} fill="#DC2626" />
      </g>
    );
  }
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill={st.bg} stroke="#FFFFFF" strokeWidth="1.2" />
      <text
        x={cx}
        y={cy + r * 0.36}
        textAnchor="middle"
        fill={st.accent}
        fontSize={r * 1.05}
        fontWeight="700"
        fontFamily="system-ui, sans-serif"
      >
        {st.code}
      </text>
    </g>
  );
}

export const SymbolBadge: React.FC<SymbolBadgeProps> = ({ symbol, size = 'sm', className = '' }) => {
  const px = SIZE_MAP[size];
  const clean = symbol.trim().toUpperCase();
  const rawTicker = (clean.includes(':') ? clean.split(':')[1] : clean).replace(/\.P$/i, '');

  const isFxPair =
    clean.startsWith('FX_IDC:') ||
    clean.startsWith('FX:') ||
    (/^[A-Z]{6}$/.test(rawTicker) &&
      CURRENCY_STYLE[rawTicker.slice(0, 3)] &&
      CURRENCY_STYLE[rawTicker.slice(3, 6)]);

  if (isFxPair && rawTicker.length === 6) {
    const base = rawTicker.slice(0, 3);
    const quote = rawTicker.slice(3, 6);
    return (
      <svg
        width={px}
        height={px}
        viewBox="0 0 24 24"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <CurrencyCircle code={quote} cx={15} cy={9} r={7.2} />
        <CurrencyCircle code={base} cx={9} cy={15} r={7.2} />
      </svg>
    );
  }

  const brand = BRAND_STYLE[rawTicker];
  const bg = brand?.bg ?? FALLBACK_PALETTE[hashCode(rawTicker) % FALLBACK_PALETTE.length];
  const text = brand?.text ?? '#FFFFFF';
  const label = brand?.label ?? rawTicker.slice(0, 2);
  const fontSize = label.length >= 3 ? 7.6 : label.length === 2 ? 9.5 : 12;

  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="11" fill={bg} />
      <text
        x="12"
        y="12"
        dy="0.35em"
        textAnchor="middle"
        fill={text}
        fontSize={fontSize}
        fontWeight="700"
        fontFamily="-apple-system, BlinkMacSystemFont, 'Trebuchet MS', Roboto, sans-serif"
      >
        {label}
      </text>
    </svg>
  );
};

/** Splits FX/5-digit prices into main digits + TradingView superscript pipette digit */
export function splitPricePipette(
  price: number,
  precision: number,
  isForex: boolean,
): { main: string; pipette: string } {
  if (!Number.isFinite(price)) return { main: '—', pipette: '' };
  const formatted = price.toFixed(precision);
  if (isForex && (precision === 5 || precision === 3)) {
    return {
      main: formatted.slice(0, -1),
      pipette: formatted.slice(-1),
    };
  }
  return { main: formatted, pipette: '' };
}
