import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './helpers/browser.mjs';

const author = name => ({ key: `fb:${name}`, author: name, platform: 'facebook', ts: 1 });
const edit = (f, collection, upserts = [], remove = []) => f.window.SyrinStore.execute({ type: 'SN_COLLECTION_EDIT', collection, upserts, remove });
const deliver = async (target, snapshot) => {
  await target.window.chrome.storage.sync.set(structuredClone(snapshot));
  await target.window.SyrinStore.execute({ type: 'SN_SYNC_PULL' });
};

test('retained-data cleanup previews without writes and deletes only the selected local group', async t => {
  const local = { syrinDataVersion: 1, favorites: [{ id: 'fb:123', note: 'Keep' }], fbBlockHistory: [{ operationId: 'confirmed' }], fbImportedBlockHistory: [{ operationId: 'imported' }], syrinRestoreRecovery: { settings: { autoNext: false } }, syrinLegacyBackup: { favorites: ['legacy'] } };
  const f = await fixture({ files: [], local }); t.after(f.close);
  const before = structuredClone(f.local), sync = structuredClone(f.sync), writes = f.writes.length;
  const preview = await f.window.SyrinStore.execute({ type: 'SN_DATA_PREVIEW', group: 'importedHistory' });
  const { version, ...summary } = JSON.parse(JSON.stringify(preview));
  assert.match(version, /^[a-f0-9]{64}$/);
  assert.deepEqual(summary, { ok: true, group: 'importedHistory', count: 1, present: true, restorePending: false });
  assert.deepEqual(f.local, before);
  assert.equal(f.writes.length, writes);
  assert.equal((await f.window.SyrinStore.execute({ type: 'SN_DATA_DELETE', group: 'favorites' })).ok, false);
  await f.window.chrome.storage.local.set({ fbImportedBlockHistory: [{ operationId: 'newer-import' }] });
  assert.equal((await f.window.SyrinStore.execute({ type: 'SN_DATA_DELETE', group: 'importedHistory', version })).error, 'data-changed');
  assert.deepEqual(f.local.fbImportedBlockHistory, [{ operationId: 'newer-import' }]);
  for (const [group, key] of [['importedHistory', 'fbImportedBlockHistory'], ['restoreBackup', 'syrinRestoreRecovery'], ['legacyBackup', 'syrinLegacyBackup']]) {
    const current = await f.window.SyrinStore.execute({ type: 'SN_DATA_PREVIEW', group });
    assert.equal((await f.window.SyrinStore.execute({ type: 'SN_DATA_DELETE', group, version: current.version })).ok, true);
    assert.equal(f.local[key], undefined);
    assert.deepEqual(f.local.favorites, local.favorites);
    assert.deepEqual(f.local.fbBlockHistory, local.fbBlockHistory);
  }
  assert.deepEqual(f.sync, sync);
  assert.deepEqual(f.fetches, []);
  assert.equal(f.messages.some(message => message.type.startsWith('SN_FB_')), false);
});

test('an incomplete restore protects every retained-data group from cleanup', async t => {
  const f = await fixture({ files: [], local: { syrinDataVersion: 1, syrinRestorePending: { kind: 'full-backup' }, syrinRestoreRecovery: { settings: {} }, syrinLegacyBackup: {}, fbImportedBlockHistory: [{ operationId: 'keep' }] } }); t.after(f.close);
  const before = structuredClone(f.local);
  for (const group of ['importedHistory', 'restoreBackup', 'legacyBackup']) {
    assert.equal((await f.window.SyrinStore.execute({ type: 'SN_DATA_PREVIEW', group })).restorePending, true);
    assert.equal((await f.window.SyrinStore.execute({ type: 'SN_DATA_DELETE', group })).error, 'cleanup-restore-pending');
  }
  assert.deepEqual(f.local, before);
});

