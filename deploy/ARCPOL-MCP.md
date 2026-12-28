# ARCPOL MCP

The authenticated MCP endpoint is `https://arcpol.com/mcp`. It supports the current MCP protocol (`2026-07-28`) and Streamable HTTP clients using `2025-03-26` through `2025-11-25`. OAuth uses the current ARCPOL admin username and password and grants a single owner access to the existing admin API. Article, page, project and site edits use the same validation, storage and publication paths as the admin panel; saves publish immediately. MCP exposes the website and admin panel, including file management, media previews, operations health, SEO, Google and SMS features. It does not expose shell, SQL or Docker commands.

Opening `/mcp` in a browser with an HTML `Accept` header shows the client setup guide. MCP clients continue to receive the Streamable HTTP endpoint behavior.

## OAuth and tokens

- Clients register with `POST /oauth/register`; OAuth authorization uses PKCE S256 and the exact MCP audience `https://arcpol.com/mcp`.
- Resource metadata is available at `/.well-known/oauth-protected-resource/mcp`; authorization metadata is at `/.well-known/oauth-authorization-server`.
- Admin credentials are checked against the existing systemd `admin-login` credential. Authorization codes last five minutes, access tokens last fifteen minutes, and refresh tokens last thirty days with rotation.
- MariaDB stores OAuth client registrations and hashes of one-use authorization codes and tokens. It does not store bearer tokens or the admin password.
- `server/discover`, `tools/list` and `tools/call` work over the current protocol. Legacy Streamable HTTP clients keep the initialize flow.
- `arcpol_articles_list`, `arcpol_article_save` and `arcpol_article_delete` handle articles directly; publishing is immediate. `arcpol_admin_routes` lists panel APIs and `arcpol_admin_request` exposes the remaining admin features with the same checks as the panel. File previews return image or document content directly to MCP clients.
- Read-only requests need `arcpol:read`; content changes need `arcpol:write`; media and file changes and image generation need `arcpol:media:write`. Clients can request these scopes through OAuth. The authorization server also supports `offline_access` and returns rotating refresh tokens for persistent client connections.
- `arcpol_generate_image` creates a new image and `arcpol_edit_image` edits a public image already under the site or published output directory.

## Connect a client

- **Codex CLI:** add `https://arcpol.com/mcp` as a Streamable HTTP MCP server with the resource set to `https://arcpol.com/mcp`, then complete the OAuth prompt with the existing ARCPOL admin account.
- **ChatGPT web:** on an eligible Business or Enterprise/Edu workspace, open Plugins, choose **Add custom MCP server**, enter `https://arcpol.com/mcp`, select OAuth, complete the ARCPOL authorization page, then scan and create the plugin. Depending on the workspace UI, the entry point may appear under **Settings → Apps → Create**. ChatGPT's custom MCP connections are web-only and depend on account/workspace permissions.

## OpenAI image key

Image tools stay unavailable until an API key is configured. Create `/etc/arcpol/mcp.env` as root with mode `0640`, owned by `root:arcpolsvc`, and add:

```ini
OPENAI_API_KEY=your-api-key
```

Then reload systemd and restart `arcpol-admin.service`. The environment file is optional, is not part of this repository, and the MCP server never returns the key. Image generation has no daily cap, as requested; OpenAI API usage is billed to the configured account.

New uploads are stored in the project media folder and copied to the published `uploads/admin` folder so they are immediately available at their returned public path. On a production host where `arcpol-admin.service` runs as `arcpolsvc`, grant that service write access to the uploads folder:

```sh
install -d /var/www/arcpol/uploads/admin
setfacl -m u:arcpolsvc:rwx /var/www/arcpol/uploads /var/www/arcpol/uploads/admin
setfacl -d -m u:arcpolsvc:rwx /var/www/arcpol/uploads /var/www/arcpol/uploads/admin
```

## Nginx

`arcpol.nginx.production.conf` proxies MCP, OAuth and discovery requests to the existing loopback admin service. Keep `/mcp` outside the Nginx Basic Auth locations; the MCP endpoint authenticates every request with OAuth bearer tokens. Keep the existing admin proxy key and admin-login systemd credentials unchanged.
