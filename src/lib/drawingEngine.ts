import type {
  ISeriesPrimitive,
  ISeriesPrimitiveAxisView,
  SeriesAttachedParameter,
  Time,
} from 'lightweight-charts';
import type {
  ChartDrawing,
  DrawingAnchor,
  DrawingToolType,
  DrawingVisibilityConfig,
  FibLevelConfig,
  MagnetMode,
  OHLCVBar,
  Timeframe,
} from '../types/trading';

export type ActiveDrawingTool = Exclude<DrawingToolType, 'cursor' | 'zoom'>;

export type ToolInteractionMode =
  | 'single'
  | 'two_point'
  | 'three_point'
  | 'five_point'
  | 'multi_point'
  | 'freehand';

export interface DrawingToolMeta {
  id: ActiveDrawingTool;
  label: string;
  shortLabel: string;
  interaction: ToolInteractionMode;
  requiredPoints: number; // 0 for variable multi-point / freehand
  supportsFill: boolean;
  supportsExtend: boolean;
  supportsText: boolean;
  supportsMiddleLine: boolean;
  supportsStats: boolean;
  isTemporary?: boolean;
  hintFirst: string;
  hintNext?: string;
}

export const DEFAULT_DRAWING_VISIBILITY: DrawingVisibilityConfig = {
  minutes: true,
  hours: true,
  days: true,
  weeks: true,
  months: true,
};

// Authentic TradingView Fibonacci Retracement palette & levels
export const DEFAULT_FIB_RETRACEMENT_LEVELS: FibLevelConfig[] = [
  { level: 0, enabled: true, color: '#787B86' },
  { level: 0.236, enabled: true, color: '#F23645' },
  { level: 0.382, enabled: true, color: '#81C784' },
  { level: 0.5, enabled: true, color: '#4CAF50' },
  { level: 0.618, enabled: true, color: '#089981' },
  { level: 0.786, enabled: true, color: '#00BCD4' },
  { level: 1, enabled: true, color: '#787B86' },
  { level: 1.272, enabled: false, color: '#2962FF' },
  { level: 1.414, enabled: false, color: '#E91E63' },
  { level: 1.618, enabled: true, color: '#2962FF' },
  { level: 2.618, enabled: false, color: '#F23645' },
  { level: 3.618, enabled: false, color: '#9C27B0' },
  { level: 4.236, enabled: false, color: '#E91E63' },
  { level: -0.272, enabled: false, color: '#7E57C2' },
  { level: -0.618, enabled: false, color: '#F59E0B' },
];

// Authentic TradingView Trend-Based Fib Extension levels (3-point A -> B -> C)
export const DEFAULT_FIB_EXTENSION_LEVELS: FibLevelConfig[] = [
  { level: 0, enabled: true, color: '#787B86' },
  { level: 0.236, enabled: true, color: '#F23645' },
  { level: 0.382, enabled: true, color: '#81C784' },
  { level: 0.5, enabled: true, color: '#4CAF50' },
  { level: 0.618, enabled: true, color: '#089981' },
  { level: 0.786, enabled: true, color: '#00BCD4' },
  { level: 1, enabled: true, color: '#787B86' },
  { level: 1.272, enabled: false, color: '#2962FF' },
  { level: 1.618, enabled: true, color: '#2962FF' },
  { level: 2.618, enabled: true, color: '#F23645' },
  { level: 3.618, enabled: false, color: '#9C27B0' },
  { level: 4.236, enabled: false, color: '#E91E63' },
];

export const TRADINGVIEW_COLOR_PALETTE: string[] = [
  '#FFFFFF', '#D1D4DC', '#B2B5BE', '#9598A1', '#787B86', '#5D606B', '#434651', '#131722',
  '#F23645', '#FF9800', '#FFEB3B', '#4CAF50', '#089981', '#00BCD4', '#2962FF', '#673AB7',
  '#9C27B0', '#E91E63', '#FF5252', '#FFB74D', '#FFF176', '#81C784', '#4DB6AC', '#4DD0E1',
  '#5B9CF6', '#9575CD', '#BA68C8', '#F06292', '#B22833', '#E65100', '#F59E0B', '#2E7D32',
];

