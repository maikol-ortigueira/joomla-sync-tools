# Extension Release Config

`release-config.json` stores non-sensitive release metadata next to each
extension manifest.

## Location

Examples:

```text
packages/mi_package/release-config.json
components/example/release-config.json
plugins/system/example/release-config.json
```

## Purpose

Move public settings out of repository variables while keeping secrets in GitHub
Secrets.

## Quick start

```bash
cp templates/release-config.template.json packages/mi_package/release-config.json
```

## Secrets policy

Keep these in GitHub Secrets only:

- `UPDATES_SERVER_API_TOKEN`
- `GITHUB_TOKEN`
- Any credential, token, password, key, or authorization value

The loader rejects sensitive-looking key names inside `release-config.json`.

## JSON format

```json
{
  "$schema": "https://raw.githubusercontent.com/maikol-ortigueira/joomla-sync-tools/main/schemas/release-config.schema.json",
  "updateServer": {
    "url": "https://updates.example.com",
    "extensionSlug": "example-extension",
    "extensionElement": "pkg_example",
    "extensionType": "package"
  },
  "release": {
    "version": "1.2.3",
    "joomlaVersions": ["4", "5", "6"],
    "phpMinimum": "8.1",
    "includeDescription": true,
    "infoUrl": {
      "template": "https://github.com/acme/example/releases/tag/{tag}",
      "title": "Release notes {version}"
    }
  }
}
```

`$schema` enables editor diagnostics and autocompletion for `release-config.json`.

`updateServer.extensionSlug` is the extension `slug` registered on the update
server and is used for the API endpoints and update feeds.
`updateServer.extensionElement` is the Joomla `element` registered on the update
server (for example `pkg_example`, `com_example`, or `plg_system_example`) and is
used to derive the expected release ZIP filename. It can be overridden with the
`UPDATES_EXTENSION_ELEMENT` environment variable. When omitted, the registrar
falls back to `extensionSlug` for backward compatibility.

Supported placeholders:

- `{tag}`
- `{version}`

`release.includeDescription` controls whether `register-update-release.js` sends
the GitHub release body as `<description>` in `updates.xml`. Set it to `false`
to omit that XML tag.

## Resolution order

The effective release version is resolved in this order:

1. A hardcoded `<version>x.x.x</version>` in the extension manifest
2. `release.version` in `release-config.json`
3. The Git tag used to create the release
4. `version` in `extensions-config.json`

If the manifest uses `{version}` or has no usable version, the registrar and
packager continue to the next source. The resolved version is used for the
ZIP filename, manifest wildcard replacement, and update-server release.

For each value used by `register-update-release.js`:

1. Environment variables (or local `.env`)
2. `release-config.json`
3. Internal defaults

## File discovery

By default, the registrar discovers one `release-config.json` in
`PROJECT_WORKSPACE` based on extension type/slug.  
For multi-extension repositories, set:

```text
UPDATES_CONFIG_FILE=packages/mi_package/release-config.json
```

Relative paths are resolved from `PROJECT_WORKSPACE`.

When `extensions-config.json` defines `variants`, you can select the
corresponding `releaseConfigFile` automatically with:

```text
UPDATE_VARIANT=free
```

`UPDATES_CONFIG_FILE` still has precedence when both are set.

If `PROJECT_WORKSPACE` contains `extensions-config.json`, discovery is scoped
to `extensionsRoot` and configured extension directories.

## Packaging

`release-config.json` and `changelog.md` are excluded from generated ZIP
artifacts automatically.
