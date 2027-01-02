import type { BacktestResult, ReplaySessionSummary } from '../types/trading';

function fmtUtc(sec?: number | null): string {
  if (!sec || !Number.isFinite(sec)) return 'N/A';
  return new Date(sec * 1000).toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

function fmtSignedDollar(val: number): string {
  const n = Number.isFinite(val) ? val : 0;
  return n >= 0 ? `+$${n.toFixed(2)}` : `-$${Math.abs(n).toFixed(2)}`;
}

function fmtSignedPct(val: number): string {
  const n = Number.isFinite(val) ? val : 0;
  return n >= 0 ? `+${n.toFixed(2)}%` : `${n.toFixed(2)}%`;
}

export function buildExecutionLogFilename(prefix: string, symbol: string, timeframe?: string): string {
  const cleanSym = (symbol.includes(':') ? symbol.split(':')[1] : symbol).replace(/[^A-Za-z0-9_-]/g, '');
  const cleanTf = (timeframe || 'tf').replace(/[^A-Za-z0-9_-]/g, '');
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  return `${prefix}-${cleanSym}-${cleanTf}-${stamp}.log`;
}

export function formatBacktestExecutionLog(result: BacktestResult): string {
  const sep = '='.repeat(88);
  const subSep = '-'.repeat(88);
  const lines: string[] = [];

  const startCap = result.configUsed?.initialCapital ?? result.initialCapital;
  const riskPct = result.configUsed?.riskPerTradePct ?? result.assumptions?.riskPerTradePct;

  lines.push(sep);
  lines.push(`STRATVIEW TRADE EXECUTION LOG — HISTORICAL BACKTEST`);
  lines.push(sep);
  lines.push(`Generated At        : ${result.createdAt || new Date().toISOString()}`);
  lines.push(`Run ID              : ${result.id}`);
  lines.push(`Strategy            : ${result.strategyName} (v${result.strategyVersion ?? 1})`);
  lines.push(`Instrument / TF     : ${result.symbol} · ${result.timeframe.toUpperCase()}`);
  if (result.timeframeHierarchy) {
    lines.push(
      `MTF Hierarchy       : Bias ${result.timeframeHierarchy.biasTimeframe.toUpperCase()}${
        result.timeframeHierarchy.setupTimeframe
          ? ` -> Setup ${result.timeframeHierarchy.setupTimeframe.toUpperCase()}`
          : ''
      } -> Execution ${result.timeframeHierarchy.executionTimeframe.toUpperCase()} (${result.timeframeHierarchy.sourceOrigin})`,
    );
  }
  lines.push(`Date Window         : ${result.windowStart || 'N/A'} -> ${result.windowEnd || 'N/A'} (${result.barsEvaluated ?? 0} bars evaluated)`);
  lines.push(`Data Source         : ${result.dataSource || 'N/A'}${result.datasetHash ? ` · Dataset ${result.datasetHash}` : ''}`);
  if (result.htfDataStatus) {
    lines.push(`HTF Data Status     : [${result.htfDataStatus.mode}] ${result.htfDataStatus.detail}`);
  }
  lines.push(`Status / Verdict    : ${result.status || 'COMPLETED'} · ${result.verdict}`);
  lines.push(subSep);
  lines.push(`CAPITAL & RISK CONFIGURATION`);
  lines.push(subSep);
  lines.push(`Starting Budget     : $${startCap.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  lines.push(`Ending Equity       : $${result.finalEquity.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (${fmtSignedPct(result.totalReturnPct)})`);
  lines.push(`Risk Per Trade      : ${riskPct !== undefined ? `${riskPct}%` : 'Default'}`);
  lines.push(`Session Enforcement : ${result.sessionRespect ? `ENFORCED (${(result.configUsed?.activeSessions || []).join(', ')})` : 'UNRESTRICTED'} | Max Trades/Day: ${result.maxTradesPerDay}`);
  lines.push(`Performance Metrics : Trades=${result.totalTrades} (${result.winningTrades}W/${result.losingTrades}L) | WinRate=${result.winRate}% | PF=${result.profitFactor} | MaxDD=-${result.maxDrawdownPct}% | Expectancy=$${result.expectancyDollar}`);
  lines.push(`Skipped Setups      : Off-Session=${result.skippedBySession} | Daily Cap=${result.skippedByDailyCap}`);
  if (result.verdictReason) {
    lines.push(`Summary             : ${result.verdictReason}`);
  }
  if (result.diagnostics?.rejectedEntryConditions?.length) {
    lines.push(`Diagnostics & Guard :`);
    for (const note of result.diagnostics.rejectedEntryConditions) {
      lines.push(`  - ${note}`);
    }
  }

  lines.push(sep);
  lines.push(`TRADE-BY-TRADE EXECUTION LOG (${result.trades.length} TRADE${result.trades.length === 1 ? '' : 'S'})`);
  lines.push(sep);

  if (result.trades.length === 0) {
    lines.push(`No trades were executed in this window.`);
    if (result.diagnostics?.summary) {
      lines.push(`Diagnostic Reason: ${result.diagnostics.summary}`);
    }
  } else {
    let runningEquity = startCap;
    result.trades.forEach((t, idx) => {
      runningEquity = Number((runningEquity + t.pnl).toFixed(2));
      const outcome = t.pnl > 0 ? 'WIN' : t.pnl < 0 ? 'LOSS' : 'BREAKEVEN';
      lines.push(`[TRADE #${idx + 1}] ${t.side} ${result.symbol} | ${outcome} | ${fmtUtc(t.entryTime)} -> ${fmtUtc(t.exitTime)}`);
      lines.push(
        `  Prices       : Entry=${t.entryPrice} | SL=${t.stopLoss}${
          t.initialStopLoss !== undefined && t.initialStopLoss !== t.stopLoss
            ? ` (Initial SL=${t.initialStopLoss})`
            : ''
        } | TP=${t.takeProfit} | Exit=${t.exitPrice} (${t.exitReason})`,
      );
      lines.push(
        `  Sizing & PnL : Qty=${t.quantity ?? 'N/A'} | Risk=${
          t.riskAmount !== undefined ? `$${t.riskAmount.toFixed(2)}` : 'N/A'
        } | Planned R:R=${t.plannedRr !== undefined ? `1:${t.plannedRr}` : 'N/A'} | Realized=${
          t.rMultiple >= 0 ? `+${t.rMultiple}R` : `${t.rMultiple}R`
        } | Net PnL=${fmtSignedDollar(t.pnl)} (${fmtSignedPct(t.pnlPct)}) | Equity After=$${runningEquity.toFixed(2)}`,
      );
      lines.push(
        `  Context      : Session=${t.session.toUpperCase()} | HTF Bias=${(t.htfBiasAtEntry || 'N/A').toUpperCase()}${
          t.zoneLabel ? ` | Zone=${t.zoneLabel}` : ''
        }${t.ltfConfirmation ? ` | Trigger=${t.ltfConfirmation}` : ''}${
          t.sourceCitation ? ` | Source=${t.sourceCitation}` : ''
        }`,
      );
      if (t.comprehension?.summary || t.explanation || t.signalRule) {
        lines.push(`  Rationale    : ${t.comprehension?.summary || t.explanation || t.signalRule}`);
      }
      if (t.comprehension?.ruleChecks && t.comprehension.ruleChecks.length > 0) {
        lines.push(`  Rule Audit   :`);
        for (const rc of t.comprehension.ruleChecks) {
          lines.push(
            `    [${rc.status}] (${rc.category}) ${rc.rule}${rc.citation ? ` [${rc.citation}]` : ''} -> ${rc.evidence}`,
          );
        }
      }
      if (t.newsContext) {
        lines.push(
          `  Macro News   : [${t.newsContext.status}] (${t.newsContext.relevantCurrencies.join('/')}) ${t.newsContext.reasoning}`,
        );
      }
      if (t.trailingUpdates && t.trailingUpdates.length > 0) {
        lines.push(`  Trailing SL  :`);
        for (const tu of t.trailingUpdates) {
          lines.push(
            `    - ${fmtUtc(tu.time)}: SL ${tu.previousSl} -> ${tu.newSl} (Trigger ${tu.triggerPrice}, ${tu.currentR}R) | ${tu.reason}`,
          );
        }
      }
      lines.push(subSep);
    });
  }

  lines.push(`SESSION BREAKDOWN`);
  lines.push(subSep);
  for (const [sessKey, label] of [
    ['asian', 'Asian'],
    ['london', 'London'],
    ['new_york', 'New York'],
    ['off_hours', 'Off-Hours'],
  ] as const) {
    const st = result.sessionBreakdown[sessKey];
    lines.push(
      `  ${label.padEnd(12)} : ${String(st.trades).padStart(3)} trades | Win Rate ${st.winRate.toFixed(1).padStart(5)}% | PnL ${fmtSignedDollar(st.pnl)}`,
    );
  }
  lines.push(sep);
  return lines.join('\n');
}

export function formatReplayExecutionLog(summary: ReplaySessionSummary): string {
  const sep = '='.repeat(88);
  const subSep = '-'.repeat(88);
  const lines: string[] = [];

  lines.push(sep);
  lines.push(`STRATVIEW TRADE EXECUTION LOG — LIVE AI BAR REPLAY SESSION`);
  lines.push(sep);
  lines.push(`Session ID      : ${summary.id}`);
  lines.push(`Instrument      : ${summary.symbol}`);
  lines.push(`Timeframes Used : ${summary.timeframesUsed.map((t) => t.toUpperCase()).join(', ')}`);
  lines.push(`Replay Window   : ${fmtUtc(summary.startTime)} -> ${fmtUtc(summary.endTime)}`);
  lines.push(`Starting Budget : $${summary.startingCapital.toFixed(2)}`);
  lines.push(`Ending Balance  : $${summary.endingBalance.toFixed(2)} (${fmtSignedDollar(summary.netPnl)} / ${fmtSignedPct(summary.netPnlPct)})`);
  lines.push(`Performance     : Trades=${summary.totalTrades} (${summary.wins}W/${summary.losses}L/${summary.breakeven}BE) | WinRate=${summary.winRate.toFixed(1)}% | PF=${Number.isFinite(summary.profitFactor) ? summary.profitFactor.toFixed(2) : 'INF'} | MaxDD=-${summary.maxDrawdownPct.toFixed(2)}%`);
  lines.push(sep);
  lines.push(`TRADE-BY-TRADE REPLAY EXECUTION LOG (${summary.trades.length} TRADE${summary.trades.length === 1 ? '' : 'S'})`);
  lines.push(sep);

  if (summary.trades.length === 0) {
    lines.push(`No trades were executed during this replay session.`);
  } else {
    let runningBalance = summary.startingCapital;
    summary.trades.forEach((t, idx) => {
      runningBalance = Number((runningBalance + t.pnl).toFixed(2));
      const outcome = t.pnl > 0 ? 'WIN' : t.pnl < 0 ? 'LOSS' : 'BREAKEVEN';
      lines.push(`[TRADE #${idx + 1}] ${t.side} ${t.symbol} | ${outcome} | ${fmtUtc(t.entryTime)} -> ${fmtUtc(t.exitTime)}`);
      lines.push(
        `  Prices       : Entry=${t.entryPrice} | SL=${t.stopLoss}${
          t.initialStopLoss !== undefined && t.initialStopLoss !== t.stopLoss
            ? ` (Initial SL=${t.initialStopLoss})`
            : ''
        } | TP=${t.takeProfit} | Exit=${t.exitPrice ?? 'OPEN'} (${t.exitReason || t.status})`,
      );
      lines.push(
        `  Sizing & PnL : Qty=${t.quantity} | Net PnL=${fmtSignedDollar(t.pnl)} | Balance After=$${runningBalance.toFixed(2)}`,
      );
      if (t.comprehension?.summary || t.rationale) {
        lines.push(`  Rationale    : ${t.comprehension?.summary || t.rationale}`);
      }
      if (t.comprehension?.ruleChecks && t.comprehension.ruleChecks.length > 0) {
        lines.push(`  Rule Audit   :`);
        for (const rc of t.comprehension.ruleChecks) {
          lines.push(
            `    [${rc.status}] (${rc.category}) ${rc.rule}${rc.citation ? ` [${rc.citation}]` : ''} -> ${rc.evidence}`,
          );
        }
      }
      if (t.newsContext) {
        lines.push(
          `  Macro News   : [${t.newsContext.status}] (${t.newsContext.relevantCurrencies.join('/')}) ${t.newsContext.reasoning}`,
        );
      }
      if (t.trailingUpdates && t.trailingUpdates.length > 0) {
        lines.push(`  Trailing SL  :`);
        for (const tu of t.trailingUpdates) {
          lines.push(
            `    - ${fmtUtc(tu.time)}: SL ${tu.previousSl} -> ${tu.newSl} (Trigger ${tu.triggerPrice}, ${tu.currentR}R) | ${tu.reason}`,
          );
        }
      }
      lines.push(subSep);
    });
  }

  lines.push(sep);
  return lines.join('\n');
}

export function downloadExecutionLogFile(filename: string, content: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
