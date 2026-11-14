# Offline collection synchronization

Status: amended 2026-11-14. See [Amendments](#amendments) for implementation evidence.

## Start time

2026-11-14, development worktree on `codex/syrin-next` after the first packaged handoff.

## Initial purpose

Preserve independently edited skip lists and favorite membership when devices reconnect. Reliable data supports the [Facebook-first product](../biz/product.md); library features remain secondary and do not justify silent data loss.

Goal chain: merge offline edits correctly, preserve deliberate user choices across devices, make the public extension trustworthy without adding routine conflict dialogs.

## Strategy

Trace edits through the serialized store and snapshot transport. Deliver independent device snapshots in conflicting and stale orders through the public store API. Compare whole-snapshot replacement, manual conflict resolution and per-item revision merging before implementation.

## Checklist

- Reproduced lost independent additions and resurrected removals with two isolated stores.
- Added failing regressions for offline delivery and a rejected snapshot-head write (`artifacts/beta-sync-red.log`).
- Checked Chrome's offline and quota contract on 2026-11-14 in the [official storage API reference](https://developer.chrome.com/docs/extensions/reference/api/storage#storage_areas).

## Result and verification

The first implementation replaces whole collections with the last complete snapshot. After two devices edit offline, one receives the other's full list and loses its own addition. A removal can also be undone by an older list. The new regressions fail through `SyrinStore.execute`, not a reimplementation of the merge algorithm.

Chrome stores sync writes locally while offline and synchronizes later. A successful `storage.sync.set` is therefore not proof that another device has received the data. The documented storage limits are 102,400 bytes total and 8,192 bytes per item. This is an extension-owned state protocol over Chrome's transport, not a server transaction.

## Decision

Action: implement per-item membership revisions inside the existing chunked snapshots, under the [beta verification plan](../plan/beta-verification.md). Keep local metadata and the serialized writer. Each local membership edit gets a logical counter and a stable random device identifier. Merge each identifier by counter, then deletion at equal counters, then device identifier. A later edit after observing a deletion can intentionally add the item again. No wall-clock ordering is required.

Keep deletion records so an older snapshot cannot resurrect an item. Compress repeated device identifiers in the wire representation. Bound the complete payload by its actual encoded size; if it cannot fit or a write fails, retain all local data and show a local-only status. Do not silently trim records or remove deletion history. Import legacy data once and retain the pre-upgrade backup; old development clients must upgrade to the same protocol.

Merge incoming data before retries or edits. Republish only when the merged membership differs from the incoming state, so repeated delivery becomes quiet. Stage the body before the revision header; incomplete or invalid payloads cannot replace local state. Status text says that data was saved to Chrome Sync, without claiming remote acknowledgement.

Rejected alternatives: replacing full snapshots is smaller but reproduced data loss; union-only merging resurrects deliberate removals; manual conflict dialogs expose an implementation concern for ordinary independent edits; a new server or unbounded operation journal adds transport and maintenance costs beyond this extension's needs.

The strongest objection to per-item revisions is extra metadata and permanent deletion history. That can exhaust Chrome Sync sooner, so local retention and an honest retryable status take precedence over forced cloud convergence. Counter ordering resolves concurrent intent deterministically; it cannot infer which of two conflicting offline actions the person prefers. A future shared-editing product would need a different contract.

Pre-mortem and reopen triggers: quota pressure, unchanged snapshots causing repeated writes, an old client overwriting the new wire format, or a new device resurrecting deleted records reopen this decision. Ordinary visible edits are sufficient to reach the reproduced issue; no attacker or hypothetical misuse is required. Its blast radius is the owner's saved collections, so preserving local state is mandatory. Live Google Sync transport remains unverified until tested with an explicitly authorized synced Chrome account.

## Amendments

### 2026-11-14 — implemented and checked

The two original regressions now pass. Coverage also exercises favorite and keyword membership, retained local notes, stale delivery, intentional re-addition and quiet repeated pulls. A separate injected termination after the local membership commit reproduced a lost pending publication (`artifacts/beta-sync-restart-red.log`). Membership writes now persist a pending marker atomically with local data; the next store read resumes publication after a restart. The final full suite passed 45/45 with no skips (`artifacts/beta-final-unit.log`).

Two fresh Chromium profiles were seeded with the previous development protocol and independently edited. Explicit delivery between their real Chrome storage areas converged to both additions without restoring the removed author. Both retained the original favorite note and pre-upgrade backup. The profiles were then closed and their owned temporary directory removed. Receipt: `artifacts/beta-chromium-sync.json`. This checks Chromium persistence and upgrade behavior with synthetic transport, not Google's live cloud delivery.

The same restart regression was extended to termination after committing an incoming merge. It reproduced a missing republish (`artifacts/beta-merge-restart-red.log`). Merges now persist the same pending marker as local edits; one recovery path handles both commit boundaries.
