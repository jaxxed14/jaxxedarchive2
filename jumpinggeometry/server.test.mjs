// Run with: node --test jumpinggeometry/server.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { saveProgress } from './server.mjs';

function database() {
  const sql = new DatabaseSync(':memory:');
  return { prepare(query) {
    let args = [];
    return { bind(...a) { args = a; return this; },
      async run() { return sql.prepare(query).run(...args); },
      async all() { return { results: sql.prepare(query).all(...args) }; } };
  } };
}

test('account saves only go up and stay separate', async () => {
  const db = database();
  assert.deepEqual(await saveProgress(db, 'a', {}), { prog: 1, best: {} });
  await saveProgress(db, 'a', { prog: 7, best: { 7: 40 } });
  assert.deepEqual(await saveProgress(db, 'a', { prog: 2, best: { 7: 10, 8: 5 } }), { prog: 7, best: { 7: 40, 8: 5 } });
  assert.deepEqual(await saveProgress(db, 'a', { prog: 99, best: { 7: 500, 22: 5, 8: 'x' } }), { prog: 7, best: { 7: 40, 8: 5 } });
  assert.deepEqual(await saveProgress(db, 'b', null), { prog: 1, best: {} });
});
