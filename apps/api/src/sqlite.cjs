const { DatabaseSync } = require('node:sqlite');

function sqliteTasks(filename) {
  const db = new DatabaseSync(filename);
  db.exec(`PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY, title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 200), description TEXT NOT NULL,
    priority TEXT NOT NULL CHECK (priority IN ('low','medium','high')),
    status TEXT NOT NULL CHECK (status IN ('todo','doing','done')), dueDate TEXT, version INTEGER NOT NULL DEFAULT 1,
    createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  ); CREATE TABLE IF NOT EXISTS task_events (
    id INTEGER PRIMARY KEY, taskId INTEGER NOT NULL REFERENCES tasks(id),
    fromStatus TEXT NOT NULL CHECK (fromStatus IN ('todo','doing','done')),
    toStatus TEXT NOT NULL CHECK (toStatus IN ('todo','doing','done')),
    createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );`);
  const one = db.prepare('SELECT * FROM tasks WHERE id=?');
  const where = 'WHERE (? IS NULL OR status=?) AND (? IS NULL OR priority=?)';
  const count = db.prepare(`SELECT COUNT(*) total FROM tasks ${where}`);
  const page = db.prepare(`SELECT * FROM tasks ${where} ORDER BY id DESC LIMIT ? OFFSET ?`);
  const values = task => [task.title, task.description, task.priority, task.status, task.dueDate];
  return {
    list(query) {
      const filter = [query.status, query.status, query.priority, query.priority];
      return { items: page.all(...filter, query.pageSize, (query.page - 1) * query.pageSize), total: count.get(...filter).total };
    }, get: id => one.get(id),
    history: id => db.prepare('SELECT id,taskId,fromStatus,toStatus,createdAt FROM task_events WHERE taskId=? ORDER BY id').all(id),
    create(task) {
      const result = db.prepare('INSERT INTO tasks(title,description,priority,status,dueDate) VALUES (?,?,?,?,?)').run(...values(task));
      return one.get(result.lastInsertRowid);
    },
    update(id, current, task) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const result = db.prepare('UPDATE tasks SET title=?,description=?,priority=?,status=?,dueDate=?,version=version+1 WHERE id=? AND version=?')
          .run(...values(task), id, current.version);
        if (result.changes && current.status !== task.status) {
          db.prepare('INSERT INTO task_events(taskId,fromStatus,toStatus) VALUES (?,?,?)').run(id, current.status, task.status);
        }
        db.exec('COMMIT');
        return result.changes ? one.get(id) : null;
      } catch (error) { db.exec('ROLLBACK'); throw error; }
    },
  };
}

module.exports = { sqliteTasks };
