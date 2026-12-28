# Project Status Ledger (`trade-me--main`)

Last updated: 2026-12-28

## Current Task
- **Task ID**: STEP-5-TRADINGVIEW-FREE-INDICATORS-LIBRARY
- **Objective**: Add the full suite of TradingView free indicators (Built-In Technicals + Free Open-Source Community Scripts) with faithful math, native Lightweight Charts v5 multi-pane oscillator rendering, interactive parameter/source editing, and viewable open-source Pine Script v6 source code.
- **Current phase/gate**: G6/G7/G9 (Production build, server bundle, and 80/80 automated indicator math + session box + Pine v6 verification)
- **Status**: `VERIFIED`

## What Was Delivered (STEP-5)
1. **Shared 80-Indicator TradingView Math Engine & Open-Source Pine v6 Catalog (`src/lib/indicatorsLibrary.ts`)**:
   - **64 Free Built-In Technicals**:
     - Moving Averages (14): SMA, EMA, WMA, SMMA/RMA, HMA, DEMA, TEMA, VWMA, ALMA, KAMA, LSMA, McGinley Dynamic, MA Cross, Moving Average Ribbon
     - Trend & Support/Resistance (11): Supertrend, Ichimoku Cloud, Parabolic SAR, Williams Alligator, Linear Regression Channel, Pivot Points Standard, Zig Zag, ADX/DMI, Aroon, Vortex Indicator, Coppock Curve
     - Momentum & Oscillators (18): RSI (with RSI-MA), MACD (4-color histogram), Stochastic, Stochastic RSI, CCI, Williams %R, Momentum, ROC, Awesome Oscillator, Ultimate Oscillator, TRIX, True Strength Index, CMO, Fisher Transform, Know Sure Thing (KST), Detrended Price Oscillator, Balance of Power, Bull Bear Power (Elder Ray)
     - Volatility (10): Bollinger Bands, Bollinger Bands %B, Bollinger BandWidth, Keltner Channels, Donchian Channels, MA Envelopes, ATR, Standard Deviation, Historical Volatility, Choppiness Index
     - Volume (10): VWAP (+ ±σ bands), OBV, Accumulation/Distribution, Chaikin Money Flow, Money Flow Index, Price Volume Trend, Ease of Movement, Elder's Force Index, Volume Oscillator, Chaikin Oscillator
     - Sessions & Daily Levels (1): Previous Day High / Low / Open (PDH / PDL / PDO / PD 50%)
   - **16 Free Open-Source Community Scripts**:
     - Sessions & Ranges (4): **Asian Session Range [FXN]** (shaded box, 50% equilibrium, pip range badge, extended `AH`/`AL` horizontal rays into London/NY, configurable UTC start/end & extend hours), **Sessions (Asian / London / New York) [LuxAlgo]** (DST-aware boxes + midlines), **ICT Killzones & Pivots** (Asia KZ, London KZ, NY AM KZ, London Close KZ), **Opening Range Breakout (ORB)** (configurable NY open & duration + extended H/M/L).
     - Momentum / Trend / Volatility (12): Squeeze Momentum Indicator [LazyBear], WaveTrend Oscillator [LazyBear], CM_Williams_Vix_Fix [ChrisMoody], SSL Channel [ErwinBeckers], HalfTrend [Everget], UT Bot Alerts [QuantNomad], Chandelier Exit [Everget], Hull Suite [InSilico], Coral Trend Indicator [LazyBear], Waddah Attar Explosion [LazyBear], QQE Mod [Mihkel00], Pivot Points High Low.
2. **Native Multi-Pane Chart Rendering (`src/components/TradingViewChart.tsx`)**:
   - Uses `lightweight-charts` v5.4.0 native panes (`chart.addPane()`, `pane.setStretchFactor()`, `chart.paneSize()`) so all 42 oscillator/volume/volatility sub-pane indicators render in real, synchronized lower panes with dashed reference bands (70/50/30, 80/20, ±100, 0-line, ±60/±53, etc.), 4-color histograms, squeeze dots, and TradingView-style floating sub-pane legends showing hovered values + eye/settings/remove controls.
   - Clipped SVG session boxes, zones, and right-axis price badge strictly to Pane 0 height (`paneSize(0).height`).
