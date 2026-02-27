export interface PublishResult {
  platform_id: string;
}

export interface PublishInput {
  content: string;
  media?: { path: string; alt_text: string }[];
  thread?: { content: string; media?: { path: string; alt_text: string }[] }[];
}

export interface Platform {
  name: string;
  /** Check if credentials are configured */
  isConfigured(): boolean;
  /** Validate credentials and connectivity */
  validate(): Promise<{ ok: boolean; error?: string }>;
  /** Publish a single post (or thread if supported) */
  publish(input: PublishInput): Promise<PublishResult>;
}
