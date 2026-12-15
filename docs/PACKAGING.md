# Packaging Guide

Complete guide to packaging Joomla extensions with automatic versioning and manifest updates.

**[Guía en Español →](PACKAGING_ES.md)**

---

## 📋 Table of Contents

- [Overview](#overview)
- [Quick Start](#quick-start)
- [Extension Types](#extension-types)
- [Automatic Versioning](#automatic-versioning)
- [Manifest Updates](#manifest-updates)
- [Package Structure](#package-structure)
- [Troubleshooting](#troubleshooting)

---

## 🎯 Overview

The packaging system creates installable ZIP files for Joomla extensions with these features:

- 📦 **Automatic ZIP creation** - Packages all extension files
- 🔢 **Version extraction** - Reads versions from manifest files automatically
- 📅 **Manifest updates** - Automatically updates package manifest with latest versions
- 📂 **Organized output** - Separates ZIPs by extension type (components/, plugins/system/, etc.)
- ✨ **Date synchronization** - Updates creation date in manifest automatically
- 🔗 **Multi-extension support** - Handles component, module, plugin, template, library, and package bundles
- 📌 **Deterministic ZIP selection** - When multiple candidate ZIPs exist, packaging selects the highest semantic version (or latest mtime fallback)
- 📚 **Multi-package processing** - Processes all configured package directories in one run

---

## 🚀 Quick Start

### Basic Packaging

Create installable ZIP files from your extension:

```bash
npm run package
```

This will:
1. ✅ Scan your project for extensions
2. ✅ Create ZIP files with correct naming
3. ✅ Organize ZIPs by type (components/, plugins/system/, etc.)
4. ✅ Update package manifest with new versions
5. ✅ Update the creation date to today

### Packaging Free/Pro Variants

If `extensions-config.json` defines enabled `variants`, `npm run package` builds
each variant in isolation and writes ZIPs under:

```text
releases/<variant>/...
```

Example:

```text
releases/free/packages/pkg_example-free.v1.2.3.zip
releases/pro/packages/pkg_example-pro.v1.2.3.zip
```

Each variant is assembled in a temporary staging folder (`.build/variants/*`)
using ordered `layers` and variant-specific `excludePatterns`.

### Extension-level development pattern for variants

When Free and Pro share most logic, keep code in layered folders and override
only what changes:

```text
components/com_example/
└── src/
    ├── shared/
    │   └── Model/ReportsModel.php
    ├── free/
    │   └── Model/ReportsModel.php
    └── pro/
        └── Model/ReportsModel.php
```

Recommended workflow:
1. Implement common logic in `shared`.
2. Put Free constraints in `free` (for example limits or disabled actions).
3. Override only necessary files in `pro`.
4. Build both variants with `npm run package`.
5. Verify output in `releases/free/...` and `releases/pro/...`.

#### Real code example (`ReportsModel`)

Shared base:

```php
<?php
// src/shared/Model/ReportsModel.php
class ReportsModel
{
    public function getLimit(): int
    {
        return 50;
    }

    public function canExportCsv(): bool
    {
        return false;
    }
}
```

Pro override (same path/name, higher-priority layer):

```php
<?php
// src/pro/Model/ReportsModel.php
class ReportsModel
{
    public function getLimit(): int
    {
        return 500;
    }

    public function canExportCsv(): bool
    {
        return true;
    }
}
```

Result:
- Free variant ships the class from `src/free` (or `src/shared` if no Free override exists).
- Pro variant ships the class from `src/pro` when present.

### Output Location

By default, packaged extensions are placed in:

```
releases/
├── components/
│   └── com_myext.v2.1.0.zip
├── plugins/
│   ├── system/
│   │   └── plg_system_myplugin.v1.0.0.zip
│   └── content/
│       └── plg_content_myplugin.v2.0.0.zip
├── modules/
│   ├── site/
│   │   └── mod_mymodule.v1.0.0.zip
│   └── admin/
│       └── mod_mymodule_admin.v1.0.0.zip
└── packages/
    └── pkg_mypackage.v1.0.0.zip
```

---

## 📦 Extension Types

### Components

**ZIP naming:** `com_<name>.v<version>.zip`

**Example:** `com_myapp.v2.6.1.zip`

**Directory structure:**
```
components/com_myapp/
├── admin/
├── site/
├── api/
├── media/
└── com_myapp.xml
```

### Plugins

**ZIP naming:** `plg_<group>_<name>.v<version>.zip`

**Examples:**
- `plg_system_maintenance.v1.0.0.zip`
- `plg_content_myfilter.v2.0.0.zip`
- `plg_webservices_api.v1.5.0.zip`

**Directory structure:**
```
plugins/<group>_<name>/
├── <group>/
│   └── <name>/
└── language/
```

### Modules

**ZIP naming:** `mod_<name>.v<version>.zip`

**Example:** `mod_helpermodule.v1.0.0.zip`

**Directory structure:**
```
modules/
├── site/
│   └── mod_mymodule/
│       ├── mod_mymodule.xml
│       └── language/
└── admin/
    └── mod_mymodule_admin/
        ├── mod_mymodule_admin.xml
        └── language/
```

### Templates

**ZIP naming:** `<name>.v<version>.zip` or `tpl_<name>.v<version>.zip`

**Example:** `mytheme.v1.0.0.zip`

**Directory structure:**
```
templates/
├── site/
│   └── mytheme/
│       ├── html/
│       ├── css/
│       ├── images/
│       └── template.xml
└── admin/
    └── mytheme_admin/
        ├── html/
        ├── css/
        ├── images/
        └── templateDetails.xml
```

### Packages

**ZIP naming:** `pkg_<name>.v<version>.zip`

**Example:** `pkg_complete.v1.0.0.zip`

**Directory structure:**
```
packages/pkg_complete/
├── pkg_complete.xml
├── components/
│   └── com_*.zip
├── plugins/
│   └── plg_*.zip
└── modules/
    └── mod_*.zip
```

---

## 🔢 Automatic Versioning

### Version Extraction

Versions are automatically extracted from each extension manifest.

**XML manifest:** `<version>2.6.1</version>`

Supported manifest files:
- Component: `<component>.xml` or `<component>.manifest.xml`
- Module: `mod_<module>.xml` or `mod_<module>.manifest.xml`
- Plugin: `<plugin>.xml` or `<plugin>.manifest.xml`
- Template: `template.xml` or `template.manifest.xml`
- Package: `pkg_<package>.xml` or `pkg_<package>.manifest.xml`

### ZIP Naming

The system automatically creates properly named ZIPs:

```
Manifest version: 2.6.1
Component name: com_myapp

Result: com_myapp.v2.6.1.zip
```

### Wildcards (`{version}` and `{date}`)

To auto-fill manifest values during packaging:

- `<version>{version}</version>` or `<version></version>`
- `<creationDate>{date}</creationDate>` or `<creationDate></creationDate>`

Behavior:

1. If `<version>` already has a fixed value (e.g. `2.6.1`), that value is used.
2. If `{version}` is present or `<version>` is empty, the version is resolved in this order:
   - `extensions-config.json` (`version`)
   - project `.env` (`VERSION`)
   - current `git tag`
   - `VERSION` environment variable
3. If version resolution fails when `{version}` is required, packaging fails.
4. `{date}` is replaced with current date (YYYY-MM-DD) when present or empty.

### Version Format

Versions follow semantic versioning format:

```
MAJOR.MINOR.PATCH[.BUILD]

Examples:
- 1.0.0
- 2.6.1
- 3.0.0.1
- 1.0.0-beta
```

---

## 📅 Manifest Updates

### Automatic Updates

When packaging a package (`pkg_*`), the system automatically syncs the package
manifest `<files>` block:

1. **Rebuilds `<file>` entries** from generated artifacts in `releases/`
2. **Normalizes filenames** to base names without version (`.zip`)
3. **Keeps type/context metadata** (`type`, `group`, `client`)

> Note: in the current flow, package manifest `version=""` attributes and
> `<creationDate>` are not auto-updated.

### Example Manifest Update

**Before:**
```xml
<extension type="package" method="upgrade">
    <name>PKG_MYAPP</name>
    <files>
        <file id="com_myapp" type="component">any.zip</file>
        <file id="myplugin" type="plugin" group="system">other.zip</file>
    </files>
</extension>
```

**After:**
```xml
<extension type="package" method="upgrade">
    <name>PKG_MYAPP</name>
    <files>
        <file type="component" id="com_myapp">com_myapp.zip</file>
        <file type="module" id="mod_mymodule" client="site">mod_mymodule.zip</file>
        <file type="plugin" id="plg_system_myplugin" group="system">plg_system_myplugin.zip</file>
    </files>
</extension>
```

---

## 📁 Package Structure

### Project Structure for Packaging

For the system to correctly package your extensions:

```
your-project/
├── components/
│   └── com_myext/
│       ├── admin/
│       ├── site/
│       ├── media/
│       └── com_myext.xml
├── plugins/
│   ├── system/
│   │   └── myplugin/
│   │       ├── myplugin.xml
│   │       └── language/
│   └── content/
│       └── myfilter/
│           ├── myfilter.xml
│           └── language/
├── modules/
│   ├── site/
│   │   └── mod_helper/
│   │       └── mod_helper.xml
│   └── admin/
│       └── mod_helper_admin/
│           └── mod_helper_admin.xml
├── templates/
│   ├── site/
│   │   └── mytheme/
│   │       └── templateDetails.xml
│   └── admin/
│       └── myadmin/
│           └── templateDetails.xml
├── packages/
│   └── pkg_complete/
│       └── pkg_complete.xml
└── releases/  ← Output directory
    ├── components/
    ├── plugins/
    ├── modules/
    ├── templates/
    └── packages/
```

### Configuration

Recommended configuration: `extensions-config.json` (project `.env` is used for
`JOOMLA_ROOT`).

```json
{
  "extensionsRoot": ".",
  "paths": {
    "componentsDir": "components/com_myapp",
    "pluginsDir": "plugins",
    "modulesSiteDir": "modules/site",
    "modulesAdminDir": "modules/admin",
    "templatesSiteDir": "templates/site",
    "templatesAdminDir": "templates/admin",
    "packagesDir": "packages/pkg_complete"
  },
  "packaging": {
    "outputDir": "releases",
    "useVersion": true
  }
}
```

Minimal project `.env`:

```env
JOOMLA_ROOT=/path/to/joomla
```

Legacy compatibility (`.env` with paths):

```env
# Project paths for packaging
COMPONENTS_DIR=components/com_myapp
PLUGINS_DIR=plugins
MODULES_SITE_DIR=modules/site
MODULES_ADMIN_DIR=modules/admin
TEMPLATES_SITE_DIR=templates/site
TEMPLATES_ADMIN_DIR=templates/admin
PACKAGES_DIR=packages/pkg_complete

# Output directory for releases
PACKAGE_OUTPUT_DIR=releases
```

---

## 🔧 Usage Examples

### Example 1: Single Component

`extensions-config.json`:

```json
{
  "paths": {
    "componentsDir": "components/com_myapp"
  },
  "enabled": {
    "components": ["com_myapp"],
    "modules": { "site": [], "admin": [] },
    "plugins": false,
    "templates": { "site": [], "admin": [] },
    "packages": []
  }
}
```

```bash
# Run packaging
npm run package

# Result:
# releases/components/com_myapp.v2.6.1.zip
```

### Example 2: Component + Plugins Bundle

`extensions-config.json`:

```json
{
  "paths": {
    "componentsDir": "components/com_myapp",
    "pluginsDir": "plugins"
  },
  "enabled": {
    "components": ["com_myapp"],
    "plugins": { "system": ["helper"] }
  }
}
```

```bash
# Run packaging
npm run package

# Result:
# releases/components/com_myapp.v2.6.1.zip
# releases/plugins/system/plg_system_helper.v1.0.0.zip
```

### Example 3: Complete Package with Auto-Update

`extensions-config.json`:

```json
{
  "paths": {
    "componentsDir": "components/com_myapp",
    "pluginsDir": "plugins",
    "packagesDir": "packages"
  },
  "enabled": {
    "components": ["com_myapp"],
    "plugins": { "system": ["helper"] },
    "packages": ["pkg_complete"]
  }
}
```

```bash
# Run packaging
npm run package

# Result:
# - All extensions packaged
# - releases/pkg_complete.v1.0.0.zip created
# - Package manifest synced (normalized <files> block)
```

---

## 🐛 Troubleshooting

### No ZIPs created

**Problem:** Running `npm run package` doesn't create any files

**Check:**
1. Verify JOOMLA_ROOT exists:
   ```bash
   ls $JOOMLA_ROOT
   ```

2. Check extension directories exist:
   ```bash
   ls -la components/com_myext/
   ls -la plugins/system_myplugin/
   ```

3. Verify `extensions-config.json` has correct paths and `enabled` values:
   ```bash
   grep -n "componentsDir\\|pluginsDir\\|packagesDir\\|enabled" extensions-config.json
   ```

4. Enable debug logging:
   ```env
   LOG_LEVEL=debug
   ```

### Incorrect ZIP names

**Problem:** ZIP files have wrong naming format

**Solution:**
1. Verify manifest files exist and are readable:
   ```bash
   ls components/com_myext/com_myext.xml
   ```

2. Check manifest version format:
   ```bash
   grep "<version>" components/com_myext/com_myext.xml
   ```

3. Verify extension path matches `extensions-config.json`:
   ```bash
   grep -n "componentsDir" extensions-config.json
   ```

> Legacy compatibility: if you still use old path variables in `.env`, check `COMPONENTS_DIR`.

### Manifest not updating

**Problem:** Package manifest doesn't get updated

**Solution:**
1. Verify the `pkg_*.xml` file exists inside the package directory:
   ```bash
   ls -la packages/pkg_complete/pkg_complete.xml
   ```

2. Check permissions:
   ```bash
   chmod 644 packages/pkg_complete/pkg_complete.xml
   ```

### Version not extracted correctly

**Problem:** Manifest version not matching ZIP filename

**Solution:**
1. Verify version format in manifest:
   ```xml
   <version>2.6.1</version>
   ```
   Version must be: `MAJOR.MINOR.PATCH`

2. Check for extra spaces:
   ```bash
   grep -n "version" your-manifest.xml
   # Should show: <version>2.6.1</version>
   # Not: <version> 2.6.1 </version>
   ```

---

## 📊 Output Example

Successful packaging produces this output:

```
============================================================
JOOMLA EXTENSION PACKAGER v1.0.0
============================================================

[14:32:10] ℹ Packaging: com_myapp (v2.6.1) [component]
[14:32:12] ✓ Package created: com_myapp.v2.6.1.zip (~1618 files, 6.18 MB)
[14:32:12] ℹ Packaging: plg_system_helper (v1.0.0) [plugin]
[14:32:12] ✓ Package created: plg_system_helper.v1.0.0.zip (~12 files, 25 KB)
[14:32:12] ✓ Packaging completed: 2 success, 0 errors

============================================================
Updating package manifests
============================================================

[14:32:12] ℹ Manifest: packages/pkg_complete/pkg_complete.xml
[14:32:12] ✓ ✓ Synced entries: 2
```

---

## 🚀 Advanced Features

### Batch Packaging

Package all extensions at once:

`extensions-config.json`:

```json
{
  "enabled": {
    "components": true,
    "modules": { "site": true, "admin": true },
    "plugins": true,
    "templates": { "site": true, "admin": true },
    "libraries": true,
    "packages": true
  }
}
```

```bash
# Run once
npm run package

# All extensions packaged in one go
```

### Output Organization

ZIPs are automatically organized:

```
releases/
├── components/           ← All component ZIPs
├── modules/              ← All module ZIPs
├── plugins/
│   ├── system/           ← System plugins
│   ├── content/          ← Content plugins
│   └── ...
├── templates/            ← All template ZIPs
├── libraries/            ← All library ZIPs
└── packages/             ← All package ZIPs
```

---

## 💡 Tips

1. **Keep manifests updated** - Version in manifest determines ZIP name
2. **Use semantic versioning** - Makes version tracking easier
3. **Test ZIPs before distribution** - Install in test Joomla
4. **Automate packaging** - Run before each release
5. **Keep old ZIPs** - Useful for version history
6. **Update package manifest** - Keeps bundles in sync with component versions

---

**See also:** [Synchronization Guide](SYNC.md) | [Main README](../README.md)
