# AGENTS.md — StratView (`trade-me--main`) Workspace Operational Rules

## Automatic Server Restart Policy (Mandatory)
Whenever changes affect the running StratView application (`server.ts`, `server/*`, `src/*`, `dist/`, or `dist-server/`) or whenever a server restart is necessary or requested:

1. **Build first (inside sandbox)**:
   - Run `npm run build` (`vite build && npm run build:server`) inside `trade-me--main` so `dist/` and `dist-server/server.mjs` are up to date before restarting.
2. **Restart cleanly on port `3000` (outside sandbox so the browser can reach `http://localhost:3000`)**:
   - Run `node scripts/restart-server.mjs` from `trade-me--main` with `BypassSandbox: true` and `IsDaemon: true`.
   - `scripts/restart-server.mjs` automatically stops any previous listener on port `3000` (or `PORT`) cleanly and launches the rebuilt production server via `scripts/start-prod.mjs` (`--use-system-ca` enabled automatically on Node 22.15+/24+).
   - Never leave the user having to manually restart the server after code changes when it is necessary to load the new build—always restart it proactively (or tell the user clearly why the single restart command needs to run outside the sandbox if approval is prompted).
3. **Verify before reporting**:
   - Confirm the new server logs `StratView server running on http://0.0.0.0:3000 (mode=prod, dist=true)` and is ready for browser refresh at `http://localhost:3000`.
