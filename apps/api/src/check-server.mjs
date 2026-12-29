import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { createServer as viteServer } from 'vite';
import tasks from './tasks.cjs';
import sqlite from './sqlite.cjs';

const route = tasks.taskRoutes(sqlite.sqliteTasks(process.env.TASK_SQLITE || '/tmp/team-tasks.sqlite'));
const vite = await viteServer({ root: resolve('apps/web'), configFile: false, cacheDir: '/tmp/team-vite', server: { middlewareMode: true, hmr: false } });
createServer(async (req, response) => {
  const url = new URL(req.url, 'http://localhost');
  if (!url.pathname.startsWith('/api/')) {
    vite.middlewares(req, response, () => { response.writeHead(404).end(); });
    return;
  }
  try {
    const input = [];
    for await (const chunk of req) input.push(chunk);
    const body = input.length ? JSON.parse(Buffer.concat(input).toString('utf8')) : {};
    const [status, value] = await route(req.method, url, body);
    response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(value));
  } catch (error) {
    const status = error.status ?? (error instanceof SyntaxError ? 400 : 500);
    response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify({
      code: error.code ?? 'REQUEST_ERROR', field: error.field, message: status < 500 ? error.message : 'Không thể xử lý công việc.',
    }));
  }
}).listen(Number(process.env.PORT || 3000), '127.0.0.1');
