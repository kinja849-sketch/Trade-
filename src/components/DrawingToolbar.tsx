import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight, Star, Trash2 } from 'lucide-react';
import type { DrawingToolType, MagnetMode } from '../types/trading';

interface ToolOption {
  id: DrawingToolType;
  label: string;
  shortcut?: string;
  icon: React.ReactNode;
}

interface ToolGroup {
  id: string;
  title: string;
  defaultTool: DrawingToolType;
  options: ToolOption[];
}

interface DrawingToolbarProps {
  activeTool: DrawingToolType;
  onSelectTool: (tool: DrawingToolType) => void;
  magnetMode: MagnetMode;
  onChangeMagnetMode: (mode: MagnetMode) => void;
  stayInDrawingMode: boolean;
  onToggleStayInDrawingMode: () => void;
  drawingsLocked: boolean;
  onToggleLockDrawings: () => void;
  drawingsHidden: boolean;
  onToggleHideDrawings: () => void;
  drawingsCount: number;
  onClearDrawings: () => void;
  favoriteTools?: DrawingToolType[];
  onToggleFavoriteTool?: (tool: DrawingToolType) => void;
  showFavoritesToolbar?: boolean;
  onToggleFavoritesToolbar?: () => void;
  darkMode: boolean;
}

/* Thin-stroke TradingView-faithful SVG icons (1.35px stroke, 24x24 viewBox) */
const iconProps = {
  width: 20,
  height: 20,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.35,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

const CrosshairSvg = () => (
  <svg {...iconProps}>
    <line x1="12" y1="3" x2="12" y2="9" />
    <line x1="12" y1="15" x2="12" y2="21" />
    <line x1="3" y1="12" x2="9" y2="12" />
    <line x1="15" y1="12" x2="21" y2="12" />
  </svg>
);

const TrendlineSvg = () => (
  <svg {...iconProps}>
    <line x1="6.5" y1="17.5" x2="17.5" y2="6.5" />
    <circle cx="5" cy="19" r="2" />
    <circle cx="19" cy="5" r="2" />
  </svg>
);

const RaySvg = () => (
  <svg {...iconProps}>
    <line x1="6.5" y1="17.5" x2="20" y2="4" />
    <circle cx="5" cy="19" r="2" />
    <circle cx="12" cy="12" r="1.7" />
  </svg>
);

const ExtendedSvg = () => (
  <svg {...iconProps}>
    <line x1="3" y1="21" x2="21" y2="3" />
    <circle cx="8" cy="16" r="1.8" />
    <circle cx="16" cy="8" r="1.8" />
  </svg>
);

const HorizontalSvg = () => (
  <svg {...iconProps}>
    <line x1="3" y1="12" x2="10" y2="12" />
    <line x1="14" y1="12" x2="21" y2="12" />
    <circle cx="12" cy="12" r="2" />
  </svg>
);

const HorizontalRaySvg = () => (
  <svg {...iconProps}>
    <line x1="7" y1="12" x2="21" y2="12" />
    <circle cx="5" cy="12" r="2" />
  </svg>
);

const VerticalSvg = () => (
  <svg {...iconProps}>
    <line x1="12" y1="3" x2="12" y2="10" />
    <line x1="12" y1="14" x2="12" y2="21" />
    <circle cx="12" cy="12" r="2" />
  </svg>
);

const ChannelSvg = () => (
  <svg {...iconProps}>
    <line x1="4" y1="14" x2="18" y2="5" />
    <line x1="6" y1="19" x2="20" y2="10" />
    <circle cx="6" cy="19" r="1.4" />
    <circle cx="18" cy="5" r="1.4" />
  </svg>
);

const FibSvg = () => (
  <svg {...iconProps}>
    <line x1="3" y1="6" x2="17" y2="6" />
    <line x1="3" y1="10" x2="21" y2="10" />
    <line x1="3" y1="14" x2="21" y2="14" />
    <line x1="7" y1="18" x2="21" y2="18" />
    <circle cx="19" cy="6" r="1.8" />
    <circle cx="5" cy="18" r="1.8" />
  </svg>
);

const FibExtSvg = () => (
  <svg {...iconProps}>
    <line x1="3" y1="6" x2="21" y2="6" strokeDasharray="2 2" />
    <line x1="3" y1="12" x2="21" y2="12" />
    <line x1="3" y1="18" x2="21" y2="18" />
    <path d="M5 17L11 7L16 14" />
  </svg>
);

const PatternSvg = () => (
  <svg {...iconProps}>
    <polyline points="5,18 9,7 14,13 19,6" />
    <polyline points="5,18 14,13 19,18" strokeDasharray="2 2" />
    <circle cx="5" cy="18" r="1.7" />
    <circle cx="9" cy="7" r="1.7" />
    <circle cx="14" cy="13" r="1.7" />
    <circle cx="19" cy="6" r="1.7" />
    <circle cx="19" cy="18" r="1.7" />
  </svg>
);

const LongPosSvg = () => (
  <svg {...iconProps}>
    <line x1="6.5" y1="6.5" x2="19.5" y2="6.5" />
    <line x1="6.5" y1="17.5" x2="19.5" y2="17.5" />
    <circle cx="4.8" cy="6.5" r="1.6" />
    <circle cx="4.8" cy="17.5" r="1.6" />
    <line x1="3.5" y1="12" x2="8.5" y2="12" strokeDasharray="1.8 1.8" />
    <line x1="15.5" y1="12" x2="20.5" y2="12" strokeDasharray="1.8 1.8" />
    <text
      x="12"
      y="14.2"
      textAnchor="middle"
      fontSize="7.4"
      fontWeight="600"
      fontFamily="Inter, system-ui, sans-serif"
      fill="currentColor"
      stroke="none"
    >
      L
    </text>
  </svg>
);

const ShortPosSvg = () => (
  <svg {...iconProps}>
    <line x1="6.5" y1="6.5" x2="19.5" y2="6.5" />
    <line x1="6.5" y1="17.5" x2="19.5" y2="17.5" />
    <circle cx="4.8" cy="6.5" r="1.6" />
    <circle cx="4.8" cy="17.5" r="1.6" />
    <line x1="3.5" y1="12" x2="8.5" y2="12" strokeDasharray="1.8 1.8" />
    <line x1="15.5" y1="12" x2="20.5" y2="12" strokeDasharray="1.8 1.8" />
    <text
      x="12"
      y="14.2"
      textAnchor="middle"
      fontSize="7.4"
      fontWeight="600"
      fontFamily="Inter, system-ui, sans-serif"
      fill="currentColor"
      stroke="none"
    >
      S
    </text>
  </svg>
);

const DateRangeSvg = () => (
  <svg {...iconProps}>
    <line x1="4" y1="5" x2="4" y2="19" />
    <line x1="20" y1="5" x2="20" y2="19" />
    <line x1="6" y1="12" x2="18" y2="12" />
    <polyline points="9,9 6,12 9,15" />
    <polyline points="15,9 18,12 15,15" />
  </svg>
);

const PriceRangeSvg = () => (
  <svg {...iconProps}>
    <line x1="5" y1="4" x2="19" y2="4" />
    <line x1="5" y1="20" x2="19" y2="20" />
    <line x1="12" y1="6" x2="12" y2="18" />
    <polyline points="9,9 12,6 15,9" />
    <polyline points="9,15 12,18 15,15" />
  </svg>
);

const PathSvg = () => (
  <svg {...iconProps}>
    <line x1="3" y1="11" x2="21" y2="11" strokeDasharray="2.5 2.5" />
    <path d="M4 17h6l6.5-10" />
  </svg>
);

const BrushSvg = () => (
  <svg {...iconProps}>
    <path d="M18.5 4.5a2 2 0 0 1 2.5 2.5l-4 4-2.5-2.5 4-4z" />
    <path d="M13 10.5c-2.8-1-5.2.8-5.7 3.6-.3 1.7-1.6 2.9-3.3 3.4 2.5 1.1 6.5.9 8.8-1.4 1.6-1.6 1.7-4.1.2-5.6z" />
  </svg>
);

const RectSvg = () => (
  <svg {...iconProps}>
    <rect x="4" y="6" width="16" height="12" rx="1" />
    <circle cx="4" cy="6" r="1.4" />
    <circle cx="20" cy="18" r="1.4" />
  </svg>
);

const CircleSvg = () => (
  <svg {...iconProps}>
    <circle cx="12" cy="12" r="7.5" />
    <circle cx="12" cy="12" r="1.2" />
  </svg>
);

const TextSvg = () => (
  <svg {...iconProps}>
    <path d="M6 6.5V5h12v1.5" />
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="9" y1="19" x2="15" y2="19" />
  </svg>
);

const MarkerSvg = () => (
  <svg {...iconProps}>
    <circle cx="12" cy="12" r="8" />
    <circle cx="9.5" cy="10" r="0.8" fill="currentColor" stroke="none" />
    <circle cx="14.5" cy="10" r="0.8" fill="currentColor" stroke="none" />
    <path d="M8.8 14.3a4 4 0 0 0 6.4 0" />
  </svg>
);

const ForecastSvg = () => (
  <svg {...iconProps}>
    <line x1="5" y1="5" x2="5" y2="19" />
    <line x1="19" y1="5" x2="19" y2="19" />
    <path d="M12 7.5l1.2 3.3 3.3 1.2-3.3 1.2L12 16.5l-1.2-3.3L7.5 12l3.3-1.2L12 7.5z" />
  </svg>
);

const RulerSvg = () => (
  <svg {...iconProps}>
    <rect x="3" y="8.5" width="18" height="7" rx="1" transform="rotate(-45 12 12)" />
    <line x1="8.8" y1="12" x2="10.4" y2="13.6" />
    <line x1="11.4" y1="9.4" x2="12.7" y2="10.7" />
    <line x1="14" y1="6.8" x2="15.6" y2="8.4" />
  </svg>
);

const ZoomSvg = () => (
  <svg {...iconProps}>
    <circle cx="10.5" cy="10.5" r="6" />
    <line x1="15" y1="15" x2="20" y2="20" />
    <line x1="10.5" y1="8" x2="10.5" y2="13" />
    <line x1="8" y1="10.5" x2="13" y2="10.5" />
  </svg>
);

const MagnetSvg = () => (
  <svg {...iconProps}>
    <path d="M7 5v7a5 5 0 0 0 10 0V5" />
    <line x1="7" y1="5" x2="10" y2="5" />
    <line x1="14" y1="5" x2="17" y2="5" />
    <line x1="10" y1="5" x2="10" y2="12" />
    <line x1="14" y1="5" x2="14" y2="12" />
    <path d="M10 12a2 2 0 0 0 4 0" />
    <line x1="7" y1="8.5" x2="10" y2="8.5" />
    <line x1="14" y1="8.5" x2="17" y2="8.5" />
  </svg>
);

const StayDrawingSvg = () => (
  <svg {...iconProps}>
    <path d="M13.5 4.2l3.3 3.3L7.6 16.7H4.3v-3.3L13.5 4.2z" />
    <line x1="11.6" y1="6.1" x2="14.9" y2="9.4" />
    <rect x="13" y="14.5" width="7" height="5.5" rx="1" />
    <path d="M14.7 14.5v-1.3a1.9 1.9 0 0 1 3.7-.7" />
    <circle cx="16.5" cy="17.3" r="0.7" fill="currentColor" stroke="none" />
  </svg>
);

const LockAllSvg = ({ locked }: { locked: boolean }) => (
  <svg {...iconProps}>
    <rect x="5" y="11" width="14" height="9" rx="1.8" />
    {locked ? (
      <path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3" />
    ) : (
      <path d="M8.5 11V8a3.5 3.5 0 0 1 6.7-1.4" />
    )}
    <circle cx="12" cy="15.5" r="1.2" fill="currentColor" stroke="none" />
  </svg>
);

const EyeSvg = ({ hidden }: { hidden: boolean }) => (
  <svg {...iconProps}>
    <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z" />
    <circle cx="12" cy="12" r="2.7" />
    {hidden && <line x1="4" y1="20" x2="20" y2="4" />}
  </svg>
);

const CrossLineSvg = () => (
  <svg {...iconProps}>
    <line x1="3" y1="12" x2="21" y2="12" />
    <line x1="12" y1="3" x2="12" y2="21" />
    <circle cx="12" cy="12" r="2" />
  </svg>
);

const InfoLineSvg = () => (
  <svg {...iconProps}>
    <line x1="5" y1="18" x2="18" y2="7" />
    <rect x="9" y="3.5" width="9" height="4.5" rx="1" />
    <circle cx="5" cy="18" r="1.6" />
    <circle cx="18" cy="7" r="1.6" />
  </svg>
);

const ArrowLineSvg = () => (
  <svg {...iconProps}>
    <line x1="5" y1="19" x2="19" y2="5" />
    <polyline points="12,5 19,5 19,12" />
  </svg>
);

const HighlighterSvg = () => (
  <svg {...iconProps}>
    <path d="M9 17l-4 2 2-4 9.5-9.5a2 2 0 0 1 2.8 2.8L9 17z" />
    <line x1="14" y1="7" x2="17" y2="10" />
    <line x1="4" y1="20" x2="20" y2="20" strokeWidth="2" />
  </svg>
);

const CalloutSvg = () => (
  <svg {...iconProps}>
    <path d="M5 5h14a1.5 1.5 0 0 1 1.5 1.5v7A1.5 1.5 0 0 1 19 15H10l-4.5 4v-4H5A1.5 1.5 0 0 1 3.5 13.5v-7A1.5 1.5 0 0 1 5 5z" />
  </svg>
);

const PriceLabelSvg = () => (
  <svg {...iconProps}>
    <path d="M4 12l4.5-5H20v10H8.5L4 12z" />
    <circle cx="9.5" cy="12" r="1" fill="currentColor" stroke="none" />
  </svg>
);

const TOOL_GROUPS: ToolGroup[] = [
  {
    id: 'cursors',
    title: 'Cursors',
    defaultTool: 'cursor',
    options: [{ id: 'cursor', label: 'Crosshair', icon: <CrosshairSvg /> }],
  },
  {
    id: 'trendlines',
    title: 'Trend Line Tools',
    defaultTool: 'trendline',
    options: [
      { id: 'trendline', label: 'Trend Line', shortcut: 'Alt+T', icon: <TrendlineSvg /> },
      { id: 'ray', label: 'Ray', icon: <RaySvg /> },
      { id: 'info_line', label: 'Info Line', icon: <InfoLineSvg /> },
      { id: 'extended', label: 'Extended Line', icon: <ExtendedSvg /> },
      { id: 'horizontal', label: 'Horizontal Line', shortcut: 'Alt+H', icon: <HorizontalSvg /> },
      { id: 'horizontal_ray', label: 'Horizontal Ray', shortcut: 'Alt+J', icon: <HorizontalRaySvg /> },
      { id: 'vertical', label: 'Vertical Line', shortcut: 'Alt+V', icon: <VerticalSvg /> },
      { id: 'cross_line', label: 'Cross Line', shortcut: 'Alt+C', icon: <CrossLineSvg /> },
      { id: 'channel', label: 'Parallel Channel', icon: <ChannelSvg /> },
    ],
  },
  {
    id: 'fib',
    title: 'Gann and Fibonacci Tools',
    defaultTool: 'fib',
    options: [
      { id: 'fib', label: 'Fib Retracement', shortcut: 'Alt+F', icon: <FibSvg /> },
      { id: 'fib_ext', label: 'Trend-Based Fib Extension', icon: <FibExtSvg /> },
    ],
  },
  {
    id: 'patterns',
    title: 'Patterns',
    defaultTool: 'pattern',
    options: [{ id: 'pattern', label: 'XABCD Pattern', icon: <PatternSvg /> }],
  },
  {
    id: 'prediction',
    title: 'Projection & Measurement',
    defaultTool: 'long_pos',
    options: [
      { id: 'long_pos', label: 'Long Position', icon: <LongPosSvg /> },
      { id: 'short_pos', label: 'Short Position', icon: <ShortPosSvg /> },
      { id: 'date_range', label: 'Date Range', icon: <DateRangeSvg /> },
      { id: 'price_range', label: 'Price Range', icon: <PriceRangeSvg /> },
      { id: 'date_price_range', label: 'Date and Price Range', icon: <ForecastSvg /> },
    ],
  },
  {
    id: 'brush',
    title: 'Geometric Shapes',
    defaultTool: 'brush',
    options: [
      { id: 'brush', label: 'Brush', icon: <BrushSvg /> },
      { id: 'highlighter', label: 'Highlighter', icon: <HighlighterSvg /> },
      { id: 'arrow', label: 'Arrow', icon: <ArrowLineSvg /> },
      { id: 'rect', label: 'Rectangle', icon: <RectSvg /> },
      { id: 'circle', label: 'Circle / Zone', icon: <CircleSvg /> },
      { id: 'path', label: 'Path', icon: <PathSvg /> },
    ],
  },
  {
    id: 'text',
    title: 'Annotation Tools',
    defaultTool: 'text',
    options: [
      { id: 'text', label: 'Text', icon: <TextSvg /> },
      { id: 'callout', label: 'Callout', icon: <CalloutSvg /> },
      { id: 'price_label', label: 'Price Label', icon: <PriceLabelSvg /> },
    ],
  },
  {
    id: 'icons',
    title: 'Icons',
    defaultTool: 'marker',
    options: [{ id: 'marker', label: 'Marker / Icon', icon: <MarkerSvg /> }],
  },
];

export function renderDrawingToolIcon(tool: DrawingToolType): React.ReactNode {
  if (tool === 'ruler') return <RulerSvg />;
  if (tool === 'zoom') return <ZoomSvg />;
  if (tool === 'date_price_range') return <ForecastSvg />;
  for (const group of TOOL_GROUPS) {
    const found = group.options.find((o) => o.id === tool);
    if (found) return found.icon;
  }
  return <TrendlineSvg />;
}

export const DrawingToolbar: React.FC<DrawingToolbarProps> = ({
  activeTool,
  onSelectTool,
  magnetMode,
  onChangeMagnetMode,
  stayInDrawingMode,
  onToggleStayInDrawingMode,
  drawingsLocked,
  onToggleLockDrawings,
  drawingsHidden,
  onToggleHideDrawings,
  drawingsCount,
  onClearDrawings,
  favoriteTools = [],
  onToggleFavoriteTool,
  showFavoritesToolbar = false,
  onToggleFavoritesToolbar,
  darkMode,
}) => {
  const [selectedByGroup, setSelectedByGroup] = useState<Record<string, DrawingToolType>>(() =>
    Object.fromEntries(TOOL_GROUPS.map((g) => [g.id, g.defaultTool])),
  );
  const [openMenu, setOpenMenu] = useState<{ groupId: string; top: number; left: number } | null>(null);
  const [lastActiveMagnet, setLastActiveMagnet] = useState<'weak' | 'strong'>('weak');
  const [magnetMenuPos, setMagnetMenuPos] = useState<{ top: number; left: number } | null>(null);
  const asideRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (magnetMode === 'weak' || magnetMode === 'strong') {
      setLastActiveMagnet(magnetMode);
    }
  }, [magnetMode]);

  useEffect(() => {
    const matched = TOOL_GROUPS.find((g) => g.options.some((o) => o.id === activeTool));
    if (matched) {
      setSelectedByGroup((prev) => ({ ...prev, [matched.id]: activeTool }));
    }
  }, [activeTool]);

  useEffect(() => {
    if (!openMenu && !magnetMenuPos) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (asideRef.current && !asideRef.current.contains(target)) {
        setOpenMenu(null);
        setMagnetMenuPos(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setMagnetMenuPos(null);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [openMenu, magnetMenuPos]);

  const btnBase = (isActive: boolean) =>
    `relative flex h-[36px] w-[38px] shrink-0 items-center justify-center rounded-[6px] transition-colors cursor-pointer ${
      isActive
        ? darkMode
          ? 'bg-[#2A2E39] text-[#2962FF]'
          : 'bg-[#F0F3FA] text-[#2962FF]'
        : darkMode
          ? 'text-[#B2B5BE] hover:bg-[#2A2E39] hover:text-white'
          : 'text-[#131722] hover:bg-[#F0F3FA]'
    }`;

  const dividerClass = `my-1.5 h-px w-6 shrink-0 ${darkMode ? 'bg-[#2A2E39]' : 'bg-[#EBEBEB]'}`;

  const activeGroup = openMenu ? TOOL_GROUPS.find((g) => g.id === openMenu.groupId) : null;

  return (
    <aside
      ref={asideRef}
      aria-label="Drawing Tools"
      className={`relative z-30 flex h-full w-[52px] shrink-0 flex-col items-center py-1.5 select-none ${
        darkMode ? 'bg-[#131722]' : 'bg-white'
      }`}
    >
      {/* Scrollable icon rail — TradingView 52px wide rail with 36px buttons */}
      <div className="flex w-full flex-1 flex-col items-center gap-0.5 overflow-y-auto overflow-x-hidden pb-2 no-scrollbar">
        {TOOL_GROUPS.map((group) => {
          const currentToolId = selectedByGroup[group.id] ?? group.defaultTool;
          const currentOption = group.options.find((o) => o.id === currentToolId) ?? group.options[0];
          const isGroupActive = group.options.some((o) => o.id === activeTool);
          const hasFlyout = group.options.length > 1;

          return (
            <div key={group.id} className="group relative flex w-full items-center justify-center">
              <button
                type="button"
                title={currentOption.label}
                aria-label={currentOption.label}
                onClick={() => {
                  onSelectTool(currentOption.id);
                  if (hasFlyout && openMenu?.groupId === group.id) {
                    setOpenMenu(null);
                  }
                }}
                className={btnBase(isGroupActive)}
              >
                {currentOption.icon}
              </button>
              {hasFlyout && (
                <button
                  type="button"
                  aria-label={`More ${currentOption.label} tools`}
                  title={`${group.title}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    const rect = e.currentTarget.getBoundingClientRect();
                    setOpenMenu((prev) =>
                      prev?.groupId === group.id
                        ? null
                        : { groupId: group.id, top: Math.min(rect.top - 12, window.innerHeight - 320), left: rect.right + 4 },
                    );
                  }}
                  className={`absolute right-[1px] top-1/2 -translate-y-1/2 flex h-7 w-[11px] items-center justify-center rounded-sm transition-opacity cursor-pointer ${
                    openMenu?.groupId === group.id || isGroupActive
                      ? 'opacity-100'
                      : 'opacity-0 group-hover:opacity-100'
                  } ${darkMode ? 'text-[#787B86] hover:bg-[#2A2E39] hover:text-white' : 'text-[#787B86] hover:bg-[#F0F3FA] hover:text-[#131722]'}`}
                >
                  <ChevronRight className="h-2.5 w-2.5 stroke-[2.2]" />
                </button>
              )}
            </div>
          );
        })}

        <div className={dividerClass} />

        {/* Utility / Measurement section */}
        <button
          type="button"
          title="Date and Price Range"
          aria-label="Date and Price Range"
          onClick={() => onSelectTool('date_price_range')}
          className={btnBase(activeTool === 'date_price_range')}
        >
          <ForecastSvg />
        </button>
        <button
          type="button"
          title="Measure (Shift+Click or Ruler — temporary measurement)"
          aria-label="Measure (Ruler)"
          onClick={() => onSelectTool('ruler')}
          className={btnBase(activeTool === 'ruler')}
        >
          <RulerSvg />
        </button>
        <button
          type="button"
          title="Zoom In (click chart to zoom, Shift+Click to zoom out)"
          aria-label="Zoom In"
          onClick={() => onSelectTool(activeTool === 'zoom' ? 'cursor' : 'zoom')}
          className={btnBase(activeTool === 'zoom')}
        >
          <ZoomSvg />
        </button>

        <div className={dividerClass} />

        {/* Mode toggles: Weak/Strong Magnet, Stay in Drawing Mode, Lock All, Hide All (Eye), Remove */}
        <div className="group relative flex w-full items-center justify-center">
          <button
            type="button"
            title={
              magnetMode === 'strong'
                ? 'Strong Magnet: Always snaps to OHLC (Hold Ctrl/Cmd to temporarily toggle)'
                : magnetMode === 'weak'
                  ? 'Weak Magnet: Snaps near OHLC (Hold Ctrl/Cmd to temporarily toggle)'
                  : 'Magnet Mode: Off (Click to enable, or hold Ctrl/Cmd while drawing)'
            }
            aria-label="Magnet Mode"
            onClick={() => {
              onChangeMagnetMode(magnetMode === 'off' ? lastActiveMagnet : 'off');
              setMagnetMenuPos(null);
            }}
            className={btnBase(magnetMode !== 'off')}
          >
            <MagnetSvg />
            {magnetMode === 'strong' && (
              <span className="absolute bottom-[3px] right-[4px] text-[8px] font-bold leading-none text-[#2962FF]">
                S
              </span>
            )}
          </button>
          <button
            type="button"
            aria-label="Choose Magnet Mode (Weak / Strong)"
            title="Weak / Strong Magnet"
            onClick={(e) => {
              e.stopPropagation();
              const rect = e.currentTarget.getBoundingClientRect();
              setOpenMenu(null);
              setMagnetMenuPos((prev) =>
                prev
                  ? null
                  : { top: Math.min(rect.top - 12, window.innerHeight - 130), left: rect.right + 4 },
              );
            }}
            className={`absolute right-[1px] top-1/2 -translate-y-1/2 flex h-7 w-[11px] items-center justify-center rounded-sm transition-opacity cursor-pointer ${
              magnetMenuPos || magnetMode !== 'off'
                ? 'opacity-100'
                : 'opacity-0 group-hover:opacity-100'
            } ${darkMode ? 'text-[#787B86] hover:bg-[#2A2E39] hover:text-white' : 'text-[#787B86] hover:bg-[#F0F3FA] hover:text-[#131722]'}`}
          >
            <ChevronRight className="h-2.5 w-2.5 stroke-[2.2]" />
          </button>
        </div>
        <button
          type="button"
          title={stayInDrawingMode ? 'Stay in Drawing Mode: On' : 'Stay in Drawing Mode: Off'}
          aria-label="Stay in Drawing Mode"
          onClick={onToggleStayInDrawingMode}
          className={btnBase(stayInDrawingMode)}
        >
          <StayDrawingSvg />
        </button>
        <button
          type="button"
          title={drawingsLocked ? 'Unlock All Drawings' : 'Lock All Drawings'}
          aria-label={drawingsLocked ? 'Unlock All Drawings' : 'Lock All Drawings'}
          onClick={onToggleLockDrawings}
          className={btnBase(drawingsLocked)}
        >
          <LockAllSvg locked={drawingsLocked} />
        </button>
        <button
          type="button"
          title={drawingsHidden ? 'Show All Drawings' : 'Hide All Drawings'}
          aria-label={drawingsHidden ? 'Show All Drawings' : 'Hide All Drawings'}
          onClick={onToggleHideDrawings}
          className={btnBase(drawingsHidden)}
        >
          <EyeSvg hidden={drawingsHidden} />
        </button>

        <div className={dividerClass} />

        <button
          type="button"
          title={drawingsCount > 0 ? `Remove All Drawings (${drawingsCount})` : 'Remove All Drawings'}
          aria-label="Remove All Drawings"
          disabled={drawingsCount === 0}
          onClick={onClearDrawings}
          className={`flex h-[36px] w-[38px] shrink-0 items-center justify-center rounded-[6px] transition-colors ${
            drawingsCount === 0
              ? darkMode
                ? 'cursor-not-allowed text-[#434651]'
                : 'cursor-not-allowed text-[#B2B5BE]'
              : darkMode
                ? 'text-[#B2B5BE] hover:bg-[#F23645]/15 hover:text-[#F23645] cursor-pointer'
                : 'text-[#131722] hover:bg-[#F23645]/10 hover:text-[#F23645] cursor-pointer'
          }`}
        >
          <Trash2 className="h-[17px] w-[17px] stroke-[1.45]" />
        </button>
      </div>

      {/* Bottom Pinned Favorites Floating Toolbar Toggle (TradingView Star) */}
      {onToggleFavoritesToolbar && (
        <div className="pt-1 border-t border-[#EBEBEB] dark:border-[#2A2E39] w-full flex justify-center shrink-0">
          <button
            type="button"
            onClick={onToggleFavoritesToolbar}
            title={showFavoritesToolbar ? 'Hide Favorite Drawing Tools Toolbar' : 'Show Favorite Drawing Tools Toolbar'}
            aria-label="Toggle Favorite Drawing Tools"
            className={btnBase(showFavoritesToolbar)}
          >
            <Star
              className={`h-[17px] w-[17px] stroke-[1.5] ${
                showFavoritesToolbar ? 'fill-[#F59E0B] text-[#F59E0B]' : ''
              }`}
            />
          </button>
        </div>
      )}

      {/* Magnet Mode Flyout (Weak vs Strong Magnet) */}
      {magnetMenuPos && (
        <div
          style={{ top: magnetMenuPos.top, left: magnetMenuPos.left }}
          className={`fixed z-50 min-w-[196px] rounded-md border py-1.5 shadow-xl ${
            darkMode
              ? 'border-[#2A2E39] bg-[#1E222D] text-[#D1D4DC]'
              : 'border-[#E0E3EB] bg-white text-[#131722]'
          }`}
        >
          <div className="px-3 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#787B86]">
            Magnet Mode
          </div>
          {(
            [
              ['weak', 'Weak Magnet', 'Snap near OHLC'],
              ['strong', 'Strong Magnet', 'Always snap OHLC'],
              ['off', 'Magnet Off', 'Free placement'],
            ] as const
          ).map(([id, title, sub]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                onChangeMagnetMode(id);
                setMagnetMenuPos(null);
              }}
              className={`w-full px-3 py-1.5 text-left flex items-center justify-between gap-2 text-[12.5px] cursor-pointer ${
                magnetMode === id
                  ? darkMode
                    ? 'bg-[#2962FF]/20 text-white font-medium'
                    : 'bg-[#F0F3FA] text-[#2962FF] font-medium'
                  : darkMode
                    ? 'hover:bg-[#2A2E39]'
                    : 'hover:bg-[#F0F3FA]'
              }`}
            >
              <span>{title}</span>
              <span className="text-[10.5px] text-[#787B86]">{sub}</span>
            </button>
          ))}
        </div>
      )}

      {/* Flyout submenu rendered with fixed coordinates so it never clips inside scroll container */}
      {openMenu && activeGroup && (
        <div
          style={{ top: openMenu.top, left: openMenu.left }}
          className={`fixed z-50 min-w-[238px] rounded-md border py-1.5 shadow-xl ${
            darkMode
              ? 'border-[#2A2E39] bg-[#1E222D] text-[#D1D4DC]'
              : 'border-[#E0E3EB] bg-white text-[#131722]'
          }`}
        >
          <div className="px-3 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#787B86]">
            {activeGroup.title}
          </div>
          {activeGroup.options.map((opt) => {
            const isSel = opt.id === activeTool;
            const isFav = favoriteTools.includes(opt.id);
            return (
              <div
                key={opt.id}
                className={`group/opt flex w-full items-center justify-between gap-2 px-2 py-1 text-[13px] transition-colors ${
                  isSel
                    ? darkMode
                      ? 'bg-[#2962FF]/20 text-white'
                      : 'bg-[#F0F3FA] text-[#2962FF]'
                    : darkMode
                      ? 'hover:bg-[#2A2E39]'
                      : 'hover:bg-[#F0F3FA]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedByGroup((prev) => ({ ...prev, [activeGroup.id]: opt.id }));
                    onSelectTool(opt.id);
                    setOpenMenu(null);
                  }}
                  className="flex flex-1 items-center justify-between gap-2 text-left px-1 py-0.5 cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <span className="flex h-5 w-5 items-center justify-center">{opt.icon}</span>
                    <span>{opt.label}</span>
                  </span>
                  {opt.shortcut && (
                    <span className="text-[11px] text-[#787B86]">{opt.shortcut}</span>
                  )}
                </button>
                {onToggleFavoriteTool && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavoriteTool(opt.id);
                    }}
                    title={isFav ? 'Remove from favorites' : 'Add to favorites'}
                    className={`p-1 rounded transition-opacity cursor-pointer ${
                      isFav ? 'opacity-100 text-[#F59E0B]' : 'opacity-0 group-hover/opt:opacity-100 text-[#787B86] hover:text-[#F59E0B]'
                    }`}
                  >
                    <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-[#F59E0B]' : ''}`} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
};
