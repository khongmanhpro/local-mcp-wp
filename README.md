# Local WP MCP

MCP server for safely inspecting and editing the WORKMAN JSC Local WP project.

Default project root:

```text
/Users/khongmanh/Local Sites/workmanksc
```

Override with:

```bash
LOCAL_WP_PROJECT_ROOT="/path/to/local-wp-site" node dist/index.js
```

## Tools

- `ping_local_wp`
- `get_project_structure`
- `get_design_context`
- `list_themes`
- `list_plugins`
- `get_wp_config_summary`
- `get_recent_logs`
- `read_theme_file`
- `search_site_files`
- `backup_theme_file`
- `write_theme_file`
- `patch_theme_file`
- `list_backups`
- `restore_backup`
- `prepare_edit_session`
- `finish_edit_session`
- `wp_cli_local`
- `diagnose_wp_cli`
- `clear_cache`
- `get_wp_status`
- `list_posts`
- `list_products`

## Safety Rules

- Writes are allowed only inside `app/public/wp-content/themes/workmanjsc-child`.
- Existing files are backed up to `.mcp-backups` before writes.
- WordPress core and the Flatsome parent theme are not writable through this MCP.
- `wp_cli_local` only allows the MVP allowlist:
  - `plugin list`
  - `theme list`
  - `option get`
  - `post list`
  - `wc product list`
  - `cache flush`
  - `rewrite flush`

## Local WP Runtime

The server auto-discovers Local's bundled WP-CLI and PHP binaries:

- `/Applications/Local.app/Contents/Resources/extraResources/bin/wp-cli/wp-cli.phar`
- `~/Library/Application Support/Local/lightning-services/php-*/bin/darwin-arm64/bin/php`

Use `diagnose_wp_cli` to verify the runtime from an MCP client. If the probe returns
`Error establishing a database connection`, compare the current `wp-config.php`
database settings with Local's site metadata and restart the site in Local. The MCP
does not modify database credentials automatically.

## Development

```bash
pnpm install
pnpm test
pnpm build
pnpm smoke:mcp
pnpm smoke:local-write
pnpm smoke:wp-cli
pnpm inspect
```
