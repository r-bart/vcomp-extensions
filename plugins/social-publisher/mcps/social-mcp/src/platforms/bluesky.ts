import { BskyAgent, RichText } from '@atproto/api';
import fs from 'fs';
import type { Platform, PublishInput, PublishResult } from './types.js';

export class BlueskyPlatform implements Platform {
  name = 'bluesky';
  private agent: BskyAgent | null = null;

  private get identifier(): string | undefined {
    return process.env.BLUESKY_IDENTIFIER;
  }

  private get appPassword(): string | undefined {
    return process.env.BLUESKY_APP_PASSWORD;
  }

  isConfigured(): boolean {
    return !!(this.identifier && this.appPassword);
  }

  private async getAgent(): Promise<BskyAgent> {
    if (this.agent) return this.agent;
    const agent = new BskyAgent({
      service: process.env.BLUESKY_SERVICE_URL || 'https://bsky.social',
    });
    await agent.login({
      identifier: this.identifier!,
      password: this.appPassword!,
    });
    this.agent = agent;
    return agent;
  }

  async validate(): Promise<{ ok: boolean; error?: string }> {
    try {
      const agent = await this.getAgent();
      const profile = await agent.getProfile({ actor: agent.session!.did });
      return { ok: true };
    } catch (err: unknown) {
      this.agent = null;
      const msg = err instanceof Error ? err.message : String(err);
      return { ok: false, error: msg };
    }
  }

  async publish(input: PublishInput): Promise<PublishResult> {
    const agent = await this.getAgent();

    // Build rich text with auto-detected facets (links, mentions, hashtags)
    const rt = new RichText({ text: input.content });
    await rt.detectFacets(agent);

    // Handle media if present
    let embed: any = undefined;
    if (input.media?.length) {
      const images = await Promise.all(
        input.media.slice(0, 4).map(async (m) => {
          const data = fs.readFileSync(m.path);
          const { data: blob } = await agent.uploadBlob(data, {
            encoding: inferMimeType(m.path),
          });
          return { alt: m.alt_text || '', image: blob.blob };
        })
      );
      embed = { $type: 'app.bsky.embed.images', images };
    }

    // Single post or thread?
    if (!input.thread?.length) {
      const res = await agent.post({
        text: rt.text,
        facets: rt.facets,
        embed,
        createdAt: new Date().toISOString(),
      });
      return { platform_id: res.uri };
    }

    // Thread: post root, then chain replies
    const rootRes = await agent.post({
      text: rt.text,
      facets: rt.facets,
      embed,
      createdAt: new Date().toISOString(),
    });

    let parentUri = rootRes.uri;
    let parentCid = rootRes.cid;

    for (const item of input.thread) {
      const itemRt = new RichText({ text: item.content });
      await itemRt.detectFacets(agent);

      let itemEmbed: any = undefined;
      if (item.media?.length) {
        const images = await Promise.all(
          item.media.slice(0, 4).map(async (m) => {
            const data = fs.readFileSync(m.path);
            const { data: blob } = await agent.uploadBlob(data, {
              encoding: inferMimeType(m.path),
            });
            return { alt: m.alt_text || '', image: blob.blob };
          })
        );
        itemEmbed = { $type: 'app.bsky.embed.images', images };
      }

      const replyRes = await agent.post({
        text: itemRt.text,
        facets: itemRt.facets,
        embed: itemEmbed,
        reply: {
          root: { uri: rootRes.uri, cid: rootRes.cid },
          parent: { uri: parentUri, cid: parentCid },
        },
        createdAt: new Date().toISOString(),
      });

      parentUri = replyRes.uri;
      parentCid = replyRes.cid;
    }

    return { platform_id: rootRes.uri };
  }
}

function inferMimeType(filePath: string): string {
  const ext = filePath.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'png': return 'image/png';
    case 'gif': return 'image/gif';
    case 'webp': return 'image/webp';
    default: return 'image/jpeg';
  }
}
