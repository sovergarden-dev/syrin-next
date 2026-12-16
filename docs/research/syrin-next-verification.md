# Syrin Next implementation verification

Status: amended 2026-12-16. See [Amendments](#amendments) for current verification results.

## Start time

2026-10-29, Asia/Bangkok. Baseline: published Auto Next 3.20.0 at c080527. Working branch: codex/syrin-next.

## Initial purpose

Implement the approved Facebook-first reliability, simplification and public-readiness proposal, and rename the repository and product to Syrin Next. Native Facebook blocking must remain distinct from local skipping.

## Strategy

Preserve old data, turn reproduced failures into regression tests, change one behavior at a time, then validate the standalone packaged extension in an isolated Chromium profile. Treat website compatibility and account effects as a separate live-verification gate.

## Checklist

- Repository rename and new remote were verified through GitHub CLI.
- Five original defects failed on the original source before being fixed: navigation cancellation, background teardown, wrong-clip source fallback, PiP handoff in lite mode and synced author removal.
- Additional regression coverage includes real versus synthetic user activation for unmuting, native-block confirmation and ambiguity, data upgrades, concurrent edits, quota-safe synchronization, atomic imports, download completion, redacted diagnostics and one-step navigation.
- Browser checks load the actual extension with a disposable profile and a controlled Facebook-shaped page. They exercise both languages, popup size, block-dialog focus, native-block outcomes, MAIN-world teardown, real Document PiP streams and the real Chrome storage API.
- The final checks and package receipt are being recorded below.

## Result and verification

Current local checks: syntax/manifest/page links passed; 33 unit cases passed before the final playlist tests, and 6 focused worker cases passed including the added playlist checks. Five Chromium browser cases passed after moving library management into the extension page. The final packaged-build run is pending.

The performance probe measures only the core script on a controlled Chromium page with simulated progressing media and mocked Chrome APIs. It does not establish CPU/RAM improvement on Facebook, long-session stability, or cross-device cloud behavior. See `scripts/measure.mjs` for the reproducible setup.

## Unverified external behavior

The owner supplied two specific Facebook profiles and reported logging into a clone account. Their identifiers are intentionally omitted from repository documentation. Native Chrome initially could not be controlled because the tool could not establish the current URL confidently; the live step is being retried after the user login. No real Facebook account has yet been blocked, unblocked or otherwise modified. Current production Facebook selectors, real CDN download availability, minimize/occlusion behavior, multi-device/offline sync conflicts and prolonged beta sessions remain unverified.

## Decision

Local implementation and packaged development verification are the deliverables. Keep the manifest version at the last released version and label the build as development. No commit push, release, store submission or public beta distribution is performed by this task. Continue live verification only with an explicitly selected target and an authenticated browser session; keep other platforms experimental until observed evidence supports stronger claims.

## Corroborating references

- [Accepted implementation plan](../plan/done/syrin-next.md)
- [Runtime and migration design](../arch/runtime.md)
- [Chrome storage limits](https://developer.chrome.com/docs/extensions/reference/api/storage)
- [Download start versus completion](https://developer.chrome.com/docs/extensions/reference/api/downloads)
- [Document Picture-in-Picture](https://developer.chrome.com/docs/web-platform/document-picture-in-picture)
- [Chrome extension browser testing](https://playwright.dev/docs/chrome-extensions)

## Amendments

### 2026-10-31 — verification after reboot

The owner resumed work. This updates the earlier pending result in **Result and verification**, without changing the development-only delivery decision.

| Command | Observed result |
| --- | --- |
| `npm run check` | Exit 0; 11 runtime JavaScript files, manifest assets and local page links validated. |
| `npm test` | Exit 0; 35 passed, 0 failed, 0 skipped. |
| `npm run package` | Exit 0; the development ZIP contains 32 explicit files. |
| `npm run test:package` | Exit 0; all five browser cases passed after extracting the ZIP into a disposable directory. |
| `git diff --check` | Exit 0; no whitespace errors. |

Local raw receipts: `artifacts/resume-unit.log` and `artifacts/resume-package.log`. The packaged browser run took 24.7 seconds. Popup and block-dialog screenshots in `test-results/` were visually inspected: the Vietnamese popup fits the 600-pixel height and the confirmation shows the selected profile and a cancel action. No runtime source changes were needed for these checks.

The real-account gate remains open. After reboot, native Chrome is minimized and the supported tool cannot read its page state; one attempt to reopen it did not restore the window. The owner has been asked to restore Chrome on the selected profile while local verification proceeds. No real Facebook block, unblock or communication has been performed.

### 2026-11-13 — live menu label and extension installation

Chrome was reopened through the supported native UI tool. Keyboard navigation reached the selected author's profile and an individual Reel; the accessibility tree identified the Reel author and its native `Lựa chọn khác` menu button. Mouse input still failed with unavailable coordinate geometry and window capture still timed out. The current Chrome Extensions page did not list Syrin Next, so the live extension flow could not yet run.

The observed Vietnamese menu label reproduced a failure through the block controller's public entry: the added label variant failed while the other four focused cases passed (`artifacts/facebook-menu-red.log`). `facebook.js` now accepts that exact label within the existing clip container. The unit suite keeps both English and Vietnamese cases; the browser block fixture uses the observed Vietnamese label.

After the fix, `npm test` exited 0 with 36 passed and no failed or skipped cases (`artifacts/facebook-menu-unit.log`). `npm run check` validated all 11 runtime files and assets, and `git diff --check` passed. This validates label recognition and the existing synthetic safeguards. An actual Facebook block and its result remain unverified; installation and live execution are the remaining steps.

### 2026-11-13 — native profile blocking and live playback

The owner explicitly requested a separate Playwright-controlled Chromium profile and manually logged in to the secondary test account. The profile was created in an OS-temp directory; the normal Chrome profile was neither copied nor attached. Developer mode had to be enabled before reloading the unpacked extension. The browser harness now performs that step before loading the extension and blocks HTTP requests outside its fixtures.

The live Reel menu did not expose Block. The author's profile menu did, with a target-named native dialog and a Confirm button. The source-page menu assumption and duplicate extension confirmation were replaced by an owned profile-tab flow. The worker waits for a message from the profile content script, the user submits Facebook's native confirmation, and only a target-specific success message allows a history entry. A startup cancellation race was reproduced and fixed; canonical profile keys also fixed tab cleanup after a trailing-slash redirect.

Both explicitly selected targets were blocked through the extension on the secondary account. For each, an independent DOM observation captured Facebook's target-specific success message, and the extension stored a matching verified history record. The second target's tab closed automatically. An expired confirmation was also observed to close without adding history. Target names, profile IDs and account IDs are omitted from repository documentation.

Facebook's success dialog explicitly limits blocking to the selected profile; other profiles of the same person are not automatically blocked. No extra targets or unblocking actions were performed.

Live Document PiP rendered a 540 × 720 stream with advancing video frames. After a manual clip change with lite mode enabled, the window remained open and switched to a new 1080 × 1920 stream. Closing PiP removed both Document PiP and native PiP state. A separate background-play probe kept the same clip playing while its tab was inactive (`active: false`, `paused: false`, media time advanced 1.56 seconds); turning background play off removed the override. These are bounded smoke checks, not proof of long sessions, minimization or every media format.

The full current unit suite passed 41/41 with no skips (`artifacts/native-profile-all-unit.log`). The focused cross-tab browser case passed cancellation, native confirmation and history checks (`artifacts/profile-block-browser.log`). Full-browser and final-package receipts are still being collected; the prior ZIP predates this profile-flow rewrite. Actual downloading is pending the requested Chrome download-permission prompt.

The tab flow uses the existing Facebook host permissions; no `tabs` permission was added. Chrome documents both [tab operations without a general tabs permission](https://developer.chrome.com/docs/extensions/reference/api/tabs#permissions) and [asynchronous scripting results](https://developer.chrome.com/docs/extensions/reference/api/scripting#promises), checked on 2026-11-13.

### 2026-11-13 — progressive downloads and harness startup

The owner granted Chrome's optional downloads permission. The live resolver still found no source after the individual Reel was reloaded. Inspection of JSON records bound to that exact video ID found Facebook's newer `videoDeliveryResponseFragment.videoDeliveryResponseResult.progressive_urls` structure with `progressive_url`, `failure_reason` and `metadata.quality` fields. The regression failed on the previous resolver (`artifacts/progressive-media-red.log`); support for healthy ID-matched progressive entries now prefers HD and passed the focused media/reliability group, 10/10 (`artifacts/progressive-media-green.log`). Transfer and media-track verification are being recorded after the live attempt.

Cold browser tests exposed a conflicting `--disable-extensions` launch argument. The harness now explicitly excludes that default for its extension-only test context, enables Developer mode through Chrome's own UI, and retains the visible enabled-state checks. A focused cold settings/popup run passed in 7.5 seconds after this change (`artifacts/browser-bootstrap-check.log`). The temporary preference-file seeding experiment was removed. See [Playwright's extension guide](https://playwright.dev/docs/chrome-extensions) and the [upstream extension-loading discussion](https://github.com/microsoft/playwright/issues/39569).

The final source run passed 42/42 unit cases with no skips (`artifacts/syrin-next-final-unit.log`) and all five isolated Chromium cases in 46.7 seconds (`artifacts/syrin-next-final-browser.log`). Syntax/assets, whitespace and the current CHANGELOG shape check also passed. The browser harness uses a fresh profile per case, verifies Developer mode and the installed extension, rejects unexpected HTTP requests, and disables the test extension before closing its context. Its whole-case timeout accommodates cold extension-profile startup; the assertions on targets, outcomes and data remain unchanged.

The live download retained the requested clip ID, completed through Chrome with 1,564,935 bytes received, and existed on disk at that size. An independent ffprobe run found H.264 video at 720 x 1280, an AAC audio track, and 17.413560 seconds of container duration; the selected player's duration was approximately 17.30 seconds. This validates this complete MP4 sample with image and audio, not every Facebook encoding. Opening the individual Reel was needed to expose its ID-bound delivery metadata.

### 2026-11-14 — final runtime checks

A bounded auto-next probe sought the real video to two seconds before its end with zero end offset and sponsored skipping temporarily disabled. The video reached its end and produced one distinct Reel transition. The original automation settings were then restored. This checks the real end-event path, not an uninterrupted long-session watch.

The downloaded MP4 also passed full video/audio decoding with FFmpeg's error-stop mode. The media verification is limited to this sample; it does not make every completed Chrome transfer independently media-verified.

The extracted development ZIP passed all five browser cases after the profile-flow rewrite (`artifacts/syrin-next-final-package.log`). A final fault-injection regression then reproduced a lost cancellation acknowledgement being mislabeled as cancelled (`artifacts/block-cancel-unknown-red.log`). The worker now retains unknown submission state after dispatch, and a missing profile controller returns an unknown acknowledgement. The final test run must include this correction.

The existing media-identity regression was strengthened with a dictionary key that contradicts the record's explicit video ID. It reproduced selection of the wrong URL (`artifacts/media-identity-red.log`). Explicit record identity now takes precedence; key-based lookup is used only when the record has no identity. This retains support for keyed legacy data without accepting a conflicting video.

Remaining beta gates include alternate Facebook layouts and native UI languages, live sponsored-Reel cases, minimized/occluded windows, prolonged playback, cross-device offline sync conflicts and the experimental non-Facebook adapters. The native blocking observations in this run used Facebook's Vietnamese interface. No public release, store submission, commit push or deployment has been performed.

### 2026-11-14 — completed development verification

This closes the pending final run above. The final runtime passed 43/43 unit cases, including both final fault regressions, and all five browser cases against the extracted development ZIP in 35.5 seconds. No cases were skipped. Syntax/manifest/assets and whitespace checks passed. Receipts are `artifacts/syrin-next-final-unit.log` and `artifacts/syrin-next-final-package.log`; redacted live results are in `artifacts/live-verification.json`.

The separate logged-in Chromium session was closed. Its exact owned temporary profile and the test download were removed; cleanup is recorded in `artifacts/live-session-cleanup.json`. The two verified Facebook blocks remain in effect. No other account action was performed during cleanup. The local handoff checkpoint is excluded from the package and from Git.

### 2026-11-14 — continued beta investigation

The owner requested continued work and logged into a fresh isolated Chromium profile. The launch excluded Playwright's flags that disable background timer throttling, occluded-window backgrounding and renderer backgrounding. The actual process arguments confirmed all three flags were absent. No additional blocking or unblocking was performed.

The first live run lasted 1,310 seconds, including 965 seconds with Chrome reporting the owned window as minimized. It observed 19 distinct transitions, 15 ended events, zero recorded navigation failures and four watchdog rescues. This is not a pass for watching every clip to completion: the existing watchdog automatically discarded clips after ten seconds without media progress. A controlled buffering regression reproduced two unwanted transitions in thirty seconds (`artifacts/beta-buffering-red.log`). The watchdog action was replaced by a waiting status; the buffering/resume/end regression and related navigation/reliability tests then passed 12/12 (`artifacts/beta-buffering-green.log`). Before-fix live receipt: `artifacts/beta-live-before.json`.

The separate [offline synchronization investigation](offline-collection-sync.md) reproduced and repaired lost independent edits, resurrected removals and an interrupted local-to-sync publication. Its Chrome-profile evidence uses synthetic delivery and must not be represented as live Google Sync validation.

After reloading the extension and the Facebook page, a new 373-second run remained in the minimized window. It observed two ended events and two distinct transitions, zero watchdog rescues and zero recorded navigation failures. Four samples showed the waiting state on the same subsequent clip; every one was followed by resumed media progress on that clip with no intervening navigation. The samples resumed after 2–6 seconds from their recorded waiting state. They do not measure the full initial buffering duration. The selected long clip was not watched to completion during this bounded run. Receipt: `artifacts/beta-live-after.json`.

Turning the extension off removed its MAIN-world background override. The probe listeners/timer were stopped, the owned window restored, and the temporary browser/profile removed (`artifacts/beta-live-cleanup.json`). The final source suite passed 46/46 with zero skips (`artifacts/beta-complete-unit.log`). Syntax/assets, CHANGELOG structure, whitespace and all 25 relative documentation links also passed.

No independently verified sponsored-Reel sample was captured. Alternate Facebook layouts/languages, longer soak runs, live Google Sync transport and non-Facebook adapters remain beta scope. The result supports the measured behavior in Playwright's headed Chromium; it is not a claim of uninterrupted performance under every Chrome/OS policy.

One later extracted-package run timed out in the profile-page event, PiP close polling and initial worker readiness; two cases passed (`artifacts/beta-package-timeout.log`). The unchanged native-profile case then passed with tracing in 9.1 seconds (`artifacts/beta-profile-trace.log`). The cause of that timing instability is not established. Failed browser cases now retain traces; timeouts, assertions and zero-retry settings are unchanged. These failures remain part of the evidence even if the final package rerun passes.

### 2026-11-14 — accepted beta refinements

The owner accepted the seven-item refinement review, selected MIT and confirmed that no Chrome Web Store item exists. Local commits are authorized; pushing, publishing and Store submission are not part of this pass.

Sponsored-Reel skipping now has an independent gate from end-of-clip auto-next, with shared master disable and timed suspension. The four setting combinations and ad-only state transitions are covered by controlled navigation cases. The failing before-fix run is retained in `artifacts/independent-navigation-red.log`; the corrected navigation/reliability group passed 16/16. An independently identifiable live sponsored-Reel sample has still not been captured.

Settings initially expose four viewing controls and the downloads status. Native disclosure sections hold the library, local block history, advanced controls, experimental platforms and data tools. A strengthened browser case reproduced a toolbar link leaving the library's source picker hidden; the shared reveal helper fixed both hash navigation and toolbar entry (`artifacts/library-disclosure-red.log`, `artifacts/library-disclosure-green.log`). Remote URL subscriptions and their worker request were removed. Existing imported lists and inert legacy URL values are preserved; obsolete granted origins are removed while supported-site grants remain. The worker regression verifies that distinction.

Phase timing captured a direct worker evaluation taking 49,365 milliseconds before returning true, followed by a cleanup evaluation taking 39,212 milliseconds. The failure trace is retained in `artifacts/worker-evaluate-timeout.zip`. Test control now uses a static extension page, Chrome APIs and public runtime messages. Cleanup sends a bounded shutdown signal before closing the context. Test budgets and zero retries remain unchanged.

The first 15 cold-profile repetitions produced 11 passes and four failures (`artifacts/cold-profile-verification.log`): three native-profile timing failures and one PiP replacement failure. A later six-case run passed all three native-profile repetitions and two of three PiP cases (`artifacts/cold-corrected-verification.log`). The remaining PiP failure reproduced an initially empty capture stream. PiP now retains that pending stream until a live track arrives, preserves the old capture during replacement and retries ended captures. Both initial attachment and replacement have failing-before/fixed-after regressions. The final PiP case passed three fresh-profile Chromium repetitions in 53.3 seconds (`artifacts/pip-cold-verified.log`). These targeted results do not erase the earlier failures or establish that every cold start is stable.

The final runtime passed 51/51 unit cases with zero skips (`artifacts/refinement-final-unit.log`); syntax, manifest references and page assets also passed. All five browser cases passed against the extracted beta ZIP in 1.5 minutes (`artifacts/refinement-final-package.log`). The rendered Vietnamese settings and popup were inspected. CI now tests the extracted ZIP before uploading its artifact. Exact handoff archive execution and its hash are recorded separately in the local receipt, so the receipt identifies the immutable bytes it verified.

The development beta packager injects a public identity key into the ZIP while retaining the unkeyed source manifest for the existing checkout installation. Two fresh Google Chrome 152 profiles loaded the same beta ID, `lpchpfodbnamfkompdindpcpdcghodno`. This verifies identity, not cloud delivery. The [transfer guide](../ref/beta-install.md) explains export/import, preserved old installation data and the distinction from a future Store identity. No private signing key was persisted.

The owner attempted Google sign-in and reported that Google refused the session as potentially insecure. No credentials were inspected and no sign-in restrictions were bypassed. Both owned Chrome contexts were closed and their exact temporary root removed. Actual Google Sync remains **NOT_VERIFIED**; the receipt is `artifacts/refinement-cloud-sync.json`. Synthetic storage delivery is not a substitute. A future cloud check needs a supported, manually authenticated setup and the same extension identity.

### 2026-11-14 — late labels and portable local restore

The owner deferred Google Sync and accepted the next five-item pass. A controlled probe reproduced a sponsored label missed when inserted five seconds after clip entry. The new navigation cases cover insertion, character-data changes, delayed visibility, replacement containers, neighboring labels, caption/comment exclusions and master disable. Four before-fix cases failed (`artifacts/late-ads-red.log`); the corrected navigation/reliability group passed 20/20 (`artifacts/late-ads-green.log`). The observer follows only the active Reel container and coalesces mutations. These are controlled DOM results, not a verified live sponsored-Reel sample.

Automatic PiP on tab switches was retired. A saved legacy auto-PiP setting reproduced an unwanted automatic request before removal (`artifacts/auto-pip-retirement-red.log`); the corrected media-control/reliability group passed 7/7. Manual Document PiP and its replacement-stream coverage remain.

Portable backup format 1 preserves supported settings, full local collections, portable preferences, watched IDs and historical block records. It excludes credentials, permissions, running jobs and sync/device internals. Preview is read-only; apply merges collections while retaining existing local entries and stores a pre-restore snapshot before writes. Optional platform permissions are never granted by import. Imported block records are separate, unverified history and never execute account actions.

The initial four backup cases failed before implementation (`artifacts/portable-restore-red.log`). Additional fault injection covers settings-write interruption, worker/browser restart, cancellation, invalid input and permission rechecks. A later review reproduced a null history entry throwing and a pending settings restore preventing a newly confirmed block result from being saved. Both failed in `artifacts/restore-boundaries-red.log`; the corrected storage/worker group passed 29/29 (`artifacts/restore-boundaries-green.log`). This does not authorize or perform another real Facebook block.

The real Chromium UI exported a backup in one fresh profile and imported it into another. Preview/cancellation preserved the target state; confirmation retained existing notes, restored Vietnamese text and settings, labeled imported history and exported the pre-restore copy. Rendered review exposed a stale invalid-file notice after selecting a valid file; a strengthened assertion failed and then passed after the notice was cleared. Language switching during preview also failed a new assertion before its dynamic text was rerendered. Final focused UI receipt: `artifacts/restore-preview-language-green.log`, one case passed in 31.1 seconds.

A cold two-profile run exhausted its unchanged 90-second test budget after a 40,248 ms source-context close and a 17,589 ms second startup. That source close now uses the same bounded shutdown request as final cleanup. The retained trace is `artifacts/restore-language-startup-timeout.zip`; the next run reached the actual localization assertion and failed in 21.9 seconds. No test budget or retry count was increased.

The final source suite passed 64/64 with no failures or skips (`artifacts/next-pass-final-unit.log`). Four Store draft screenshots were captured at 1280 × 800 from the actual extension UI with synthetic records and no live account (`artifacts/store-capture.json`). All four, the Vietnamese popup and the bilingual help page at desktop/narrow widths were visually inspected. The public repository has Issues enabled, but the new local issue form and privacy changes have not been pushed. No report, Store upload or publication was sent.

Long-session verification is recorded separately with exact runtime hashes and distinct output directories. Interrupted probes remain separate from any completed run; elapsed partial attempts are never added together to claim a continuous hour.

### 2026-11-14 — bounded live observations and unfinished soak gate

The owner logged into the isolated secondary Facebook profile. Installed Google Chrome 152.0.7977.76 used its ordinary background scheduling; no Playwright flags disabled timer throttling, occluded-window backgrounding or renderer backgrounding. The probe retained only integer clip/stream identities, timing and media states, not viewing URLs, author/account identifiers or credentials. All eight measured runtime hashes still matched the final source when the observations were reviewed.

The attempt in `artifacts/live-next-standalone-2026-11-14T05-06-44-881Z` stopped at 3,316.129 seconds (55.3 minutes), including about four minutes of comparison setup. It therefore fails the accepted continuous 60-minute viewing gate. It recorded 21 inactive-tab observations spanning 600.43 seconds and 37 confirmed minimized-window observations spanning 1,213.7 seconds. Media time advanced across 268 adjacent same-clip sample pairs in the minimized segment. Eight native ended events and ten distinct clip identities were recorded over the attempt; these counts are not a claim of eight independently verified automatic transitions. No recorded sample reported `navigation-failed`, which does not exclude failures between samples.

Manual Document PiP followed three clip identities and three capture-stream identities. Each later produced advancing PiP playback with nonzero video width and a live video track. During one handoff, two immediate samples had zero width; the next periodic sample, about 4.7 seconds later, showed playback. This bounds recovery only and does not prove a visually seamless handoff. The source video was muted for the probe, so this run makes no claim about physical audio output.

The four short ABBA comparison windows kept the same clip and process set. After excluding the first 30 seconds of each block, observed CPU use was 46.90–62.10 percent of one core with the master switch on and 48.29–55.39 with it off. Total owned Chrome private memory was 793–812 MiB on and 785–801 MiB off. These small, noisy, instrumented samples include Facebook and Chrome; they are neither extension-only overhead measurements nor evidence of a resource saving or leak. The extension remained installed in both conditions.

The control transition exceeded its 45-second deadline around the PiP-to-next-phase boundary. The slow-network segment was not completed, and no throttled-network success is claimed. The replacement direct-context reader in `artifacts/live-next-standalone-2026-11-14T06-21-45-064Z` then stopped at 1,832.305 seconds (30.5 minutes) after three consecutive 15-second read deadlines. Its process-set changes and missing measurements invalidate a complete ABBA comparison. Missing metrics are not reported as zero. Both attempts retain raw samples, phase markers and failure receipts; the cause of the loss of responsiveness remains unresolved.

No independently identifiable sponsored-Reel sample appeared in these probes. The final state is **NOT_MET** for the accepted long watch and **NOT_VERIFIED** for live sponsored skipping and the planned slow-network scenario. Google Sync remains explicitly deferred. The bounded minimized/PiP observations remain useful evidence, but do not close those gates or justify a stable public release.

### 2026-11-14 — structured diagnostics, cleanup and PiP ownership

The owner accepted the follow-up review and will personally invite 3–5 testers and return feedback. Diagnostic records now use an allowlist of reason codes, platform and playback/settings fields, with serialized writes and clearing. Export sanitizes legacy records and discards malformed/private fields. Retained-data management previews, exports and deletes one selected history/backup group. It rejects pending restores and a group whose SHA256 version changed after preview. No cleanup operation performs a Facebook block/unblock or deletes another group or an exported file.

The initial five boundary cases failed before implementation (`artifacts/stability-boundaries-red.log`). The related group later passed 42/42; the stale-preview version assertion has its own failing-before receipt. The real Chromium cleanup UI exercised export, default-cancel focus, cancellation, changed-preview rejection, deletion, preserved native block history and incomplete-restore protection. The legacy export button was consolidated into that section. Refreshed Store screenshots use synthetic data and were visually inspected.

The first full browser run recorded four passes and three failures (`artifacts/stability-browser.log`): settings teardown timeout, a native-profile page-event timeout and a PiP replacement failure. A separate real Chromium probe showed that stopping one stream returned by a MediaStream-backed video's `captureStream()` ended both the source track and another captured track (`artifacts/capture-track-probe.json`). PiP now clones the existing MediaStream. The ownership/log-clear regressions failed before correction, then their related suite passed 27/27. All three fresh-profile PiP repetitions passed, including source liveness after PiP closes (`artifacts/pip-owned-stream-browser.log`).

The final source suite passed 70/70 with no skips (`artifacts/stability-final-unit.log`). A native-profile repetition still had one failure in three while waiting for tab closure; a later instrumented repetition passed three of three in 53.6 seconds. The added failure-state attachment did not change the runtime, assertions, timeouts or retry count. Those passes do not establish the cause of the earlier transport/teardown failures. Their traces remain under `artifacts/stability-browser-failures` and `artifacts/native-profile-cold-failures`.

### 2026-11-14 — completed one-hour observation

The previous outer deadline race could leave its phase function running after the driver had reported a timeout. The new live observer pushes small samples and native media/lifecycle events; its driver has an independent host heartbeat and browser-root measurements. Each control request checks the aborted state before and after awaiting, preventing continuation to another action after a timed-out request. No worker inspector or background-throttling override was added. This corrects measurement behavior, not a proven root cause of every earlier responsiveness loss.

The first startup failed DNS before observing Facebook (`artifacts/live-watch-BCXbZA`). After Windows could resolve and reach the host, a distinct short run completed 212.6 seconds (`artifacts/live-watch-MZoB4m`). A subsequent 1,001-second run was deliberately stopped to apply the independently reproduced PiP ownership fix (`artifacts/live-watch-qowc1Y`). None is added to the final run.

The repaired runtime completed a single 3,609.393-second main watch in installed Chrome 152.0.7977.76 (`artifacts/live-watch-Cu0teo`). All eight runtime hashes still matched. Six integer clip identities were observed. Four native ended events were followed by different clip identities after 0.636, 1.078, 1.058 and 5.242 seconds; no manual Next was issued for those transitions. The sole manual Next was separately recorded at the start of the slow-network phase.

The inactive-tab phase had 40 native inactive-tab records. The 20-minute minimized phase had 80 confirmed minimized-window records, with page samples spanning 1,194.999 seconds. Media time advanced across 229 adjacent same-clip sample pairs. The largest page-sample gap was 33.283 seconds; this bounds the evidence and does not prove every intervening frame. The 10-minute PiP phase had 120 samples with a live track and nonzero frame width on one clip. Its cross-clip behavior is supported separately by real browser fixtures and earlier bounded live observations, not by that single-clip phase.

With a 150 ms latency and 250,000 bytes/s download limit, two waiting events on the new clip were followed by playing on that same clip after 1.550 and 3.043 seconds. Later unthrottled waiting also recovered on the same clip. Buffering was therefore observed, not inferred merely from a network setting. No sample reported navigation failure, but that is not exhaustive proof between samples. One optional browser-window/CPU read exceeded five seconds; renderer events and the host heartbeat continued. Native tab-activation notifications became stale after PiP, so later requested visible-phase labels are not treated as freshly observed active-tab state.

Before the main watch, the same clip had a running AudioContext and live audio track, with nonzero decoded RMS during PiP and background playback. Source mute was off and volume was 0.15. Only numeric measurements were retained, no audio recording. This checks the decoded signal path, not physical speaker output or perceived audio quality. The main watch was muted and excluded that preliminary check from its clock.

The one-hour measurement gate is now completed with the stated observation limits. Google Sync remains deferred; public distribution, new-tester feedback and unobserved compatibility cases remain separate. No new live account block, unblock, invitation, push or Store upload was performed.

The distinct bounded sponsored-content probe observed 17 clip identities before a recorded manual Next exceeded its 15-second deadline (`artifacts/live-watch-yCk0rg`). It captured no qualifying native sponsored label or ad-skip badge. Seventeen manual Next requests were logged, including the final timed-out request; they are not counted as automatic transitions. Live sponsored skipping remains NOT_VERIFIED. This failure does not shorten or extend the separate completed one-hour session.

The final-source master-switch comparison completed 242.255 seconds in its own session (`artifacts/live-watch-2Yf2Ea`). It retained the extension in both conditions and looped the same clip. After discarding the first 30 seconds of each block, the first on block had only one eligible point, so it supplied no interval. The later off intervals had stable process sets and measured 52.14 and 56.38 percent of one CPU core over 30 and 15 seconds respectively; the final on interval measured 65.81 over 15 seconds. Fourteen memory reads failed. Last valid total private-memory snapshots were 852.21 MiB off and 855.62 MiB on. The observed on value was higher in that small sample; it is not evidence of a resource saving. Instrumented whole-Chrome measurements with incomplete ABBA coverage do not establish extension-only overhead or a memory leak. No missing value was replaced with zero.


### 2026-11-14 — final PiP playback-state refinement

A final review reproduced a paused source with a still-playing cloned preview. The existing public PiP regression failed before correction (`artifacts/pip-pause-red.log`). The preview now mirrors source play/pause rather than relying on autoplay. Track-set/lifetime/enabled changes inside the same MediaStream trigger a new owned copy; ended sources release their copies without repeated capture. A first-frame regression also reproduced replacement of a live capture merely because its width was still zero (`artifacts/pip-first-frame-red.log`). That recapture condition was removed. Enabled-track and ended-source regressions retain their own failing-before receipts.

The final source suite passed 71/71 with zero skips (`artifacts/playback-refinement-unit.log`). Real Chromium verified pause/resume in the PiP fixture (`artifacts/pip-pause-browser.log`). A separate live Facebook probe completed 215.177 seconds across six phases with all final runtime hashes unchanged (`artifacts/live-watch-ia1lFY`). Direct observations recorded source and preview paused together, then both resumed with a 1280-pixel PiP frame. Those manual test actions are explicitly logged.

The preceding 3,609-second watch remains evidence for the earlier runtime revision. Only features.js changed afterward; the final short probe and browser checks verify that refinement. The earlier long watch and resource comparison are not silently relabeled as final-revision measurements.

The first candidate ZIP passed six browser cases and failed the native-profile case while a Chrome tab remained loading and Playwright had not delivered its page event (`artifacts/package-before-pause.log`). A bounded failure attachment confirmed the extra Chrome tab existed; it does not prove why page delivery stalled. The source readiness handshake already creates an owned blank tab before registering navigation readiness, so no speculative account-blocking production change was made. A headed Windows diagnostic passed that same native-profile case with unchanged assertions and budgets (`artifacts/native-profile-headed.log`). Final artifact checks record their browser mode explicitly.

### 2026-11-18 — packaged tester kit and profile cleanup

The extracted final beta archive (`SyrinNext_3.20.0-beta.zip`, 40 explicit files) passed all 7/7 isolated Chromium cases in headed Windows mode with unchanged assertions, zero retries and zero unexpected network requests. All 71/71 unit tests, syntax/manifest/link checks and release-metadata checks also passed, and all eight measured runtime file hashes continue to match the post-refinement Facebook probe (`artifacts/live-watch-ia1lFY`). Intermittent headless Windows cold-profile/teardown timeouts remain retained as an open environment limit rather than declared resolved.

`npm run package:test-kit` verified exact archive-to-source byte correspondence and created `SyrinNext_3.20.0-test-kit.zip` with the nested beta archive, bilingual tester guides, feedback template, `BUILD.txt` and `SHA256SUMS.txt`. All owned temporary browser profiles in the OS temporary directory, including the previously retained secondary-account soak profile, were verified unused and removed. Final archive digests and verification receipts are recorded in `artifacts/handoff-receipt.json`. No push, release, Store submission or tester communication was performed.

### 2026-11-20 — resumption and receipt correction

The current eight measured runtime hashes still match the final 215.177-second Facebook probe. The 3,609-second watch and 242-second resource comparison preceded the last PiP refinement; they do not measure its final code. The 2026-11-18 logs retain 71/71 unit passes and 7/7 headed packaged-browser passes. These results do not resolve the earlier intermittent headless failures.

The previous paragraph's receipt reference is stale: `artifacts/handoff-receipt.json` identifies an older 32-file archive. The current 40-file beta and tester kit are identified by `artifacts/handoff-2026-11-20/receipt.json`. The resumption reconciles documentation before packaging and records verification against those exact bytes there.

The former secondary-account profile path is absent, and no matching owned live/test process was found at resumption. The preserved 2026-11-14 cleanup receipt records a rejected deletion. The current check establishes absence, not who removed the profile or when; no deletion was attempted during this resumption. No new Facebook account action or public distribution was performed.

### 2026-12-16 — full-repo hardening, headless Windows resolution and deterministic packaging

A four-domain audit and hardening pass addressed verified P0-P3 findings across playback/blocking, service-worker/storage security, UI/a11y/i18n/docs, packaging and test reliability without altering the local-beta-only decision.

- **Playback, ads, PiP & native blocking (`content.js`, `facebook.js`, `media.js`, `features.js`):** Captured keyboard Enter/Space confirmation alongside clicks on Facebook's native block dialog; tightened profile target resolution, verified-badge stripping, `/reels` and `/people/` URL support and menu/proof selectors; upgraded sponsored-Reel detection for split-span/aria/visibility DOM while filtering hidden decoys; fixed cooldown/MSE `stalled` skip races, infinite `navigation-failed` retries and SPA route transitions; removed retired native-PiP auto-reopen and added `pipOpening`/playback-sync guards; added Relay nested `progressive_urls` resolution and `isTrusted` volume guards; fixed HUD `.vertical`/`.edge-left`/`.edge-right` docking, split keyboard-accessible volume controls, Escape focus restoration, Shadow DOM toast/skip-badge isolation and VI skip-list vs Facebook-block wording; normalized `content.js` to pure LF.
- **Service worker, storage & privacy (`shared.js`, `storage.js`, `background.js`, `manifest.json`, `PRIVACY.md`, `privacy.html`):** Removed `SN_BLOCK_RECORD` from external message dispatch; added orphaned `syrinSyncData_*` chunk GC and remote-pending snapshot overwrite protection; preserved existing Chrome Sync settings on fresh second-device install; enforced explicit per-platform download CDN allowlists, credential/port URL rejection and strict `SyrinNext/*.mp4` filenames; sanitized snapshots before export/recovery; serialized `SN_DATA_EXPORT` for legacy backups and cleared `dlDone` with viewing history; persisted active block metadata to `chrome.storage.session` and guarded `cancelFacebookBlock` tab closure on `submitted === false`.
- **UI, library, docs, Store drafts & packaging (`ui.js`, `theme.css`, `hud.css`, `popup.*`, `options.*`, `library.js`, `help.html`, `README.md`, `CHANGELOG.md`, `docs/arch/runtime.md`, `docs/ref/*`, `store/README.md`, `scripts/*`, `.github/workflows/ci.yml`):** Moved Options `#notice` outside `<header>`, added `SyrinUI.prompt` (exposing favorite notes on default settings), hardened `SyrinUI.confirm` (`aria-describedby`, `:host { all: initial; color-scheme: dark }`), added confirmation on destructive clear buttons, live snooze indicators, EN singular/plural formatting, `blockVerified` badge and documented `Alt + Shift` shortcuts; aligned bilingual 8-task tester guides with `beta-feedback.md` and added English transfer instructions in `beta-install.md`; expanded `scripts/check.mjs` (`#`-fragment HTML links, `_locales`, `ui.js` keys, tooling modules); removed `'v*'` from CI tag triggers; made `package.py` (28 deterministic LF-normalized runtime + root user doc files, excluding internal `docs/*`) and `package-test-kit.py` (7 deterministic files, guarded `manifest.get('key')`) bit-for-bit reproducible.
- **Headless Windows timeout resolution (`playwright.config.mjs`, `tests/*`, `scripts/verify-package.py`, `package.json`):** Resolved intermittent headless Windows cold-profile/teardown timeouts via `PLAYWRIGHT_DISABLE_SERVICE_WORKER_NETWORK=1`, opt-in failure tracing (`SYRIN_TRACE=1`), explicit route/page teardown before `context.close()`, retryable `rm` cleanup and removing the redundant `chrome://extensions/` Developer Mode click-dance.

| Check | Observed result (2026-12-16) |
| --- | --- |
| `npm run check` | Exit 0; 11 runtime scripts, 7 tooling modules, locales, i18n keys, manifest assets and `#`-fragment local HTML links validated. |
| `npm test` | Exit 0; 104 passed, 0 failed, 0 skipped (20,768 ms). |
| `npx playwright test --retries=0` ×3 (headless Chromium `1248`, `156.0.8078.4`) | Exit 0 ×3; 21/21 passed (7/7 in 34.4s, 44.8s, 37.4s; max close 1,506 ms; max open native profile 271 ms; 0 retries; 0 unexpected requests). |
| `npm run package` + `npm run package:test-kit` ×2 | Exit 0 ×2; byte-for-byte identical SHA256s: `SyrinNext_3.20.0-beta.zip` (`133,168 bytes`, 28 files, `09fe0e95f5d3338bf5bad81fb02b38af641e6ffc39a3813ed1601a87fa859c5f`, build code `09fe0e95f5d3`) and `SyrinNext_3.20.0-test-kit.zip` (`141,074 bytes`, 7 files, `985b34bd845ff847b4b05e144c0a95d147a793b38372e2d07b7d60e68b61a9c9`). |
| `npm run test:package -- --retries=0` (extracted `09fe0e95f5d3` ZIP) | Headless: exit 0, 7/7 passed (28.4s, max close 698 ms). Headed (`SYRIN_HEADED=1`): exit 0, 7/7 passed (41.8s, max close 992 ms). Zero retries, zero unexpected requests. |
| `node scripts/capture-store.mjs` | Exit 0; 8 captures (`hud`, `popup`, `settings`, `restore` in VI/EN) at 1280 × 800 on synthetic offline fixtures (`artifacts/store-capture.json`), visually audited clean. |
| Hygiene & lints | `scythe.py`, `suite_lint.py`, `release_lint.py`, `plan_lint.py`, local Markdown links and `git diff --check` exit 0; 0 lingering Chromium/Playwright processes; 0 stray temp dirs. |

Revision boundary: the earlier 2026-11-14 live Facebook 3,609.393-second soak, 242.255-second resource comparison and 215.177-second PiP probe were measured on the prior runtime revision before this 2026-12-16 hardening pass and are not represented as live measurements of the modified runtime. Post-hardening live Facebook observation, an independently verified sponsored-Reel sample, physical speaker output, 3-5 tester feedback, alternate layouts/platforms and deferred Google Sync remain open external gates. No push, release, Store upload or live Facebook account action was performed.

#### Post-hardening live Facebook probes (2026-12-16, commit `37827f8`)

Two bounded live Facebook Reels probes subsequently ran against committed HEAD `37827f8` in installed Google Chrome `152.0.7977.76` on Windows using an isolated temporary secondary-account profile (normal Chrome profile untouched; zero new Facebook blocks or unblocks; zero raw URLs, handles or account IDs persisted). In both runs, all 8/8 runtime JS SHA256 hashes matched `git show 37827f8:<file>` identically (`runtimeUnchanged: true`), `accountChanged` remained `false` on every sample, `control.jsonl` was absent (`0` control errors), `lifecycle.jsonl` showed 5 normal load events only (`0` extension context destructions) and all `browser.jsonl` polls succeeded (`14/14` and `13/13` with stable browser PIDs).

| Probe | Artifacts | Observed result (2026-12-16, HEAD `37827f8`) |
| --- | --- | --- |
| `--short --audio-check` | `artifacts/live-watch-t8buAH` | `SHORT_PROBE_COMPLETED`, `214.493s` (excluding ~19s audio check), `49` samples, max gap `5,012 ms` (`minimized`), `0` errors. Native `other-tab` (`active: false`, 6 samples) and `2` native `window: "minimized"` observations (8 samples advancing `84.53s -> 119.54s`, `paused: false`, `pageVisibility: "visible"`). `pause-resume-check.json` PASS (`paused: true/true`, `resumed: false/false`, `1080px`); `8/8` PiP samples had `pipLive: true` (`1080px`). Slow-network (`150 ms`, `250,000 B/s` down) transitioned via `1` logged manual Next (`+1,461 ms`) and played `3.92s -> 33.92s` with `0` `waiting`/`stalled` events (buffering recovery not exercised; `0` `ended` transitions in Probe 1). Decoded audio check: `AudioContext` `running`, `1` live audio track, `audioSameClip: true`, nonzero RMS in PiP (`0.021827`) and background (`0.003964`); post-PiP-close `audio-visible` read `0` (matching 2026-11-14). Tab-activation notifications became stale after PiP. |
| `--ads` | `artifacts/live-watch-T5aSuG` | `BOUNDED_AD_PROBE_COMPLETED`, `205.410s`, `62` samples, max in-phase gap `5,004 ms`, `21` unique clip identities, `0` errors. All `19/19` logged manual-Next requests succeeded (`+1,503 ms` cold first click, then `103-153 ms` on transitions `2..19`, `0` timeouts), plus `1` genuine automatic end-of-clip auto-next (`clip 20 -> clip 21` inside `ad-sample-20` with no manual Next after an `8.545s` clip ended, `playing` `151 ms` later). `0` `native-sponsored-label` events, `0` `skip-badge` events, `0` false-positive skips, `sponsored-label.png` absent. |

Open boundaries after these probes: live sponsored-Reel skipping remains `NOT_VERIFIED` (zero qualifying ads observed in 21 clips; `scripts/live-observer.mjs` inspects leaf `a,span` text only and saves no screenshots of non-matching clips, so zero events verifies zero false positives and zero plain-leaf missed ads without ruling out an unseen obfuscated label). Decoded RMS does not prove physical speaker output. The earlier 2026-11-14 continuous 60-minute soak and CPU/memory comparison remain historical evidence for the prior revision; a post-hardening 60-minute continuous soak, live `waiting -> playing` buffering recovery, 3-5 tester feedback, alternate layouts/platforms and deferred Google Sync remain separate open gates. Post-run verification confirmed zero owned Chrome processes (`OWNED_COUNT=0`) and `artifacts/live-watch-active.json` absent; the temporary secondary-account profile remains retained on disk.

#### Post-hardening 60-minute continuous soak and second ad probe (2026-12-16, commit `6c40104`)

A continuous 60-minute Facebook Reels soak and a second bounded `--ads` probe subsequently ran against committed HEAD `6c40104` (identical 8/8 runtime JS SHA256 hashes to `37827f8`) in installed Google Chrome `152.0.7977.76` on Windows using the same isolated temporary secondary-account profile (normal Chrome profile untouched; zero new Facebook blocks or unblocks; zero raw URLs, handles or account IDs persisted). In both runs, 8/8 runtime hashes matched `git show 6c40104:<file>` identically (`runtimeUnchanged: true`), `accountChanged` stayed `false` on every sample (`730/730` and `62/62`), `sequence` stayed contiguous (`1..764` and `1..108`) with monotonic `ms`, `control.jsonl` and `failure.json` were absent (`0` control errors), `lifecycle.jsonl` showed normal startup events only (`5` and `4`; `0` context destructions), `0` `navigation-failed` or media errors occurred, and all `browser.jsonl` polls succeeded (`240/240` and `13/13` with constant 11-process sets and stable browser PIDs).

| Run | Artifacts | Observed result (2026-12-16, HEAD `6c40104`) |
| --- | --- | --- |
| 60-min `--audio-check` | `artifacts/live-watch-zp7yVG` | `PLANNED_WATCH_COMPLETED`, `3,607.344s` (excluding `20.904s` setup + preliminary audio check), `730` samples, max in-phase gap `5,433 ms` (`minimized`; `5,482 ms` cross-phase; `0` gaps > 6s), `4` unique clips, `0` errors. `2` automatic end-of-clip transitions with `0` manual Next (`clip 1 -> 2` in `visible` `+0.451s` after `ended`; `clip 2 -> 3` in natively inactive `other-tab` across `40/40` `tabActive: false` polls) plus `1` logged manual Next (`clip 3 -> 4`, `+322 ms`) at `slow-network` entry. Native `minimized` confirmed `79/79` `window: "minimized"` polls across `240` samples (`239/239` adjacent pairs advancing `+1,187.551s` over `1,194.938s` = `99.38%` real-time, `paused: false`, `pageVisibility: "visible"`). Document PiP (`600s`, single `clip 3`, single cloned stream, `0` `nativePip`) recorded `121/121` `pipLive: true` samples with `120/121` `pipWidth > 0` dynamically tracking source ABR (`1920 -> 960 -> 1280 -> 960 -> 1920`, `pipTime` `0s -> 599.805s`, drift `-0.048s..+0.006s`) after `1` pre-first-frame sample (`pipWidth: 0` at `281 ms`, no recapture). Under `slow-network` (`180s`, `150 ms` latency, `250,000 B/s` down), `4` same-clip `waiting -> playing` buffering recoveries completed on `clip 4` in `3.766s`, `2.218s`, `3.716s` and `3.079s` with `0` premature skips (following `3` unthrottled same-clip recoveries in `visible` of `6.273s`, `12.430s` and `4.358s`). Preliminary decoded audio check recorded `AudioContext` `running`, `1` live audio track, `audioSameClip: true`, nonzero RMS in PiP (`0.137110`) and inactive-tab background (`0.046042`), and `0` post-PiP-close `audio-visible`. Native tab-activation notifications again became stale after PiP closed. |
| `--ads` (Run 2) | `artifacts/live-watch-JJGTGF` | `BOUNDED_AD_PROBE_COMPLETED`, `206.797s`, `62` samples, max in-phase gap `5,011 ms`, `21` unique clip identities (`20` clips observed ~10s each plus transient `423 ms` `clip 5` during a `10.007s` end-of-clip / `manual-next` boundary collision), `0` errors. All `19/19` logged manual-Next requests succeeded (`+1,595 ms` cold first click, `105-139 ms` on `17` warm clicks, `+511 ms` on colliding `ad-sample-5`, `0` timeouts), plus `1` automatic end-of-clip transition (`clip 4 -> 5`, `ended: true`). `0` `native-sponsored-label` events, `0` `skip-badge` events, `0` false-positive skips, `sponsored-label.png` absent. |

Observed limits and remaining open gates: this run closes the post-hardening continuous 60-minute Facebook soak and live `waiting -> playing` buffering recovery gates on the 2026-12-16 runtime while retaining the prior 2026-11-14 CPU/memory comparison as separate historical evidence. Live sponsored-Reel skipping remains `NOT_VERIFIED` (`0` qualifying ads observed across `42` cumulative post-hardening `--ads` clips; `scripts/live-observer.mjs` scans leaf `a,span` text only and saves no non-matching clip screenshots). Decoded audio RMS does not prove physical speaker output, the 10-minute PiP soak phase stayed on a single clip (cross-clip PiP handoff rests on prior fixtures and probes), and the `5,433 ms` max in-phase gap (`5,482 ms` cross-phase) bounds continuity without proving every intervening frame. 3-5 tester feedback, alternate Facebook layouts/languages, experimental platforms and deferred Google Sync remain open external gates. Post-run checks confirmed `OWNED_COUNT=0`, `artifacts/live-watch-active.json` absent and the temporary secondary-account profile retained on disk.