test('concurrent diagnostic records retain bounded structured reasons without private fields', async t => {
  const f = await fixture({ files: [], local: { syrinRestorePending: { kind: 'full-backup' } } }); t.after(f.close);
  const results = await Promise.all(Array.from({ length: 55 }, (_, i) => f.window.SyrinStore.execute({ type: 'SN_DIAGNOSTIC_RECORD', event: { code: i % 2 ? 'PIP_CAPTURE_PENDING' : 'NAVIGATION_FAILED', platform: 'facebook', state: { readyState: 2, paused: false, url: 'https://www.facebook.com/private' }, account: 'secret', message: 'Private Author' } })));
  assert.equal(results.every(result => result.ok), true);
  assert.equal(f.local.actLog.length, 50);
  assert.equal(f.local.actLog[0].code, 'PIP_CAPTURE_PENDING');
  assert.deepEqual(f.local.actLog.at(-1).state, { readyState: 2, paused: false });
  assert.equal(JSON.stringify(f.local.actLog).includes('private'), false);
  assert.equal(JSON.stringify(f.local.actLog).includes('secret'), false);
  assert.equal((await f.window.SyrinStore.execute({ type: 'SN_DIAGNOSTIC_RECORD', event: { code: 'PRIVATE_AUTHOR', platform: 'facebook' } })).error, 'invalid-diagnostic');
  assert.equal(f.local.actLog.length, 50);
});

test('clearing diagnostics is ordered between concurrent record writes', async t => {
  const f = await fixture({ files: [] }); t.after(f.close);
  const event = code => ({ type: 'SN_DIAGNOSTIC_RECORD', event: { code, platform: 'facebook' } });
  const results = await Promise.all([
    f.window.SyrinStore.execute(event('NAVIGATION_FAILED')),
    f.window.SyrinStore.execute({ type: 'SN_DATA_CLEAR_LOG' }),
    f.window.SyrinStore.execute(event('DOWNLOAD_COMPLETE'))
  ]);
  assert.equal(results.every(result => result.ok), true);
  assert.deepEqual(f.local.actLog.map(entry => entry.code), ['DOWNLOAD_COMPLETE']);
});

test('portable restore previews without writing, merges data and retains a recovery snapshot', async t => {
  const source = await fixture({ files: [], settings: { autoNext: false, adSkip: true, language: 'vi', endOffset: 1.5 }, local: {
    favorites: [{ id: 'fb:123', page: 'https://www.facebook.com/reel/123', title: 'Tiếng Việt', note: 'Giữ ghi chú 🎬', folder: 'Học', ts: 10 }],
    blockedAuthors: [author('alice')], blockedKeywords: ['spoiler'], seenIds: ['fb:123'], userVolume: 0.6, hudMini: true,
    fbBlockHistory: [{ operationId: 'source-operation', key: 'alice', profile: 'https://www.facebook.com/alice', name: 'Alice', account: '1000', at: 20, verified: true }],
    authSecret: 'fixture-secret', favQueue: { active: true, sessionId: 'stale-session' }, syrinDeviceId: 'source-device'
  } }); t.after(source.close);
  const target = await fixture({ files: [], settings: { autoNext: true }, local: {
    favorites: [{ id: 'fb:456', page: 'https://www.facebook.com/reel/456', title: 'Existing', note: 'Keep target note', ts: 5 }]
  } }); t.after(target.close);
  const exported = await source.window.SyrinStore.execute({ type: 'SN_BACKUP_EXPORT' });
  assert.equal(exported.ok, true);
  assert.equal(exported.backup.format, 1);
  assert.equal(exported.backup.kind, 'full-backup');
  assert.equal(JSON.stringify(exported.backup).includes('fixture-secret'), false);
  assert.equal(JSON.stringify(exported.backup).includes('stale-session'), false);
  assert.equal(JSON.stringify(exported.backup).includes('source-device'), false);
  const before = structuredClone(target.local), writes = target.writes.length;
  const preview = await target.window.SyrinStore.execute({ type: 'SN_BACKUP_PREVIEW', backup: exported.backup });
  assert.equal(preview.ok, true);
  assert.equal(preview.counts.favorites, 1);
  assert.equal(preview.counts.blockHistory, 1);
  assert.deepEqual(target.local, before);
  assert.equal(target.writes.length, writes);
  const restored = await target.window.SyrinStore.execute({ type: 'SN_BACKUP_RESTORE', backup: exported.backup });
  assert.equal(restored.ok, true);
  assert.equal(target.sync.autoNext, false);
  assert.equal(target.sync.endOffset, 1.5);
  assert.equal(target.local.userVolume, 0.6);
  assert.equal(target.local.hudMini, true);
  assert.equal(target.local.favorites.find(item => item.id === 'fb:123').note, 'Giữ ghi chú 🎬');
  assert.equal(target.local.favorites.find(item => item.id === 'fb:456').note, 'Keep target note');
  assert.deepEqual(target.local.blockedAuthors.map(item => item.key), ['fb:alice']);
  assert.deepEqual(target.local.blockedKeywords, ['spoiler']);
  assert.deepEqual(target.local.seenIds, ['fb:123']);
  assert.equal(target.local.fbImportedBlockHistory[0].verified, false);
  assert.equal(target.local.fbImportedBlockHistory[0].imported, true);
  assert.equal(target.local.fbImportedBlockHistory[0].account, '1000');
  assert.equal(target.local.fbBlockHistory, undefined);
  const recovery = await target.window.SyrinStore.execute({ type: 'SN_BACKUP_RECOVERY' });
  assert.equal(recovery.backup.settings.autoNext, true);
  assert.deepEqual(Array.from(recovery.backup.collections.favorites, item => item.id), ['fb:456']);
  assert.equal(target.local.syrinRestorePending, null);
  assert.deepEqual(target.fetches, []);
  assert.equal(target.messages.some(message => message.type.startsWith('SN_FB_')), false);
});

