---
layout: default
title: Connecting Claude
parent: Core Concepts
nav_order: 6
---

# Connecting Claude

Sailor has an [MCP](https://modelcontextprotocol.io) server, so Claude and other AI assistants can read and edit your content: draft posts, fix typos across pages, write alt text for images, tidy the media library. The assistant works as you, with your role's permissions, narrowed further by the scopes of the token you give it.

It's off until you turn it on.

## Turning it on

1. **Settings → Let AI assistants connect (MCP).** The endpoint is then live at `https://your-site/sailor/api/mcp`.
2. **Account → Access tokens → New token.** Name it after where it will be used ("Claude on my laptop"), pick its scopes and an expiry.
3. Copy the token. It's shown once; Sailor only keeps a hash of it.

Each user makes their own tokens, and a token can do no more than its user's role allows. Revoke a token from the same list, and clients using it lose access on their next request.

## Scopes

| Scope                   | Lets the assistant                                                                                 |
| ----------------------- | -------------------------------------------------------------------------------------------------- |
| Read content            | list, search and read items, globals and their revisions                                           |
| Create and edit content | create drafts, change items that aren't published, and restore deleted items that aren't published |
| Publish content         | change published items, publish, unpublish or archive, and change redirects                        |
| Read files              | list files, see where they're used, and look at images                                             |
| Upload and edit files   | upload files, set their alt text, title and description, and restore deleted files                 |
| Delete unused files     | move files nothing uses to the trash                                                               |

Without **Publish content**, new items are always drafts and published items can't be changed, so a person reviews and publishes in the admin. Tools a token can't use are hidden from the assistant, and it's told which scope would add them.

## Claude Code

The dialog that shows the new token also shows this command, ready to copy:

```bash
claude mcp add --transport http sailor https://your-site/sailor/api/mcp \
  --header "Authorization: Bearer sl_…"
```

Run `/mcp` in a Claude Code session to check the connection.

## Other clients

Any MCP client that can send an `Authorization: Bearer` header over Streamable HTTP can connect. For clients that only start local servers, such as Claude Desktop's config file, bridge with [`mcp-remote`](https://www.npmjs.com/package/mcp-remote):

```json
{
  "mcpServers": {
    "sailor": {
      "command": "npx",
      "args": [
        "mcp-remote",
        "https://your-site/sailor/api/mcp",
        "--header",
        "Authorization: Bearer sl_…"
      ]
    }
  }
}
```

Clients that can only sign in with OAuth, such as claude.ai's custom connectors, can't connect yet.

## What the assistant can do

- **Content:** `list_types`, `describe_type`, `search`, `list_items`, `get_item`, `create_item`, `update_item`, `set_status`, `restore_items`
- **History:** `list_revisions`, `restore_revision`
- **Files:** `list_files`, `get_file`, `view_file`, `upload_file`, `update_file`, `delete_files`, `restore_files`
- **Redirects:** `list_redirects`, `save_redirect`, `delete_redirects`, `list_broken_links`, `update_broken_links`. Changing redirects needs **Publish content**, since it changes where visitors land.

Changes go through the same save as the admin: they're validated, indexed for search, run your [template hooks](template-hooks.md), and record a revision. The revision history shows them as yours, "via" the token's name, so you can tell an assistant's edits from your own and restore an earlier version.

Uploads from a URL only fetch from public addresses, never from your server's own network, and follow the same size and type limits as the admin. Deleted files go to the trash and can be restored until it's emptied; files still used by content are never deleted. Content can't be deleted over MCP, but items in the trash can be restored, and restoring a published one needs **Publish content**.

## Good to know

- Serve the site over HTTPS. The token travels in a header on every request.
- Give tokens an expiry and only the scopes they need. A read-only token is enough for questions like "which pages mention the ferry times?".
- Anything the assistant reads can steer it, including text on web pages it visits. Leave **Publish content** off unless you're watching what it does: its work then stays in drafts until a person publishes it.
