# vcomp-extensions

Community extensions for [VComp](https://github.com/r-bart/vcomp) — plugins, MCPs, and integrations.

## Extensions

| Extension | Type | Description |
|-----------|------|-------------|
| [social-publisher](plugins/social-publisher/) | Plugin + MCP | Draft queue and scheduled publishing to Bluesky, X, LinkedIn, GitHub |

## Usage

### As VComp plugin

Copy or symlink the plugin into your VComp instance:

```bash
ln -s /path/to/vcomp-extensions/plugins/social-publisher /path/to/vcomp/container/plugins/social-publisher
```

### As standalone MCP

Each plugin's MCP servers work independently of VComp:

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
      "args": ["/path/to/social-mcp/dist/server.js"]
    }
  }
}
```

## Structure

```
plugins/
  {name}/
    manifest.yaml       # VComp plugin manifest
    CLAUDE.md            # Agent context
    skills/              # Claude Code skills
    mcps/                # MCP servers (each is a standalone package)
      {mcp-name}/
        package.json
        src/
```