3. **TradingView-Style Indicators Modal, Exact Row Format & Dedicated Indicator Settings Dialog (`src/components/IndicatorsModal.tsx`, `src/components/IndicatorSettingsModal.tsx`, `src/components/BottomTradingDock.tsx`, `src/App.tsx`)**:
   - Exact TradingView `COMMUNITY` / `TECHNICALS` grouped row layout matching reference screenshot (`★` favorite star, script title e.g. `FXN - Asian Session Range`, blue author handle e.g. `RobMinty`, boosts count `17.9 K`, `{}` source code button, and Read-More document icon with soft blue hover pill).
   - Dedicated TradingView-exact `IndicatorSettingsModal` (`Inputs | Style | Visibility` underline tabs, `Defaults v` reset menu, `Cancel` / `Ok`) replicating `FXN - Asian Session Range` Style tab (`Asian / London / New York Session Background Color` unchecked by default + `Fill Asian / London / New York Range Color` checked by default with indented `Color 0` alpha-checkerboard swatches + opacity slider, live preview on chart, and Cancel revert).
4. **Unified Backend Endpoint (`server/marketData.ts`)**:
   - Wired `computeCustomIndicators` directly to `computeAllCustomStudies` in `src/lib/indicatorsLibrary.ts` eliminating duplicated indicator math.

