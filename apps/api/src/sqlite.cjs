const { DatabaseSync } = require('node:sqlite');

function sqliteTasks(filename) {
  const db = new DatabaseSync(filename);
  db.exec(`CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL,
    priority TEXT NOT NULL, status TEXT NOT NULL, dueDate TEXT, version INTEGER NOT NULL DEFAULT 1
  ); CREATE TABLE IF NOT EXISTS task_events (
    id INTEGER PRIMARY KEY, taskId INTEGER NOT NULL REFERENCES tasks(id), fromStatus TEXT, toStatus TEXT NOT NULL
  );`);
  const all = db.prepare('SELECT * FROM tasks ORDER BY id DESC');
  const one = db.prepare('SELECT * FROM tasks WHERE id=?');
  const values = task => [task.title, task.description, task.priority, task.status, task.dueDate];
  return {
    all: () => all.all(), get: id => one.get(id),
    history: id => db.prepare('SELECT fromStatus,toStatus FROM task_events WHERE taskId=? ORDER BY id').all(id),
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
