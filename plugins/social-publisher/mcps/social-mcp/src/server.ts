#!/usr/bin/env node

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { getDb, uid, type Draft, type QueueItem, type PublishLogEntry } from './db.js';
import { getConfiguredPlatforms, getAllPlatforms, getPlatform } from './platforms/index.js';

const server = new McpServer({
  name: 'social-publisher',
  version: '0.1.0',
});

// --- Draft tools ---

server.tool(
  'create_draft',
  'Create a new content draft for social publishing.',
  {
    content: z.string().describe('Main post text'),
    media: z.array(z.object({
      path: z.string().describe('File path to image'),
      alt_text: z.string().describe('Alt text for accessibility'),
    })).optional().describe('Optional images to attach'),
    platforms: z.array(z.string()).optional().describe('Target platforms (null = all configured)'),
    thread: z.array(z.object({
      content: z.string(),
      media: z.array(z.object({
        path: z.string(),
        alt_text: z.string(),
      })).optional(),
    })).optional().describe('Additional posts for a thread'),
  },
  async ({ content, media, platforms, thread }) => {
    const db = getDb();
    const id = uid();
    db.prepare(`
      INSERT INTO drafts (id, content, media, platforms, thread)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      id,
      content,
      media ? JSON.stringify(media) : null,
      platforms ? JSON.stringify(platforms) : null,
      thread ? JSON.stringify(thread) : null,
    );
    return { content: [{ type: 'text' as const, text: `Draft created: ${id}` }] };
  }
);

server.tool(
  'list_drafts',
  'List all pending drafts.',
  {},
  async () => {
    const db = getDb();
    const rows = db.prepare(`
      SELECT d.*,
        (SELECT COUNT(*) FROM queue q WHERE q.draft_id = d.id AND q.status IN ('queued','publishing')) as queued
      FROM drafts d
      ORDER BY d.created_at DESC
    `).all() as (Draft & { queued: number })[];

    if (!rows.length) {
      return { content: [{ type: 'text' as const, text: 'No drafts.' }] };
    }

    const lines = rows.map((d) => {
      const preview = d.content.slice(0, 80) + (d.content.length > 80 ? '...' : '');
      const platforms = d.platforms ? JSON.parse(d.platforms as unknown as string).join(', ') : 'all';
      const status = d.queued > 0 ? ' [scheduled]' : '';
      return `- **${d.id}**${status}: "${preview}" → ${platforms}`;
    });

    return { content: [{ type: 'text' as const, text: lines.join('\n') }] };
  }
);

server.tool(
  'update_draft',
  'Update an existing draft.',
  {
    id: z.string().describe('Draft ID'),
    content: z.string().optional().describe('New content'),
    media: z.array(z.object({
      path: z.string(),
      alt_text: z.string(),
    })).optional().describe('New media (replaces existing)'),
    platforms: z.array(z.string()).optional().describe('New target platforms'),
    thread: z.array(z.object({
      content: z.string(),
      media: z.array(z.object({ path: z.string(), alt_text: z.string() })).optional(),
    })).optional().describe('New thread posts'),
  },
  async ({ id, content, media, platforms, thread }) => {
    const db = getDb();
    const existing = db.prepare('SELECT id FROM drafts WHERE id = ?').get(id);
    if (!existing) {
      return { content: [{ type: 'text' as const, text: `Draft ${id} not found.` }], isError: true };
    }

    const updates: string[] = [];
    const params: unknown[] = [];

    if (content !== undefined) { updates.push('content = ?'); params.push(content); }
    if (media !== undefined) { updates.push('media = ?'); params.push(JSON.stringify(media)); }
    if (platforms !== undefined) { updates.push('platforms = ?'); params.push(JSON.stringify(platforms)); }
    if (thread !== undefined) { updates.push('thread = ?'); params.push(JSON.stringify(thread)); }

    if (updates.length === 0) {
      return { content: [{ type: 'text' as const, text: 'Nothing to update.' }] };
    }

    updates.push("updated_at = datetime('now')");
    params.push(id);

    db.prepare(`UPDATE drafts SET ${updates.join(', ')} WHERE id = ?`).run(...params);
    return { content: [{ type: 'text' as const, text: `Draft ${id} updated.` }] };
  }
);

server.tool(
  'delete_draft',
  'Delete a draft and its scheduled queue entries.',
  {
    id: z.string().describe('Draft ID'),
  },
  async ({ id }) => {
    const db = getDb();
    const result = db.prepare('DELETE FROM drafts WHERE id = ?').run(id);
    if (result.changes === 0) {
      return { content: [{ type: 'text' as const, text: `Draft ${id} not found.` }], isError: true };
    }
    return { content: [{ type: 'text' as const, text: `Draft ${id} deleted.` }] };
  }
);

// --- Schedule tools ---

server.tool(
  'schedule',
  'Schedule a draft for publishing at a specific time.',
  {
    draft_id: z.string().describe('Draft ID to schedule'),
    publish_at: z.string().describe('ISO 8601 datetime (e.g. 2026-02-28T09:00:00Z)'),
  },
  async ({ draft_id, publish_at }) => {
    const db = getDb();
    const draft = db.prepare('SELECT id FROM drafts WHERE id = ?').get(draft_id);
    if (!draft) {
      return { content: [{ type: 'text' as const, text: `Draft ${draft_id} not found.` }], isError: true };
    }

    const id = uid();
    db.prepare('INSERT INTO queue (id, draft_id, publish_at) VALUES (?, ?, ?)').run(id, draft_id, publish_at);
    return { content: [{ type: 'text' as const, text: `Scheduled: ${id} → ${publish_at}` }] };
  }
);

server.tool(
  'publish_now',
  'Publish a draft immediately to its target platforms.',
  {
    draft_id: z.string().describe('Draft ID to publish'),
  },
  async ({ draft_id }) => {
    const db = getDb();
    const draft = db.prepare('SELECT * FROM drafts WHERE id = ?').get(draft_id) as Draft | undefined;
    if (!draft) {
      return { content: [{ type: 'text' as const, text: `Draft ${draft_id} not found.` }], isError: true };
    }

    const queueId = uid();
    db.prepare("INSERT INTO queue (id, draft_id, status) VALUES (?, ?, 'publishing')").run(queueId, draft_id);

    const targetPlatforms = draft.platforms
      ? JSON.parse(draft.platforms as unknown as string) as string[]
      : getConfiguredPlatforms().map((p) => p.name);

    const results: string[] = [];

    for (const platformName of targetPlatforms) {
      const platform = getPlatform(platformName);
      if (!platform || !platform.isConfigured()) {
        const logId = uid();
        db.prepare("INSERT INTO publish_log (id, queue_id, platform, status, error) VALUES (?, ?, ?, 'error', ?)")
          .run(logId, queueId, platformName, `Platform "${platformName}" not configured`);
        results.push(`❌ ${platformName}: not configured`);
        continue;
      }

      try {
        const media = draft.media ? JSON.parse(draft.media as unknown as string) : undefined;
        const thread = draft.thread ? JSON.parse(draft.thread as unknown as string) : undefined;
        const res = await platform.publish({ content: draft.content, media, thread });
        const logId = uid();
        db.prepare("INSERT INTO publish_log (id, queue_id, platform, status, platform_id) VALUES (?, ?, ?, 'ok', ?)")
          .run(logId, queueId, platformName, res.platform_id);
        results.push(`✅ ${platformName}: ${res.platform_id}`);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        const logId = uid();
        db.prepare("INSERT INTO publish_log (id, queue_id, platform, status, error) VALUES (?, ?, ?, 'error', ?)")
          .run(logId, queueId, platformName, msg);
        results.push(`❌ ${platformName}: ${msg}`);
      }
    }

    const allOk = results.every((r) => r.startsWith('✅'));
    db.prepare('UPDATE queue SET status = ? WHERE id = ?').run(allOk ? 'published' : 'failed', queueId);

    return { content: [{ type: 'text' as const, text: results.join('\n') }] };
  }
);

server.tool(
  'list_queue',
  'View scheduled and pending queue items.',
  {},
  async () => {
    const db = getDb();
    const rows = db.prepare(`
      SELECT q.*, d.content FROM queue q
      JOIN drafts d ON d.id = q.draft_id
      WHERE q.status IN ('queued', 'publishing')
      ORDER BY q.publish_at ASC
    `).all() as (QueueItem & { content: string })[];

    if (!rows.length) {
      return { content: [{ type: 'text' as const, text: 'Queue empty.' }] };
    }

    const lines = rows.map((q) => {
      const preview = q.content.slice(0, 60) + (q.content.length > 60 ? '...' : '');
      const when = q.publish_at || 'manual';
      return `- **${q.id}** [${q.status}] ${when}: "${preview}"`;
    });

    return { content: [{ type: 'text' as const, text: lines.join('\n') }] };
  }
);

server.tool(
  'cancel_scheduled',
  'Remove a queued item (draft is kept).',
  {
    queue_id: z.string().describe('Queue item ID'),
  },
  async ({ queue_id }) => {
    const db = getDb();
    const result = db.prepare("DELETE FROM queue WHERE id = ? AND status = 'queued'").run(queue_id);
    if (result.changes === 0) {
      return { content: [{ type: 'text' as const, text: `Queue item ${queue_id} not found or not cancellable.` }], isError: true };
    }
    return { content: [{ type: 'text' as const, text: `Cancelled: ${queue_id}` }] };
  }
);

server.tool(
  'publish_log',
  'View publication history.',
  {
    limit: z.number().optional().describe('Max entries to return (default: 20)'),
  },
  async ({ limit }) => {
    const db = getDb();
    const rows = db.prepare(`
      SELECT pl.*, d.content FROM publish_log pl
      JOIN queue q ON q.id = pl.queue_id
      JOIN drafts d ON d.id = q.draft_id
      ORDER BY pl.published_at DESC
      LIMIT ?
    `).all(limit || 20) as (PublishLogEntry & { content: string })[];

    if (!rows.length) {
      return { content: [{ type: 'text' as const, text: 'No publications yet.' }] };
    }

    const lines = rows.map((l) => {
      const preview = l.content.slice(0, 50) + (l.content.length > 50 ? '...' : '');
      const icon = l.status === 'ok' ? '✅' : '❌';
      const detail = l.status === 'ok' ? l.platform_id : l.error;
      return `- ${icon} ${l.platform} (${l.published_at}): "${preview}" → ${detail}`;
    });

    return { content: [{ type: 'text' as const, text: lines.join('\n') }] };
  }
);

server.tool(
  'list_platforms',
  'Show all platforms and their configuration status.',
  {},
  async () => {
    const platforms = getAllPlatforms();
    const lines = await Promise.all(
      platforms.map(async (p) => {
        if (!p.isConfigured()) return `- ⚪ **${p.name}**: not configured`;
        const check = await p.validate();
        return check.ok
          ? `- 🟢 **${p.name}**: connected`
          : `- 🔴 **${p.name}**: error — ${check.error}`;
      })
    );
    return { content: [{ type: 'text' as const, text: lines.join('\n') }] };
  }
);

// --- Start server ---

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('Failed to start social-publisher MCP:', err);
  process.exit(1);
});
