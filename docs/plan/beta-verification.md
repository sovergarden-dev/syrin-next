# Syrin Next beta verification

Started 2026-11-14 after the [completed implementation](done/syrin-next.md). Scope follows the [Facebook-first product](../biz/product.md). The owner requested continued work; publication and pushing remain separate.

## Accepted refinements

Authorized on 2026-11-14 by the owner: "đồng ý tất cả và tiếp tục" after the seven-item review. Local commits are included; public publication remains separate.

- [x] Separate sponsored-Reel skipping from end-of-clip auto-next, retaining master disable and timed suspension.
- [x] Make CI validate the extracted ZIP before uploading it.
- [x] Investigate cold Chromium waits with phase timings and failure traces; preserve strict outcomes.
- [x] Reduce the default settings surface and collapse advanced/library/experimental controls.
- [x] Establish a stable beta identity with a safe data-transfer path.
- Deferred by the owner on 2026-11-14: actual Google Sync. It remains unverified and is excluded from this beta pass.
- [x] Retire remote URL subscriptions from the first beta while preserving imported lists and previously saved data.
- [x] Apply MIT licensing and prepare coherent local commits with a package receipt in the local handoff.

The existing two verified Facebook blocks must not be repeated. The owner selected MIT and confirmed that no Chrome Web Store item exists. The pinned unpacked beta identity does not reserve a future Store identity.

## Accepted next pass

The owner accepted the five-item follow-up review on 2026-11-14. Follow the [Facebook-first product](../biz/product.md); no push, Store submission or publication is authorized.

- [x] Detect sponsored labels that appear after the initial checks, without scanning unrelated Reels or treating captions as ads.
- [x] Add versioned local backup, import preview and a recoverable restore of settings, collections and historical block records. Imported history must never perform Facebook actions or imply a new external verification.
- [ ] Measure a 60–90 minute live Facebook session with the secondary account, including background/PiP transitions and a bounded enabled/disabled performance comparison. Record actual duration and any unobserved cases.
- [x] Retire automatic PiP, retain manual PiP and preserve existing playlist/bulk/filter data while freezing expansion of those advanced features.
- [x] Prepare bilingual onboarding/support and a reviewable Chrome Web Store submission folder with real UI screenshots, privacy text and an honest compatibility statement.

The sponsored-label regression was reproduced before this pass: a label present immediately triggered one navigation; the same label inserted after five seconds triggered none during the next eight seconds. This was a controlled fixture, not a live ad.

## Earlier verification

- [x] Exercise independent offline collection edits and deletions through the existing storage API; repair reproduced loss and verify upgrades in two isolated Chromium profiles. Live Google cloud delivery remains unverified.
- [x] Exercise repeated playback transitions and teardown: a 1,310-second baseline exposed four premature watchdog skips; the corrected 373-second run retained and resumed a buffering clip with no rescue skip.
- [x] Check minimized playback with Chromium's ordinary background scheduling and the owner's secondary Facebook login; verify override cleanup after disabling. Inactive-tab playback also has the earlier bounded smoke evidence.
- [ ] Observe sponsored-Reel handling if an actual sample appears; do not manufacture a live pass from fixtures.
- [x] Update current behavior, evidence, development package and local checkpoint after the fixes. The exact final package receipt is kept in the local artifacts directory.

## Current evidence

The current source passes 64 unit cases with no skips. The full six-case browser suite passed before the final restore-boundary and preview-localization corrections; the strengthened two-profile restore case passed after those corrections. Final extracted-package verification and the immutable archive hash are recorded in the local handoff receipt. The previous PiP correction passed three fresh-profile Chromium repetitions. Earlier synthetic two-profile upgrade/conflict evidence stays separate from Google cloud delivery. See the [verification amendments](../research/syrin-next-verification.md#amendments) and [offline sync decision](../research/offline-collection-sync.md). No additional live Facebook block or unblock was performed.

The accepted 60–90 minute watch remains **NOT_MET**. The longest new attempt stopped at 55.3 minutes including the initial four-minute comparison; another stopped at 30.5 minutes. Both hit probe/control deadlines. The cause is unresolved, so these failures are neither hidden nor attributed to the extension without a reproduction. Bounded evidence includes 1,213.7 seconds of sampled minimized-window coverage and manual PiP following three clip/stream identities. The slow-network phase was not completed. Attempts are not added together, and noisy whole-browser measurements do not establish an extension-only CPU or memory saving.

## Remaining beta scope

The sponsored-Reel item above remains unverified because no independently identifiable live sample was captured. The owner reported that Google refused sign-in in the isolated Chrome sessions; both sessions were closed and their temporary profiles removed. Live Google Sync therefore remains unverified. Alternate native Facebook languages/layouts, longer sessions and the experimental non-Facebook adapters still need separate evidence. This plan stays open for that scope; no publication is implied.

Cold-profile investigation reproduced delayed worker-debugging calls and PiP captures without live tracks. The harness now uses extension-page API calls, and PiP waits for a live track before handoff. Earlier failures remain recorded; targeted repetitions do not establish that every cold run is stable. Keep phase timings and failure traces; no assertion, timeout or zero-retry setting was relaxed.

## Boundaries

Two selected Facebook profiles were previously verified blocked. Do not repeat or reverse those actions. This phase needs no additional account mutation. Keep account identifiers, video metadata and browser profiles out of the repo and deliverable. Do not access the normal Chrome profile.

Synthetic two-device storage delivery can prove collection conflict handling but cannot prove Google's live cloud transport. A bounded watch run is recorded with its measured duration and transitions. All unobserved external cases remain explicitly unverified.
