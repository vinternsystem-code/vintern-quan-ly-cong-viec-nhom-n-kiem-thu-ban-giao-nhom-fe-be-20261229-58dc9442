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
