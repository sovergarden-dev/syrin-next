import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './helpers/browser.mjs';

const author = name => ({ key: `fb:${name}`, author: name, platform: 'facebook', ts: 1 });
const edit = (f, collection, upserts = [], remove = []) => f.window.SyrinStore.execute({ type: 'SN_COLLECTION_EDIT', collection, upserts, remove });
const deliver = async (target, snapshot) => {
  await target.window.chrome.storage.sync.set(structuredClone(snapshot));
  await target.window.SyrinStore.execute({ type: 'SN_SYNC_PULL' });
};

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
