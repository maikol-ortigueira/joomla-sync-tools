# Joomla Sync Tools

A professional and reusable system for synchronizing files and packaging Joomla extensions during development.

**📖 Documentación disponible en:** [Español (README_ES.md)](README_ES.md)

---

## 🎯 Features

- 🔄 **Real-time synchronization** (Watch-Sync Mode) - Automatically detects and syncs file changes
- 📋 **Single copy mode** (Copy Mode) - One-time file synchronization
- 🔗 **Symbolic links** (Symlinks Mode) - Create symlinks to development folders
- 📦 **Automatic packaging** of extensions
  - Create installable ZIP files automatically
  - Extract versions from manifest files
  - Compatible with Joomla 3.x, 4.x, and 5.x
  - Automatic manifest date updates
  - Optional Free/Pro variant staging from one repository
- 🌐 **Full support** for:
  - Components
  - Modules (Frontend & Backend)
  - Templates (Frontend & Backend)
  - Plugins (All groups)
  - Libraries
  - Packages
  - Media/Assets
- ⚙️ **Flexible configuration** - Reusable across multiple projects
- 📊 **Colored and detailed logs**
- 🛡️ **Robust configuration validation**
- 🌐 **Joomla update server** with public feeds, protected private GitHub assets, licenses, and PostgreSQL

---

## 📋 Table of Contents

