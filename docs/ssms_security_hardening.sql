-- Least-privilege SQL Server hardening & schema integrity constraints for local IIS (IIS APPPOOL\SesiSRS)
-- Safe and idempotent to re-run as sysadmin against np:\\.\pipe\sql\query.

USE [master];
GO

IF NOT EXISTS (SELECT 1 FROM sys.server_principals WHERE name = N'IIS APPPOOL\SesiSRS')
BEGIN
    CREATE LOGIN [IIS APPPOOL\SesiSRS] FROM WINDOWS;
END
GO

-- ─── Profile Database (Read-Only Staff + Non-PII Employee Enrichment) ───
USE [Profile];
GO

IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = N'IIS APPPOOL\SesiSRS')
BEGIN
    CREATE USER [IIS APPPOOL\SesiSRS] FOR LOGIN [IIS APPPOOL\SesiSRS];
END
GO

GRANT SELECT ON OBJECT::[dbo].[Staff] TO [IIS APPPOOL\SesiSRS];
GRANT SELECT ON OBJECT::[dbo].[ADTable] TO [IIS APPPOOL\SesiSRS];
GRANT SELECT ON OBJECT::[dbo].[DEPT_CODE] TO [IIS APPPOOL\SesiSRS];
GRANT SELECT ON OBJECT::[dbo].[Division] TO [IIS APPPOOL\SesiSRS];

GRANT SELECT ON [General].[Employee] (
    [EmployeeCode],
    [EmployeeName],
    [Email1],
    [Email2],
    [Division],
    [Department],
    [UnitSection],
    [PositionName],
    [Photo],
    [Active]
) TO [IIS APPPOOL\SesiSRS];

DENY SELECT ON [General].[Employee] (
    [NewIC],
    [OldIC],
    [PassportNo],
    [DateOfBirth]
) TO [IIS APPPOOL\SesiSRS];

IF IS_ROLEMEMBER(N'db_datareader', N'BUILTIN\IIS_IUSRS') = 1
BEGIN
    ALTER ROLE [db_datareader] DROP MEMBER [BUILTIN\IIS_IUSRS];
END
GO

-- ─── SesiSrs Application Database (Least-Privilege RW + Unique Constraints) ───
USE [SesiSrs];
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'UX_StaffUsers_Email_Active' AND object_id = OBJECT_ID(N'dbo.StaffUsers')
)
BEGIN
    CREATE UNIQUE NONCLUSTERED INDEX [UX_StaffUsers_Email_Active]
    ON [dbo].[StaffUsers] ([Email])
    WHERE [Division] <> N'DELETED' AND [Email] <> N'';
END
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'UX_UserAnswers_User_Month_Question' AND object_id = OBJECT_ID(N'dbo.UserAnswers')
)
BEGIN
    CREATE UNIQUE NONCLUSTERED INDEX [UX_UserAnswers_User_Month_Question]
    ON [dbo].[UserAnswers] ([Username], [Month], [QuestionId]);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = N'IIS APPPOOL\SesiSRS')
BEGIN
    CREATE USER [IIS APPPOOL\SesiSRS] FOR LOGIN [IIS APPPOOL\SesiSRS];
END
GO

IF IS_ROLEMEMBER(N'db_datareader', N'IIS APPPOOL\SesiSRS') <> 1
BEGIN
    ALTER ROLE [db_datareader] ADD MEMBER [IIS APPPOOL\SesiSRS];
END

IF IS_ROLEMEMBER(N'db_datawriter', N'IIS APPPOOL\SesiSRS') <> 1
BEGIN
    ALTER ROLE [db_datawriter] ADD MEMBER [IIS APPPOOL\SesiSRS];
END

GRANT VIEW DEFINITION TO [IIS APPPOOL\SesiSRS];

IF IS_ROLEMEMBER(N'db_owner', N'BUILTIN\IIS_IUSRS') = 1
BEGIN
    ALTER ROLE [db_owner] DROP MEMBER [BUILTIN\IIS_IUSRS];
END
GO
