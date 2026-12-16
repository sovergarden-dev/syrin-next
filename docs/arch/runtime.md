# Runtime and persistence

> updated 2026-12-16 · 4.0.0

Product scope: [Facebook-first viewing and control](../biz/product.md).

## Boundaries

- `shared.js`: defaults, platform capabilities, strict URL normalization (`siteOf`, `cleanPage`, `normalizePageUrl`, `facebookProfile` rejecting credentials/ports), code-point truncation (`clipText`), text-input detection and single-click dispatch.
- `content.js`: active-video registry, stable clip context, media events, cancellable navigation, contextual ad detection (including split-span/aria/visibility checks), temporary holds and Shadow DOM skip badges (`data-syrin-badge`).
- `facebook.js`: source playback holds and the profile-page controller for Facebook's native confirmation (click and keyboard Enter/Space), cancellation and target-specific outcomes.
- `media.js`: exact-clip source resolution and immutable download jobs. Only direct video URLs or media fields associated with the selected clip are eligible.
- `features.js`: optional playback tools, Shadow DOM on-video toolbar and toasts (`data-syrin-toast`), and tab-local media collection. It uses the core clip context and delegates native blocking and downloads.
- `library.js`: private extension-page library management, notes (via `SyrinUI.prompt`), folders, guarded ordering, generation-guarded source-tab selection and playlist controls.
- `background.js`: serialized permission registration, owned profile-block tabs (with active metadata mirrored to `chrome.storage.session`), playlist navigation, strict Chrome download allowlisting and events, reversible MAIN-world visibility handling, status badges and extension-page message boundaries.
- `storage.js`: serialized collection edits, legacy migration, garbage-collected chunked Chrome Sync snapshots and portable backups/cleanup.
- Portable backups and retained-data exports (`SN_DATA_EXPORT`) are handled by the same serialized store, with format validation before writes and extension-page-only message entry points.
- `ui.js`, `theme.css`, `hud.css`: bilingual interface helpers, Shadow DOM confirmation/prompt dialogs (`SyrinUI.confirm`, `SyrinUI.prompt`), localized plural formatting and scoped styles.
- `popup.*`, `options.*`: quick controls and a dedicated management page.

## Invariants

One navigation owns a generation token. Turning automation off or taking a native-block hold invalidates its remaining strategies. The original snapshot is reused across fallback attempts. Active video identity is selected from connected video elements; DOM mutation observation is scoped to active supported pages. User pause, typing and native-account actions take precedence over automatic navigation.

End-of-clip automation and sponsored-Reel skipping have independent gates. Master disable and timed suspension gate both. An ad-only session preserves ordinary video looping and exposes an AD badge. Changing the relevant navigation settings invalidates pending strategies, and resuming suspension schedules an ad check for the current clip.

An additional observer follows only the active Reel container and coalesces label/text/visibility mutations into an ad check. It reconnects when the container changes and disconnects when the feature or relevant page is inactive. The existing startup checks remain as bounded initial coverage; no document-wide ad polling loop is added.

Lack of media progress for ten seconds changes the status to waiting; it does not request navigation. Playback progress clears that status. End-of-clip events and explicitly enabled content filters still control automatic transitions, and manual Next remains available.

Facebook blocking pauses the selected clip and takes a named hold. The worker opens the selected author's profile, persists active block metadata in `chrome.storage.session` and waits for that tab's content script to report readiness. The profile controller opens Facebook's target-named confirmation; the user submits the final native confirmation once (by click or Enter/Space). A newly observed target-specific success message is required before the worker internally writes `SN_BLOCK_RECORD` (`SN_BLOCK_RECORD` is not exposed on external `chrome.runtime.onMessage`). The original account and profile location are checked before submission. Cancellation or failure restores prior playback; cancellation closes the owned tab only when `submitted === false` (checking `url || pendingUrl`), and cancellation after submission remains unverified until a result is observed. Owned tabs are identified by canonical profile keys so redirects and trailing slashes do not prevent cleanup. The worker registers an operation before awaiting settings so an early cancellation cannot open a new tab.

Missing or ambiguous identity stops the operation. A list of cached names is not sufficient authority for automatic unblocking; the UI links to Facebook's own blocking settings instead.

After the profile operation is dispatched, a missing cancellation acknowledgement leaves submission unknown. Only an explicit pre-submission result can be reported as cancelled; a disconnected page cannot supply that evidence.

A download keeps its original clip ID, title, page and filename. Download hosts are allowlisted per active platform and filenames must match strict `SyrinNext/*.mp4` validation. Receiving a download ID means the transfer started. The worker reports completion or interruption from Chrome events. No screen recording or guessed largest-CDN-resource fallback is used.

Facebook source resolution accepts legacy delivery fields and the newer ID-bound `progressive_urls` records (including nested Relay delivery records). Failed entries are excluded and an available HD progressive entry is preferred. If the current DOM has no verified source, the user is directed to open the individual Reel; unrelated media resources are never used as a replacement.

Document PiP retains the previous capture until the replacement video has media data and a live video track. A newly captured stream can initially contain no tracks; it remains pending until a track arrives instead of closing PiP or repeatedly replacing that stream. An ended capture is reattached; source-object identity is included in handoff detection. The settings page uses native disclosure sections, with one reveal helper for navigation links and toolbar deep links.

For a video backed by an existing MediaStream, PiP owns cloned tracks. It does not recapture that element: stopping a recaptured track was observed to end the original source too. File/blob-backed video still uses the element capture API. Closing or replacing PiP releases its own stream without stopping the MediaStream source.

The preview mirrors source pause/resume instead of autoplaying its independent copy. Stream identity includes video-track identifiers, lifetime and enabled state, so changes inside the same MediaStream are followed. Ended sources release their copies without repeated captures. A live capture waiting for its first frame is retained rather than recreated on every tick.

