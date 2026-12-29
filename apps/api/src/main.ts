import 'reflect-metadata';
import { All, Body, Controller, Module, Req, Res } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

const { taskRoutes } = require('./tasks.cjs');
let route: ReturnType<typeof taskRoutes>;

@Controller()
class TasksController {
  @All('{*path}')
  async request(@Req() req: { method: string; originalUrl: string }, @Body() body: unknown,
    @Res() response: { status(code: number): { json(value: unknown): void } }) {
    try {
      const [status, value] = await route(req.method, new URL(req.originalUrl, 'http://localhost'), body ?? {});
      response.status(status).json(value);
    } catch (error) {
      const problem = error as { status?: number; code?: string; field?: string; message?: string };
      const status = problem.status ?? 500;
      response.status(status).json({ code: problem.code ?? 'TASK_ERROR', field: problem.field,
        message: status < 500 ? problem.message : 'Không thể xử lý công việc.' });
    }
  }
}

@Module({ controllers: [TasksController] })
class AppModule {}

async function main() {
  const storage = process.env.TASK_DB_PASSWORD
    ? await require('./sqlserver.cjs').sqlServerTasks()
    : require('./sqlite.cjs').sqliteTasks(process.env.TASK_SQLITE || 'tasks.sqlite');
  route = taskRoutes(storage);
  const app = await NestFactory.create(AppModule);
  await app.listen(Number(process.env.PORT || 3000), '127.0.0.1');
}

void main();
