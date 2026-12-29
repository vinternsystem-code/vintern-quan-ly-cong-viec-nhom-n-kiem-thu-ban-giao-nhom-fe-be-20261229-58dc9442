CREATE TABLE tasks (
  id int IDENTITY PRIMARY KEY,
  title nvarchar(200) NOT NULL,
  description nvarchar(2000) NOT NULL,
  priority varchar(10) NOT NULL CHECK (priority IN ('low','medium','high')),
  status varchar(10) NOT NULL CHECK (status IN ('todo','doing','done')),
  dueDate date NULL,
  version int NOT NULL DEFAULT 1,
  createdAt datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE TABLE task_events (
  id int IDENTITY PRIMARY KEY,
  taskId int NOT NULL REFERENCES tasks(id),
  fromStatus varchar(10) NOT NULL,
  toStatus varchar(10) NOT NULL,
  createdAt datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
