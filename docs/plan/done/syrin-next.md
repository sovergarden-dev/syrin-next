# Syrin Next implementation

Completed locally on 2026-11-14. This closes implementation and bounded verification, not public-release readiness. Product scope: [Facebook-first controls](../../biz/product.md).

Baseline: Auto Next 3.20.0, commit c080527. Authorized on 2026-10-29: implement the accepted reliability and simplification proposals and rename the repository and product to Syrin Next. Publishing, pushing and releasing are separate actions.

## Requirements

- Prioritize Facebook Reels auto-next, correctly scoped sponsored-Reel skipping and verified Facebook account blocking.
- Keep Picture-in-Picture, background play and current-video downloads. Make each work independently of optional library activity.
- Make navigation cancellable, bind actions to a stable clip and author, and distinguish confirmed results from attempts.
- Preserve existing local data and make synchronization deletion-aware and byte-bounded.
- Keep advanced library functions optional. Do not equate an unmeasured usage frequency with permission to delete user data.
- Simplify the primary toolbar and popup; provide Vietnamese and English controls, optional site/download permissions and a dedicated settings page.
- Add observable status, timed suspension, previous-clip navigation, verified block history and redacted diagnostics.
- Retain non-Facebook platforms with explicit experimental support until real-site evidence is available.

## Execution

- [x] Rename GitHub repository and local checkout; verify remote identity.
- [x] Establish focused regression tests against the original behavior.
- [x] Centralize configuration, platform identity and shared interaction helpers.
- [x] Repair navigation cancellation, active-clip/ad scope and lifecycle handling.
- [x] Implement target-bound Facebook blocking and verify its safeguards on controlled pages.
- [x] Repair media download identity, completion reporting, PiP and background play.
- [x] Repair storage synchronization and rehearse upgrades from legacy data.
- [x] Simplify and translate the UI; gate optional work and permissions.
- [x] Update documentation, privacy disclosure, packaging and CI checks.
- [x] Run unit/browser checks and inspect rendered popup/settings/HUD.
- [x] Load the extracted development ZIP in isolated Chromium and pass all five browser cases.
- [x] Record controlled performance measurements.
- [x] Verify native Facebook blocking with the selected clone account and both authorized targets.

## Native profile-block flow

Live inspection on 2026-11-13 found no Block command in the Reel menu, while the selected author's profile menu exposes Block and a target-named native confirmation. The earlier source-page flow stops before any account mutation. Replace that path with a worker-owned profile tab: the source Reel holds playback, the profile controller opens Facebook's own confirmation, the user confirms there once, and a target-specific success signal commits the history record. Keep the original account and operation identity across both tabs; cancellation, closed tabs and unverified outcomes cannot become successful history entries.

- [x] Replace the Reel-menu path and duplicate confirmation with the native profile confirmation.
- [x] Verify cancellation, wrong-target rejection, account changes and result reporting across tabs.
- [x] Repeat the two authorized live-target tests through the actual extension.
- [x] Rebuild and test the final development ZIP after the flow change.

## Acceptance

Turning the extension off cancels pending navigation and background overrides. One completion produces at most one verified navigation. Adjacent captions or ads cannot classify the active Reel. Blocking requires a stable target and a target-specific success signal. A failed or cancelled block restores the previous playback state. Download jobs retain the original clip metadata and never choose an unrelated fallback URL. Active PiP keeps following replacement video elements in lite mode. Synced removals persist without silently truncating local collections. Upgrade tests preserve existing favorites and block records.

## External verification

Live Facebook blocking must be tested only on an explicitly selected account/target. Synthetic DOM tests do not prove current Facebook selectors or account effects. A public beta, prolonged real-video playback, Chrome Web Store submission and publication are not represented as completed by local tests.

## Verification on resuming

2026-10-31, Asia/Bangkok: `npm run check` passed for 11 runtime JavaScript files and referenced assets; `npm test` passed all 35 cases with no skips; `npm run package` and `npm run test:package` passed all five browser cases against the extracted ZIP. See the [verification amendments](../../research/syrin-next-verification.md#amendments) for evidence and remaining limits.

2026-11-13: live verification led to replacing the Reel-menu assumption with Facebook's native profile confirmation. Both authorized targets were successfully blocked and recorded. Actual Document PiP followed a replacement clip in lite mode, and background playback continued in an inactive tab with cleanup verified. Facebook's newer ID-bound progressive delivery format was also added after a red regression. The current full suite passed 42 unit cases and five isolated browser cases with no skips; final package verification follows the documentation update.

2026-11-14: the final runtime passed 43 unit cases and all five extracted-package Chromium cases, with no skips. This includes unknown cancellation acknowledgements and contradictory media IDs. One real MP4 download completed with both video and audio and passed full decoding. The bounded auto-next end-event probe produced exactly one transition. The temporary logged-in browser and downloaded sample were removed after saving redacted receipts.

Before public release, the remaining beta scope is alternate Facebook layouts/languages, live sponsored Reels, minimized/occluded windows, prolonged playback and cross-device offline sync. Non-Facebook adapters remain experimental. No publication is authorized by completing this plan.
