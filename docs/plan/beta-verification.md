# Syrin Next beta verification

Updated 2026-11-20. Scope follows the [Facebook-first product](../biz/product.md). Earlier implementation and evidence remain in the [completed plan](done/syrin-next.md) and [verification history](../research/syrin-next-verification.md#amendments).

## Accepted stability and feedback pass

The owner accepted the five follow-up recommendations and will personally invite 3–5 testers and return their reports. Local commits are authorized. No push, release, Store upload, deployment or messages to other people are authorized for the agent. Google Sync verification remains explicitly deferred.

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
- [ ] Receive the owner's 3–5 tester reports and use them to prioritize usability and feature subtraction.

## Current evidence

The current runtime passed 71/71 unit cases with no skips. Five initial diagnostic/cleanup cases failed before implementation; changed-preview and track-ownership/log-clearing regressions also have failing-before receipts. The cleanup UI passed in a real isolated Chromium profile, including cancellation, export, selected-group deletion, preservation of verified history and protection of an incomplete restore. The strengthened full-suite run additionally exercised data changes while a confirmation was open.

The initial browser suite recorded four passes and three failures: a settings teardown timeout, a native-profile page-event timeout and a PiP replacement failure. An independent Chromium probe then reproduced a captured-track stop ending the original MediaStream source. The repair clones the original stream; all three fresh-profile PiP repetitions passed, including source liveness after PiP closes. The two transport/teardown failures remain retained and are not silently declared fixed. Final exact-package results belong in the local handoff receipt.

The push-observation short probe completed 212.6 seconds across six phases, with 46 samples and a maximum in-phase sample gap of 5.002 seconds. PiP had live frames in its eight samples. A subsequent 1,001-second run was deliberately stopped to apply the independently reproduced PiP correction. Neither duration counts toward the final one-hour run. An earlier DNS failure happened before Facebook was observed.

The pre-refinement run completed 3,609.393 seconds with its eight runtime hashes unchanged during measurement. It recorded 722 samples including the preliminary audio check, four ended-to-new-clip transitions and one separately logged manual Next under the network limit. The 20-minute minimized phase had 80 confirmed minimized-window observations; the longest page-sample gap was 33.283 seconds, so uninterrupted frame-by-frame playback is not claimed. PiP had live frames in all 120 samples of its 10-minute phase. The slow-network phase observed same-clip waiting-to-playing recoveries after 1.550 and 3.043 seconds. One optional browser-window/CPU read timed out; main observation continued.

The preliminary audio check recorded a running AudioContext, a live audio track and nonzero decoded signal on the same clip during PiP and an inactive tab. No recording was saved; this does not prove physical speaker output. The main watch was muted and excludes the audio-check time. Native tab-state notifications became stale after PiP; the later phases retain their requested labels without claiming freshly verified active-tab state. The actual minimized-window samples and earlier inactive-tab evidence are separate.

The distinct 242.3-second master-switch comparison completed all four blocks, but the first on block lacked a settled interval and 14 process-memory readings failed. Eligible same-clip/same-process intervals observed 52.14–56.38 percent of one CPU core off and 65.81 on; last valid total private-memory snapshots were 852.21 MiB off and 855.62 on. These short whole-browser samples do not establish extension-only cost, savings or a leak. The bounded ad probe observed 17 clip identities without a qualifying sponsored label, then stopped on a manual-Next deadline. Live sponsored skipping remains unverified.

The 2026-11-20 resumption found no matching owned live/test browser process and confirmed that the former secondary-account profile path is absent. The earlier deletion rejection remains recorded; this resumption did not delete a profile or establish when it was removed. Exact-package results and archive checksums belong in the ignored local receipt at `artifacts/handoff-2026-11-20/receipt.json`. The tester kit includes its own build code and checksums.

## Compatibility and limits

Desktop Facebook Reels is the supported focus. Real-account observations use the owner's secondary account and installed Google Chrome 152 on Windows; automated fixtures use the installed Playwright Chromium build. Chrome 116 is the declared minimum, not a claim of tested behavior on every version. Other platforms, alternate Facebook layouts/languages and unobserved media encodings remain separate verification work.

The owner reported Google refusing sign-in in the earlier isolated Chrome sessions. No sign-in restriction was bypassed. Synthetic two-profile storage tests prove the extension's merge/restore behavior, not Google cloud transport. The [manual transfer path](../ref/beta-install.md) remains available.

Playlist, bulk-download and advanced-filter expansion stays frozen. Existing data remains available. Automatic PiP and remote subscriptions remain retired. A stable public release is not implied by preparation of the [tester tasks](../ref/beta-test.vi.md) or the separate Store draft folder.

## Boundaries

Do not repeat or reverse the two previously verified Facebook blocks. Keep the normal Chrome profile untouched. Use only the explicitly owned temporary secondary-account profile for live work, with redacted evidence. Keep interrupted attempts separate, and distinguish actual native observations from fixtures, planned actions and missing measurements.

The one-hour run preceded a final PiP playback-state refinement in features.js. After that refinement, a distinct 215.177-second Facebook probe matched all final runtime hashes and verified source/preview pause together, resume together and a 1280-pixel PiP frame. The earlier one-hour and CPU observations retain their original revision and are not represented as measurements of the changed PiP path. The extracted final beta archive passed all 7/7 isolated Chromium checks in headed Windows mode; intermittent headless Windows cold-profile timeouts remain recorded separately.