PiP starts only through a manual action. Automatic entry on tab visibility, media-session events or native-PiP auto-reopen is retired; a stored legacy auto-PiP setting is inert. Playlist, bulk-download and advanced-filter expansion is frozen during the Facebook beta; existing data and optional controls remain, while favorite notes remain directly accessible.

Remote URL subscriptions have no runtime entry point. Existing lists and legacy settings are not erased; only host grants outside the supported platform set are retired. Optional host declarations are limited to the supported platforms.

## Distribution identity

The source manifest stays unkeyed for the developer checkout and official releases. The packager (`scripts/package.py`) produces deterministic LF-normalized ZIP archives (`1980-01-01 00:00:00`) containing only runtime files and root user docs (`README.md`, `README.vi.md`, `PRIVACY.md`, `LICENSE`, `help.html`, `privacy.html`), excluding internal `docs/*` records. For official release manifests without a `development` `version_name` (such as `4.0.0`), it builds an unkeyed Store-ready `SyrinNext_<version>.zip`; it injects the public key from `scripts/beta-public-key.pem` and `-beta` suffix only into development builds, leaving the source installation unchanged. `scripts/package-test-kit.py` bundles the verified archive with bilingual tester guides, `beta-install.md`, `feedback.md`, `BUILD.txt` and `SHA256SUMS.txt`. The beta key fixes unpacked identity across directories and is not a signing credential or a reserved Chrome Web Store item. See the [beta transfer procedure](../ref/beta-install.md).

## Storage migration exception

Browser extension storage has no separate deploy-time database. `SyrinStore.migrate()` is the named, idempotent installation/first-access migration. It backs up existing non-empty collections locally and retains legacy keys. New collection commands use one serialized writer. This exception is specific to Chrome extension installation; no server migration is implied.

Full favorite metadata stays local. Collection membership uses per-item logical revisions and retained deletion records. Merging chooses the higher counter, then a deletion at equal counters, then the device identifier. A new edit advances beyond every observed counter. Favorite removal also removes its cached local library record; editing another favorite cannot restore it. See the [offline sync decision](../research/offline-collection-sync.md).

Wire version 2 deduplicates device identifiers, splits snapshots below Chrome's per-item byte limit and commits through a revision header. Incomplete or invalid revisions cannot replace local state; when a remote snapshot is `pending`, retries and edits defer publication instead of overwriting unmerged peer chunks. `publish()` garbage-collects orphaned `syrinSyncData_*` chunks outside active revisions. Incoming snapshots merge before a retry, restore or edit; unchanged delivery does not republish. The first membership write or version-2 pull upgrades legacy data in place, retaining the original backup. Version-1 snapshots are accepted before that upgrade; older clients must then update, because they cannot represent per-item deletions.

Membership edits and incoming merges atomically persist a pending-publication marker with the local collection and revision records when publication is needed. The next store read resumes that publication if the worker stopped before writing to Chrome Sync. A rejected sync write retains the local state for an explicit retry.

Capacity/write failures retain local data and expose a local-only state, including when retained deletion history exhausts the payload budget. Deletion history is not silently pruned. Legacy merges also retain entries beyond the sync capacity. A successful Chrome storage write does not establish that another device has received it; the settings page states only that it was saved to Chrome Sync. The owner deferred actual Google cloud verification on 2026-11-14.

## Portable local backups

Format 1 identifies the product and `full-backup` kind, creation time, supported settings, collections, favorite membership, portable preferences, watched IDs and block history. Unknown runtime state, credentials, permissions, jobs, logs and sync device/revision records are not exported. Snapshots sanitize settings/preferences and legacy items before export so backups and recovery copies always pass validation. The file limit is 2 MB. A preview validates the full payload and reports counts and missing platform permissions without writing. Import through the library picker redirects a full backup to that preview.

Restore replaces supported settings and merges collections, retaining existing local items on identifier conflicts. It never grants permissions. Imported block records go to `fbImportedBlockHistory` with `verified: false`; native confirmations remain in `fbBlockHistory`. The UI labels imported records separately from confirmed Facebook blocks and offers Facebook's own management link for current state.

Before applying changes, the writer persists the pre-restore snapshot and pending intent together. Settings are written before pulling remote sync and committing the merged local state; the writer saves that state and clears the pending restore marker in the same `storage.local.set` call, retaining the existing pending-publication mechanism. Browser startup or the next collection command resumes an interrupted restore. A newly confirmed native block record is saved independently of a pending settings restore. The UI can retry, or cancel an incomplete restore by restoring the prior settings before clearing its intent. Cancellation after a completed local commit is not an undo; the pre-restore export remains available. Video tabs should be reloaded to refresh all local playback preferences.

Retained-data cleanup uses that same writer and is restricted to extension pages. Preview returns a group count and a SHA256 version of its current contents without writes (treating empty legacy objects as absent). Legacy backup export reads through `SN_DATA_EXPORT`. Confirmation deletes only the selected imported-history, pre-restore or pre-upgrade key; pending restores and a changed preview prevent deletion. Clearing viewing history clears both `seenIds` and `dlDone` after confirmation. Verified Facebook records and Facebook account actions are outside this cleanup operation.

Diagnostic records contain allowlisted reason codes, platform names and selected boolean/media states. The worker derives the platform from the actual supported-page sender and serializes writes with log clearing, retaining at most 50 records. Report generation sanitizes legacy records again. No viewing URLs, account identifiers, free-form messages or automatic uploads are part of the report.

Internal `AUTONEXT_*`, `VIP_ACTION` and `__autoNextApi` identifiers are retained as compatibility interfaces. Product-facing names, repository references and new exports use Syrin Next.
