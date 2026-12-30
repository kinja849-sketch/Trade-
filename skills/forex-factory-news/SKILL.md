---
name: forex-factory-news
description: Market-aware Forex Factory economic calendar and major macro news comprehension skill for StratView AI Trading Agent. Governs asset-specific currency mapping, Red-Folder high-impact blackout protection, post-news surprise directional analysis, and historical macro archive integration across backtesting, live Bar Replay, Deep Dive, and Auto-Trading.
version: 1.0.0
---

# Forex Factory Market News & Macro Comprehension Skill

## Purpose
Prevent blind technical trade execution by grounding every trade decision in **asset-specific macroeconomic news awareness** sourced from Forex Factory (`nfs.faireconomy.media` live weekly feeds, archived historical Forex Factory records, user CSV/JSON imports, and verified recurring central bank & tier-1 release schedules).

## 1. Asset-to-Currency Mapping Rules
Always evaluate news strictly for the currencies and macro drivers that directly move the traded instrument:
- **Forex Pairs (`FX_IDC:EURUSD`, `GBPUSD`, `USDJPY`, `EURJPY`, etc.)**: Track BOTH the **base currency** (first 3 letters) and the **quote currency** (last 3 letters).
  - Bullish news for the base currency = bullish tailwind for the pair.
  - Bullish news for the quote currency = bearish pressure / headwind for the pair.
- **Precious Metals (`METALS:XAUUSD`, `XAGUSD`)**: Primary macro driver is **USD** (FOMC, Non-Farm Payrolls, US CPI, Core PCE, Fed Chair Powell, US Retail Sales, Unemployment Claims). Hawkish/stronger USD data is typically bearish for Gold/Silver; dovish/softer USD data is typically bullish.
- **US Equities & Indices (`SP:SPX`, `NASDAQ:NDX`, `DJI`, `AAPL`, `NVDA`, `TSLA`, etc.)**: Primary macro driver is **USD** tier-1 releases (FOMC, CPI, NFP, GDP, ISM PMI, Powell speeches).
- **European / UK / Japanese Indices**: `XETR:DAX` -> `EUR` + `USD`; `TVC:UK100` -> `GBP` + `USD`; `TVC:NI225` -> `JPY` + `USD`.
- **Crypto (`CRYPTO:BTCUSD`, `ETHUSD`, `SOLUSD`)**: Primary liquidity macro driver is **USD** (FOMC, US CPI, NFP, Fed liquidity speeches).

## 2. Impact Folder Classification
- **High Impact (Red Folder)**: Central bank rate decisions & statements (FOMC, ECB, BOE, BOJ, RBA, BOC, SNB, RBNZ), Non-Farm Payrolls (NFP), CPI / Core CPI, Core PCE, GDP, Employment Change, Unemployment Rate, Retail Sales, ISM PMI, Central Bank Chair testimonies/speeches.
- **Medium Impact (Orange Folder)**: PPI, JOLTS, ADP Employment, Prelim UoM Consumer Sentiment, Building Permits, Trade Balance, Industrial Production, regional PMIs.
- **Low Impact (Yellow Folder)** & **Bank Holidays**: Recorded for awareness; do not block standard setups.

## 3. Mandatory Pre-Trade News Execution Logic
Before approving any technical setup that passed the trader's document/YouTube strategy rules:
1. **High-Impact Blackout Window (`-45 min` to `+30 min`)**:
   - If a **Red-Folder (High Impact)** event for the traded asset's currency is scheduled within **45 minutes ahead** or occurred within the past **30 minutes**, **BLOCK / DEFER** new entries to avoid artificial spread spikes, slippage, and liquidity stop-hunts — UNLESS the strategy's documented rules explicitly stipulate trading news releases or news breakouts.
   - Always record the exact blocking event name, currency, impact, and time delta in the AI reasoning log.
2. **Post-News Directional Macro Comprehension (`+30 min` to `+24 hours`)**:
   - When real `actual` and `forecast` figures are available from Forex Factory live/imported feeds:
     - Compare `actual` vs `forecast` using indicator polarity (e.g. higher CPI/NFP/GDP/Rate = bullish currency; higher Unemployment Rate/Claims = bearish currency).
     - Translate base vs quote currency impact into an explicit **asset macro bias** (`MACRO_TAILWIND`, `MACRO_HEADWIND`, or `NEUTRAL`) and explain how it aligns with or challenges the technical setup.
3. **Upcoming Macro Risk Awareness (`+45 min` to `+24 hours` ahead)**:
   - Even when entry is permitted (`CLEAR` or `MEDIUM_CAUTION`), explicitly report the next major upcoming Red-Folder event for the traded asset so the trader understands approaching volatility catalysts.
4. **Honest Provenance & Historical Continuity**:
   - Live/recent weeks are fetched politely from FairEconomy / Forex Factory (`ff_calendar_lastweek.json`, `ff_calendar_thisweek.json`, `ff_calendar_nextweek.json`, strictly rate-limited to <= 1 fetch per 45 minutes per feed) and archived permanently to `.data/forex-factory/calendar-archive.json`.
   - Historical multi-year backtest/replay dates outside the live feed window use verified recurring Tier-1 macro release schedules (`historical_macro_schedule`) and any user-imported Forex Factory CSV/JSON archive (`forexfactory_user_import`). Never fabricate fake `actual` vs `forecast` figures for historical schedule entries.
