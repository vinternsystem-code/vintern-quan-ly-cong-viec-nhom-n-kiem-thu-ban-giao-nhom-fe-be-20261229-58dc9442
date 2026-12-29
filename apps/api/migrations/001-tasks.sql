IF OBJECT_ID('dbo.tasks', 'U') IS NULL
CREATE TABLE dbo.tasks (
  id int IDENTITY PRIMARY KEY,
  title nvarchar(200) NOT NULL,
  description nvarchar(2000) NOT NULL,
  priority varchar(10) NOT NULL CHECK (priority IN ('low','medium','high')),
  status varchar(10) NOT NULL CHECK (status IN ('todo','doing','done')),
  dueDate date NULL,
  version int NOT NULL DEFAULT 1,
  createdAt datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
IF OBJECT_ID('dbo.task_events', 'U') IS NULL
CREATE TABLE dbo.task_events (
  id int IDENTITY PRIMARY KEY,
  taskId int NOT NULL REFERENCES tasks(id),
  fromStatus varchar(10) NOT NULL CHECK (fromStatus IN ('todo','doing','done')),
  toStatus varchar(10) NOT NULL CHECK (toStatus IN ('todo','doing','done')),
  createdAt datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
