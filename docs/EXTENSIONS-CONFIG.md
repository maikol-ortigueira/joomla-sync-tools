# Extensions Config (`extensions-config.json`)

`extensions-config.json` is the project-level source of truth for extension
paths, enabled extension types, sync defaults and packaging defaults.

`JOOMLA_ROOT` remains outside this file and stays in `.env`.

## Location

Place the file at repository root:

```text
extensions-config.json
```

## Quick start

```bash
cp templates/extensions-config.template.json extensions-config.json
cp templates/.env.project-template .env
```

## Top-level fields

- `projectName`: logical project identifier.
- `version`: optional fallback version used by packager when no Git tag is present.
- `extensionsRoot`: relative folder containing `components/`, `plugins/`, `packages/`, etc.
- `paths`: relative extension directories below `extensionsRoot`.
- `enabled`: toggles by extension type.
- `ignorePatterns`: list (or comma string) of packaging/sync ignores.
- `sync`: `autoSync`, `createBackups`, `backupDir`.
- `packaging`: `outputDir`, `useVersion`.
- `variants`: optional build variants (for example `free`/`pro`) with layers and variant-specific exclusions.

## Enabling extensions

Each value in `enabled` accepts either:

- `true`: enable every extension found under that type.
- `false`: disable that type.
- An array of names: enable only matching directories.

Modules and templates are selected by context. Plugins are selected by group:

```json
{
  "enabled": {
    "modules": {
      "site": ["mod_history", "mod_dashboard"],
      "admin": []
    },
    "plugins": {
      "system": ["session"],
      "content": ["shortcode"]
    },
    "templates": {
      "site": ["my_template"],
      "admin": []
    },
    "packages": ["my_package"]
  }
}
```

An empty array explicitly disables that type.

## Variants (optional)

Use `variants` to declare staged builds from one repository (for example Free/Pro).

```json
{
  "variants": {
    "free": {
      "enabled": true,
      "layers": [
        { "from": "src/shared", "to": "src" },
        { "from": "src/free", "to": "src" }
      ],
      "excludePatterns": ["src/pro/**", "**/*.pro.php"],
      "releaseConfigFile": "packages/example-free/release-config.json"
    },
    "pro": {
      "enabled": true,
      "layers": [
        { "from": "src/shared", "to": "src" },
        { "from": "src/free", "to": "src" },
        { "from": "src/pro", "to": "src" }
      ],
      "excludePatterns": [],
      "releaseConfigFile": "packages/example-pro/release-config.json"
    }
  }
}
```

Rules:
- Variant names must match `^[A-Za-z0-9][A-Za-z0-9_.-]*$`.
- `layers[].from` is required and must be relative.
- `layers[].to` is optional (defaults to `.`).
- `releaseConfigFile` must be relative.
- `enabled` defaults to `true` when omitted.

## Variant development example inside one extension

A practical pattern is to keep **shared code** plus edition-specific overlays:

```text
components/com_example/
├── src/
│   ├── shared/
│   │   └── Service/ReportService.php
│   ├── free/
│   │   └── Service/EditionPolicy.php
│   └── pro/
│       └── Service/EditionPolicy.php
└── com_example.xml
```

In this model:
- `shared` contains common behavior.
- `free` contains free-only limits.
- `pro` overrides or extends specific files/methods.

With the `layers` shown in `variants`, staging assembles:
- **free**: `shared + free`
- **pro**: `shared + free + pro` (last layer wins on filename conflicts)

This avoids comment-based toggles and keeps edition boundaries explicit.

## `$schema`

The template points `$schema` at the versioned JSON Schema in this repository.
Editors such as VS Code use it for completion and diagnostics. Runtime does not
fetch or execute the remote schema: `joomla-sync-tools` validates the file
locally to avoid network-dependent releases.

## Release integration

`register-update-release.js` uses this file to scope `release-config.json`
discovery (including repositories where extensions are not in root).
