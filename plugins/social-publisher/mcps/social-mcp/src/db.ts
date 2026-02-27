import Database from 'better-sqlite3';
import crypto from 'crypto';
import path from 'path';

export interface Draft {
  id: string;
  content: string;
  media: { path: string; alt_text: string }[] | null;
  platforms: string[] | null;
  thread: { content: string; media?: { path: string; alt_text: string }[] }[] | null;
  created_at: string;
  updated_at: string;
}

export interface QueueItem {
  id: string;
  draft_id: string;
  publish_at: string | null;
  status: 'queued' | 'publishing' | 'published' | 'failed';
  created_at: string;
}

export interface PublishLogEntry {
  id: string;
  queue_id: string;
  platform: string;
  status: 'ok' | 'error';
  platform_id: string | null;
  error: string | null;
  published_at: string;
}

let db: Database.Database;

export function getDb(): Database.Database {
  if (db) return db;
  const dbPath = process.env.SOCIAL_DB_PATH || path.join(process.cwd(), 'social-publisher.db');
  db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  migrate(db);
  return db;
}

function migrate(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS drafts (
      id TEXT PRIMARY KEY,
      content TEXT NOT NULL,
      media TEXT,
      platforms TEXT,
      thread TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS queue (
      id TEXT PRIMARY KEY,
      draft_id TEXT NOT NULL REFERENCES drafts(id) ON DELETE CASCADE,
      publish_at TEXT,
      status TEXT NOT NULL DEFAULT 'queued',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS publish_log (
      id TEXT PRIMARY KEY,
      queue_id TEXT NOT NULL REFERENCES queue(id),
      platform TEXT NOT NULL,
      status TEXT NOT NULL,
      platform_id TEXT,
      error TEXT,
      published_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

export function uid(): string {
  return crypto.randomUUID().slice(0, 8);
}
