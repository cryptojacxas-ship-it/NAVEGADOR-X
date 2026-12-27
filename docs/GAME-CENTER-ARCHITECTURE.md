# NAVEGADOR X GAME CENTER — Architecture & Technical Audit

**Status:** Architecture foundation; implementation not started  
**Target repository:** `cryptojacxas-ship-it/NAVEGADOR-X`  
**Target branch:** `sync/game-center-architecture`  
**Base branch:** `main`  
**Reference source:** `jacxas/NAVEGADOR-X/docs/GAME-CENTER-ARCHITECTURE.md`  
**Audit snapshot:** 2026-12-27  
**Scope:** Desktop-first, browser-integrated, portable game platform

## 1. Product decision

Game Center is a first-party gaming subsystem of Navegador X, not a third-party game directory and not a remote website embedded in a tab.

It must be independently modular so its catalog, runtime and games can evolve without coupling game code to the browser shell. The initial target is the Windows Electron build; the UI and game packages should remain portable to ordinary Chromium browsers wherever platform APIs permit.

This branch contains the architecture document only. It does not implement Game Center, a route, a game catalog or NEXUS DEFENDER.

## 2. Current implementation baseline

The target repository's `main` branch was inspected on 2026-12-27:

- App version: `0.3.8-alpha`.
- Electron dependency: `^45.8.2`.
- Vite dependency: `^8.4.4`.
- Renderer: React 19 + TypeScript.
- Chromium version documented by the project: 152.
- Desktop renderer: Electron `<webview>`; the browser shell uses a typed preload bridge.
- Tests: Vitest + Testing Library; `npm run verify` runs TypeScript lint and tests.
- Existing persistence includes IndexedDB-backed browser session state and local preferences.
- Existing runtime modules include `BrowserKernel`, `CapabilityRegistry`, `PolicyEngine`, `EventBus`, scheduler and plugin registration.
- Existing internal address namespaces include `navegador://` and `runtime://`.

The source tree on `main` does not currently contain a Game Center page, game catalog, game manifest contract, game runtime host, or NEXUS DEFENDER implementation. The route `navegador://games` and a `games` tab type are proposals, not existing functionality.

## 3. Existing security posture

The Electron main process and browser shell already use a hardened renderer boundary, including context isolation, disabled Node integration, sandboxing and validation of webview sources. Existing permission handling is intentionally allowlisted.

**Decision:** Do not widen the global browser permission allowlist for Game Center. A game does not need Node, filesystem, camera, microphone, geolocation, notifications or USB access.

The existing Local Bridge is a separate in-app capability broker. Its current implementation supports opt-in workspace grants, bounded directory listing and confirmed reads of approved text files. It does not provide direct ChatGPT connectivity, generic filesystem writes, arbitrary command execution or remote page access. Game Center must not depend on or expand those permissions.

## 4. Runtime isolation model

Each game is a versioned, local package served from the installed application bundle. The catalog must never execute arbitrary remote JavaScript or accept an untrusted URL as a game entry point.

Initial execution model:

1. Game Center selects a validated local game manifest.
2. The game is loaded in a dedicated sandboxed iframe.
3. The iframe receives script execution only; it does not receive the parent origin or Node privileges.
4. Pointer lock and fullscreen are exposed only to the game frame through explicit iframe capabilities and user gestures.
5. The parent validates message source, game identity and a per-launch nonce before processing messages.
6. Saves, achievements and score submissions go through a narrow host-side message broker. The game does not receive direct access to the parent IndexedDB.
7. Closing a game revokes its message channel and releases runtime resources.

The first implementation should avoid `allow-same-origin` on the game iframe. This intentionally gives the game an opaque origin. Because that can constrain origin-bound storage and workers, persistence is brokered by the parent and the first release should not require service workers inside game frames.

## 5. Game package contract (v1)

Each built-in game will have a manifest with:

- `id`: stable, namespaced identifier.
- `version`: semantic version.
- `title` and `description`.
- `entry`: relative path, constrained to the package root.
- `thumbnail`: relative asset path.
- `genre` and `tags`.
- `input`: keyboard, pointer and optional gamepad.
- `capabilities`: explicit, reviewed list; empty by default.
- `saveSchemaVersion`: versioned save-data contract.
- `offline`: true for bundled games.

Path traversal, absolute paths, external entry URLs and undeclared capabilities must be rejected.

## 6. Platform services

Game Center should own these modules:

- **Catalog:** validated metadata, categories, search and installed state.
- **Runtime Host:** iframe lifecycle, focus, fullscreen, pointer lock and crash/close handling.
- **Save Broker:** namespaced IndexedDB records keyed by game ID, version and profile.
- **Input Adapter:** keyboard, pointer and Gamepad API abstraction.
- **Asset Resolver:** package-local resources, no runtime CDN dependency.
- **Telemetry (local first):** play duration, launches and scores; no external transmission by default.
- **Developer validation:** manifest schema, path safety, package integrity and smoke tests.

Game Center UI should be lazy-loaded so its code does not inflate the browser's initial renderer bundle.

## 7. Integration strategy

Use a dedicated internal page, `navegador://games`, and a new `games` tab type in the browser's typed navigation/session model. Keep it separate from the existing Runtime Inspector; `runtime://kernel` remains the diagnostic/runtime page.

Integrate through React components and the existing navigation/session persistence services. Do not register a broad-privilege browser plugin merely to render the catalog. If kernel capabilities are needed later, expose narrow capabilities such as `games.catalog.read` and `games.save.write`, with policy checks and audit metadata.

Before implementation, inspect the current tab navigation resolver, internal route dispatch and tab persistence/migration behavior in the target repository. Do not assume the older reference repository's implementation details are still current.

## 8. First vertical slice

The first playable release should contain:

- Game Center landing page and catalog.
- One original 2D arcade game: **NEXUS DEFENDER**.
- Keyboard and pointer controls; gamepad support can follow after input tests.
- Score, lives, pause, restart and progressive difficulty.
- Local high-score persistence through the Save Broker.
- Offline execution from the packaged app.
- Responsive layout and accessible focus/keyboard navigation.

Do not begin with multiplayer, remote distribution, payments, accounts or user-uploaded game code. Those are separate product phases.

## 9. Acceptance criteria

- Existing browser navigation, tabs, proxy, ad blocker, downloads and authentication remain unchanged.
- Game Center opens from `navegador://games` and survives app restart as a normal browser tab.
- Built-in games run without network access.
- A game cannot access Node, preload APIs, parent DOM or arbitrary local files.
- Invalid manifest IDs, paths and message payloads are rejected.
- Fullscreen and pointer lock require explicit user action and remain scoped to the active game.
- Saves persist across app restarts and are isolated by game ID.
- `npm run lint`, `npm test` and `npm run verify` pass.
- Windows packaged build launches and runs the game.

## 10. Audit limitations and next engineering actions

This audit is based on GitHub source inspection. It is not a local checkout or an execution of the Windows application. No claim is made that the build, tests or packaged runtime have passed.

Recommended implementation sequence:

1. Review navigation resolver and session persistence migration in the target repository.
2. Define and test the game manifest schema and package path validator.
3. Implement the sandboxed runtime host and nonce-bound message broker.
4. Implement the local catalog and Save Broker.
5. Deliver NEXUS DEFENDER as the first vertical slice.
6. Run CI and verify the packaged Windows application before proposing a merge.

No changes to `main`, global Electron permissions or the existing preload bridge are part of this architecture-document PR.
