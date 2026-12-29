const sql = require('mssql');

async function sqlServerTasks() {
  const pool = await sql.connect({
    server: process.env.TASK_DB_HOST || '127.0.0.1', port: Number(process.env.TASK_DB_PORT || 1435),
    database: process.env.TASK_DB_NAME, user: process.env.TASK_DB_USER, password: process.env.TASK_DB_PASSWORD,
    options: { encrypt: false, trustServerCertificate: true },
  });
  const columns = 'id,title,description,priority,status,CONVERT(varchar(10),dueDate,23) dueDate,version';
  const fields = (req, task) => req.input('title', sql.NVarChar(200), task.title).input('description', sql.NVarChar(2000), task.description)
    .input('priority', sql.VarChar(10), task.priority).input('status', sql.VarChar(10), task.status).input('dueDate', sql.VarChar(10), task.dueDate);
  async function get(id) {
    return (await pool.request().input('id', sql.Int, id).query(`SELECT ${columns} FROM tasks WHERE id=@id`)).recordset[0];
  }
  return {
    async all() { return (await pool.request().query(`SELECT ${columns} FROM tasks ORDER BY id DESC`)).recordset; },
    get,
    async history(id) { return (await pool.request().input('id', sql.Int, id).query('SELECT fromStatus,toStatus FROM task_events WHERE taskId=@id ORDER BY id')).recordset; },
    async create(task) {
      const result = await fields(pool.request(), task).query(`INSERT INTO tasks(title,description,priority,status,dueDate)
        OUTPUT inserted.id VALUES(@title,@description,@priority,@status,@dueDate)`);
      return get(result.recordset[0].id);
    },
    async update(id, current, task) {
      const txn = new sql.Transaction(pool);
      await txn.begin();
      try {
        const result = await fields(txn.request(),task).input('id',sql.Int,id).input('version',sql.Int,current.version).query(
          `UPDATE tasks SET title=@title,description=@description,priority=@priority,status=@status,dueDate=@dueDate,version=version+1
          WHERE id=@id AND version=@version`);
        if (result.rowsAffected[0] && current.status !== task.status) {
          await txn.request().input('id',sql.Int,id).input('from',sql.VarChar(10),current.status).input('to',sql.VarChar(10),task.status).query(
            'INSERT INTO task_events(taskId,fromStatus,toStatus) VALUES (@id,@from,@to)');
        }
        await txn.commit();
        return result.rowsAffected[0] ? get(id) : null;
      } catch (error) { await txn.rollback(); throw error; }
    },
  };
}

module.exports = { sqlServerTasks };