test('invalid portable backups cannot mutate settings, collections or recovery data', async t => {
  const f = await fixture({ files: [], local: { favorites: [{ id: 'fb:123', page: 'https://www.facebook.com/reel/123', title: 'Keep', ts: 1 }] } }); t.after(f.close);
  const exported = await f.window.SyrinStore.execute({ type: 'SN_BACKUP_EXPORT' });
  assert.equal(exported.ok, true);
  const invalid = [
    { ...structuredClone(exported.backup), format: 99 },
    { ...structuredClone(exported.backup), settings: { autoNext: 'false' } },
    { ...structuredClone(exported.backup), collections: { ...exported.backup.collections, favorites: [{ id: 'fb:bad', page: 'javascript:alert(1)' }] } },
    { ...structuredClone(exported.backup), blockHistory: [{ profile: 'https://example.test/alice', key: 'alice' }] },
    { ...structuredClone(exported.backup), blockHistory: [null] }
  ];
  const local = structuredClone(f.local), settings = structuredClone(f.sync), writes = f.writes.length;
  for (const backup of invalid) {
    assert.equal((await f.window.SyrinStore.execute({ type: 'SN_BACKUP_PREVIEW', backup })).ok, false);
    assert.equal((await f.window.SyrinStore.execute({ type: 'SN_BACKUP_RESTORE', backup })).ok, false);
  }
  assert.deepEqual(f.local, local);
  assert.deepEqual(f.sync, settings);
  assert.equal(f.writes.length, writes);
});