## Previous Task
- **Task ID**: STEP-4-TRADINGVIEW-REPLICATION-AND-FULL-HISTORY
- **Objective**: Perform a live deep dive into TradingView Supercharts, replicate its UI/UX design, layout geometry, drawing suite, controls, and interactions faithfully (without the TradingView emblem), and eliminate the 2026 chart history cutoff across all markets and timeframes with real multi-decade history and infinite scroll-left backloading.
- **Current phase/gate**: G6/G7/G9 (Production build, server compilation, live historical API verification across all asset classes, datafeed compliance, and prior Chrome DevTools visual inspection verified; final post-polish visual reload in user's browser ready at `http://localhost:3000`)
- **Status**: `VERIFIED` (backend deep-history engine, infinite scroll-left backfill, frontend production build, live server on `http://localhost:3000`, and TradingView UI replication verified; post-polish Light/Dark toggle re-render verified by code + build, browser re-check skipped due to browser permission timeout)

## Root Causes Diagnosed & Resolved
1. **2026 Daily History Cutoff**:
   - `server/marketData.ts` previously queried TwelveData first with `apikey=demo` and hardcoded `outputsize: 360` on `1d` (returning only Jan–Dec 2026) and accepted the result without fetching deeper history.
   - Rebuilt `getTwoMonthBars` / `getFullHistoryBars` to prioritize multi-decade Yahoo Finance (`period1 = -631152000` / 1950), stitch official Frankfurter ECB daily rates (`1999-01-04` onward) onto Forex pairs (`EURUSD` now spans `1999-01-04 .. 2026-12-28`, 7,242 daily bars; Weekly & Monthly also back to 1999), and use `data-api.binance.vision` + Yahoo for Crypto (`BTCUSD` `2014-09-17 .. 2026-12-28` daily; `1h` paginated back to 2017 via `before=` cursor).
2. **Corrupted Intraday Saturday FX Spikes**:
   - TwelveData `demo` emitted phantom Saturday Dec 26, 2026 FX candles with 100-pip wicks; `sanitizeCandleBars` previously only dropped *flat* Saturday bars.
   - Updated `sanitizeCandleBars` to drop all weekend intraday bars for non-crypto markets and routed FX/Stocks/Metals/Futures intraday through clean Yahoo Finance (`730d` hourly = 17,192 clean EURUSD bars with `satBars=0`, `maxRng=1.39%`).
3. **Bogus `0` Volume Badge & Dashed Line on Right Price Axis**:
   - `HistogramSeries` defaulted to `priceLineVisible: true, lastValueVisible: true`, painting a green/red `0` badge and zero-line across forex charts.
   - Set `priceLineVisible: false, lastValueVisible: false` and suppressed volume plotting when all bars report `0` volume.
4. **`All` Range Zoom Cutoff & Light/Dark Toggle Blank Canvas**:
   - `minBarSpacing: 1.5` prevented `fitContent()` (`All`) from zooming past ~700 bars (~2.7 years); lowered to `0.05` so `All` fits all 28–76 years on screen.
   - Added `chartInstanceVersion` dependency to the data-population effect so toggling Dark/Light theme or appearance settings immediately rehydrates series data without ever rendering a blank canvas.
5. **TradingView Supercharts UI/UX Replication (No Emblem)**:
   - Replicated live-measured TradingView Supercharts geometry: `4px` `#EBEBEB` / `#2A2E39` workspace gutter, `38px` top toolbar with `52px` left menu alignment and rounded Symbol Search pill, `52px` left drawing toolbar with categorized flyouts, favorite stars & floating favorites toolbar, circular currency-flag/asset `SymbolBadge` icons, stacked `68×34px` SELL/BUY quick-order boxes with superscript pipettes & pip spread, collapsible interactive indicator legend, two-line current-price + bar-close countdown pill on the right price scale, bottom-right price-scale settings gear menu (`Auto`, `Log`, `%`, `Invert`, `Countdown`, `Buy/Sell`), right-click chart context menu, floating drawing properties toolbar (colors, width `1–4px`, solid/dashed/dotted, clone, lock, delete), `38px` bottom range & clickable timezone picker bar, `300px` 4-column Watchlist (`Symbol | Last | Chg | Chg%`) + Symbol Details card, `45px` far-right icon rail, Baseline chart style, and TradingView keyboard shortcuts (`Alt+T/H/J/V/C/F/L/I`, `Ctrl+K`, `Ctrl+Z/Y`).

## Changed Files
- `src/types/trading.ts`
- `server/marketData.ts`
- `server.ts`
- `src/index.css`
- `src/components/SymbolBadge.tsx` (new)
- `src/components/TradingViewChart.tsx`
- `src/components/DrawingToolbar.tsx`
- `src/components/WatchlistAlertsDock.tsx`
- `src/components/RightIconRail.tsx`
- `src/components/SymbolSearchModal.tsx`
- `src/components/IndicatorsModal.tsx`
- `src/App.tsx`

## Verified Commands and Actual Results
- `npm run build` (`vite build`): exit code `0`, `1815 modules transformed`, built `dist/` cleanly in `2.87s`.
- `npx esbuild server.ts --bundle --platform=node --format=esm --packages=external --outfile=NUL`: exit code `0`.
- Live server (`http://localhost:3000`, production build, running outside sandbox):
  - `FX_IDC:EURUSD [1D]`: `7,242` bars (`1999-01-04` .. `2026-12-28`, `Yahoo + ECB`, `satBars=0`)
  - `FX_IDC:EURUSD [1W]`: `1,456` bars (`1999-01-04` .. `2026-12-28`, `Yahoo + ECB`)
  - `FX_IDC:EURUSD [1M]`: `333` bars (`1999-01-01` .. `2026-12-01`, `Yahoo + ECB`)
  - `FX_IDC:EURUSD [60]`: `17,192` bars (`2024-03-12` .. `2026-12-28`, `Yahoo Finance`, `satBars=0`, `maxRng=1.39%`)
  - `FX_IDC:USDJPY [1D]`: `7,820` bars (`1996-10-30` .. `2026-12-28`, `Yahoo Finance`)
  - `SP:SPX [1D]`: `19,368` bars (`1950-01-03` .. `2026-12-24`, `Yahoo Finance`)
  - `NASDAQ:AAPL [1D]`: `11,602` bars (`1980-12-12` .. `2026-12-24`, `Yahoo Finance`)
  - `METALS:XAUUSD [1D]`: `6,607` bars (`2000-08-30` .. `2026-12-28`, `Yahoo Finance`)
  - `CRYPTO:BTCUSD [1D]`: `4,486` bars (`2014-09-17` .. `2026-12-28`, `Binance` + Yahoo)
  - `CRYPTO:BTCUSD [60]` + `before=` backfill: `8,000` initial bars + `5,000` backfilled bars (`hasMore=true` back to 2017)
- Known limitation: `npm run lint` (`tsc --noEmit`) cannot execute in this workspace because `node_modules/@typescript/typescript-win32-x64/lib/tsc.exe` is absent from the unzipped `node_modules` directory; full bundling and syntax validation were verified via `vite build` and `esbuild`.
