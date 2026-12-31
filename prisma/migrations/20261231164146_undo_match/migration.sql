-- Undo (#149): a Recorder taking back a Match they saved today is its own audit
-- action, beside an Admin's void_match. Only adds (ADR 0002): one enum value.

-- AlterEnum
ALTER TYPE "AuditActionType" ADD VALUE 'undo_match';