for (const recoveryAction of ['resume', 'cancel']) test(`an interrupted portable restore can ${recoveryAction} without losing prior data`, async t => {
  const source = await fixture({ files: [], settings: { autoNext: false }, local: { blockedAuthors: [author('alice')] } }); t.after(source.close);
  const target = await fixture({ files: [], settings: { autoNext: true }, local: { blockedAuthors: [author('bob')] } }); t.after(target.close);
  const exported = await source.window.SyrinStore.execute({ type: 'SN_BACKUP_EXPORT' });
  assert.equal(exported.ok, true);
  const set = target.window.chrome.storage.sync.set;
  target.window.chrome.storage.sync.set = async values => { await set(values); if ('autoNext' in values) throw new Error('simulated interruption after settings write'); };
  const interrupted = await target.window.SyrinStore.execute({ type: 'SN_BACKUP_RESTORE', backup: exported.backup });
  assert.equal(interrupted.ok, false);
  assert.equal(interrupted.error, 'restore-pending');
  assert.deepEqual(target.local.blockedAuthors.map(item => item.key), ['fb:bob']);
  target.window.chrome.storage.sync.set = set;
  await target.load('storage.js');
  if (recoveryAction === 'resume') {
    await target.window.SyrinStore.migrate();
    assert.deepEqual(target.local.blockedAuthors.map(item => item.key).sort(), ['fb:alice', 'fb:bob']);
    assert.equal(target.sync.autoNext, false);
  } else {
    assert.equal((await target.window.SyrinStore.execute({ type: 'SN_BACKUP_CANCEL' })).ok, true);
    assert.deepEqual(target.local.blockedAuthors.map(item => item.key), ['fb:bob']);
    assert.equal(target.sync.autoNext, true);
  }
  assert.equal(!!target.local.syrinRestorePending, false);
  const recovery = await target.window.SyrinStore.execute({ type: 'SN_BACKUP_RECOVERY' });
  assert.equal(recovery.backup.settings.autoNext, true);
  assert.deepEqual(Array.from(recovery.backup.collections.blockedAuthors, item => item.key), ['fb:bob']);
});

test('restoring preferences never grants access to an optional platform', async t => {
  const source = await fixture({ files: [], settings: { youtube: true } }); t.after(source.close);
  const target = await fixture({ files: [] }); t.after(target.close);
  const exported = await source.window.SyrinStore.execute({ type: 'SN_BACKUP_EXPORT' });
  assert.equal(exported.ok, true);
  target.window.chrome.permissions.contains = async () => false;
  target.window.chrome.permissions.request = async () => { throw new Error('Restore cannot request permission'); };
  const preview = await target.window.SyrinStore.execute({ type: 'SN_BACKUP_PREVIEW', backup: exported.backup });
  assert.deepEqual(Array.from(preview.permissionsNeeded), ['youtube']);
  assert.equal((await target.window.SyrinStore.execute({ type: 'SN_BACKUP_RESTORE', backup: exported.backup })).ok, true);
  assert.equal(target.sync.youtube, false);
});

test('a pending settings restore cannot discard a newly confirmed Facebook block record', async t => {
  const f = await fixture({ files: [], settings: { autoNext: true }, local: { blockedAuthors: [author('bob')] } }); t.after(f.close);
  const exported = await f.window.SyrinStore.execute({ type: 'SN_BACKUP_EXPORT' });
  exported.backup.settings.autoNext = false;
  const set = f.window.chrome.storage.sync.set;
  f.window.chrome.storage.sync.set = async values => { if ('autoNext' in values) throw new Error('Settings write unavailable'); return set(values); };
  assert.equal((await f.window.SyrinStore.execute({ type: 'SN_BACKUP_RESTORE', backup: exported.backup })).error, 'restore-pending');
  const result = await f.window.SyrinStore.execute({ type: 'SN_BLOCK_RECORD', entry: { operationId: 'confirmed-during-restore', key: 'alice', profile: 'https://www.facebook.com/alice', name: 'Alice', account: '1000', verified: true } });
  assert.equal(result.ok, true);
  assert.equal(f.local.fbBlockHistory[0].operationId, 'confirmed-during-restore');
  assert.equal(f.local.fbBlockHistory[0].verified, true);
  assert.deepEqual(f.local.blockedAuthors.map(item => item.key), ['fb:bob']);
  assert.equal(!!f.local.syrinRestorePending, true);
});

test('upgrade preserves legacy favorites and creates a recoverable local backup', async t => {
  const favorite = { id: 'fb:123', page: 'https://www.facebook.com/reel/123', title: 'Saved clip', note: 'Keep this', folder: 'Learning' };
  const f = await fixture({ files: [], local: { favorites: [favorite], blockedAuthors: [author('alice')], seenIds: ['fb:123'] } }); t.after(f.close);
  await f.window.SyrinStore.migrate(); await f.window.SyrinStore.migrate();
  assert.deepEqual(f.local.favorites, [favorite]);
  assert.deepEqual(f.local.syrinLegacyBackup.favorites, [favorite]);
  assert.deepEqual(f.local.syrinLegacyBackup.seenIds, ['fb:123']);
});