export const DRAWING_TOOL_META: Record<ActiveDrawingTool, DrawingToolMeta> = {
  trendline: {
    id: 'trendline',
    label: 'Trend Line',
    shortLabel: 'TL',
    interaction: 'two_point',
    requiredPoints: 2,
    supportsFill: false,
    supportsExtend: true,
    supportsText: true,
    supportsMiddleLine: false,
    supportsStats: true,
    hintFirst: 'Trend Line — Click start point (Hold Shift for 0°/45°/90°)',
    hintNext: 'Click end point (Shift to snap angle · Esc to cancel)',
  },
  ray: {
    id: 'ray',
    label: 'Ray',
    shortLabel: 'Ray',
    interaction: 'two_point',
    requiredPoints: 2,
    supportsFill: false,
    supportsExtend: true,
    supportsText: true,
    supportsMiddleLine: false,
    supportsStats: true,
    hintFirst: 'Ray — Click origin point',
    hintNext: 'Click direction point (Shift to snap angle · Esc to cancel)',
  },
  info_line: {
    id: 'info_line',
    label: 'Info Line',
    shortLabel: 'Info',
    interaction: 'two_point',
    requiredPoints: 2,
    supportsFill: false,
    supportsExtend: true,
    supportsText: true,
    supportsMiddleLine: false,
    supportsStats: true,
    hintFirst: 'Info Line — Click start point',
    hintNext: 'Click end point to measure price, bars, time & angle',
  },
  extended: {
    id: 'extended',
    label: 'Extended Line',
    shortLabel: 'Ext',
    interaction: 'two_point',
    requiredPoints: 2,
    supportsFill: false,
    supportsExtend: true,
    supportsText: true,
    supportsMiddleLine: false,
    supportsStats: true,
    hintFirst: 'Extended Line — Click first anchor point',
    hintNext: 'Click second anchor point',
  },
  horizontal: {
    id: 'horizontal',
    label: 'Horizontal Line',
    shortLabel: 'H-Line',
    interaction: 'single',
    requiredPoints: 1,
    supportsFill: false,
    supportsExtend: false,
    supportsText: true,
    supportsMiddleLine: false,
    supportsStats: false,
    hintFirst: 'Horizontal Line — Click chart at desired price level',
  },
  horizontal_ray: {
    id: 'horizontal_ray',
    label: 'Horizontal Ray',
    shortLabel: 'H-Ray',
    interaction: 'single',
    requiredPoints: 1,
    supportsFill: false,
    supportsExtend: false,
    supportsText: true,
    supportsMiddleLine: false,
    supportsStats: false,
    hintFirst: 'Horizontal Ray — Click start point (extends right)',
  },
  vertical: {
    id: 'vertical',
    label: 'Vertical Line',
    shortLabel: 'V-Line',
    interaction: 'single',
    requiredPoints: 1,
    supportsFill: false,
    supportsExtend: false,
    supportsText: true,
    supportsMiddleLine: false,
    supportsStats: false,
    hintFirst: 'Vertical Line — Click bar to mark timestamp',
  },
  cross_line: {
    id: 'cross_line',
    label: 'Cross Line',
    shortLabel: 'Cross',
    interaction: 'single',
    requiredPoints: 1,
    supportsFill: false,
    supportsExtend: false,
    supportsText: true,
    supportsMiddleLine: false,
    supportsStats: false,
    hintFirst: 'Cross Line — Click intersection point',
  },
  channel: {
    id: 'channel',
    label: 'Parallel Channel',
    shortLabel: 'Chan',
    interaction: 'three_point',
    requiredPoints: 3,
    supportsFill: true,
    supportsExtend: true,
    supportsText: false,
    supportsMiddleLine: true,
    supportsStats: false,
    hintFirst: 'Parallel Channel (1/3) — Click first baseline point',
    hintNext: 'Click next point to set baseline / channel width (Esc to cancel)',
  },
  fib: {
    id: 'fib',
    label: 'Fib Retracement',
    shortLabel: 'Fib',
    interaction: 'two_point',
    requiredPoints: 2,
    supportsFill: true,
    supportsExtend: true,
    supportsText: false,
    supportsMiddleLine: false,
    supportsStats: false,
    hintFirst: 'Fib Retracement — Click swing origin (1.000 level)',
    hintNext: 'Click swing extreme (0.000 level)',
  },
  fib_ext: {
    id: 'fib_ext',
    label: 'Trend-Based Fib Extension',
    shortLabel: 'FibExt',
    interaction: 'three_point',
    requiredPoints: 3,
    supportsFill: true,
    supportsExtend: true,
    supportsText: false,
    supportsMiddleLine: false,
    supportsStats: false,
    hintFirst: 'Fib Extension (1/3) — Click impulse start (Point A)',
    hintNext: 'Click impulse end (B) then retracement point (C)',
  },
  pattern: {
    id: 'pattern',
    label: 'XABCD Pattern',
    shortLabel: 'XABCD',
    interaction: 'five_point',
    requiredPoints: 5,
    supportsFill: true,
    supportsExtend: false,
    supportsText: false,
    supportsMiddleLine: false,
    supportsStats: false,
    hintFirst: 'XABCD Pattern — Click Point X to begin (5 points: X-A-B-C-D)',
    hintNext: 'Click next harmonic pivot point (Esc to cancel)',
  },
  long_pos: {
    id: 'long_pos',
    label: 'Long Position',
    shortLabel: 'Long',
    interaction: 'single',
    requiredPoints: 1,
    supportsFill: true,
    supportsExtend: false,
    supportsText: false,
    supportsMiddleLine: false,
    supportsStats: false,
    hintFirst: 'Long Position — Click entry point (drag TP, SL & width handles after placing)',
  },
  short_pos: {
    id: 'short_pos',
    label: 'Short Position',
    shortLabel: 'Short',
    interaction: 'single',
    requiredPoints: 1,
    supportsFill: true,
    supportsExtend: false,
    supportsText: false,
    supportsMiddleLine: false,
    supportsStats: false,
    hintFirst: 'Short Position — Click entry point (drag TP, SL & width handles after placing)',
  },
  date_range: {
    id: 'date_range',
    label: 'Date Range',
    shortLabel: 'Date',
    interaction: 'two_point',
    requiredPoints: 2,
    supportsFill: true,
    supportsExtend: false,
    supportsText: false,
    supportsMiddleLine: false,
    supportsStats: false,
    hintFirst: 'Date Range — Click start bar',
    hintNext: 'Click end bar to measure bars, time & volume',
  },
  price_range: {
    id: 'price_range',
    label: 'Price Range',
    shortLabel: 'Price',
    interaction: 'two_point',
    requiredPoints: 2,
    supportsFill: true,
    supportsExtend: false,
    supportsText: false,
    supportsMiddleLine: false,
    supportsStats: false,
    hintFirst: 'Price Range — Click start price',
    hintNext: 'Click target price to measure Δ, % & ticks',
  },
  date_price_range: {
    id: 'date_price_range',
    label: 'Date and Price Range',
    shortLabel: 'Range',
    interaction: 'two_point',
    requiredPoints: 2,
    supportsFill: true,
    supportsExtend: false,
    supportsText: false,
    supportsMiddleLine: false,
    supportsStats: false,
    hintFirst: 'Date & Price Range — Click start corner',
    hintNext: 'Click end corner to measure price, %, bars, duration & volume',
  },
  path: {
    id: 'path',
    label: 'Path',
    shortLabel: 'Path',
    interaction: 'multi_point',
    requiredPoints: 0,
    supportsFill: false,
    supportsExtend: false,
    supportsText: false,
    supportsMiddleLine: false,
    supportsStats: false,
    hintFirst: 'Path — Click vertices sequentially · Double-click or press Enter to finish',
    hintNext: 'Click next vertex · Double-click or Enter to finish (Esc to cancel)',
  },
  brush: {
    id: 'brush',
    label: 'Brush',
    shortLabel: 'Brush',
    interaction: 'freehand',
    requiredPoints: 0,
    supportsFill: false,
    supportsExtend: false,
    supportsText: false,
    supportsMiddleLine: false,
    supportsStats: false,
    hintFirst: 'Brush — Press & drag freely on chart to sketch',
  },
  highlighter: {
    id: 'highlighter',
    label: 'Highlighter',
    shortLabel: 'High',
    interaction: 'freehand',
    requiredPoints: 0,
    supportsFill: false,
    supportsExtend: false,
    supportsText: false,
    supportsMiddleLine: false,
    supportsStats: false,
    hintFirst: 'Highlighter — Press & drag to highlight zones',
  },
  arrow: {
    id: 'arrow',
    label: 'Arrow',
    shortLabel: 'Arrow',
    interaction: 'two_point',
    requiredPoints: 2,
    supportsFill: false,
    supportsExtend: true,
    supportsText: true,
    supportsMiddleLine: false,
    supportsStats: false,
    hintFirst: 'Arrow — Click start point',
    hintNext: 'Click arrowhead tip (Shift to snap angle)',
  },
  rect: {
    id: 'rect',
    label: 'Rectangle',
    shortLabel: 'Box',
    interaction: 'two_point',
    requiredPoints: 2,
    supportsFill: true,
    supportsExtend: true,
    supportsText: true,
    supportsMiddleLine: true,
    supportsStats: false,
    hintFirst: 'Rectangle — Click first corner',
    hintNext: 'Click opposite corner',
  },
  circle: {
    id: 'circle',
    label: 'Circle',
    shortLabel: 'Circle',
    interaction: 'two_point',
    requiredPoints: 2,
    supportsFill: true,
    supportsExtend: false,
    supportsText: true,
    supportsMiddleLine: false,
    supportsStats: false,
    hintFirst: 'Circle — Click center point',
    hintNext: 'Click outer radius point',
  },
  text: {
    id: 'text',
    label: 'Text',
    shortLabel: 'Text',
    interaction: 'single',
    requiredPoints: 1,
    supportsFill: false,
    supportsExtend: false,
    supportsText: true,
    supportsMiddleLine: false,
    supportsStats: false,
    hintFirst: 'Text — Click chart to place annotation',
  },
  callout: {
    id: 'callout',
    label: 'Callout',
    shortLabel: 'Call',
    interaction: 'two_point',
    requiredPoints: 2,
    supportsFill: true,
    supportsExtend: false,
    supportsText: true,
    supportsMiddleLine: false,
    supportsStats: false,
    hintFirst: 'Callout (1/2) — Click pointer anchor on chart',
    hintNext: 'Click where to place the callout text box',
  },
  price_label: {
    id: 'price_label',
    label: 'Price Label',
    shortLabel: 'Tag',
    interaction: 'single',
    requiredPoints: 1,
    supportsFill: false,
    supportsExtend: false,
    supportsText: false,
    supportsMiddleLine: false,
    supportsStats: false,
    hintFirst: 'Price Label — Click chart to pin live price tag',
  },
  marker: {
    id: 'marker',
    label: 'Marker / Icon',
    shortLabel: 'Icon',
    interaction: 'single',
    requiredPoints: 1,
    supportsFill: false,
    supportsExtend: false,
    supportsText: false,
    supportsMiddleLine: false,
    supportsStats: false,
    hintFirst: 'Marker — Click chart to place icon',
  },
  ruler: {
    id: 'ruler',
    label: 'Measure',
    shortLabel: 'Ruler',
    interaction: 'two_point',
    requiredPoints: 2,
    supportsFill: true,
    supportsExtend: false,
    supportsText: false,
    supportsMiddleLine: false,
    supportsStats: false,
    isTemporary: true,
    hintFirst: 'Measure — Click start point (temporary measurement, Esc or click to dismiss)',
    hintNext: 'Click end point to lock measurement',
  },
};

