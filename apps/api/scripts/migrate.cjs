const { readFile } = require('node:fs/promises');
const path = require('node:path');
const sql = require('mssql');
const { sqlOptions } = require('../src/sqlserver.cjs');

async function main() {
  const pool = await sql.connect(sqlOptions());
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    const script = await readFile(path.join(__dirname, '../migrations/001-tasks.sql'), 'utf8');
    await transaction.request().batch(`IF OBJECT_ID('dbo.tasks', 'U') IS NULL BEGIN ${script} END`);
    await transaction.request().batch(`IF COL_LENGTH('dbo.tasks','createdAt') IS NULL
      ALTER TABLE dbo.tasks ADD createdAt datetime2 NOT NULL DEFAULT SYSUTCDATETIME() WITH VALUES;`);
    await transaction.commit();
  } catch (error) { await transaction.rollback(); throw error; }
  finally { await pool.close(); }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
