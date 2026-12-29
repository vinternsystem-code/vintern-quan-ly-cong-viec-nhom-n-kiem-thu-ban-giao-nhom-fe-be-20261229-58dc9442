const { test } = require('node:test');
const assert = require('node:assert/strict');
const { taskRoutes } = require('../src/tasks.cjs');
const { sqliteTasks } = require('../src/sqlite.cjs');
const call = () => {
  const route = taskRoutes(sqliteTasks(':memory:'));
  return (method, path, body = {}) => route(method, new URL(path, 'http://localhost'), body);
};

test('creates a record, reloads it, and identifies unknown tasks', async () => {
  const run = call();
  const [status, task] = await run('POST', '/api/tasks', { title: 'Đọc hợp đồng' });
  assert.equal(status, 201);
  assert.equal(task.version, 1);
  assert.ok(task.createdAt);
  assert.deepEqual((await run('GET', `/api/tasks/${task.id}`))[1], task);
  await assert.rejects(run('GET', '/api/tasks/999'), { status: 404 });
});

test('rejects invalid input without storing a record', async () => {
  const run = call();
  await assert.rejects(run('POST', '/api/tasks', { title: ' ' }), { status: 400, field: 'title' });
  await assert.rejects(run('POST', '/api/tasks', { title: 'Việc', dueDate: '2027-02-30' }), { status: 400, field: 'dueDate' });
  assert.equal((await run('GET', '/api/tasks'))[1].total, 0);
});

test('filters before pagination and returns an empty later page', async () => {
  const run = call();
  await run('POST', '/api/tasks', { title: 'Mức cao', priority: 'high' });
  await run('POST', '/api/tasks', { title: 'Mức thấp', priority: 'low' });
  const first = (await run('GET', '/api/tasks?pageSize=1&priority=high'))[1];
  assert.deepEqual(first.items.map(item => item.title), ['Mức cao']);
  const second = (await run('GET', '/api/tasks?pageSize=1&page=2&priority=high'))[1];
  assert.deepEqual(second, { total: 1, items: [], page: 2, pageSize: 1 });
});

test('validates field limits when creating and updating tasks', async () => {
  const run = call();
  await assert.rejects(run('POST', '/api/tasks', { title: 'x'.repeat(201) }), { status: 400, field: 'title' });
  await assert.rejects(run('POST', '/api/tasks', { title: 'Việc', description: 'x'.repeat(2001) }), { status: 400, field: 'description' });
  await assert.rejects(run('POST', '/api/tasks', { title: 'Việc', priority: 'unknown' }), { status: 400, field: 'priority' });
  await assert.rejects(run('POST', '/api/tasks', { title: 'Việc', status: 'unknown' }), { status: 400, field: 'status' });
  const [, task] = await run('POST', '/api/tasks', { title: 'Việc', dueDate: '2028-02-29' });
  assert.equal(task.dueDate, '2028-02-29');
  assert.equal((await run('POST', '/api/tasks', { title: 'x'.repeat(200), status: 'done' }))[1].status, 'todo');
  await assert.rejects(run('PATCH', `/api/tasks/${task.id}`, { version: 1, status: 'unknown' }), { status: 400, field: 'status' });
  await assert.rejects(run('PATCH', `/api/tasks/${task.id}`, { version: 1, title: 'x'.repeat(201) }), { status: 400, field: 'title' });
  await assert.rejects(run('PATCH', `/api/tasks/${task.id}`, { version: 1, dueDate: '2027-02-29' }), { status: 400, field: 'dueDate' });
  await assert.rejects(run('PATCH', '/api/tasks/999', { version: 1, status: 'done' }), { status: 404 });
});

test('allows a valid transition and rejects a concurrent stale update', async () => {
  const run = call();
  const [, created] = await run('POST', '/api/tasks', { title: 'Việc cần làm' });
  const endpoint = `/api/tasks/${created.id}`;
  const responses = await Promise.allSettled([
    run('PATCH', endpoint, { version: 1, status: 'doing' }),
    run('PATCH', endpoint, { version: 1, status: 'doing', description: 'Second competing update' }),
  ]);
  assert.equal(responses.filter(result => result.status === 'fulfilled').length, 1);
  const rejected = responses.find(result => result.status === 'rejected');
  assert.equal(rejected.reason.status, 409);
  const [, current] = await run('GET', endpoint);
  assert.equal(current.version, 2);
  const [, history] = await run('GET', `${endpoint}/history`);
  assert.deepEqual(history.map(({ fromStatus, toStatus }) => ({ fromStatus, toStatus })), [{ fromStatus: 'todo', toStatus: current.status }]);
  assert.ok(history[0].id && history[0].createdAt);
  assert.equal(history[0].taskId, created.id);
});

test('uses both filters and rejects invalid pagination or status', async () => {
  const run = call();
  const [, first] = await run('POST', '/api/tasks', { title: 'Hoàn thành', priority: 'high' });
  await run('POST', '/api/tasks', { title: 'Khác', priority: 'high' });
  await run('PATCH', `/api/tasks/${first.id}`, { version: 1, status: 'doing' });
  await run('PATCH', `/api/tasks/${first.id}`, { version: 2, status: 'done' });
  const [, found] = await run('GET', '/api/tasks?status=done&priority=high&page=1&pageSize=1');
  assert.equal(found.total, 1);
  assert.deepEqual(found.items.map(item => item.title), ['Hoàn thành']);
  await assert.rejects(run('GET', '/api/tasks?page=0'), { status: 400, code: 'INVALID_PAGE' });
  await assert.rejects(run('GET', '/api/tasks?pageSize=51'), { status: 400, code: 'INVALID_PAGE' });
  await assert.rejects(run('GET', '/api/tasks?status=other'), { status: 400, code: 'INVALID_FILTER' });
});

test('rejects skipped and reversed states and saves a status event only when it changes', async () => {
  const run = call();
  const [, first] = await run('POST', '/api/tasks', { title: 'Các bước công việc' });
  const endpoint = `/api/tasks/${first.id}`;
  await assert.rejects(run('PATCH', endpoint, { version: 1, status: 'done' }), { status: 400, code: 'INVALID_TRANSITION' });
  await run('PATCH', endpoint, { version: 1, status: 'doing' });
  await run('PATCH', endpoint, { version: 2, status: 'doing', title: 'Sửa tên' });
  await run('PATCH', endpoint, { version: 3, status: 'done' });
  await assert.rejects(run('PATCH', endpoint, { version: 4, status: 'doing' }), { status: 400, code: 'INVALID_TRANSITION' });
  const [, events] = await run('GET', `${endpoint}/history`);
  assert.deepEqual(events.map(event => [event.fromStatus, event.toStatus]), [['todo', 'doing'], ['doing', 'done']]);
});
