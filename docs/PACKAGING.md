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
│   └── mod_mymodule.v1.0.0.zip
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
modules/mod_mymodule/
├── admin/
├── site/
└── language/
```

### Templates

**ZIP naming:** `<name>.v<version>.zip` or `tpl_<name>.v<version>.zip`

**Example:** `mytheme.v1.0.0.zip`

**Directory structure:**
```
templates/mytheme/
├── html/
├── css/
├── images/
└── template.xml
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

Versions are automatically extracted from manifest files. The system looks for:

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

When packaging a bundle/package, the system automatically updates:

1. **File names** - Uses normalized ZIP names
2. **Version attributes** - Updates `version=""` attributes
3. **Creation date** - Updates `<creationDate>` to today

### Example Manifest Update

**Before:**
```xml
<extension type="package" method="upgrade">
    <name>PKG_MYAPP</name>
    <creationDate>2026-06-06</creationDate>
    <files>
        <file id="com_myapp" type="component">old_component.zip</file>
        <file id="myplugin" type="plugin" group="system">old_plugin.zip</file>
    </files>
</extension>
```

**After:**
```xml
<extension type="package" method="upgrade">
    <name>PKG_MYAPP</name>
    <creationDate>2026-12-09</creationDate>
    <files>
        <file id="com_myapp" type="component" version="2.6.1">com_myapp.v2.6.1.zip</file>
        <file id="myplugin" type="plugin" group="system" version="1.0.0">plg_system_myplugin.v1.0.0.zip</file>
    </files>
</extension>
```

### Matching Logic

The system uses intelligent matching to associate ZIPs with manifest entries:

1. ✅ Exact ID match (highest priority)
2. ✅ Prefix validation (com_, plg_[group]_, mod_, etc.)
3. ✅ Group validation (for plugins)
4. ✅ Semantic match (component parts matching)

This ensures correct matching even with complex naming schemes.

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
│   ├── system_myplugin/
│   │   ├── system/
│   │   │   └── myplugin/
│   │   └── myplugin.xml
│   └── content_filter/
│       ├── content/
│       │   └── filter/
│       └── filter.xml
├── modules/
│   └── mod_helper/
│       ├── admin/
│       ├── site/
│       └── mod_helper.xml
├── packages/
│   └── pkg_complete/
│       └── pkg_complete.xml
└── releases/  ← Output directory
    ├── components/
    ├── plugins/
    ├── modules/
    └── packages/
```

### Configuration

Packaging is configured in `.env`:

```env
# Project paths for packaging
COMPONENTS_DIR=components/com_myapp
PLUGINS_DIR=plugins/system_myplugin
MODULES_DIR=modules/mod_helper
PACKAGES_DIR=packages/pkg_complete

# Package manifest (for bundle updates)
PACKAGE_MANIFEST=packages/pkg_complete/pkg_complete.xml

# Output directory for releases
RELEASES_DIR=releases
```

---

## 🔧 Usage Examples

### Example 1: Single Component

```bash
# .env configured for single component
COMPONENTS_DIR=components/com_myapp
COMPONENTS_ENABLED=true
MODULES_ENABLED=false
PLUGINS_ENABLED=false

# Run packaging
npm run package

# Result:
# releases/components/com_myapp.v2.6.1.zip
```

### Example 2: Component + Plugins Bundle

```bash
# .env configured for multiple extensions
COMPONENTS_DIR=components/com_myapp
COMPONENTS_ENABLED=true

PLUGINS_DIR=plugins/system_helper
PLUGINS_GROUP=system
PLUGINS_ENABLED=true

# Run packaging
npm run package

# Result:
# releases/components/com_myapp.v2.6.1.zip
# releases/plugins/system/plg_system_helper.v1.0.0.zip
```

### Example 3: Complete Package with Auto-Update

```bash
# .env configured for package bundle
PACKAGES_DIR=packages/pkg_complete
PACKAGES_ENABLED=true

COMPONENTS_DIR=components/com_myapp
COMPONENTS_ENABLED=true

PLUGINS_DIR=plugins/system_helper
PLUGINS_ENABLED=true

PACKAGE_MANIFEST=packages/pkg_complete/pkg_complete.xml

# Run packaging
npm run package

# Result:
# - All extensions packaged
# - releases/pkg_complete.v1.0.0.zip created
# - Manifest updated with new ZIP names and versions
# - Creation date updated to today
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

3. Enable debug logging:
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

3. Verify extension directory matches configuration:
   ```env
   COMPONENTS_DIR=components/com_myext  # Must match actual directory
   ```

### Manifest not updating

**Problem:** Package manifest doesn't get updated

**Solution:**
1. Ensure PACKAGE_MANIFEST is configured:
   ```env
   PACKAGE_MANIFEST=packages/pkg_complete/pkg_complete.xml
   ```

2. Verify manifest file exists and is readable:
   ```bash
   ls -la packages/pkg_complete/pkg_complete.xml
   ```

3. Check permissions:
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
Updating package manifest
============================================================

[14:32:12] ℹ   📅 Creation date: 2026-06-06 → 2026-12-09
[14:32:12] ✓ ✓ Manifest updated correctly
```

---

## 🚀 Advanced Features

### Batch Packaging

Package all extensions at once:

```bash
# Configure all extensions in .env
COMPONENTS_ENABLED=true
MODULES_ENABLED=true
PLUGINS_ENABLED=true
TEMPLATES_ENABLED=true
PACKAGES_ENABLED=true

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
