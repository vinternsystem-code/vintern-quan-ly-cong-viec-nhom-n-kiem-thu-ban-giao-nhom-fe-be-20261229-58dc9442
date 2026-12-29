import { test } from 'node:test';
import assert from 'node:assert/strict';

async function request(route, method = 'GET', body) {
  const response = await fetch(`http://127.0.0.1:3000/api/tasks${route}`, {
    method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(5000),
  });
  return { status: response.status, data: await response.json() };
}

test('SQL Server API stores, edits and filters work and rejects invalid data', async () => {
  const invalid = await request('', 'POST', { title: ' ' });
  assert.equal(invalid.status, 400);
  assert.equal(invalid.data.field, 'title');
  const title = `SQL Server verification ${Date.now()}`;
  const created = await request('', 'POST', { title, priority: 'high', dueDate: '2027-01-15' });
  assert.equal(created.status, 201);
  const endpoint = `/${created.data.id}`;
  assert.equal((await request(endpoint)).data.title, title);
  assert.equal((await request(endpoint, 'PATCH', { status: 'done', version: 1 })).status, 400);
  assert.equal((await request(endpoint, 'PATCH', { status: 'doing', version: 1 })).data.version, 2);
  const updated = await request(endpoint, 'PATCH', { status: 'done', version: 2 });
  assert.equal(updated.data.version, 3);
  assert.equal((await request(endpoint, 'PATCH', { status: 'doing', version: 1 })).status, 409);
  const listing = await request('?status=done&priority=high&pageSize=1');
  assert.equal(listing.data.items[0].id, created.data.id);
  const history = await request(endpoint + '/history');
  assert.deepEqual(history.data.map(event => event.toStatus), ['doing', 'done']);
});
