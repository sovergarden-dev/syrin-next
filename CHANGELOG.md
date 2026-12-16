# Changelog

## [4.0.0] - 2026-12-16

### Added

- Add structured diagnostic reason codes and serialized, bounded recording without free-form private details.
- Add group-specific export and confirmed deletion of retained local history/backups, protecting pending restores and stale previews, plus extension-page-only `SN_DATA_EXPORT`.
- Add bilingual small-group tester tasks, a feedback form, English transfer instructions and a deterministic test-kit packager with archive checksums.
- Add opt-in live probes with redacted observations, bounded controls and independent host heartbeats.
- Add Facebook blocking through an owned author-profile tab and Facebook's native confirmation, verified local block history and serialized collection updates.
- Add a dedicated bilingual settings/library page, timed auto-next suspension with remaining-time status, previous-clip control, themed prompt/confirmation dialogs and redacted diagnostic exports.
- Add regression tests, isolated Chromium extension tests with failure traces, explicit runtime packaging and release guards.
- Add MIT licensing and a pinned identity for the separate unpacked beta package.
- Add versioned local backups with import preview, retained pre-restore copies and resumable or cancellable interrupted restores; imported block history remains separate from native confirmations.
- Add bilingual quick-start help (including `Alt + Shift` shortcuts and filename template placeholders), a guided bug-report template and reviewable Chrome Web Store listing materials.

### Changed

- Consolidate the legacy backup export into retained-data management and expose favorite notes without requiring advanced library tools.
- Package only runtime files and root user documentation (`README.md`, `README.vi.md`, `PRIVACY.md`, `LICENSE`, `help.html`, `privacy.html`) in deterministic LF-normalized extension ZIPs while keeping tester guides in the test-kit archive.
- Sync `origin/main` PRs #1-#5 and adopt the English `README.md` + Vietnamese `README.vi.md` split for Syrin Next 4.0.0, removing dead legacy unblock test and v3.20.0 popup screenshot artifacts.
- Rename the project and repository to Syrin Next, retaining internal compatibility identifiers and existing stored collections.
- Prioritize Facebook, request other-platform/download permissions on demand and keep advanced library tools optional.
- Move private notes, folders and library management out of website overlays into the extension page.
- Default new installations to watching the complete clip; preserve existing user-configured offsets.
- Track active videos through DOM changes instead of repeatedly scanning the whole document; stop observation outside active supported pages.
- Report Chrome download transfer states without claiming independent media-integrity verification.
- Retain legacy collection backups and synchronize complete byte-bounded snapshots without silently removing local-only legacy entries.
- Separate end-of-clip auto-next from sponsored-Reel skipping, with an ad-only status and shared master/snooze controls.
- Collapse block history, library, advanced settings, experimental platforms and data tools while preserving direct toolbar navigation into those sections.
- Validate the extracted ZIP, `_locales`, `ui.js` i18n keys, tooling modules and `#`-fragment HTML links in CI; use bare semver tag triggers and anchored non-empty release-notes checks.

### Deprecated

- Retire the unverified Instagram feedback macro. Instagram auto-next and local author skipping remain experimental options.

### Removed

- Remove duplicate click dispatch, periodic service-worker pings, unused background navigation bookkeeping, unused `ui.js` keys and guessed CDN download fallbacks.
- Remove automatic Facebook unblocking based on cached display names; link to Facebook's own management page instead.
- Remove the duplicate extension block-confirmation dialog and the unsupported Reel-menu blocking path.
- Replace the automatic 10-second stalled-playback skip with a waiting status; buffering alone no longer discards an unfinished clip.
- Retire remote URL subscriptions and wildcard optional host access while retaining imported lists and inert legacy settings.
- Remove automatic PiP on tab switching and native PiP auto-reopening while preserving manually opened PiP and inert legacy settings.

### Fixed

- Fix Vietnamese skip-list badge copy so skipped authors are never labeled as Facebook blocks, and distinguish verified Facebook block history with a dedicated Confirmed badge.
- Fix HUD vertical edge docking (`.vertical`/`.edge-left`/`.edge-right`), toggle label wrapping, split keyboard-accessible volume buttons, Escape focus restoration, Shadow DOM toast/skip-badge isolation and `hud.css` `color-scheme` preservation.
- Fix Options sticky notice placement outside `<header>`, confirmation dialogs for destructive clear actions, live snooze status, localized page title/navigation labels, pluralization, `SyrinUI.confirm` `aria-describedby` and `library.js` reorder/source-tab race guards.
- Fix `scripts/package-test-kit.py` missing-key crash on release manifests, `scripts/capture-store.mjs` fallback to `manifest.version` when `version_name` is absent, and non-reproducible ZIP timestamps/CRLF differences across operating systems.
- Keep PiP pause/resume and track changes synchronized with its source, release ended-source copies, and wait for the first frame without repeatedly replacing a live capture.
- Clone an existing MediaStream for PiP so closing or replacing its capture cannot stop the source video.
- Serialize activity-log clearing with diagnostic writes so old events cannot reappear after clearing.
- Reject stale or altered extension archives before browser verification or test-kit packaging.
- Cancel pending navigation strategies when automation is disabled and keep one transition per navigation operation.
- Scope sponsored-content detection to the current Reel and observe late label, text, icon, split-span and visibility changes while ignoring neighboring Reels, hidden decoys and caption/comment labels.
- Restore background-play overrides when disabled and keep active PiP following replacement videos in lite mode.
- Bind download metadata to the original clip, mark completion only after Chrome confirms it and clear downloaded-clip tracking alongside viewing history.
- Resolve Facebook's ID-bound progressive delivery URLs, preferring HD and rejecting failed, conflicting or unrelated video identities.
- Propagate synced author removals, serialize concurrent collection edits, garbage-collect orphaned sync chunks and prevent overwriting incomplete remote sync snapshots.
- Merge offline collection edits by per-item logical revisions, preserve deletion history and resume membership writes interrupted by worker termination; retain local data when sync capacity is exhausted.
- Keep a playlist owned by its starting tab and session; stale advance/stop requests cannot change a newer playlist.
- Require actual browser user activation before unmuting, including before clicking the site's native mute control.
- Wait for profile content readiness before opening native block controls; retain cancellation during startup, support keyboard confirmation and clean up tabs using canonical profile identities.
- Keep a lost cancellation acknowledgement unverified instead of incorrectly claiming the Facebook action was cancelled.
- Keep initial PiP captures pending until a live video track arrives, wait for live replacement tracks before handoff and recover an ended capture in lite mode.

### Security

- Remove `SN_BLOCK_RECORD` from external runtime message dispatch, tighten download host/filename validation, validate collection imports and media origins, preserve local data on sync failure and redact viewing identities from diagnostic exports.

## [3.20.0] - 2026-10-21

### Changed

- Preserve the published Auto Next 3.20.0 baseline. Its original README and release history remain available at commit c080527.

## [3.19.0] - 2026-10-18

### Added

- Add GitHub Actions syntax validation and release ZIP packaging.
- Add optional copyright-muted skipping, skip-reason badges and the Instagram feedback macro.

### Changed

- Reduce background scanning when the tab is hidden and playback is paused.
