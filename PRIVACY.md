# Syrin Next privacy

Updated 2026-12-16. This describes the current development build, not a published Chrome Web Store listing.

Syrin Next has no developer-operated backend, analytics service, advertising service or remote executable code. It processes the supported page in your browser to identify its active video, author and navigation controls. A Facebook block is an action on Facebook and is performed only after the target-specific confirmation.

## Stored data

- Chrome Sync stores settings and compact favorite IDs, skip-list author keys and keywords. Google handles synchronization under your Chrome account settings. Full favorite details remain local. Sync failures are shown in Settings and do not delete the local collection.
- Sync retains deletion markers and their item identifiers, together with an extension-generated random device identifier and revision counters, to prevent older copies from restoring removed items. The developer does not receive these records. Removing an item from a list therefore does not immediately erase its synchronization marker.
- Local extension storage holds favorites (links, titles, optional notes and folders), skip lists, toolbar/PiP preferences, an optional viewing history, downloaded clip identifiers for duplicate-download prevention (`dlDone`), download status and recent diagnostic events.
- New viewing-history entries are recorded only while “Remember and skip watched clips” is enabled. Clearing viewing history in Settings clears both watched clip IDs and downloaded clip identifiers (`dlDone`).
- Verified Facebook block history records the target profile, display name, time and, when available, the current Facebook account identifier extracted from `c_user`. Full cookie strings, passwords and authentication tokens are not persisted or sent to a developer server. Block history is local and is not included in Chrome Sync or diagnostic exports.
- Link collection for bulk downloads is off by default and exists only in the viewing tab when enabled. Disabling collection stops adding links.
- The exported diagnostic report omits viewing URLs, authors, titles, account identifiers and free-form log messages. A library JSON export intentionally contains the saved library data you selected for export.
- New diagnostic records use fixed reason codes, the platform and a small allowlist of playback/settings states. Concurrent writes are serialized and retain at most 50 records. Reports sanitize older records too; they do not include arbitrary error text or automatically leave the browser.
- A full backup intentionally contains settings, collections, toolbar/PiP/audio preferences, watched IDs and block-history records, including their account identifiers. It excludes credentials, running playback sessions, download jobs, downloaded clip markers (`dlDone`), diagnostic logs and internal sync/device state. Backup import is restricted to the private extension page and never executes Facebook account actions. Imported history is stored separately and labeled as imported, not newly verified.

## Permissions and network requests

Facebook access, extension storage and script injection support the core experience. Other supported platforms request their specific site access when enabled. Download permission is optional and is requested in Settings. Remote URL subscriptions are retired: the extension makes no subscription fetches, and obsolete host grants are removed during installation/startup. Previously imported lists are retained. An old URL setting may remain stored but is not used to make requests.

Downloads are sent to the verified media URL through Chrome's download manager. Chrome may attach cookies applicable to that destination. Download completion means Chrome completed the transfer; Syrin Next does not claim to independently verify every media frame or audio track.

## Retention and control

New library additions are limited to 1,000 favorites, 500 skipped authors and 100 keywords. Existing data beyond these limits after an upgrade or merge is retained locally. The extension keeps up to 5,000 watched IDs, 500 downloaded clip IDs (`dlDone`), 200 verified block records, 2,000 imported block records, 50 download records and 50 recent activity events. Settings exposes library export/import, removal of saved items, viewing-history clearing (including downloaded clip markers) and log clearing. Browser-managed downloads remain in your download folder until you remove them.

The upgrade from Auto Next stores a local recovery copy of the previous collections when legacy data exists. It is not uploaded. Removing the extension removes its local extension storage. To preserve data, export it before uninstalling or changing an unpacked extension's identity. To remove synchronized information as well, use Chrome's synchronization controls.

Before applying a full backup, the extension keeps one local pre-restore copy and a pending restore record until the operation finishes or is cancelled. A later restore replaces the pre-restore copy. Imported history and recovery copies remain in local extension storage until explicitly deleted in Settings, overwritten where applicable or the extension is removed. Files you export remain under your control. Keep full backups private and do not attach them to public support reports.

Settings also lets you export and delete imported block history, the pre-restore copy or the pre-upgrade copy separately. Deletion requires confirmation and cannot remove recovery data during an incomplete restore. If the selected group changes after preview, confirmation must be repeated. Deleting local history does not unblock anyone on Facebook. Deleting one group does not erase copies in other retained backups or files you already exported.

## Support

Report issues at https://github.com/sovergarden-dev/syrin-next/issues. Review any diagnostic attachment before posting it publicly. This document and the store disclosure must be rechecked before public distribution if data handling changes.