const TOOL_DEFAULTS_STORAGE_KEY = 'stratview_drawing_tool_defaults_v1';

export type DrawingStyleDefaults = Partial<
  Pick<
    ChartDrawing,
    | 'color'
    | 'lineWidth'
    | 'lineStyle'
    | 'fillColor'
    | 'fillOpacity'
    | 'showFill'
    | 'extendLeft'
    | 'extendRight'
    | 'showMiddleLine'
    | 'showPriceLabel'
    | 'showStats'
    | 'showAngle'
    | 'showBarsRange'
    | 'showDateTimeRange'
    | 'textColor'
    | 'fontSize'
    | 'bold'
    | 'italic'
    | 'textAlign'
    | 'textVAlign'
    | 'showBackground'
    | 'backgroundColor'
    | 'showBorder'
    | 'fibLevels'
    | 'fibReverse'
    | 'fibShowPrices'
    | 'fibShowLevels'
    | 'fibLevelsFormat'
    | 'fibLabelAlign'
    | 'fibBgOpacity'
    | 'accountSize'
    | 'riskPct'
    | 'profitColor'
    | 'stopColor'
    | 'profitOpacity'
    | 'stopOpacity'
    | 'showBorders'
    | 'entryLineColor'
    | 'entryLineWidth'
    | 'entryLineStyle'
    | 'labelTextColor'
    | 'labelFontSize'
    | 'alwaysShowStats'
    | 'compactStats'
    | 'markerIcon'
    | 'visibility'
  >
>;

