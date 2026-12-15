# Joomla Update Changelog Guide

Keep one `changelog.md` next to the manifest of each published extension:

```text
PROJECT_WORKSPACE/
└── packages/
    └── mi_package/
        ├── changelog.md
        └── pkg_mi_package.xml
```

The same rule applies to components, modules, plugins, templates, libraries, and
files. This keeps the release notes owned by the extension they describe.
Store non-sensitive update-server metadata in `release-config.json` in the same
folder. See [EXTENSION-RELEASE-CONFIG.md](EXTENSION-RELEASE-CONFIG.md).

## Markdown format

```md
# Changelog

## 1.7.0 - 2026-12-13

### Security

- Closed an authorization issue.

### Fix

- Corrected duplicate training sessions.

### Addition

- Added attendance reports.
```

Joomla recognizes these categories:

| Markdown heading | Meaning                          |
| ---------------- | -------------------------------- |
| `Security`       | Security fixes                   |
| `Fix`            | Bug fixes                        |
| `Language`       | Language or translation changes  |
| `Addition`       | New features                     |
| `Change`         | Changes or improvements          |
| `Remove`         | Removed features                 |
| `Note`           | Notes and compatibility warnings |

Use unordered Markdown lists for entries. Indented continuation lines are joined
to the preceding entry.

Common aliases such as `Fixes`, `Features`, `Improvements`, `Translations`,
`Removed`, and `Notes` are accepted, but the generated XML always uses Joomla's
canonical category names.

## Prereleases

Document a version once without a prerelease suffix:

```md
## 1.7.0

### Addition

- Added attendance reports.
```

That section is reused for `v1.7.0-alpha.1`, `v1.7.0-beta.1`,
`v1.7.0-rc.1`, and `v1.7.0`. If a prerelease needs different notes, add an exact
section such as `## 1.7.0-rc.1`; exact versions take precedence.

The server persists the complete release version in its XML. Joomla therefore
matches `1.7.0-rc.1` correctly even when the Markdown source is `1.7.0`.

## Updating notes for an in-progress release

Edit the extension's `changelog.md` and run the release registration again for
the same tag. The registrar includes a content hash in the idempotency key, so
the existing database row is updated without requiring a new Git tag or ZIP.

New prereleases receive their own snapshot. Updating `rc.2` does not
retroactively modify the stored notes for `rc.1`.

## Configuration

Pass the extension workspace to the registrar:

```text
PROJECT_WORKSPACE=/path/to/joomla_extensions
UPDATES_EXTENSION_TYPE=package
```

The registrar resolves `changelog.md` in the corresponding extension folder.
For an unusual layout, set an absolute path or a path relative to
`PROJECT_WORKSPACE`:

```text
UPDATE_CHANGELOG_FILE=packages/mi_package/changelog.md
```

If no changelog file exists, existing projects continue to register releases
without changelog. Once the file exists, it is validated strictly and must
contain either the exact release version or its base version.

`changelog.md` and `release-config.json` are excluded from generated ZIP
artifacts automatically.

## Generated Joomla endpoints

The update feed adds the following link to every entry:

```xml
<changelogurl>https://updates.example.com/joomla/example/changelog.xml</changelogurl>
```

and the server publishes:

```text
/joomla/{extension}/changelog.xml
```

The XML contains all published release entries, while Joomla selects the entry
whose `<version>` exactly matches the update being inspected.

Entries are emitted as UTF-8 CDATA text, matching Joomla's changelog convention.
Spanish text, accents, and `ñ` are supported without converting the source
Markdown to English. XML metacharacters are escaped before being placed in
CDATA so Joomla renders them as text rather than HTML.