test('400 long video IDs synchronize without exceeding the Chrome per-item byte quota', async t => {
  const f = await fixture({ files: [] }); t.after(f.close);
  const favorites = Array.from({ length: 400 }, (_, index) => {
    const id = String(7000000000000000000n + BigInt(index));
    return { id: `tt:${id}`, page: `https://www.tiktok.com/@creator/video/${id}`, title: `Clip ${index}` };
  });
  const result = await edit(f, 'favorites', favorites);
  assert.equal(result.synced, true);
  for (const [key, value] of Object.entries(f.sync).filter(([key]) => key.startsWith('syrinSyncData_'))) assert.ok(Buffer.byteLength(key + JSON.stringify(value)) <= 8192);
  const receiver = await fixture({ files: [] }); t.after(receiver.close);
  await receiver.window.SyrinStore.migrate(); await deliver(receiver, f.sync);
  assert.equal(receiver.local.favoriteIds.length, 400);
  assert.equal(receiver.local.favoriteIds.at(-1), 'tt:7000000000000000399');
});

test('concurrent tab edits preserve both authors', async t => {
  const f = await fixture({ files: [] }); t.after(f.close);
  await Promise.all([edit(f, 'blockedAuthors', [author('alice')]), edit(f, 'blockedAuthors', [author('bob')])]);
  assert.deepEqual(f.local.blockedAuthors.map(item => item.key), ['fb:alice', 'fb:bob']);
});

test('offline edits converge without losing additions or resurrecting removed authors', async t => {
  const a = await fixture({ files: [] }); const b = await fixture({ files: [] }); t.after(a.close); t.after(b.close);
  await edit(a, 'blockedAuthors', [author('alice'), author('bob')]);
  await edit(a, 'blockedKeywords', ['shared']);
  await edit(a, 'favorites', [{ id: 'fb:1', page: 'https://www.facebook.com/reel/1', note: 'Keep locally until removed' }]);
  await b.window.SyrinStore.migrate();
  await b.window.chrome.storage.sync.set(structuredClone(a.sync)); await b.window.SyrinStore.execute({ type: 'SN_SYNC_PULL' });
  assert.deepEqual(b.local.blockedAuthors.map(item => item.key), ['fb:alice', 'fb:bob']);
  await edit(a, 'blockedAuthors', [], ['fb:alice']);
  await b.window.chrome.storage.sync.set(structuredClone(a.sync)); await b.window.SyrinStore.execute({ type: 'SN_SYNC_PULL' });
  assert.deepEqual(b.local.blockedAuthors.map(item => item.key), ['fb:bob']);
  const stale = structuredClone(a.sync);
  await edit(a, 'blockedAuthors', [author('offline-a')], ['fb:bob']);
  await edit(a, 'blockedKeywords', ['from-a'], ['shared']);
  await edit(a, 'favorites', [], ['fb:1']);
  await edit(b, 'blockedAuthors', [author('offline-b')]);
  await edit(b, 'blockedKeywords', ['from-b']);
  await edit(b, 'favorites', [{ id: 'fb:2', page: 'https://www.facebook.com/reel/2', note: 'This note stays private' }]);
  const sentA = structuredClone(a.sync), sentB = structuredClone(b.sync);
  await deliver(a, sentB); await deliver(b, sentA);
  assert.deepEqual(a.local.blockedAuthors.map(item => item.key).sort(), ['fb:offline-a', 'fb:offline-b']);
  assert.deepEqual(b.local.blockedAuthors.map(item => item.key).sort(), ['fb:offline-a', 'fb:offline-b']);
  for (const peer of [a, b]) {
    assert.deepEqual(peer.local.blockedKeywords, ['from-a', 'from-b']);
    assert.deepEqual(peer.local.favoriteIds, ['fb:2']);
  }
  assert.deepEqual(a.local.favorites, []);
  assert.equal(b.local.favorites[0].note, 'This note stays private');
  await deliver(a, stale);
  assert.deepEqual(a.local.blockedAuthors.map(item => item.key).sort(), ['fb:offline-a', 'fb:offline-b']);
  await edit(b, 'blockedAuthors', [author('bob')]); await deliver(a, b.sync);
  assert.deepEqual(a.local.blockedAuthors.map(item => item.key).sort(), ['fb:bob', 'fb:offline-a', 'fb:offline-b']);
  await deliver(b, a.sync);
  const writes = b.writes.filter(item => item.area === 'sync').length;
  await b.window.SyrinStore.execute({ type: 'SN_SYNC_PULL' });
  assert.equal(b.writes.filter(item => item.area === 'sync').length, writes);
});