export function getBuiltInToolDefaults(
  tool: ActiveDrawingTool,
  darkMode: boolean,
): DrawingStyleDefaults {
  switch (tool) {
    case 'trendline':
    case 'arrow':
      return {
        color: '#2962FF',
        lineWidth: 2,
        lineStyle: 'solid',
        extendLeft: false,
        extendRight: false,
        showStats: false,
        showAngle: false,
        showBarsRange: false,
        showDateTimeRange: false,
        fontSize: 12,
        textAlign: 'center',
        textVAlign: 'top',
        visibility: { ...DEFAULT_DRAWING_VISIBILITY },
      };
    case 'ray':
      return {
        color: '#2962FF',
        lineWidth: 2,
        lineStyle: 'solid',
        extendLeft: false,
        extendRight: true,
        fontSize: 12,
        visibility: { ...DEFAULT_DRAWING_VISIBILITY },
      };
    case 'extended':
      return {
        color: '#2962FF',
        lineWidth: 2,
        lineStyle: 'solid',
        extendLeft: true,
        extendRight: true,
        fontSize: 12,
        visibility: { ...DEFAULT_DRAWING_VISIBILITY },
      };
    case 'info_line':
      return {
        color: '#2962FF',
        lineWidth: 2,
        lineStyle: 'solid',
        showStats: true,
        showAngle: true,
        showBarsRange: true,
        showDateTimeRange: true,
        extendLeft: false,
        extendRight: false,
        fontSize: 12,
        visibility: { ...DEFAULT_DRAWING_VISIBILITY },
      };
    case 'horizontal':
    case 'horizontal_ray':
      return {
        color: '#2962FF',
        lineWidth: 2,
        lineStyle: 'solid',
        showPriceLabel: true,
        fontSize: 12,
        textAlign: 'right',
        textVAlign: 'top',
        visibility: { ...DEFAULT_DRAWING_VISIBILITY },
      };
    case 'vertical':
    case 'cross_line':
      return {
        color: '#2962FF',
        lineWidth: 2,
        lineStyle: 'solid',
        showPriceLabel: true,
        fontSize: 12,
        visibility: { ...DEFAULT_DRAWING_VISIBILITY },
      };
    case 'channel':
      return {
        color: '#2962FF',
        lineWidth: 2,
        lineStyle: 'solid',
        showFill: true,
        fillColor: '#2962FF',
        fillOpacity: 15,
        showMiddleLine: true,
        extendLeft: false,
        extendRight: false,
        visibility: { ...DEFAULT_DRAWING_VISIBILITY },
      };
    case 'fib':
      return {
        color: '#787B86',
        lineWidth: 1,
        lineStyle: 'solid',
        fibLevels: DEFAULT_FIB_RETRACEMENT_LEVELS.map((l) => ({ ...l })),
        fibReverse: false,
        fibShowPrices: true,
        fibShowLevels: true,
        fibLevelsFormat: 'values',
        fibLabelAlign: 'left',
        fibBgOpacity: 12,
        extendLeft: false,
        extendRight: false,
        visibility: { ...DEFAULT_DRAWING_VISIBILITY },
      };
    case 'fib_ext':
      return {
        color: '#787B86',
        lineWidth: 1,
        lineStyle: 'solid',
        fibLevels: DEFAULT_FIB_EXTENSION_LEVELS.map((l) => ({ ...l })),
        fibReverse: false,
        fibShowPrices: true,
        fibShowLevels: true,
        fibLevelsFormat: 'values',
        fibLabelAlign: 'left',
        fibBgOpacity: 12,
        extendLeft: false,
        extendRight: false,
        visibility: { ...DEFAULT_DRAWING_VISIBILITY },
      };
    case 'pattern':
      return {
        color: '#7E57C2',
        lineWidth: 2,
        lineStyle: 'solid',
        showFill: true,
        fillColor: '#7E57C2',
        fillOpacity: 18,
        visibility: { ...DEFAULT_DRAWING_VISIBILITY },
      };
    case 'long_pos':
      return {
        color: '#089981',
        profitColor: '#089981',
        stopColor: '#F23645',
        profitOpacity: 20,
        stopOpacity: 20,
        fillOpacity: 20,
        showBorders: true,
        entryLineColor: darkMode ? '#D1D4DC' : '#434651',
        entryLineWidth: 1.25,
        entryLineStyle: 'solid',
        labelTextColor: '#FFFFFF',
        labelFontSize: 10,
        showPriceLabel: true,
        alwaysShowStats: false,
        accountSize: 10000,
        riskPct: 1,
        compactStats: false,
        visibility: { ...DEFAULT_DRAWING_VISIBILITY },
      };
    case 'short_pos':
      return {
        color: '#F23645',
        profitColor: '#089981',
        stopColor: '#F23645',
        profitOpacity: 20,
        stopOpacity: 20,
        fillOpacity: 20,
        showBorders: true,
        entryLineColor: darkMode ? '#D1D4DC' : '#434651',
        entryLineWidth: 1.25,
        entryLineStyle: 'solid',
        labelTextColor: '#FFFFFF',
        labelFontSize: 10,
        showPriceLabel: true,
        alwaysShowStats: false,
        accountSize: 10000,
        riskPct: 1,
        compactStats: false,
        visibility: { ...DEFAULT_DRAWING_VISIBILITY },
      };
    case 'rect':
      return {
        color: '#2962FF',
        lineWidth: 1,
        lineStyle: 'solid',
        showFill: true,
        fillColor: '#2962FF',
        fillOpacity: 16,
        showMiddleLine: false,
        extendLeft: false,
        extendRight: false,
        fontSize: 12,
        textAlign: 'center',
        textVAlign: 'middle',
        visibility: { ...DEFAULT_DRAWING_VISIBILITY },
      };
    case 'circle':
      return {
        color: '#2962FF',
        lineWidth: 1,
        lineStyle: 'solid',
        showFill: true,
        fillColor: '#2962FF',
        fillOpacity: 16,
        fontSize: 12,
        visibility: { ...DEFAULT_DRAWING_VISIBILITY },
      };
    case 'date_range':
    case 'price_range':
    case 'date_price_range':
    case 'ruler':
      return {
        color: '#2962FF',
        lineWidth: 1,
        lineStyle: 'solid',
        showFill: true,
        fillColor: '#2962FF',
        fillOpacity: 16,
        visibility: { ...DEFAULT_DRAWING_VISIBILITY },
      };
    case 'path':
      return {
        color: '#2962FF',
        lineWidth: 2,
        lineStyle: 'solid',
        visibility: { ...DEFAULT_DRAWING_VISIBILITY },
      };
    case 'brush':
      return {
        color: '#2962FF',
        lineWidth: 2,
        lineStyle: 'solid',
        visibility: { ...DEFAULT_DRAWING_VISIBILITY },
      };
    case 'highlighter':
      return {
        color: '#F59E0B',
        lineWidth: 4,
        lineStyle: 'solid',
        fillOpacity: 32,
        visibility: { ...DEFAULT_DRAWING_VISIBILITY },
      };
    case 'text':
      return {
        color: darkMode ? '#D1D4DC' : '#131722',
        textColor: darkMode ? '#D1D4DC' : '#131722',
        fontSize: 14,
        bold: false,
        italic: false,
        showBackground: false,
        backgroundColor: darkMode ? '#1E222D' : '#FFFFFF',
        showBorder: false,
        visibility: { ...DEFAULT_DRAWING_VISIBILITY },
      };
    case 'callout':
      return {
        color: '#2962FF',
        textColor: '#FFFFFF',
        fontSize: 12,
        bold: false,
        italic: false,
        showBackground: true,
        backgroundColor: '#2962FF',
        showBorder: true,
        visibility: { ...DEFAULT_DRAWING_VISIBILITY },
      };
    case 'price_label':
      return {
        color: '#2962FF',
        textColor: '#FFFFFF',
        fontSize: 11,
        visibility: { ...DEFAULT_DRAWING_VISIBILITY },
      };
    case 'marker':
      return {
        color: '#F59E0B',
        markerIcon: 'arrow_up',
        visibility: { ...DEFAULT_DRAWING_VISIBILITY },
      };
  }
}

