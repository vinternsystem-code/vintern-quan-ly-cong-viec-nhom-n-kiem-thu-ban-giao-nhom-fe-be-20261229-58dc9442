class TaskError extends Error {
  constructor(status, code, message, field) {
    super(message);
    Object.assign(this, { status, code, field });
  }
}

const statuses = ['todo', 'doing', 'done'];
const priorities = ['low', 'medium', 'high'];

function fields(input) {
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  if (!title || title.length > 200) throw new TaskError(400, 'VALIDATION_ERROR', 'Nhập tiêu đề từ 1 đến 200 ký tự.', 'title');
  const priority = input.priority ?? 'medium';
  if (!priorities.includes(priority)) throw new TaskError(400, 'VALIDATION_ERROR', 'Chọn mức ưu tiên hợp lệ.', 'priority');
  const status = input.status ?? 'todo';
  if (!statuses.includes(status)) throw new TaskError(400, 'VALIDATION_ERROR', 'Chọn trạng thái hợp lệ.', 'status');
  const dueDate = input.dueDate || null;
  if (dueDate !== null && (typeof dueDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate) ||
    !Number.isFinite(Date.parse(dueDate)) || new Date(dueDate).toISOString().slice(0, 10) !== dueDate)) {
    throw new TaskError(400, 'VALIDATION_ERROR', 'Nhập ngày hợp lệ.', 'dueDate');
  }
  const description = typeof input.description === 'string' ? input.description.trim() : '';
  if (description.length > 2000) throw new TaskError(400, 'VALIDATION_ERROR', 'Mô tả tối đa 2000 ký tự.', 'description');
  return { title, description, priority, status, dueDate };
}

function pageNumber(value, fallback, max) {
  const parsed = Number(value ?? fallback);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > max) throw new TaskError(400, 'INVALID_PAGE', 'Chọn trang và kích thước trang hợp lệ.');
  return parsed;
}

function taskRoutes(store) {
  return async function run(method, url, body) {
    const pathname = url.pathname;
    if (method === 'GET' && pathname === '/api/health') return [200, { status: 'ok' }];
    if (pathname === '/api/tasks' && method === 'GET') {
      const page = pageNumber(url.searchParams.get('page'), 1, 10000);
      const pageSize = pageNumber(url.searchParams.get('pageSize'), 10, 50);
      const status = url.searchParams.get('status');
      const priority = url.searchParams.get('priority');
      if ((status && !statuses.includes(status)) || (priority && !priorities.includes(priority))) {
        throw new TaskError(400, 'INVALID_FILTER', 'Chọn bộ lọc hợp lệ.');
      }
      const listing = await store.list({ page, pageSize, status, priority });
      return [200, { ...listing, page, pageSize }];
    }
    if (pathname === '/api/tasks' && method === 'POST') {
      const validated = fields(body);
      return [201, await store.create({ ...validated, status: 'todo' })];
    }
    const match = /^\/api\/tasks\/(\d+)(\/history)?$/.exec(pathname);
    if (match) {
      const id = Number(match[1]);
      const current = await store.get(id);
      if (!current) throw new TaskError(404, 'TASK_NOT_FOUND', 'Không tìm thấy công việc.');
      if (method === 'GET') return [200, match[2] ? await store.history(id) : current];
      if (method === 'PATCH' && !match[2]) {
        if (body.version !== current.version) throw new TaskError(409, 'VERSION_CONFLICT', 'Công việc vừa được cập nhật. Hãy tải lại trước khi lưu.');
        const updated = fields({ ...current, ...body });
        const next = { todo: 'doing', doing: 'done', done: null };
        if (updated.status !== current.status && updated.status !== next[current.status]) {
          throw new TaskError(400, 'INVALID_TRANSITION', 'Công việc phải chuyển lần lượt từ Cần làm sang Đang làm rồi Hoàn thành.', 'status');
        }
        const changed = await store.update(id, current, updated);
        if (!changed) throw new TaskError(409, 'VERSION_CONFLICT', 'Công việc vừa được cập nhật.');
        return [200, changed];
      }
    }
    throw new TaskError(404, 'NOT_FOUND', 'Không tìm thấy trang.');
  };
}

module.exports = { TaskError, taskRoutes };
