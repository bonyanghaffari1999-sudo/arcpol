# ARCPOL MCP

The authenticated MCP endpoint is `https://arcpol.com/mcp`. OAuth uses the current ARCPOL admin username and password and grants a single owner access to the existing admin API. Article, page, project and site edits use the same validation, storage and publication paths as the admin panel; saves publish immediately. The MCP API tool accepts only `/api/admin/` routes and never runs shell commands or SQL.

## OAuth and tokens

- Clients register with `POST /oauth/register`; OAuth authorization uses PKCE S256 and the exact MCP audience `https://arcpol.com/mcp`.
- Resource metadata is available at `/.well-known/oauth-protected-resource/mcp`; authorization metadata is at `/.well-known/oauth-authorization-server`.
- Admin credentials are checked against the existing systemd `admin-login` credential. Authorization codes last five minutes, access tokens last fifteen minutes, and refresh tokens last thirty days with rotation.
- MariaDB stores OAuth client registrations and hashes of one-use authorization codes and tokens. It does not store bearer tokens or the admin password.
- `arcpol_articles_list`, `arcpol_article_save` and `arcpol_article_delete` handle articles directly; publishing is immediate. `arcpol_admin_routes` lists panel APIs and `arcpol_admin_request` exposes the remaining admin features with the same checks as the panel. `arcpol_generate_image` creates a new image and `arcpol_edit_image` edits an image already under the public site directory.

## OpenAI image key

Image tools stay unavailable until an API key is configured. Create `/etc/arcpol/mcp.env` as root with mode `0640`, owned by `root:arcpolsvc`, and add:

```ini
OPENAI_API_KEY=your-api-key
```

Then reload systemd and restart `arcpol-admin.service`. The environment file is optional, is not part of this repository, and the MCP server never returns the key. Image generation has no daily cap, as requested; OpenAI API usage is billed to the configured account.

## Nginx

`arcpol.nginx.production.conf` proxies MCP, OAuth and discovery requests to the existing loopback admin service. Keep `/mcp` outside the Nginx Basic Auth locations; the MCP endpoint authenticates every request with OAuth bearer tokens. Keep the existing admin proxy key and admin-login systemd credentials unchanged.
