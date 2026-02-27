import type { Platform } from './types.js';
import { BlueskyPlatform } from './bluesky.js';
import { XPlatform } from './x.js';
import { LinkedInPlatform } from './linkedin.js';

// Add new platforms here as they are implemented
const ALL_PLATFORMS: Platform[] = [
  new BlueskyPlatform(),
  new XPlatform(),
  new LinkedInPlatform(),
  // new GitHubPlatform(),
];

export function getConfiguredPlatforms(): Platform[] {
  return ALL_PLATFORMS.filter((p) => p.isConfigured());
}

export function getPlatform(name: string): Platform | undefined {
  return ALL_PLATFORMS.find((p) => p.name === name);
}

export function getAllPlatforms(): Platform[] {
  return ALL_PLATFORMS;
}

export type { Platform, PublishInput, PublishResult } from './types.js';
