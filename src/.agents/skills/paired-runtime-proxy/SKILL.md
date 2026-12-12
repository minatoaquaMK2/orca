---
name: paired-runtime-proxy
description: Check Orca paired desktop WebSocket routing when changing proxy precedence, bypass rules, CONNECT fallback, or reconnect behavior. Run the bounded TLA+ check against the TypeScript resolver.
---

# Paired runtime routing

Require each dial to follow the route selected for that dial. A direct retry after CONNECT fails could disclose a private destination or connect to a different machine on the local network.

## Run from the repository root

Use Node 24 with the locked workspace dependencies, Java 21, and the official TLA+ 1.7.4 release. Set `TLA2TOOLS` to the path of [tla2tools.jar](https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar). The runner checks the pinned SHA-256.

```sh
ORCA_BACKGROUND_LAUNCH=1 node --import tsx src/.agents/skills/paired-runtime-proxy/check.cjs
```

Read every result with pstack `/statechart` on the emitted `PairedProxy.tla` and the adjacent config, using the bundled `view.mjs` for the two connection attempts. Keep the emitted directory for the report. Use `examples.json` to replay a trace's pair of route triples. Each triple records required route, actual route and permission to try direct after selecting a proxy.

## Coverage and limits

Last checked against the product tree at `40b8b299de1e0f06c4db7aa24efb92279fa94609` with pstack 0.9.120. Compare the following functions with the model before trusting a later result.

- `src/main/network/websocket-proxy-route.ts` — sample the real `lookupPairedRuntimeRoute` and `lookupWebSocketRoute`. Use `required` in the runner as the independent contract. Explicit settings take priority and apply their own bypass. With the field empty, honor NO_PROXY, the matching environment proxy and then the system decision.
- `src/shared/network/proxy-bypass-rules.ts` and `src/main/network/system-proxy-child-env.ts` — exercise `matchesProxyBypassRules` and `resolveConfiguredOrSystemProxyEnv` through those calls. Supply a simulated Electron session with DIRECT or one HTTP proxy.
- `src/shared/network/websocket/routed-websocket-agent.ts` — map `createConnection` to Begin and Resolve, `raceTunnelAndDirect` to Fallback and the callback to Finish. Check that only directFallback permits a direct race. Review the dispatch and real socket tests independently.
- `src/shared/remote-runtime/requests/paired-runtime-websocket.ts` — assume `createPairedRuntimeWebSocket` receives a non-loopback ws or wss endpoint, the desktop resolver is installed and there is no custom agent. Confirm wiring and TLS with `pnpm test src/shared/network/websocket/env-proxy-websocket-agent.test.ts src/main/network/websocket-proxy-route.test.ts --maxWorkers=2` in background mode.

Enumerate 5 hosts, 2 schemes, 2 ports, 4 app settings, 3 bypass cases and 2 choices each for environment proxy, NO_PROXY and PAC. For each first dial toggle explicit settings and PAC, clear app bypass and resample the same origin. Fold only identical pairs of triples. TLC interleaves two dials after the first begins, with success and failure branches. The samples are sequential. The model assumes each lookup result belongs to its dial. Exclude mid-lookup policy changes, PAC timeouts, unlisted strings, transport internals, TLS, authentication and progress guarantees.

## Maintain

Reproduce any counterexample with the recorded inputs and inspect the corresponding TypeScript branch. Report a product mismatch separately from a stale abstraction. Change the contract only for an intended behavior change. In a disposable checkout, changing a paired route's directFallback to true must break NoDirectFallback. Returning the wrong proxy must break CorrectRoute. Restore the code and rerun. Advance the sync commit only after confirming the mapping and rerunning both checks. Use pstack `/maintain-formal-verification-skill` after skipped reviews.
