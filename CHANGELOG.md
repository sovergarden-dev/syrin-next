# Changelog

## [Unreleased]

### Added

- Add structured diagnostic reason codes and serialized, bounded recording without free-form private details.
- Add group-specific export and confirmed deletion of retained local history/backups, protecting pending restores and stale previews.
- Add bilingual small-group tester tasks, a feedback form and a test-kit packager with archive checksums.
- Add opt-in live probes with redacted observations, bounded controls and independent host heartbeats.

- Add Facebook blocking through an owned author-profile tab and Facebook's native confirmation, verified local block history and serialized collection updates.
- Add a dedicated bilingual settings/library page, timed auto-next suspension, previous-clip control and redacted diagnostic exports.
- Add regression tests, isolated Chromium extension tests with failure traces, explicit runtime packaging and release guards.
- Add MIT licensing and a pinned identity for the separate unpacked beta package.
- Add versioned local backups with import preview, retained pre-restore copies and resumable or cancellable interrupted restores; imported block history remains separate from native confirmations.
- Add bilingual quick-start help, a guided bug-report template and reviewable Chrome Web Store listing materials.

### Changed

- Consolidate the legacy backup export into retained-data management.

- Rename the project and repository to Syrin Next, retaining internal compatibility identifiers and existing stored collections.
- Prioritize Facebook, request other-platform/download permissions on demand and keep advanced library tools optional.
- Move private notes, folders and library management out of website overlays into the extension page.
- Default new installations to watching the complete clip; preserve existing user-configured offsets.
- Track active videos through DOM changes instead of repeatedly scanning the whole document; stop observation outside active supported pages.
- Report Chrome download transfer states without claiming independent media-integrity verification.
- Retain legacy collection backups and synchronize complete byte-bounded snapshots without silently removing local-only legacy entries.
- Separate end-of-clip auto-next from sponsored-Reel skipping, with an ad-only status and shared master/snooze controls.
- Collapse advanced settings, library tools and experimental platforms while preserving direct toolbar navigation into those sections.
- Validate the extracted ZIP in CI; record browser phase timings and use the extension message API instead of direct worker debugging for test control.

### Deprecated

- Retire the unverified Instagram feedback macro. Instagram auto-next and local author skipping remain experimental options.

### Removed

- Remove duplicate click dispatch, periodic service-worker pings, unused background navigation bookkeeping and guessed CDN download fallbacks.
- Remove automatic Facebook unblocking based on cached display names; link to Facebook's own management page instead.
- Remove the duplicate extension block-confirmation dialog and the unsupported Reel-menu blocking path.
- Replace the automatic 10-second stalled-playback skip with a waiting status; buffering alone no longer discards an unfinished clip.
- Retire remote URL subscriptions and wildcard optional host access while retaining imported lists and inert legacy settings.
- Remove automatic PiP on tab switching while preserving manually opened PiP and inert legacy settings.

### Fixed

- Keep PiP pause/resume and track changes synchronized with its source, release ended-source copies, and wait for the first frame without repeatedly replacing a live capture.

- Clone an existing MediaStream for PiP so closing or replacing its capture cannot stop the source video.
- Serialize activity-log clearing with diagnostic writes so old events cannot reappear after clearing.
- Reject stale or altered extension archives before browser verification or test-kit packaging.

- Cancel pending navigation strategies when automation is disabled and keep one transition per navigation operation.
- Scope sponsored-content detection to the current Reel.
- Observe late sponsored-label changes in the active Reel, including text and visibility changes, while ignoring neighboring Reels and caption/comment labels.
- Restore background-play overrides when disabled and keep active PiP following replacement videos in lite mode.
- Bind download metadata to the original clip and mark completion only after Chrome confirms it.
- Resolve Facebook's ID-bound progressive delivery URLs, preferring HD and rejecting failed, conflicting or unrelated video identities.
- Propagate synced author removals and serialize concurrent collection edits.
- Merge offline collection edits by per-item logical revisions, preserve deletion history and resume membership writes interrupted by worker termination; retain local data when sync capacity is exhausted.
- Keep a playlist owned by its starting tab and session; stale advance/stop requests cannot change a newer playlist.
- Require actual browser user activation before unmuting, including before clicking the site's native mute control.
- Wait for profile content readiness before opening native block controls; retain cancellation during startup and clean up tabs using canonical profile identities.
- Keep a lost cancellation acknowledgement unverified instead of incorrectly claiming the Facebook action was cancelled.
- Keep initial PiP captures pending until a live video track arrives, wait for live replacement tracks before handoff and recover an ended capture in lite mode.

### Security

- Validate collection imports and media origins, preserve local data on sync failure and redact viewing identities from diagnostic exports.

## [3.20.0] - 2026-10-21

### Changed

- Preserve the published Auto Next 3.20.0 baseline. Its original README and release history remain available at commit c080527.

## [3.19.0] - 2026-10-18

### Added

- Add GitHub Actions syntax validation and release ZIP packaging.
- Add optional copyright-muted skipping, skip-reason badges and the Instagram feedback macro.

### Changed

- Reduce background scanning when the tab is hidden and playback is paused.
