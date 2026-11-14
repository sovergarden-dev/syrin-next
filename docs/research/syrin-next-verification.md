# Syrin Next implementation verification

Status: amended 2026-11-14. See [Amendments](#amendments) for current verification results.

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
