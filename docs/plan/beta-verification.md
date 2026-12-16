# Syrin Next beta verification

Updated 2026-12-16. Scope follows the [Facebook-first product](../biz/product.md). Earlier implementation and evidence remain in the [completed plan](done/syrin-next.md) and [verification history](../research/syrin-next-verification.md#amendments).

## Accepted stability and feedback pass

The owner accepted the five follow-up recommendations and will personally invite 3-5 testers and return their reports. Local commits are authorized. No push, release, Store upload, deployment or messages to other people are authorized for the agent. Google Sync verification remains explicitly deferred.

- [x] Add structured diagnostic reason codes with bounded, serialized recording and sanitized exports.
- [x] Add export and confirmed deletion for retained local history/backups, protecting pending restores and changed previews; consolidate legacy backup export.
- [x] Repair the reproduced PiP MediaStream ownership defect and verify that closing PiP preserves the source tracks.
- [x] Complete and review a continuous 60-minute Facebook watch on the pre-refinement runtime across visible, background, minimized, PiP and slow-network phases; retain sampling gaps and observed-state limits.
- [x] Refresh the bounded master-on/off CPU/memory comparison on that measured runtime; retain missing readings and refrain from an extension-only savings claim.
- [ ] Observe and independently verify an actual sponsored-Reel sample.
- [x] Measure decoded audio signal during PiP and background playback; keep physical speaker output a separate user observation.
- [x] Prepare bilingual small-group tasks and a feedback template.
- [x] Package and verify the extension ZIP and tester kit; retain the exact archive hashes and browser mode in the local handoff receipt.
- [x] Recheck the former secondary-account profile path and owned test processes at resumption: the path is absent and no matching process is running.
- [x] Complete the 2026-12-16 full-repo security, reliability, UI/a11y/i18n, deterministic-packaging and headless Windows test-harness hardening pass.
- [ ] Complete a post-hardening live Facebook observation on the 2026-12-16 runtime revision (earlier 2026-11-14 live watch and PiP probe remain tied to the prior revision).
- [ ] Receive the owner's 3-5 tester reports and use them to prioritize usability and feature subtraction.

## Current evidence

### 2026-12-16 hardening pass (current runtime and build `09fe0e95f5d3`)

A four-domain audit and hardening pass closed verified P0-P3 defects across playback/blocking, storage/service-worker security, UI/a11y/i18n/docs, packaging and browser testing. Key runtime and security fixes include removing `SN_BLOCK_RECORD` from external message dispatch, keyboard Enter/Space confirmation in native Facebook blocking, split-span/aria/visibility-aware ad detection, orphaned `syrinSyncData_*` chunk GC, remote-pending sync overwrite protection, `onInstalled` sync-preservation, strict download CDN/filename validation, serialized `SN_DATA_EXPORT` legacy export, `dlDone` cleanup alongside `seenIds`, Shadow DOM toast/skip-badge isolation, VI skip-list vs Facebook-block copy separation, split keyboard-accessible HUD volume controls, vertical/edge HUD docking, `SyrinUI.prompt` favorite notes on default settings, sticky Options notices and deterministic LF-normalized packaging (28 runtime + root user doc files, excluding internal `docs/*`).

Automated verification on the final 2026-12-16 tree passed with zero failures, zero skips and zero retries: `npm run check` validated 11 runtime scripts, 7 tooling modules, `_locales`, `ui.js` i18n keys, manifest assets and `#`-fragment HTML links; `npm test` passed 104/104 unit cases; `scythe.py`, `suite_lint.py`, `release_lint.py`, `plan_lint.py` and `git diff --check` exited 0.

The earlier intermittent headless Windows cold-profile and teardown timeouts were diagnosed and resolved in the test harness (`PLAYWRIGHT_DISABLE_SERVICE_WORKER_NETWORK=1`, opt-in tracing, clean page/route teardown before `context.close()`, retryable `rm` cleanup and removing the redundant `chrome://extensions/` Developer Mode click-dance). Three consecutive full headless runs on pinned Chromium `1248` (`156.0.8078.4`) passed 21/21 cases (7/7 each in 34.4s, 44.8s and 37.4s; max context close 1,506 ms; max native-profile open 271 ms; 0 retries; 0 unexpected requests).

Two independent runs of `npm run package` and `npm run package:test-kit` produced byte-for-byte identical SHA256 digests: `dist/SyrinNext_3.20.0-beta.zip` (`133,168 bytes`, 28 files, SHA256 `09fe0e95f5d3338bf5bad81fb02b38af641e6ffc39a3813ed1601a87fa859c5f`, build code `09fe0e95f5d3`, beta ID `lpchpfodbnamfkompdindpcpdcghodno`) and `dist/SyrinNext_3.20.0-test-kit.zip` (`141,074 bytes`, 7 files, SHA256 `985b34bd845ff847b4b05e144c0a95d147a793b38372e2d07b7d60e68b61a9c9`). The extracted exact beta ZIP passed 7/7 headless Chromium cases (28.4s) and 7/7 headed Chromium cases (41.8s) with zero retries and zero unexpected requests. `node scripts/capture-store.mjs` refreshed all 8 Store draft screenshots (`hud`, `popup`, `settings`, `restore` in VI and EN at 1280 × 800, synthetic offline fixtures, no live account), all visually audited clean (`artifacts/store-capture.json`).

### Prior-revision live Facebook evidence (2026-11-14 runtime — not re-run after 2026-12-16 edits)

The live Facebook runs below were measured on the earlier 2026-11-14 runtime revision before the 2026-12-16 hardening pass. They are retained as historical evidence for that earlier revision and are not represented as post-hardening live measurements.

The pre-refinement 2026-11-14 run completed 3,609.393 seconds with its eight runtime hashes unchanged during measurement. It recorded 722 samples including the preliminary audio check, four ended-to-new-clip transitions and one separately logged manual Next under the network limit. The 20-minute minimized phase had 80 confirmed minimized-window observations; the longest page-sample gap was 33.283 seconds, so uninterrupted frame-by-frame playback is not claimed. PiP had live frames in all 120 samples of its 10-minute phase. The slow-network phase observed same-clip waiting-to-playing recoveries after 1.550 and 3.043 seconds. One optional browser-window/CPU read timed out; main observation continued.

The preliminary audio check recorded a running AudioContext, a live audio track and nonzero decoded signal on the same clip during PiP and an inactive tab. No recording was saved; this does not prove physical speaker output. The main watch was muted and excludes the audio-check time. Native tab-state notifications became stale after PiP; the later phases retain their requested labels without claiming freshly verified active-tab state. After the subsequent 2026-11-14 PiP playback-state refinement in `features.js`, a distinct 215.177-second Facebook probe verified source/preview pause together, resume together and a 1280-pixel PiP frame on that revision.

The distinct 242.3-second master-switch comparison completed all four blocks on the earlier revision, but the first on block lacked a settled interval and 14 process-memory readings failed. Eligible same-clip/same-process intervals observed 52.14-56.38 percent of one CPU core off and 65.81 on; last valid total private-memory snapshots were 852.21 MiB off and 855.62 on. These short whole-browser samples do not establish extension-only cost, savings or a leak. The bounded ad probe observed 17 clip identities without a qualifying sponsored label, then stopped on a manual-Next deadline. Live sponsored skipping remains unverified.

The 2026-11-20 resumption and 2026-12-16 verification found no matching owned live/test browser process, no stray temporary directories and confirmed that the former secondary-account profile path is absent. Exact-package results and archive checksums belong in the ignored local handoff receipt (`artifacts/handoff-2026-12-16/receipt.json`; earlier receipts such as `artifacts/handoff-2026-11-20/receipt.json` remain historical evidence).

## Compatibility and limits

Desktop Facebook Reels is the supported focus. Prior real-account observations used the owner's secondary account and installed Google Chrome 152 on Windows; automated fixtures use Playwright's pinned Chromium `1248` (`156.0.8078.4`). Chrome 116 is the declared minimum, not a claim of tested behavior on every version. A post-hardening live Facebook observation, actual sponsored-Reel sample, physical speaker output, other platforms, alternate Facebook layouts/languages and unobserved media encodings remain separate verification work.

The owner reported Google refusing sign-in in the earlier isolated Chrome sessions. No sign-in restriction was bypassed. Synthetic two-profile storage tests prove the extension's merge/restore behavior, not Google cloud transport. The [manual transfer path](../ref/beta-install.md) remains available.

Playlist, bulk-download and advanced-filter expansion stays frozen. Existing data remains available, and favorite notes are directly accessible without enabling advanced library tools. Automatic PiP (including native-PiP auto-reopen) and remote subscriptions remain retired. A stable public release is not implied by preparation of the [tester tasks](../ref/beta-test.vi.md) or the separate Store draft folder.

## Boundaries

Do not repeat or reverse the two previously verified Facebook blocks. Keep the normal Chrome profile untouched. Use only the explicitly owned temporary secondary-account profile for live work, with redacted evidence. Keep interrupted attempts and runtime revisions separate, and distinguish actual native observations from fixtures, planned actions and missing measurements.