test('a failed head write retains local deletions while another device keeps editing', async t => {
  const a = await fixture({ files: [] }), b = await fixture({ files: [] }); t.after(a.close); t.after(b.close);
  await edit(a, 'blockedAuthors', [author('alice')]);
  await b.window.SyrinStore.migrate(); await deliver(b, a.sync);
  const set = a.window.chrome.storage.sync.set;
  a.window.chrome.storage.sync.set = async values => {
    if (values.syrinSyncHead) throw new Error('Simulated write quota');
    return set(values);
  };
  const result = await edit(a, 'blockedAuthors', [], ['fb:alice']);
  assert.equal(result.synced, false);
  assert.deepEqual(a.local.blockedAuthors, []);
  a.window.chrome.storage.sync.set = set;
  await edit(b, 'blockedAuthors', [author('bob')]); await deliver(a, b.sync);
  await a.window.SyrinStore.execute({ type: 'SN_SYNC_RETRY' }); await deliver(b, a.sync);
  assert.deepEqual(a.local.blockedAuthors.map(item => item.key), ['fb:bob']);
  assert.deepEqual(b.local.blockedAuthors.map(item => item.key), ['fb:bob']);
});

test('a restarted worker republishes pending local and merged membership changes', async t => {
  const original = await fixture({ files: [] }); t.after(original.close);
  await edit(original, 'blockedAuthors', [author('alice')]);
  const set = original.window.chrome.storage.local.set;
  original.window.chrome.storage.local.set = async values => {
    await set(values);
    if (values.syrinMembership && values.blockedAuthors) throw new Error('Worker terminated after local commit');
  };
  await assert.rejects(edit(original, 'blockedAuthors', [], ['fb:alice']), /Worker terminated/);
  const restarted = await fixture({ files: [], local: original.local, settings: original.sync }); t.after(restarted.close);
  await restarted.window.SyrinStore.execute({ type: 'SN_SYNC_PULL' });
  const receiver = await fixture({ files: [] }); t.after(receiver.close);
  await receiver.window.SyrinStore.migrate(); await deliver(receiver, restarted.sync);
  assert.deepEqual(receiver.local.blockedAuthors, []);
  assert.equal(restarted.local.syrinSyncStatus.state, 'synced');
  await edit(restarted, 'blockedAuthors', [author('carol')]);
  await edit(receiver, 'blockedAuthors', [author('bob')]);
  Object.assign(restarted.sync, structuredClone(receiver.sync));
  const commit = restarted.window.chrome.storage.local.set;
  restarted.window.chrome.storage.local.set = async values => {
    await commit(values);
    if (values.syrinAppliedRevision && values.blockedAuthors) throw new Error('Worker terminated after merge');
  };
  await assert.rejects(restarted.window.SyrinStore.execute({ type: 'SN_SYNC_PULL' }), /Worker terminated after merge/);
  const recovered = await fixture({ files: [], local: restarted.local, settings: restarted.sync }); t.after(recovered.close);
  await recovered.window.SyrinStore.execute({ type: 'SN_SYNC_PULL' }); await deliver(receiver, recovered.sync);
  assert.deepEqual(receiver.local.blockedAuthors.map(item => item.key), ['fb:bob', 'fb:carol']);
});

