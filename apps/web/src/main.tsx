import React, { useEffect, useRef, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

const labels = { low: 'Thấp', medium: 'Trung bình', high: 'Cao', todo: 'Cần làm', doing: 'Đang làm', done: 'Hoàn thành' };
type Status = 'todo' | 'doing' | 'done';
type Priority = 'low' | 'medium' | 'high';
type Task = { id: number; title: string; description: string; priority: Priority; status: Status; dueDate: string | null; version: number };
type Draft = { title: string; description: string; priority: Priority; dueDate: string; status: Status };
const blank: Draft = { title: '', description: '', priority: 'medium', dueDate: '', status: 'todo' };
const taskFields: ReadonlyArray<keyof Draft> = ['title', 'description', 'priority', 'dueDate', 'status'];
const nextStatus: Record<Status, Status | null> = { todo: 'doing', doing: 'done', done: null };

class RequestError extends Error {
  constructor(message: string, readonly status: number, readonly field?: keyof Draft) { super(message); }
}

async function service(route: string, method?: string, body?: unknown, signal?: AbortSignal) {
  const result = await fetch(`/api/tasks${route}`, { method, signal,
    ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });
  const response = await result.json();
  if (!result.ok) throw new RequestError(response.message || 'Không xử lý được công việc.', result.status,
    taskFields.includes(response.field) ? response.field : undefined);
  return response;
}

function App() {
  const [items, setItems] = useState<Task[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [queryVersion, reload] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState(blank);
  const [editing, setEditing] = useState<Task | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [errorField, setErrorField] = useState<keyof Draft | null>(null);
  const [stale, setStale] = useState(false);
  const [mode, setMode] = useState(() => window.location.pathname === '/tasks/new' ? 'create' : 'all');
  const fields = useRef<HTMLFormElement>(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const request = new AbortController();
    const filters = new URLSearchParams({ page: `${page}`, pageSize: '10' });
    if (status) filters.set('status', status);
    if (priority) filters.set('priority', priority);
    service(`?${filters}`, undefined, undefined, request.signal).then(result => {
      setItems(result.items); setTotal(result.total); setLoadError('');
    }).catch(() => {
      if (!request.signal.aborted) setLoadError('Không tải được công việc.');
    }).finally(() => {
      if (!request.signal.aborted) setLoading(false);
    });
    return () => request.abort();
  }, [status, priority, page, queryVersion]);

  useEffect(() => {
    const match = /^\/tasks\/(\d+)$/.exec(window.location.pathname);
    if (!match) return;
    const request = new AbortController();
    service(`/${match[1]}`, undefined, undefined, request.signal).then((task: Task) => {
      setEditing(task);
      setDraft({ title: task.title, description: task.description, priority: task.priority, dueDate: task.dueDate ?? '', status: task.status });
    }).catch(() => { if (!request.signal.aborted) setSaveError('Không mở được công việc này.'); });
    return () => request.abort();
  }, []);

  function refresh() { setLoading(true); reload(number => number + 1); }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setSaving(true); setSaveError(''); setErrorField(null); setStale(false); setNotice('');
    try {
      await service(editing ? `/${editing.id}` : '', editing ? 'PATCH' : 'POST', { ...draft, ...(editing && { version: editing.version }) });
      setEditing(null); setDraft(blank); setNotice(editing ? 'Đã cập nhật công việc.' : 'Đã thêm công việc.');
      setMode('all');
      if (window.location.pathname.startsWith('/tasks/')) window.history.replaceState(null, '', '/tasks');
      setPage(1); refresh();
    } catch (error) {
      setSaveError(error instanceof RequestError ? error.message : 'Không gửi được yêu cầu. Kiểm tra kết nối và thử lại.');
      if (error instanceof RequestError) {
        setErrorField(error.field ?? null);
        if (error.field) fields.current?.querySelector<HTMLElement>(`[name="${error.field}"]`)?.focus();
        setStale(error.status === 409);
      }
    }
    finally { setSaving(false); }
  }
  async function changeStatus(task: Task, next: Status) {
    setNotice(''); setSaveError('');
    try {
      await service(`/${task.id}`, 'PATCH', { status: next, version: task.version });
      setNotice('Đã đổi trạng thái.'); refresh();
    } catch (error) { setSaveError((error as Error).message); refresh(); }
  }
  async function refreshVersion() {
    if (!editing || saving) return;
    setSaving(true);
    try {
      const current: Task = await service(`/${editing.id}`);
      setEditing(current);
      setStale(false);
      setSaveError('');
      setNotice(`Đã tải phiên bản ${current.version}. Kiểm tra nội dung đang nhập trước khi lưu lại.`);
    } catch { setSaveError('Chưa tải được phiên bản mới. Nội dung đang nhập vẫn được giữ.'); }
    finally { setSaving(false); }
  }

  const invalid = (field: keyof Draft) => ({ 'aria-invalid': errorField === field || undefined,
    'aria-describedby': errorField === field ? 'task-error' : undefined, name: field });
  const errorAt = (field: keyof Draft) => errorField === field && <p data-testid="task-error" id="task-error" role="alert">{saveError}</p>;

  return <main>
    <h1>Quản lý công việc nhóm nhỏ</h1>
    <nav aria-label="Công việc"><a href="/tasks">Danh sách</a> · <a href="/tasks/new">Thêm công việc</a></nav>
    <form ref={fields} onSubmit={save} noValidate>
      <h2>{editing ? 'Sửa công việc' : 'Thêm công việc'}</h2>
      <label>Tiêu đề<input data-testid="task-title" {...invalid('title')}
        value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} maxLength={200} /></label>
      {errorAt('title')}
      <label>Mô tả<textarea {...invalid('description')} value={draft.description} onChange={event => setDraft({ ...draft, description: event.target.value })} maxLength={2000} /></label>
      {errorAt('description')}
      <label>Mức ưu tiên<select {...invalid('priority')} data-testid="task-priority" value={draft.priority} onChange={event => setDraft({ ...draft, priority: event.target.value as Priority })}>
        <option value="low">Thấp</option><option value="medium">Trung bình</option><option value="high">Cao</option>
      </select></label>
      {errorAt('priority')}
      <label>Hạn hoàn thành<input {...invalid('dueDate')} data-testid="task-deadline" type="date" value={draft.dueDate} onChange={event => setDraft({ ...draft, dueDate: event.target.value })} /></label>
      {errorAt('dueDate')}
      <label>Trạng thái công việc<select {...invalid('status')} value={draft.status} onChange={event => setDraft({ ...draft, status: event.target.value as Status })}>
        {Array.from(new Set([draft.status, editing?.status, editing ? nextStatus[editing.status] : 'todo'])).filter((value): value is Status => !!value)
          .map(option => <option key={option} value={option}>{labels[option]}</option>)}
      </select></label>
      {errorAt('status')}
      <button type="submit" data-testid="task-save" disabled={saving || stale}>{editing ? 'Lưu thay đổi' : 'Tạo công việc'}</button>
      {editing && <button type="button" onClick={() => { setEditing(null); setDraft(blank); setSaveError(''); setErrorField(null); setStale(false); window.history.replaceState(null, '', '/tasks'); }}>Hủy sửa</button>}
      {saveError && !errorField && <p data-testid="task-error" id="task-error" role="alert">{saveError}</p>}
      {stale && editing && <button type="button" disabled={saving} onClick={() => void refreshVersion()}>Tải phiên bản mới để thử lại</button>}
      {notice && <p role="status">{notice}</p>}
    </form>
    {mode === 'create' && <a href="/tasks">Về danh sách công việc</a>}
    {mode !== 'create' && <section aria-label="Danh sách công việc">
      <h2>Công việc</h2>
      <div className="filters">
        <label>Trạng thái<select data-testid="filter-status" value={status} onChange={event => { setStatus(event.target.value); setPage(1); setLoading(true); }}>
          <option value="">Tất cả</option><option value="todo">Cần làm</option><option value="doing">Đang làm</option><option value="done">Hoàn thành</option>
        </select></label>
        <label>Ưu tiên<select data-testid="filter-priority" value={priority} onChange={event => { setPriority(event.target.value); setPage(1); setLoading(true); }}>
          <option value="">Tất cả</option><option value="low">Thấp</option><option value="medium">Trung bình</option><option value="high">Cao</option>
        </select></label>
      </div>
      {loading && <p role="status">Đang tải công việc…</p>}
      {loadError && <p role="alert">{loadError} <button onClick={refresh}>Thử lại</button></p>}
      {!loading && !loadError && <>{items.length === 0 && <p>Chưa có công việc phù hợp.</p>}
        <ul>{items.map(task => <li key={task.id} data-testid="task-card">
          <strong>{task.title}</strong>
          <span>{labels[task.status]} · Ưu tiên {labels[task.priority]}{task.dueDate && ` · Hạn ${task.dueDate}`}</span>
          {task.description && <p>{task.description}</p>}
          <div className="buttons">
            <a data-testid="task-edit" href={`/tasks/${task.id}`}>Sửa</a>
            {task.status === 'todo' && <button type="button" onClick={() => void changeStatus(task, 'doing')}>Bắt đầu</button>}
            {task.status === 'doing' && <button type="button" onClick={() => void changeStatus(task, 'done')}>Hoàn thành</button>}
          </div>
        </li>)}</ul>
        {total > 10 && <div className="buttons"><button disabled={page === 1} onClick={() => { setPage(page - 1); setLoading(true); }}>Trang trước</button>
          <span>Trang {page} / {Math.ceil(total / 10)}</span><button disabled={page * 10 >= total} onClick={() => { setPage(page + 1); setLoading(true); }}>Trang sau</button></div>}
      </>}
    </section>}
  </main>;
}

createRoot(document.getElementById('root')!).render(<App />);
