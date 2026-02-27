# Social Publisher

You have access to a social media publishing system via `mcp__social__*` tools.

## Workflow

1. **Draft** — Create drafts with `create_draft`. Content is platform-agnostic.
2. **Schedule** — Use `schedule` to queue a draft for a specific date/time, or `publish_now` for immediate.
3. **Review** — Use `list_drafts` and `list_queue` to see pending work.
4. **Track** — Use `publish_log` to check what was published and where.

## Tools

| Tool | Purpose |
|------|---------|
| `create_draft` | Create a new content draft |
| `list_drafts` | List pending drafts |
| `update_draft` | Edit a draft |
| `delete_draft` | Remove a draft |
| `schedule` | Queue a draft for scheduled publishing |
| `publish_now` | Publish a draft immediately |
| `list_queue` | View scheduled queue |
| `cancel_scheduled` | Remove from queue |
| `publish_log` | View publication history |
| `list_platforms` | Show configured platforms and status |

## Platform Adapters

Each platform is optional — only platforms with configured credentials are active:

- **Bluesky** — `BLUESKY_IDENTIFIER` + `BLUESKY_APP_PASSWORD`
- **X/Twitter** — `X_API_KEY` + `X_API_SECRET` + `X_ACCESS_TOKEN` + `X_ACCESS_SECRET`
- **LinkedIn** — `LINKEDIN_ACCESS_TOKEN`
- **GitHub** — `GITHUB_TOKEN` (for profile README, gists)

## Content Format

Drafts support:
- `content` — main text (adapted per platform's character limits)
- `media` — optional images with alt text
- `platforms` — target platforms (null = all configured)
- `thread` — array of posts for thread/carousel content