test('incomplete remote snapshot cannot replace a valid local collection', async t => {
  const f = await fixture({ files: [], local: { blockedAuthors: [author('alice')] } }); t.after(f.close);
  await f.window.SyrinStore.migrate();
  await f.window.chrome.storage.sync.set({ syrinSyncHead: { version: 1, revision: 'incomplete', parts: 2, bytes: 20 }, syrinSyncData_incomplete_0: '{"blocked":' });
  await f.window.SyrinStore.execute({ type: 'SN_SYNC_PULL' });
  assert.deepEqual(f.local.blockedAuthors.map(item => item.key), ['fb:alice']);
});

test('first upgrade preserves authors that never fitted in the legacy synced subset', async t => {
  const remote = await fixture({ files: [] }); t.after(remote.close);
  await edit(remote, 'blockedAuthors', [author('alice')]);
  const local = await fixture({ files: [], settings: { ...structuredClone(remote.sync), blockedSync: ['fb:alice'] }, local: { blockedAuthors: [author('alice'), author('local-only')] } }); t.after(local.close);
  await local.window.SyrinStore.execute({ type: 'SN_SYNC_PULL' });
  assert.deepEqual(local.local.blockedAuthors.map(item => item.key).sort(), ['fb:alice', 'fb:local-only']);
});

test('invalid favorite imports cannot write executable or unsupported URLs', async t => {
  const f = await fixture({ files: [] }); t.after(f.close);
  const result = await edit(f, 'favorites', [{ id: 'bad', page: 'javascript:alert(1)', title: 'Bad import' }]);
  assert.equal(result.ok, false);
  assert.equal(result.error, 'invalid-item');
  assert.equal(f.local.favorites, undefined);
});

test('an invalid multi-collection import leaves every collection unchanged', async t => {
  const f = await fixture({ files: [], local: { blockedAuthors: [author('alice')] } }); t.after(f.close);
  const result = await f.window.SyrinStore.execute({ type: 'SN_LIBRARY_IMPORT', collections: { blockedAuthors: [author('bob')], favorites: [{ id: 'bad', page: 'javascript:alert(1)' }] } });
  assert.equal(result.ok, false);
  assert.deepEqual(f.local.blockedAuthors.map(item => item.key), ['fb:alice']);
  assert.equal(f.local.favorites, undefined);
});

test('favorite ordering changes preserve the records and their notes', async t => {
  const records = [{ id: 'fb:1', page: 'https://www.facebook.com/reel/1', note: 'First note' }, { id: 'fb:2', page: 'https://www.facebook.com/reel/2', note: 'Second note' }];
  const f = await fixture({ files: [], local: { favorites: records } }); t.after(f.close);
  await f.window.SyrinStore.execute({ type: 'SN_COLLECTION_EDIT', collection: 'favorites', upserts: [], remove: [], order: ['fb:2', 'fb:1'] });
  assert.deepEqual(f.local.favorites.map(item => item.id), ['fb:2', 'fb:1']);
  assert.deepEqual(f.local.favorites.map(item => item.note), ['Second note', 'First note']);
});

test('SN_SYNC_RETRY preserves an incomplete pending remote snapshot instead of overwriting peer chunks', async t => {
  const f = await fixture({ files: [], local: { blockedAuthors: [author('alice')] } }); t.after(f.close);
  await f.window.SyrinStore.migrate();
  const pendingHead = { version: 2, revision: 'peer_rev', parts: 2, bytes: 120 };
  await f.window.chrome.storage.sync.set({ syrinSyncHead: pendingHead, syrinSyncData_peer_rev_0: '{"devices":[]' });
  const retry = await f.window.SyrinStore.execute({ type: 'SN_SYNC_RETRY' });
  assert.equal(retry.synced, false);
  assert.deepEqual(f.sync.syrinSyncHead, pendingHead);
  assert.equal(f.sync.syrinSyncData_peer_rev_0, '{"devices":[]');
  assert.equal(f.local.syrinSyncStatus.state, 'pending');
});