- [Quick Start](#quick-start)
- [Installation](#installation)
- [Basic Usage](#basic-usage)
- [Documentation](#documentation)
- [Requirements](#requirements)
- [License](#license)

---

## 🚀 Quick Start

### 1. Install the system

```bash
cd /path/to/joomla-sync-tools
npm install
```

### 2. Configure your project

Copy the templates to your Joomla project:

```bash
cp /path/to/joomla-sync-tools/templates/.env.project-template /your/project/.env
cp /path/to/joomla-sync-tools/templates/extensions-config.template.json /your/project/extensions-config.json
cp /path/to/joomla-sync-tools/templates/release-config.template.json /your/project/packages/your_package/release-config.json
```

Edit `.env` with only your local Joomla root:

```env
JOOMLA_ROOT=/path/to/your/joomla
```

Edit `extensions-config.json` with the extension structure (paths, enabled
types, packaging and sync options).

### 3. Run synchronization

From the `joomla-sync-tools` directory:

```bash
npm run sync
```

`sync.js` loads system configuration from `joomla-sync-tools/.env` (including
`PROJECT_PATH`). To switch projects, use `./scripts/switch-project.sh` and run
`npm run sync` again.

The system will watch for changes and sync them in real-time.

> **Note:** currently `sync`/`watch-sync` does not apply `variants`
> (`free`/`pro`). Real-time sync runs on the base project configuration (no
> variant staging). Variants are applied during packaging.

---

## 📦 Installation

### Requirements

- **Node.js:** 20.0.0 or higher
- **npm:** 6.0.0 or higher
- **Operating System:** Linux, macOS, or Windows (with WSL)

### Full Installation

1. Clone or download the repository:

```bash
git clone https://github.com/yourusername/joomla-sync-tools.git
cd joomla-sync-tools
```

2. Install dependencies:

```bash
npm install
```

3. Create your project configuration (see [Basic Usage](#basic-usage))

---

## 🔧 Basic Usage

### Configuration File Structure

`extensions-config.json` contains the project structure and packaging/sync
settings. `.env` is used only for `JOOMLA_ROOT`.

```json
{
  "projectName": "myextension",
  "extensionsRoot": ".",
  "paths": {
    "componentsDir": "components/myextension",
    "pluginsDir": "plugins",
    "packagesDir": "packages"
  },
  "enabled": {
    "components": true,
    "plugins": true,
    "packages": true
  }
}
```

### Available Commands

**Start synchronization:**

```bash
npm run sync
```

**Package extension (creates ZIP):**

```bash
npm run package
```

**Switch between projects:**

```bash
./scripts/switch-project.sh
```

---

## 📚 Documentation

Detailed documentation for each feature:

- **[Synchronization Guide](docs/SYNC.md)** - Complete guide to sync modes and configuration
- **[Packaging Guide](docs/PACKAGING.md)** - How to package and version your extensions
- **[CI/CD Integration Guide](docs/CI-CD-INTEGRATION.md)** - Automate release creation with GitHub Actions
- **[Joomla Update Server](docs/UPDATE_SERVER.md)** - Docker deployment, feeds, licenses, and private GitHub downloads
- **[Joomla Changelog Guide](docs/CHANGELOG-GUIDE.md)** - Extension-local Markdown changelogs and Joomla XML feeds
- **[Extensions Config](docs/EXTENSIONS-CONFIG.md)** - Repository-level extension paths and sync/package defaults
- **[Extension Release Config](docs/EXTENSION-RELEASE-CONFIG.md)** - Non-sensitive release metadata per extension
- **[VS Code Integration](docs/VS_CODE_INTEGRATION.md)** - Tips for using with VS Code

---

## 🔄 Sync Modes

### Watch-Sync Mode (Recommended)

Monitors your development folders and automatically syncs changes to Joomla:

```bash
SYNC_MODE=watch-sync
npm run sync
```

### Copy Mode

Performs a one-time copy of your files:

```bash
SYNC_MODE=copy
npm run sync
```

### Symlinks Mode

Creates symbolic links instead of copying files:

```bash
SYNC_MODE=symlinks
npm run sync
```

---

## 📦 Extension Packaging

The packaging system creates installable ZIP files with automatic versioning:

```bash
npm run package
```

**Features:**

- Automatic version extraction from manifest
- Organized output by extension type (components/, plugins/system/, etc.)
- Automatic manifest date updates
- Support for all Joomla extension types

For detailed packaging instructions, see [Packaging Guide](docs/PACKAGING.md).

---

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

---

## 📄 License

This project is licensed under the GNU General Public License v2 or later - see the [LICENSE](LICENSE) file for details.

---

## 💬 Support

For issues, questions, or feature requests, please open an issue on GitHub.

---

**Made with ❤️ for Joomla developers**

---

## 🤖 Automatización CI/CD con GitHub Actions

Joomla Sync Tools incluye configuración automática para **GitHub Actions CI/CD**.

Cuando hagas push de un tag, GitHub Actions:

1. Empaqueta automáticamente todas tus extensiones
2. Crea una release en GitHub
3. Adjunta todos los ZIPs generados

### Configuración Rápida

```bash
npm run setup:ci-cd
```

El script te hará preguntas interactivas y generará `.github/workflows/release.yml` personalizado.

### Variables Centralizadas

The workflow only centralizes runtime variables in `env`:

```yaml
env:
  EXTENSIONS_CONFIG_FILE: "extensions-config.json"
  PROJECT_ENV_FILE: ".env"
  UPDATE_VARIANTS: "" # optional: "free,pro"
```

Extension definitions (components, plugins, packages, etc.) are no longer
declared as workflow variables: they are read from `extensions-config.json`.
When adding new extensions, update `extensions-config.json`.

### Update release stability

The update-server registrar detects Joomla stability from Git tags automatically:

```text
v1.2.3          -> stable
v1.2.3-rc.1     -> rc
v1.2.3-beta.1   -> beta
v1.2.3-alpha.1  -> alpha
v1.2.3-dev.1    -> dev
```

Use `UPDATE_STABILITY` only when a manual override is needed. See the [Tag and Update Stability Guide](docs/TAG-VERSIONING-GUIDE.md).

### Ver Documentación Completa

- 📖 [CI-CD-SETUP.md](docs/CI-CD-SETUP.md) - Inglés
- 📖 [CI-CD-SETUP_ES.md](docs/CI-CD-SETUP_ES.md) - Español
- 📖 [EJEMPLO-SETUP.md](docs/EJEMPLO-SETUP.md) - Ejemplo práctico

---
