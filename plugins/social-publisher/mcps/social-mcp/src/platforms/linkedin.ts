import fs from 'fs';
import type { Platform, PublishInput, PublishResult } from './types.js';

const API_BASE = 'https://api.linkedin.com';

export class LinkedInPlatform implements Platform {
  name = 'linkedin';
  private personUrn: string | null = null;

  isConfigured(): boolean {
    return !!process.env.LINKEDIN_ACCESS_TOKEN;
  }

  private get token(): string {
    return process.env.LINKEDIN_ACCESS_TOKEN!;
  }

  private get apiVersion(): string {
    return process.env.LINKEDIN_API_VERSION || '202602';
  }

  private headers(): Record<string, string> {
    return {
      'Authorization': `Bearer ${this.token}`,
      'Content-Type': 'application/json',
      'X-Restli-Protocol-Version': '2.0.0',
      'LinkedIn-Version': this.apiVersion,
    };
  }

  private async getPersonUrn(): Promise<string> {
    if (this.personUrn) return this.personUrn;
    const res = await fetch(`${API_BASE}/v2/userinfo`, {
      headers: { 'Authorization': `Bearer ${this.token}` },
    });
    if (!res.ok) throw new Error(`LinkedIn userinfo failed: ${res.status} ${await res.text()}`);
    const data = await res.json() as { sub: string };
    this.personUrn = `urn:li:person:${data.sub}`;
    return this.personUrn;
  }

  async validate(): Promise<{ ok: boolean; error?: string }> {
    try {
      await this.getPersonUrn();
      return { ok: true };
    } catch (err: unknown) {
      this.personUrn = null;
      const msg = err instanceof Error ? err.message : String(err);
      return { ok: false, error: msg };
    }
  }

  async publish(input: PublishInput): Promise<PublishResult> {
    const author = await this.getPersonUrn();

    // Upload images if present
    let content: Record<string, unknown> | undefined;
    if (input.media?.length) {
      const images = await Promise.all(
        input.media.slice(0, 9).map((m) => this.uploadImage(m.path, m.alt_text))
      );
      content = {
        multiImage: {
          images: images.map((img) => ({
            id: img.imageUrn,
            altText: img.altText,
          })),
        },
      };
    }

    // LinkedIn doesn't have native threading — concatenate thread content
    let fullText = input.content;
    if (input.thread?.length) {
      const threadTexts = input.thread.map((t) => t.content);
      fullText = [input.content, ...threadTexts].join('\n\n---\n\n');
    }

    const body: Record<string, unknown> = {
      author,
      commentary: fullText,
      visibility: 'PUBLIC',
      distribution: {
        feedDistribution: 'MAIN_FEED',
        targetEntities: [],
        thirdPartyDistributionChannels: [],
      },
      lifecycleState: 'PUBLISHED',
      isReshareDisabledByAuthor: false,
    };

    if (content) {
      body.content = content;
    }

    const res = await fetch(`${API_BASE}/rest/posts`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`LinkedIn post failed: ${res.status} ${errText}`);
    }

    // LinkedIn returns the post URN in the x-restli-id header
    const postId = res.headers.get('x-restli-id') || 'unknown';
    return { platform_id: postId };
  }

  private async uploadImage(filePath: string, altText: string): Promise<{ imageUrn: string; altText: string }> {
    const author = await this.getPersonUrn();

    // Step 1: Initialize upload
    const initRes = await fetch(`${API_BASE}/rest/images?action=initializeUpload`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({
        initializeUploadRequest: {
          owner: author,
        },
      }),
    });

    if (!initRes.ok) {
      throw new Error(`LinkedIn image init failed: ${initRes.status} ${await initRes.text()}`);
    }

    const initData = await initRes.json() as {
      value: { uploadUrl: string; image: string };
    };

    const { uploadUrl, image: imageUrn } = initData.value;

    // Step 2: Upload binary
    const imageData = fs.readFileSync(filePath);
    const uploadRes = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${this.token}`,
        'Content-Type': 'application/octet-stream',
      },
      body: imageData,
    });

    if (!uploadRes.ok) {
      throw new Error(`LinkedIn image upload failed: ${uploadRes.status}`);
    }

    return { imageUrn, altText };
  }
}
