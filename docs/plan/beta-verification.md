# Syrin Next beta verification

Started 2026-11-14 after the [completed implementation](done/syrin-next.md). Scope follows the [Facebook-first product](../biz/product.md). The owner requested continued work; publication and pushing remain separate.

## Accepted refinements

Authorized on 2026-11-14 by the owner: "đồng ý tất cả và tiếp tục" after the seven-item review. Local commits are included; public publication remains separate.

- [x] Separate sponsored-Reel skipping from end-of-clip auto-next, retaining master disable and timed suspension.
- [x] Make CI validate the extracted ZIP before uploading it.
- [x] Investigate cold Chromium waits with phase timings and failure traces; preserve strict outcomes.
- [x] Reduce the default settings surface and collapse advanced/library/experimental controls.
- [x] Establish a stable beta identity with a safe data-transfer path.
- [ ] Verify actual Google Sync when an authorized test account is available.
- [x] Retire remote URL subscriptions from the first beta while preserving imported lists and previously saved data.
- [x] Apply MIT licensing and prepare coherent local commits with a package receipt in the local handoff.

The existing two verified Facebook blocks must not be repeated. The owner selected MIT and confirmed that no Chrome Web Store item exists. The pinned unpacked beta identity does not reserve a future Store identity.

## Earlier verification

- [x] Exercise independent offline collection edits and deletions through the existing storage API; repair reproduced loss and verify upgrades in two isolated Chromium profiles. Live Google cloud delivery remains unverified.
- [x] Exercise repeated playback transitions and teardown: a 1,310-second baseline exposed four premature watchdog skips; the corrected 373-second run retained and resumed a buffering clip with no rescue skip.
- [x] Check minimized playback with Chromium's ordinary background scheduling and the owner's secondary Facebook login; verify override cleanup after disabling. Inactive-tab playback also has the earlier bounded smoke evidence.
- [ ] Observe sponsored-Reel handling if an actual sample appears; do not manufacture a live pass from fixtures.
- [x] Update current behavior, evidence, development package and local checkpoint after the fixes. The exact final package receipt is kept in the local artifacts directory.

## Current evidence

The current source passes 51 unit cases with no skips. The final PiP correction passed three fresh-profile Chromium repetitions. Two isolated Chromium profiles also passed the earlier previous-protocol upgrade and independent-edit merge checks. Google Chrome loaded the same pinned beta ID in two isolated profiles. See the [verification amendments](../research/syrin-next-verification.md#amendments) and [offline sync decision](../research/offline-collection-sync.md). Exact package results and hashes are recorded in the local handoff receipt. Native block history was not changed during this phase.

## Remaining beta scope

The sponsored-Reel item above remains unverified because no independently identifiable live sample was captured. The owner reported that Google refused sign-in in the isolated Chrome sessions; both sessions were closed and their temporary profiles removed. Live Google Sync therefore remains unverified. Alternate native Facebook languages/layouts, longer sessions and the experimental non-Facebook adapters still need separate evidence. This plan stays open for that scope; no publication is implied.

Cold-profile investigation reproduced delayed worker-debugging calls and PiP captures without live tracks. The harness now uses extension-page API calls, and PiP waits for a live track before handoff. Earlier failures remain recorded; targeted repetitions do not establish that every cold run is stable. Keep phase timings and failure traces; no assertion, timeout or zero-retry setting was relaxed.

## Boundaries

The two previously selected Facebook profiles remain blocked. Do not repeat blocking or unblock them. This phase needs no additional account mutation. Keep account identifiers, video metadata and browser profiles out of the repo and deliverable. Do not access the normal Chrome profile.

Synthetic two-device storage delivery can prove collection conflict handling but cannot prove Google's live cloud transport. A bounded watch run is recorded with its measured duration and transitions. All unobserved external cases remain explicitly unverified.
