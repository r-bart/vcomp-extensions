# /publish — Publish content to social platforms

Adapt and publish content across configured social platforms.

## Usage

`/publish` — Interactive: asks for content, platforms, and timing
`/publish now` — Publish the most recent draft immediately
`/publish schedule` — Schedule the most recent draft

## Workflow

1. If no draft exists, ask the user for content
2. Create a draft via `mcp__social__create_draft`
3. Show a preview of how the content will look on each platform
4. Ask: publish now or schedule?
5. Execute via `mcp__social__publish_now` or `mcp__social__schedule`

## Platform adaptation

When creating content for multiple platforms, adapt:
- **Bluesky**: 300 char limit, hashtags as facets, up to 4 images
- **X/Twitter**: 280 char limit, threads for long content
- **LinkedIn**: 3,000 char limit, more professional tone, hashtags at end
- **GitHub**: Markdown format for README/gist updates
