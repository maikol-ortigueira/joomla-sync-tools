# Synchronization Guide

Complete guide to Joomla Sync Tools synchronization features and configuration.

**[Guía en Español →](SYNC_ES.md)**

---

## 📋 Table of Contents

- [Overview](#overview)
- [Sync Modes](#sync-modes)
- [Component Mapping](#component-mapping)
- [Configuration](#configuration)
- [Troubleshooting](#troubleshooting)

---

## 🎯 Overview

The synchronization system provides three different modes to keep your Joomla development extensions synchronized with your source code:

1. **Watch-Sync Mode** - Continuous monitoring and automatic synchronization
2. **Copy Mode** - One-time synchronization
3. **Symlinks Mode** - Create symbolic links for direct access

---

## 🔄 Sync Modes

### Watch-Sync Mode (Recommended)

Monitors your development folders and automatically syncs changes in real-time.

**Configuration:**
```env
SYNC_MODE=watch-sync
```

**Usage:**
```bash
npm run sync
```

> **Note:** sync modes operate on the base project structure. `variants`
> (`free`/`pro`) are currently packaging-only and are not applied in watch/copy/symlinks sync.

**Behavior:**
- Watches for file changes in your development directories
- Automatically copies or symlinks changes to Joomla
- Displays real-time logs of sync operations
- Continues running until stopped (Ctrl+C)

**Best for:**
- Active development with frequent changes
- Immediate feedback while coding
- Local development environments

---

### Copy Mode

Performs a one-time synchronization of all files from development folders to Joomla.

**Configuration:**
```env
SYNC_MODE=copy
```

**Usage:**
```bash
npm run sync
```

**Behavior:**
- Copies all files from configured directories
- Syncs language files, media, and all other resources
- Completes and exits after synchronization is done
- Useful for initial setup or deployment

**Best for:**
- Initial setup of development environment
- One-time synchronization before testing
- Automated deployment scripts

---

### Symlinks Mode

Creates symbolic links instead of copying files, allowing direct access to development files.

**Configuration:**
```env
SYNC_MODE=symlinks
```

**Usage:**
```bash
npm run sync
```

**Behavior:**
- Creates symlinks pointing to your development folders
- Avoids file duplication
- Changes to source files are immediately visible
- Faster than copy mode
- May not work on all systems (Windows requires special configuration)

**Best for:**
- Systems with disk space constraints
- Shared development environments
- Read-only file systems

---

## 📂 Component Mapping

The system intelligently maps your development folder structure to Joomla's internal structure.

### Components

```
Your structure:              Joomla destination:
components/com_myext/
├── admin/              →    administrator/components/com_myext/
├── site/               →    components/com_myext/
├── api/                →    api/components/com_myext/
├── media/              →    media/com_myext/
└── com_myext.xml       →    administrator/components/com_myext/
```

Language files:
```
components/com_myext/
├── admin/language/es-ES/   →  administrator/language/es-ES/
└── site/language/es-ES/    →  language/es-ES/
```

### Plugins

```
Your structure:          Joomla destination:
plugins/myplugin/
├── content/            →    plugins/content/myplugin/
├── system/             →    plugins/system/myplugin/
└── language/           →    administrator/language/
```

Group structure:
```
plugins/myplugin/
└── <group>/            →    plugins/<group>/myplugin/
```

### Modules

```
Your structure:          Joomla destination:
modules/site/mod_mymodule/   →   modules/mod_mymodule/
modules/admin/mod_mymodule/  →   administrator/modules/mod_mymodule/

Site module language:
modules/site/mod_mymodule/language/<tag>/   →   language/<tag>/

Admin module language:
modules/admin/mod_mymodule/language/<tag>/  →   administrator/language/<tag>/
```

### Templates

```
Your structure:          Joomla destination:
templates/site/mytemplate/    →   templates/mytemplate/

Admin templates:
templates/admin/mytemplate/   →   administrator/templates/mytemplate/
```

---

## ⚙️ Configuration

### Environment Variables

Synchronization uses two configuration layers:

1. **`joomla-sync-tools/.env` (system)**  
   Defines the active project and sync mode.

2. **`<your-project>/extensions-config.json` (project)**  
   Defines extension paths and enabled selections.

3. **`<your-project>/.env` (project)**  
   Defines `JOOMLA_ROOT`.

Minimal system `.env` example:

```env
PROJECT_PATH=/path/to/your/project
SYNC_MODE=watch-sync
LOG_LEVEL=info
```

Minimal project `.env` example:

```env
JOOMLA_ROOT=/path/to/joomla
```

`extensions-config.json` example:

```json
{
  "extensionsRoot": ".",
  "paths": {
    "componentsDir": "components/com_myapp",
    "modulesSiteDir": "modules/site",
    "modulesAdminDir": "modules/admin",
    "pluginsDir": "plugins"
  },
  "enabled": {
    "components": ["com_myapp"],
    "modules": { "site": ["mod_my_module"], "admin": [] },
    "plugins": { "system": ["my_plugin"] }
  }
}
```

> **Compatibility:** legacy `.env` extension variables are still supported, but
> the recommended setup is `extensions-config.json` + project `.env` only for `JOOMLA_ROOT`.

### Configuration Best Practices

1. **Use `extensions-config.json` as the source of truth** - Define paths and enabled extensions there.
2. **Keep project `.env` minimal** - Only `JOOMLA_ROOT`.
3. **Switch projects with `switch-project.sh`** - Avoid manual `PROJECT_PATH` edits.
4. **Enable only needed extensions** - Reduces sync overhead.
5. **Test in development first** - Always test in a local environment.
6. **Backup Joomla before syncing** - Protect your installation.

---

## 🔧 Usage Examples

### Example 1: Component Development

```json
{
  "extensionsRoot": ".",
  "paths": {
    "componentsDir": "components/com_myapp"
  },
  "enabled": {
    "components": ["com_myapp"],
    "modules": { "site": [], "admin": [] },
    "plugins": {},
    "templates": { "site": [], "admin": [] }
  }
}
```

### Example 2: Plugin System with Multiple Files

```json
{
  "extensionsRoot": ".",
  "paths": {
    "pluginsDir": "plugins"
  },
  "enabled": {
    "components": false,
    "modules": { "site": [], "admin": [] },
    "plugins": { "system": ["maintenance"] }
  }
}
```

### Example 3: Template and Module Bundle

```json
{
  "extensionsRoot": ".",
  "paths": {
    "templatesSiteDir": "templates/site",
    "modulesSiteDir": "modules/site"
  },
  "enabled": {
    "templates": { "site": ["mydesign"], "admin": [] },
    "modules": { "site": ["mod_template_helpers"], "admin": [] }
  }
}
```

---

## 🐛 Troubleshooting

### Sync not working

1. **Check Joomla path:**
   ```bash
   ls $JOOMLA_ROOT
   ```

2. **Verify file permissions:**
   ```bash
   ls -la $JOOMLA_ROOT/components/
   ```

3. **Enable debug logging:**
   ```env
   LOG_LEVEL=debug
   ```

4. **Check configuration:**
   ```bash
   npm run sync  # Will validate on startup
   ```

### Files not copying

**Problem:** Files in source directory aren't being synced

**Solution:**
1. Ensure SYNC_MODE is set to 'watch-sync' or 'copy'
2. Check LOG_LEVEL is set to 'debug' for more details
3. Verify folder structure matches expected mapping
4. Restart the sync process

### Symlinks not working (Windows)

**Problem:** Symlinks don't work on Windows

**Solution:**
1. Use 'copy' or 'watch-sync' mode instead
2. Or enable Developer Mode in Windows 10+ for symlink support
3. Run with administrator privileges

### Permission denied errors

**Problem:** Cannot write to Joomla directories

**Solution:**
1. Check file ownership:
   ```bash
   ls -la $JOOMLA_ROOT
   ```

2. Fix permissions:
   ```bash
   chmod 755 $JOOMLA_ROOT/components
   chmod 755 $JOOMLA_ROOT/plugins
   ```

3. Run as appropriate user (not always with sudo)

---

## 🚀 Advanced Configuration

### Multiple Projects

You can manage multiple projects by switching `PROJECT_PATH` in
`joomla-sync-tools/.env` (recommended with `./scripts/switch-project.sh`):

```bash
# Switch active project
./scripts/switch-project.sh

# Run sync from joomla-sync-tools
npm run sync
```

### Conditional Syncing

Control what gets synced based on your workflow:

```env
# Frontend only
MODULES_ENABLED=true
TEMPLATES_ENABLED=true
COMPONENTS_ENABLED=false

# Backend only
COMPONENTS_ENABLED=true
MODULES_ENABLED=false
TEMPLATES_ENABLED=false
```

---

## 📊 Log Output

Understanding the synchronization logs:

```
[14:32:10] ℹ Validating configuration
[14:32:10] ✓ Configuration is valid
[14:32:10] ℹ Starting Watch-Sync Mode
[14:32:10] 👁 Watching: components/com_myext
[14:32:12] ✓ File synced: admin/models/model.php
[14:32:15] ⚠ Sync skipped: .gitignore
```

**Icons:**
- `ℹ` - Information
- `✓` - Success
- `⚠` - Warning
- `✗` - Error
- `👁` - Watching

---

## 💡 Tips

1. **Use watch-sync for active development** - Immediate feedback on changes
2. **Use copy mode for CI/CD** - Reliable one-time synchronization
3. **Keep .env in .gitignore** - Avoid sharing paths between developers
4. **Monitor logs** - Helps understand what's being synced
5. **Test thoroughly** - Always verify files in Joomla after syncing

---

**See also:** [Packaging Guide](PACKAGING.md) | [Main README](../README.md)