test('publishing removes stale orphaned syrinSyncData chunks left by interrupted or concurrent writes', async t => {
  const f = await fixture({ files: [] }); t.after(f.close);
  await f.window.chrome.storage.sync.set({ syrinSyncData_0_orphan_0: '{"stale":true}', syrinSyncData_0_orphan_1: 'tail' });
  const result = await edit(f, 'blockedAuthors', [author('alice')]);
  assert.equal(result.synced, true);
  assert.equal(f.sync.syrinSyncData_0_orphan_0, undefined);
  assert.equal(f.sync.syrinSyncData_0_orphan_1, undefined);
  assert.ok(f.sync.syrinSyncHead?.revision);
});

test('portable export and restore sanitize small pipSize and legacy favorite URLs instead of failing recovery', async t => {
  const source = await fixture({ files: [], settings: { autoNext: false }, local: { favorites: [{ id: 'fb:123', page: 'https://www.facebook.com/reel/123?utm=1', title: 'Clip', ts: 10 }], pipSize: { w: 80, h: 80 } } }); t.after(source.close);
  const target = await fixture({ files: [], settings: { autoNext: true }, local: { favorites: [{ id: 'fb:456', page: 'https://www.facebook.com/reel/456?ref=share', title: 'Old', ts: 5 }, { id: 'bad', page: 'javascript:alert(1)', title: 'Invalid' }], pipSize: { w: 90, h: 90 } } }); t.after(target.close);
  const exported = await source.window.SyrinStore.execute({ type: 'SN_BACKUP_EXPORT' });
  assert.equal(exported.ok, true);
  assert.equal(exported.backup.preferences.pipSize, undefined);
  assert.equal((await target.window.SyrinStore.execute({ type: 'SN_BACKUP_PREVIEW', backup: exported.backup })).ok, true);
  const restored = await target.window.SyrinStore.execute({ type: 'SN_BACKUP_RESTORE', backup: exported.backup });
  assert.equal(restored.ok, true);
  assert.equal(target.sync.autoNext, false);
  assert.deepEqual(target.local.favorites.map(item => item.id).sort(), ['fb:123', 'fb:456']);
});

test('SN_DATA_EXPORT returns retained legacy backup and empty legacy objects report absent in preview', async t => {
  const fresh = await fixture({ files: [] }); t.after(fresh.close);
  await fresh.window.SyrinStore.migrate();
  const freshPreview = await fresh.window.SyrinStore.execute({ type: 'SN_DATA_PREVIEW', group: 'legacyBackup' });
  assert.equal(freshPreview.ok, true);
  assert.equal(freshPreview.present, false);
  assert.equal(freshPreview.count, 0);

  const emptyObj = await fixture({ files: [], local: { syrinDataVersion: 1, syrinLegacyBackup: {} } }); t.after(emptyObj.close);
  const emptyPreview = await emptyObj.window.SyrinStore.execute({ type: 'SN_DATA_PREVIEW', group: 'legacyBackup' });
  assert.equal(emptyPreview.present, false);
  assert.equal(emptyPreview.count, 0);

  const legacy = await fixture({ files: [], local: { syrinDataVersion: 1, syrinLegacyBackup: { favorites: [{ id: 'fb:1' }] } } }); t.after(legacy.close);
  const exported = await legacy.window.SyrinStore.execute({ type: 'SN_DATA_EXPORT' });
  assert.equal(exported.ok, true);
  assert.deepEqual(exported.legacyBackup, { favorites: [{ id: 'fb:1' }] });
});

test('corrupt remote sync snapshot with mismatched byte count preserves local data and allows retry publish', async t => {
  const f = await fixture({ files: [], local: { blockedAuthors: [author('alice')] } }); t.after(f.close);
  await f.window.SyrinStore.migrate();
  await f.window.chrome.storage.sync.set({ syrinSyncHead: { version: 2, revision: 'corrupt_rev', parts: 1, bytes: 999 }, syrinSyncData_corrupt_rev_0: '{}' });
  await f.window.SyrinStore.execute({ type: 'SN_SYNC_PULL' });
  assert.deepEqual(f.local.blockedAuthors.map(item => item.key), ['fb:alice']);
  const retry = await f.window.SyrinStore.execute({ type: 'SN_SYNC_RETRY' });
  assert.equal(retry.ok, true);
  assert.equal(retry.synced, true);
});
