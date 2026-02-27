# vcomp-extensions

Community extensions for [VComp](https://github.com/r-bart/vcomp) — plugins, MCPs, and integrations.

## Extensions

| Extension | Type | Description | Status |
|-----------|------|-------------|--------|
| [social-publisher](plugins/social-publisher/) | Plugin + MCP | Draft queue and scheduled publishing | Active |

## social-publisher

Social media publishing system with draft queue, scheduling, and multi-platform support.

### Platforms

| Platform | Auth | Posts | Threads | Images |
|----------|------|-------|---------|--------|
| Bluesky | App Password | Yes | Yes | Up to 4 |
| X/Twitter | OAuth 1.0a | Yes | Yes (reply chain) | Up to 4 |
| LinkedIn | OAuth 2.0 | Yes | Concatenated | Up to 9 |

### MCP Tools

| Tool | Purpose |
|------|---------|
| `create_draft` | Create a new content draft |
| `list_drafts` | List pending drafts |
| `update_draft` | Edit a draft |
| `delete_draft` | Remove a draft |
| `schedule` | Queue a draft for a specific date/time |
| `publish_now` | Publish a draft immediately |
| `list_queue` | View scheduled queue |
| `cancel_scheduled` | Remove from queue |
| `publish_log` | View publication history |
| `list_platforms` | Show configured platforms and status |

### Configuration

All platforms are configured via environment variables. Only platforms with credentials are active.

```
# Bluesky
BLUESKY_IDENTIFIER=you.bsky.social
BLUESKY_APP_PASSWORD=xxxx-xxxx-xxxx-xxxx

# X/Twitter
X_API_KEY=...
X_API_SECRET=...
X_ACCESS_TOKEN=...
X_ACCESS_SECRET=...

# LinkedIn
LINKEDIN_ACCESS_TOKEN=...

# Storage
SOCIAL_DB_PATH=/path/to/social-publisher.db
```

## Usage

### As VComp plugin

Symlink the plugin into your VComp instance:

```bash
ln -s /path/to/vcomp-extensions/plugins/social-publisher /path/to/vcomp/container/plugins/social-publisher
```

### As standalone MCP server

Build and run independently of VComp:

```bash
cd plugins/social-publisher/mcps/social-mcp
npm install && npm run build
```

Then add to your Claude Code `settings.json`:

```json
{
  "mcpServers": {
    "social": {
      "command": "node",
      "args": ["/path/to/social-mcp/dist/server.js"],
      "env": {
        "BLUESKY_IDENTIFIER": "you.bsky.social",
        "BLUESKY_APP_PASSWORD": "xxxx-xxxx-xxxx-xxxx"
      }
    }
  }
}
```

## Project structure

```
plugins/
  {name}/
    manifest.yaml       # VComp plugin manifest
    CLAUDE.md            # Agent context
    skills/              # Claude Code skills
    mcps/                # MCP servers (standalone packages)
      {mcp-name}/
        package.json
        src/
```

## Contributing

Each extension lives under `plugins/`. To add a new one:

1. Create `plugins/{name}/manifest.yaml` following the [VComp plugin format](https://github.com/r-bart/vcomp)
2. Add a `CLAUDE.md` with agent context
3. Add skills and/or MCP servers as needed
4. Open a PR from `feat/{name}` to `main`
