import { TwitterApi, type SendTweetV2Params } from 'twitter-api-v2';
import fs from 'fs';
import type { Platform, PublishInput, PublishResult } from './types.js';

type MediaIdsTuple = [string] | [string, string] | [string, string, string] | [string, string, string, string];

export class XPlatform implements Platform {
  name = 'x';
  private client: TwitterApi | null = null;

  isConfigured(): boolean {
    return !!(
      process.env.X_API_KEY &&
      process.env.X_API_SECRET &&
      process.env.X_ACCESS_TOKEN &&
      process.env.X_ACCESS_SECRET
    );
  }

  private getClient(): TwitterApi {
    if (this.client) return this.client;
    this.client = new TwitterApi({
      appKey: process.env.X_API_KEY!,
      appSecret: process.env.X_API_SECRET!,
      accessToken: process.env.X_ACCESS_TOKEN!,
      accessSecret: process.env.X_ACCESS_SECRET!,
    });
    return this.client;
  }

  async validate(): Promise<{ ok: boolean; error?: string }> {
    try {
      const client = this.getClient();
      await client.v2.me();
      return { ok: true };
    } catch (err: unknown) {
      this.client = null;
      const msg = err instanceof Error ? err.message : String(err);
      return { ok: false, error: msg };
    }
  }

  async publish(input: PublishInput): Promise<PublishResult> {
    const client = this.getClient();

    const mediaIds = await this.uploadMedia(client, input.media);

    // Single post (no thread)
    if (!input.thread?.length) {
      const params: SendTweetV2Params = { text: input.content };
      if (mediaIds) params.media = { media_ids: mediaIds };
      const tweet = await client.v2.tweet(params);
      return { platform_id: tweet.data.id };
    }

    // Thread: post root, then chain replies
    const rootParams: SendTweetV2Params = { text: input.content };
    if (mediaIds) rootParams.media = { media_ids: mediaIds };
    const rootTweet = await client.v2.tweet(rootParams);

    let parentId = rootTweet.data.id;

    for (const item of input.thread) {
      const itemMediaIds = await this.uploadMedia(client, item.media);
      const replyParams: SendTweetV2Params = {
        text: item.content,
        reply: { in_reply_to_tweet_id: parentId },
      };
      if (itemMediaIds) replyParams.media = { media_ids: itemMediaIds };

      const reply = await client.v2.tweet(replyParams);
      parentId = reply.data.id;
    }

    return { platform_id: rootTweet.data.id };
  }

  private async uploadMedia(
    client: TwitterApi,
    media?: { path: string; alt_text: string }[],
  ): Promise<MediaIdsTuple | undefined> {
    if (!media?.length) return undefined;

    const ids: string[] = [];
    for (const m of media.slice(0, 4)) {
      const data = fs.readFileSync(m.path);
      const mediaId = await client.v1.uploadMedia(Buffer.from(data), {
        mimeType: inferMimeType(m.path),
      });
      if (m.alt_text) {
        await client.v1.createMediaMetadata(mediaId, { alt_text: { text: m.alt_text } });
      }
      ids.push(mediaId);
    }

    return ids as unknown as MediaIdsTuple;
  }
}

function inferMimeType(filePath: string): string {
  const ext = filePath.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'png': return 'image/png';
    case 'gif': return 'image/gif';
    case 'webp': return 'image/webp';
    case 'mp4': return 'video/mp4';
    default: return 'image/jpeg';
  }
}