export function loadSavedToolDefaults(): Partial<Record<ActiveDrawingTool, DrawingStyleDefaults>> {
  try {
    const raw = localStorage.getItem(TOOL_DEFAULTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveToolDefaults(tool: ActiveDrawingTool, defaults: DrawingStyleDefaults): void {
  try {
    const all = loadSavedToolDefaults();
    all[tool] = { ...all[tool], ...defaults };
    localStorage.setItem(TOOL_DEFAULTS_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore storage quota errors
  }
}

export function resetToolDefaults(tool: ActiveDrawingTool): void {
  try {
    const all = loadSavedToolDefaults();
    delete all[tool];
    localStorage.setItem(TOOL_DEFAULTS_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore
  }
}

export function getEffectiveToolDefaults(
  tool: ActiveDrawingTool,
  darkMode: boolean,
): DrawingStyleDefaults {
  const builtIn = getBuiltInToolDefaults(tool, darkMode);
  const saved = loadSavedToolDefaults()[tool];
  if (!saved) return builtIn;
  return {
    ...builtIn,
    ...saved,
    fibLevels: saved.fibLevels
      ? saved.fibLevels.map((l) => ({ ...l }))
      : builtIn.fibLevels?.map((l) => ({ ...l })),
    visibility: {
      ...DEFAULT_DRAWING_VISIBILITY,
      ...(builtIn.visibility ?? {}),
      ...(saved.visibility ?? {}),
    },
  };
}

export function extractStyleDefaultsFromDrawing(d: ChartDrawing): DrawingStyleDefaults {
  return {
    color: d.color,
    lineWidth: d.lineWidth,
    lineStyle: d.lineStyle,
    fillColor: d.fillColor,
    fillOpacity: d.fillOpacity,
    showFill: d.showFill,
    extendLeft: d.extendLeft,
    extendRight: d.extendRight,
    showMiddleLine: d.showMiddleLine,
    showPriceLabel: d.showPriceLabel,
    showStats: d.showStats,
    showAngle: d.showAngle,
    showBarsRange: d.showBarsRange,
    showDateTimeRange: d.showDateTimeRange,
    textColor: d.textColor,
    fontSize: d.fontSize,
    bold: d.bold,
    italic: d.italic,
    textAlign: d.textAlign,
    textVAlign: d.textVAlign,
    showBackground: d.showBackground,
    backgroundColor: d.backgroundColor,
    showBorder: d.showBorder,
    fibLevels: d.fibLevels ? d.fibLevels.map((l) => ({ ...l })) : undefined,
    fibReverse: d.fibReverse,
    fibShowPrices: d.fibShowPrices,
    fibShowLevels: d.fibShowLevels,
    fibLevelsFormat: d.fibLevelsFormat,
    fibLabelAlign: d.fibLabelAlign,
    fibBgOpacity: d.fibBgOpacity,
    accountSize: d.accountSize,
    riskPct: d.riskPct,
    profitColor: d.profitColor,
    stopColor: d.stopColor,
    profitOpacity: d.profitOpacity,
    stopOpacity: d.stopOpacity,
    showBorders: d.showBorders,
    entryLineColor: d.entryLineColor,
    entryLineWidth: d.entryLineWidth,
    entryLineStyle: d.entryLineStyle,
    labelTextColor: d.labelTextColor,
    labelFontSize: d.labelFontSize,
    alwaysShowStats: d.alwaysShowStats,
    compactStats: d.compactStats,
    markerIcon: d.markerIcon,
    visibility: d.visibility ? { ...d.visibility } : undefined,
  };
}

/**
 * Merges user-saved customization settings (colors, opacity, labels, typography, borders, visibility)
 * into any newly created Long/Short Position drawing (manual or AI-generated) without ever
 * overwriting trade coordinates, stop/target prices, or account sizing.
 */
export function applySavedPositionStyleDefaults<T extends Omit<ChartDrawing, 'id'>>(
  drawing: T,
  darkMode = false,
): T {
  if (drawing.tool !== 'long_pos' && drawing.tool !== 'short_pos') return drawing;
  const saved = getEffectiveToolDefaults(drawing.tool, darkMode);
  return {
    ...saved,
    ...drawing,
    // Preserve saved visual customization settings over generic hardcoded AI colors
    profitColor: saved.profitColor ?? drawing.profitColor ?? '#089981',
    stopColor: saved.stopColor ?? drawing.stopColor ?? '#F23645',
    profitOpacity: saved.profitOpacity ?? drawing.profitOpacity ?? saved.fillOpacity ?? 20,
    stopOpacity: saved.stopOpacity ?? drawing.stopOpacity ?? saved.fillOpacity ?? 20,
    fillOpacity: saved.fillOpacity ?? drawing.fillOpacity ?? 20,
    showBorders: saved.showBorders ?? drawing.showBorders ?? true,
    entryLineColor: saved.entryLineColor ?? drawing.entryLineColor,
    entryLineWidth: saved.entryLineWidth ?? drawing.entryLineWidth ?? 1.25,
    entryLineStyle: saved.entryLineStyle ?? drawing.entryLineStyle ?? 'solid',
    labelTextColor: saved.labelTextColor ?? drawing.labelTextColor ?? '#FFFFFF',
    labelFontSize: saved.labelFontSize ?? drawing.labelFontSize ?? 10,
    showPriceLabel: saved.showPriceLabel ?? drawing.showPriceLabel ?? true,
    alwaysShowStats: saved.alwaysShowStats ?? drawing.alwaysShowStats ?? false,
    compactStats: saved.compactStats ?? drawing.compactStats ?? false,
    visibility: saved.visibility
      ? { ...DEFAULT_DRAWING_VISIBILITY, ...saved.visibility }
      : drawing.visibility ?? { ...DEFAULT_DRAWING_VISIBILITY },
    // Keep authoritative trade coordinates & sizing from the trade itself
    p1: drawing.p1,
    p2: drawing.p2,
    p3: drawing.p3,
    points: drawing.points,
    targetPrice: drawing.targetPrice,
    stopPrice: drawing.stopPrice,
    accountSize: drawing.accountSize ?? saved.accountSize,
    riskPct: drawing.riskPct ?? saved.riskPct,
    symbol: drawing.symbol,
    note: drawing.note,
  };
}

export function isDrawingVisibleOnTimeframe(d: ChartDrawing, tf: Timeframe): boolean {
  if (d.hidden) return false;
  const vis = d.visibility;
  if (!vis) return true;
  if (['1m', '2m', '3m', '5m', '15m', '30m', '45m'].includes(tf)) return vis.minutes !== false;
  if (['1h', '2h', '3h', '4h'].includes(tf)) return vis.hours !== false;
  if (tf === '1d') return vis.days !== false;
  if (tf === '1w') return vis.weeks !== false;
  return vis.months !== false;
}

export function colorWithAlpha(hex: string, opacityPct: number): string {
  const clean = (hex || '#2962FF').replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.slice(0, 6);
  const num = Number.parseInt(full, 16);
  const a = Math.max(0, Math.min(1, opacityPct / 100));
  if (!Number.isFinite(num)) return `rgba(41, 98, 255, ${a.toFixed(3)})`;
  return `rgba(${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}, ${a.toFixed(3)})`;
}

export function getStrokeDashArray(
  lineStyle?: 'solid' | 'dashed' | 'dotted',
  isDraft = false,
): string | undefined {
  if (lineStyle === 'dashed') return '6 4';
  if (lineStyle === 'dotted') return '2 3';
  if (isDraft && !lineStyle) return '4 3';
  return undefined;
}

// Shift-key 45° angle snapping in screen pixel space (identical to TradingView)
export function applyShiftAngleSnap(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): { x: number; y: number } {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return { x: x2, y: y2 };
  const angle = Math.atan2(dy, dx);
  const step = Math.PI / 4; // 45 degrees
  const snapped = Math.round(angle / step) * step;
  return {
    x: x1 + Math.cos(snapped) * dist,
    y: y1 + Math.sin(snapped) * dist,
  };
}

// Exact viewport extension for Trend Line / Ray / Extended Line / Channel
export function extendLineSegment(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  extendLeft: boolean,
  extendRight: boolean,
  boundsWidth: number,
  boundsHeight: number,
): { sx1: number; sy1: number; sx2: number; sy2: number } {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 0.001) return { sx1: x1, sy1: y1, sx2: x2, sy2: y2 };
  const diag = Math.hypot(boundsWidth, boundsHeight) * 2 + 1200;
  const ux = dx / len;
  const uy = dy / len;
  return {
    sx1: extendLeft ? x1 - ux * diag : x1,
    sy1: extendLeft ? y1 - uy * diag : y1,
    sx2: extendRight ? x2 + ux * diag : x2,
    sy2: extendRight ? y2 + uy * diag : y2,
  };
}

// Resolve Position Tool (Long / Short) canonical prices & stats
export interface ResolvedPositionMetrics {
  isLong: boolean;
  entryPrice: number;
  targetPrice: number;
  stopPrice: number;
  endTime: number;
  riskDist: number;
  rewardDist: number;
  rr: number;
  targetPct: number;
  stopPct: number;
  targetTicks: number;
  stopTicks: number;
  accountSize: number;
  riskPct: number;
  riskMode: 'percent' | 'amount';
  riskAmount: number;
  rewardAmount: number;
  quantity: number;
  lotSize: number;
  contractSize: number;
  currency: string;
}

export function resolvePositionMetrics(
  d: ChartDrawing,
  barStepSec: number,
  minMove: number,
): ResolvedPositionMetrics {
  const isLong = d.tool === 'long_pos';
  const entryPrice = d.p1.price;
  const defaultSpan = Math.max(entryPrice * 0.005, minMove * 20);

  let targetPrice =
    typeof d.targetPrice === 'number' && Number.isFinite(d.targetPrice)
      ? d.targetPrice
      : typeof d.p2?.price === 'number' && Number.isFinite(d.p2.price)
        ? d.p2.price
        : isLong
          ? entryPrice + defaultSpan * 2
          : entryPrice - defaultSpan * 2;

  const legacySl = d.points?.[0]?.price;
  let stopPrice =
    typeof d.stopPrice === 'number' && Number.isFinite(d.stopPrice)
      ? d.stopPrice
      : typeof d.p3?.price === 'number' && Number.isFinite(d.p3.price)
        ? d.p3.price
        : typeof legacySl === 'number' && Number.isFinite(legacySl)
          ? legacySl
          : isLong
            ? entryPrice - Math.max(Math.abs(targetPrice - entryPrice) / 2, defaultSpan)
            : entryPrice + Math.max(Math.abs(targetPrice - entryPrice) / 2, defaultSpan);

  // Enforce side validity (TP on profit side, SL on risk side)
  if (isLong) {
    if (targetPrice <= entryPrice) targetPrice = entryPrice + defaultSpan;
    if (stopPrice >= entryPrice) stopPrice = entryPrice - defaultSpan * 0.5;
  } else {
    if (targetPrice >= entryPrice) targetPrice = entryPrice - defaultSpan;
    if (stopPrice <= entryPrice) stopPrice = entryPrice + defaultSpan * 0.5;
  }

  const endTime =
    d.p2 && d.p2.time > d.p1.time + barStepSec * 2
      ? d.p2.time
      : d.p1.time + barStepSec * 16;

  const riskDist = Math.max(minMove, Math.abs(entryPrice - stopPrice));
  const rewardDist = Math.max(minMove, Math.abs(targetPrice - entryPrice));
  const rr = rewardDist / riskDist;
  const targetPct = entryPrice > 0 ? (rewardDist / entryPrice) * 100 : 0;
  const stopPct = entryPrice > 0 ? (riskDist / entryPrice) * 100 : 0;
  const targetTicks = Math.round(rewardDist / Math.max(1e-9, minMove));
  const stopTicks = Math.round(riskDist / Math.max(1e-9, minMove));

  const accountSize = Math.max(1, d.accountSize ?? 10000);
  const riskMode: 'percent' | 'amount' = d.riskMode === 'amount' ? 'amount' : 'percent';
  const contractSize = Math.max(0.0001, d.contractSize ?? 1);
  const currency = d.currency || 'USD';
  let riskAmount: number;
  let riskPct: number;
  if (riskMode === 'amount' && typeof d.riskAmountInput === 'number' && d.riskAmountInput > 0) {
    riskAmount = d.riskAmountInput;
    riskPct = (riskAmount / accountSize) * 100;
  } else {
    riskPct = d.riskPct ?? 1;
    riskAmount = accountSize * (riskPct / 100);
  }
  const hasExplicitLots = typeof d.lotSize === 'number' && Number.isFinite(d.lotSize) && d.lotSize > 0;
  const quantity = hasExplicitLots
    ? d.lotSize! * contractSize
    : riskDist > 0
      ? riskAmount / riskDist
      : 0;
  const lotSize = contractSize > 0 ? quantity / contractSize : quantity;
  if (hasExplicitLots) {
    riskAmount = quantity * riskDist;
    riskPct = (riskAmount / accountSize) * 100;
  }
  const rewardAmount = quantity * rewardDist;

  return {
    isLong,
    entryPrice,
    targetPrice,
    stopPrice,
    endTime,
    riskDist,
    rewardDist,
    rr,
    targetPct,
    stopPct,
    targetTicks,
    stopTicks,
    accountSize,
    riskPct,
    riskMode,
    riskAmount,
    rewardAmount,
    quantity,
    lotSize,
    contractSize,
    currency,
  };
}

// Compute TradingView range / info-line statistics (price delta, %, ticks, bars, duration, volume)
export interface RangeMeasurementStats {
  priceDiff: number;
  pricePct: number;
  ticks: number;
  barCount: number;
  durationSec: number;
  durationLabel: string;
  volumeSum: number;
  volumeLabel: string;
  angleDeg: number;
}

export function formatDurationCompact(seconds: number): string {
  const abs = Math.max(0, Math.round(Math.abs(seconds)));
  if (abs < 60) return `${abs}s`;
  const mins = Math.floor(abs / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remM = mins % 60;
  if (hrs < 24) return remM > 0 ? `${hrs}h ${remM}m` : `${hrs}h`;
  const days = Math.floor(hrs / 24);
  const remH = hrs % 24;
  return remH > 0 ? `${days}d ${remH}h` : `${days}d`;
}

export function formatCompactVolume(vol: number): string {
  if (!Number.isFinite(vol) || vol <= 0) return '0';
  if (vol >= 1_000_000_000) return `${(vol / 1_000_000_000).toFixed(2)}B`;
  if (vol >= 1_000_000) return `${(vol / 1_000_000).toFixed(2)}M`;
  if (vol >= 1_000) return `${(vol / 1_000).toFixed(2)}K`;
  return Math.round(vol).toLocaleString();
}

export function computeRangeStats(
  p1: DrawingAnchor,
  p2: DrawingAnchor,
  bars: OHLCVBar[],
  barStepSec: number,
  minMove: number,
  screenDx?: number,
  screenDy?: number,
): RangeMeasurementStats {
  const priceDiff = p2.price - p1.price;
  const pricePct = p1.price !== 0 ? (priceDiff / p1.price) * 100 : 0;
  const ticks = Math.round(priceDiff / Math.max(1e-9, minMove));
  const tMin = Math.min(p1.time, p2.time);
  const tMax = Math.max(p1.time, p2.time);
  const durationSec = tMax - tMin;

  let barCount = 0;
  let volumeSum = 0;
  if (bars.length > 0) {
    // Binary search for start index
    let lo = 0;
    let hi = bars.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (bars[mid].time < tMin) lo = mid + 1;
      else hi = mid - 1;
    }
    for (let i = Math.max(0, lo); i < bars.length; i++) {
      if (bars[i].time > tMax) break;
      barCount++;
      volumeSum += bars[i].volume || 0;
    }
  }
  if (barCount === 0) {
    barCount = Math.max(1, Math.round(durationSec / Math.max(1, barStepSec)));
  }

  const angleDeg =
    typeof screenDx === 'number' && typeof screenDy === 'number' && Math.hypot(screenDx, screenDy) > 1
      ? Math.round((-Math.atan2(screenDy, screenDx) * 180) / Math.PI)
      : 0;

  return {
    priceDiff,
    pricePct,
    ticks,
    barCount,
    durationSec,
    durationLabel: formatDurationCompact(durationSec),
    volumeSum,
    volumeLabel: formatCompactVolume(volumeSum),
    angleDeg,
  };
}

// Compute Magnet snap candidate (Weak = within thresholdPx; Strong = always snap to nearest OHLC)
export interface MagnetSnapResult {
  snapped: boolean;
  price: number;
  time: number;
  ohlcField?: 'open' | 'high' | 'low' | 'close';
  snappedX?: number;
  snappedY?: number;
}

export function resolveMagnetSnap(
  rawTime: number,
  rawPrice: number,
  rawY: number,
  bars: OHLCVBar[],
  effectiveMagnet: MagnetMode,
  priceToCoord: (price: number) => number | null,
  timeToCoord: (time: number) => number | null,
  weakThresholdPx = 28,
): MagnetSnapResult {
  if (effectiveMagnet === 'off' || bars.length === 0) {
    return { snapped: false, price: rawPrice, time: rawTime };
  }

  // Binary search for nearest bar to rawTime
  let lo = 0;
  let hi = bars.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (bars[mid].time < rawTime) lo = mid + 1;
    else hi = mid - 1;
  }
  const idxRight = Math.min(bars.length - 1, Math.max(0, lo));
  const idxLeft = Math.max(0, idxRight - 1);
  const nearest =
    Math.abs(bars[idxLeft].time - rawTime) <= Math.abs(bars[idxRight].time - rawTime)
      ? bars[idxLeft]
      : bars[idxRight];

  const barX = timeToCoord(nearest.time);
  const candidates: Array<{ field: 'open' | 'high' | 'low' | 'close'; price: number }> = [
    { field: 'high', price: nearest.high },
    { field: 'low', price: nearest.low },
    { field: 'open', price: nearest.open },
    { field: 'close', price: nearest.close },
  ];

  let best = candidates[0];
  let bestPxDist = Infinity;
  let bestCoordY: number | null = null;

  for (const c of candidates) {
    const cy = priceToCoord(c.price);
    if (cy === null) continue;
    const dist = Math.abs(cy - rawY);
    if (dist < bestPxDist) {
      bestPxDist = dist;
      best = c;
      bestCoordY = cy;
    }
  }

  if (bestCoordY === null) {
    return { snapped: false, price: rawPrice, time: rawTime };
  }

  if (effectiveMagnet === 'weak' && bestPxDist > weakThresholdPx) {
    return { snapped: false, price: rawPrice, time: rawTime };
  }

  return {
    snapped: true,
    price: best.price,
    time: nearest.time,
    ohlcField: best.field,
    snappedX: barX ?? undefined,
    snappedY: bestCoordY,
  };
}

// Compute Parallel Channel baseline price at arbitrary time
export function channelBaselinePriceAt(p1: DrawingAnchor, p2: DrawingAnchor, time: number): number {
  const dt = p2.time - p1.time;
  if (Math.abs(dt) < 1e-6) return p1.price;
  return p1.price + ((p2.price - p1.price) * (time - p1.time)) / dt;
}

export function getChannelPriceDelta(d: ChartDrawing, fallbackDelta: number): number {
  if (!d.p2) return fallbackDelta;
  if (d.p3) {
    const baseAtP3 = channelBaselinePriceAt(d.p1, d.p2, d.p3.time);
    return d.p3.price - baseAtP3;
  }
  return fallbackDelta;
}

// Lightweight Charts v5 ISeriesPrimitive for 100% zero-drift X/Y viewport sync + native Price & Time Axis Labels
export interface AxisBadgeItem {
  coordinate: number;
  text: string;
  backColor: string;
  textColor: string;
}

class StaticAxisView implements ISeriesPrimitiveAxisView {
  private readonly item: AxisBadgeItem;
  constructor(item: AxisBadgeItem) {
    this.item = item;
  }
  coordinate(): number {
    return this.item.coordinate;
  }
  text(): string {
    return this.item.text;
  }
  textColor(): string {
    return this.item.textColor;
  }
  backColor(): string {
    return this.item.backColor;
  }
  visible(): boolean {
    return Number.isFinite(this.item.coordinate);
  }
  tickVisible(): boolean {
    return true;
  }
}

export interface AxisSyncDataSource {
  getPriceAxisBadges: () => AxisBadgeItem[];
  getTimeAxisBadges: () => AxisBadgeItem[];
  onViewportChanged: () => void;
}

export class DrawingAxisSyncPrimitive implements ISeriesPrimitive<Time> {
  private _requestUpdate?: () => void;
  private _param?: SeriesAttachedParameter<Time>;
  private _source: AxisSyncDataSource;
  private _priceViews: StaticAxisView[] = [];
  private _timeViews: StaticAxisView[] = [];
  private _lastViewportSig = '';

  constructor(source: AxisSyncDataSource) {
    this._source = source;
  }

  public setDataSource(source: AxisSyncDataSource): void {
    this._source = source;
  }

  public requestRedraw(): void {
    this.rebuildAxisViews();
    this._requestUpdate?.();
  }

  public attached(param: SeriesAttachedParameter<Time>): void {
    this._param = param;
    this._requestUpdate = param.requestUpdate;
    this._lastViewportSig = '';
    this.rebuildAxisViews();
  }

  public detached(): void {
    this._param = undefined;
    this._requestUpdate = undefined;
    this._priceViews = [];
    this._timeViews = [];
    this._lastViewportSig = '';
  }

  private rebuildAxisViews(): void {
    this._priceViews = this._source
      .getPriceAxisBadges()
      .map((item) => new StaticAxisView(item));
    this._timeViews = this._source
      .getTimeAxisBadges()
      .map((item) => new StaticAxisView(item));
  }

  public updateAllViews(): void {
    this.rebuildAxisViews();
    if (!this._param) return;
    try {
      const pTop = this._param.series.coordinateToPrice(0);
      const pMid = this._param.series.coordinateToPrice(200);
      const vr = this._param.chart.timeScale().getVisibleLogicalRange();
      const sig = `${pTop ?? ''}|${pMid ?? ''}|${vr?.from ?? ''}|${vr?.to ?? ''}`;
      if (sig !== this._lastViewportSig) {
        this._lastViewportSig = sig;
        this._source.onViewportChanged();
      }
    } catch {
      // ignore transient scale queries during chart teardown
    }
  }

  public priceAxisViews(): readonly ISeriesPrimitiveAxisView[] {
    return this._priceViews;
  }

  public timeAxisViews(): readonly ISeriesPrimitiveAxisView[] {
    return this._timeViews;
  }
}
