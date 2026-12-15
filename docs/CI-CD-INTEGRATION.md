# CI/CD Integration Guide

Automated tag-based release workflow for Joomla extensions on GitHub, GitLab, and Gitea, with optional custom artifact storage.

**[Guía en Español →](CI-CD-INTEGRATION_ES.md)**

---

## 📋 Table of Contents

- [Overview](#overview)
- [How It Works](#how-it-works)
- [Getting Started](#getting-started)
- [Workflow Details](#workflow-details)
- [Release Notes Generation](#release-notes-generation)
- [Troubleshooting](#troubleshooting)

---

## 🎯 Overview

The CI/CD integration automates release creation whenever you push a tag to your repository. The workflow:

1. **Packages all Joomla extensions** using the packaging script
2. **Organizes artifacts** by extension type (components, modules, plugins, etc.)
3. **Publishes artifacts to the configured destination** (provider release or custom storage)
4. **Attaches all ZIP files** to the release
5. **Generates release notes** automatically with version information
6. **Optionally registers multiple update variants** (for example `free` and `pro`)

---

## 🔄 How It Works

### Triggering a Release

Simply push a tag to your repository:

```bash
git tag v1.2.0
git push origin v1.2.0
```

### Automatic Workflow

When a tag is pushed:

1. Your CI engine triggers the release workflow/pipeline
2. Repository is checked out with full history
3. Node.js environment is set up with dependencies cached
4. `npm run package` command runs and generates ZIP files
5. `publish-release.js` publishes artifacts to the configured destination
6. All generated ZIP files are attached to the release (when applicable)
7. Release notes are automatically generated

### Release Structure

Releases are organized by extension type and context (when applicable):

```
releases/
├── components/
│   ├── com_mycomponent.v1.0.0.zip
│   └── com_another.v2.1.0.zip
├── modules/
│   ├── site/
│   │   └── mod_mymodule.v1.5.0.zip
│   └── admin/
│       └── mod_mymodule_admin.v1.5.0.zip
├── plugins/
│   ├── system/
│   │   └── plg_system_myplugin.v1.0.0.zip
│   ├── webservices/
│   │   └── plg_webservices_api.v2.0.0.zip
│   └── search/
│       └── plg_search_finder.v1.2.0.zip
├── templates/
│   ├── site/
│   │   └── tpl_mytheme.v1.0.0.zip
│   └── admin/
│       └── tpl_myadmin.v1.0.0.zip
├── libraries/
│   └── lib_mylibrary.v1.0.0.zip
└── packages/
    └── pkg_mypackage.v1.0.0.zip
```

If `variants` are enabled, output is split by variant:

```
releases/
├── free/
│   └── ...
└── pro/
    └── ...
```

---

## 🚀 Getting Started

### Prerequisites

- Repository with CI configured (GitHub/GitLab/Gitea) and joomla-sync-tools
- `extensions-config.json` in repository root (or custom path in workflow)
- `.env` with `JOOMLA_ROOT` for local runs (CI creates it at runtime)
- Valid manifest files for all extensions
- Repository secrets configured (optional for GitHub Actions)

### Tag Naming Convention

Use semantic versioning for tags:

```
v1.0.0      (Major.Minor.Patch)
v2.1.0
v1.0.0-rc.1  (Release candidate)
```

The tag name will be used as the release name in the configured provider.

### Update Server Stability

When registering a release with `register-update-release.js`, the Joomla stability is detected from the tag:

| Tag | Stability |
|-----|-----------|
| `v1.2.3` | `stable` |
| `v1.2.3-rc.1` | `rc` |
| `v1.2.3-beta.1` | `beta` |
| `v1.2.3-alpha.1` | `alpha` |
| `v1.2.3-dev.1` | `dev` |

Set `UPDATE_STABILITY` only as a manual override. See [Tag and Update Stability Guide](TAG-VERSIONING-GUIDE.md).

Keep a `changelog.md` next to each extension manifest. Pass
`PROJECT_WORKSPACE` to the update release registrar; prereleases reuse the base
version's notes unless an exact prerelease section exists. See the
[Joomla Update Changelog Guide](CHANGELOG-GUIDE.md).

`register-update-release.js` now scopes `release-config.json` discovery using
`extensions-config.json` (`extensionsRoot` + configured extension directories).

Keep non-sensitive update-server settings in extension-local
`release-config.json` files. Keep only secrets in GitHub Secrets. See
[Extension Release Config](EXTENSION-RELEASE-CONFIG.md).

### Manual Setup

Available templates:

- GitHub Actions: `templates/release.yml.template` → `.github/workflows/release.yml`
- GitLab CI: `templates/gitlab-ci.template.yml` → `.gitlab-ci.yml`
- Gitea Actions: `templates/gitea-release.yml.template` → `.gitea/workflows/release.yml`

For custom storage publishing, use:

- `RELEASE_PROVIDER=custom`
- `CUSTOM_STORAGE_UPLOAD_BASE_URL`
- `CUSTOM_STORAGE_PUBLIC_BASE_URL`
- `CUSTOM_STORAGE_TOKEN` (optional)

---

## 📋 Workflow Details

### Workflow File Location

Depends on your CI provider:

- GitHub Actions: `.github/workflows/release.yml`
- GitLab CI: `.gitlab-ci.yml`
- Gitea Actions: `.gitea/workflows/release.yml`

### Workflow Triggers

The workflow/pipeline runs on:
- **Tag push**: Any tag matching `v*` pattern (e.g., `v1.0.0`)

### Workflow Steps

1. **Checkout**: Clones repository with full history
2. **Setup Node.js**: Installs Node.js 22
3. **Install Dependencies**: Runs `npm install --production`
4. **Package Extensions**: Runs `npm run package` to generate ZIPs
5. **Publish Release**: Runs `publish-release.js` for GitHub/GitLab/Gitea/custom-storage
   and generates `releases/published-artifacts.json`
6. **Register Update Release(s)**:
   - Legacy mode: one registration
   - Variant mode: loop over `UPDATE_VARIANTS` (CSV, e.g. `free,pro`)
   - If `releases/published-artifacts.json` exists, `register-update-release.js` uses
     those artifact URLs (without depending on GitHub release assets)
7. **Upload Artifacts**: On failure, uploads logs for debugging

### Operational deployment note (required for custom storage)

If you register releases from `releases/published-artifacts.json` (external URLs),
apply database migrations and restart the update server first:

```bash
# Local
DATABASE_URL=postgres://... npm run update-server:migrate

# Docker
docker compose -f docker-compose.update-server.yml --profile tools run --rm migrate
docker compose -f docker-compose.update-server.yml restart update-server
```

### Permissions

The workflow requires:
- `contents: write` - To create releases and push commits
- `repository-projects: read` - To read repository projects (optional)

These permissions are set in the workflow file and don't require additional configuration.

---

## 🎨 Release Notes Generation

### Automatic Note Generation

Release notes are generated automatically and include:

- **Release title** and tag name
- **Release date** in ISO format
- **Included Extensions** with version information
- **Download section** organized by extension type
- **File sizes** for each downloaded ZIP

### Example Generated Notes

```markdown
# Release v1.2.0

Released on 2024-12-15

## Included Extensions

- **My Component** (component) v1.0.0
- **My Module** (module) v1.5.0
- **My Plugin** (plugin) v2.0.0

## Available Downloads

### Components

- components/com_mycomponent.v1.0.0.zip (256.42 KB)

### Modules

- modules/mod_mymodule.v1.5.0.zip (128.15 KB)

### Plugins

- plugins/plg_system_myplugin.v2.0.0.zip (64.78 KB)
```

### Customizing Notes

To customize release notes:

1. Edit the `generateReleaseNotes()` function in `lib/release/release-notes.js`
2. Modify the note formatting or add custom information
3. Test with a tag push to verify changes

---

## 🔧 Configuration

### Environment Variables

The workflow automatically sets these environment variables:

| Variable | Source | Purpose |
|----------|--------|---------|
| `GITHUB_TOKEN` | GitHub Secrets | Authentication with GitHub API |
| `GITHUB_REPOSITORY` | GitHub Context | Repository identifier (owner/repo) |
| `GITHUB_REF` | GitHub Context | Reference being pushed (refs/tags/v1.0.0) |
| `GITHUB_WORKSPACE` | GitHub Context | Working directory path |

Variant-related optional variables:

| Variable | Purpose |
|----------|---------|
| `UPDATE_VARIANTS` | Comma-separated variants to register (`free,pro`) |
| `UPDATE_VARIANT` | Single explicit variant (used per invocation) |

When `UPDATE_VARIANT` is set, `register-update-release.js` resolves
`UPDATES_CONFIG_FILE` from `extensions-config.json -> variants.<name>.releaseConfigFile`
unless `UPDATES_CONFIG_FILE` is already defined.

### Project Configuration

Ensure your project `.env` file includes at least:

```env
JOOMLA_ROOT=/path/to/joomla
```

`PROJECT_NAME`, extension paths, and enabled sections should be defined in
`extensions-config.json`.

---

## ✅ Testing the Workflow

### Local Testing

You can test the packaging locally:

```bash
npm run package
```

This runs the same packaging command as the workflow without creating a GitHub release.

### Pre-release Testing

To test without creating a production release:

1. Push a tag to a development branch
2. Create a draft release manually
3. Verify packaging output
4. Delete the draft release
5. Push the production tag when ready

### Workflow Status

Monitor workflow execution:

1. Go to GitHub repository Actions tab
2. Click "Create Release" workflow
3. See latest workflow runs
4. Click on a run to view logs
5. Each step shows success/failure status

---

## 🐛 Troubleshooting

### Workflow Fails at Package Step

**Problem**: The `npm run package` command fails

**Solutions**:
1. Verify `.env` configuration locally: `npm run package`
2. Check that all extension manifests are valid XML
3. Ensure paths in `.env` are correct and accessible
4. Review workflow logs for detailed error messages

### No Files Attached to Release

**Problem**: Release created but no ZIP files attached

**Solutions**:
1. Check that `releases/` directory exists
2. Verify packaging completed successfully
3. Check file naming follows expected pattern (e.g., `com_name.vX.X.X.zip`)
4. Review logs in workflow run

### Release Not Created

**Problem**: Workflow runs but release isn't created in GitHub

**Solutions**:
1. Verify `GITHUB_TOKEN` has proper permissions
2. Check tag matches pattern `v*`
3. Review workflow logs for GitHub API errors
4. Ensure tag was pushed correctly: `git push origin v1.0.0`

### GitHub API Rate Limiting

**Problem**: "API rate limit exceeded" error

**Solutions**:
1. Wait for rate limit to reset (usually 1 hour)
2. Use a Personal Access Token with higher limits (optional)
3. Batch releases to avoid frequent API calls

### Workflow Permission Errors

**Problem**: "Resource not accessible by integration" error

**Solutions**:
1. Check repository branch protection rules
2. Verify workflow permissions in `.github/workflows/release.yml`
3. Ensure `GITHUB_TOKEN` scope includes releases
4. Contact repository administrator if needed

---

## 📚 Additional Resources

- [GitHub Actions Documentation](https://docs.github.com/en/actions)
- [GitHub Releases API](https://docs.github.com/en/rest/releases)
- [Semantic Versioning](https://semver.org/)
- [Joomla Extension Development](https://docs.joomla.org/Extending_Joomla)

---

## 💡 Tips & Best Practices

### Version Management

- Keep version numbers in sync across:
  - Extension manifests
  - Package manifest
  - Git tags
- Use semantic versioning for consistency
- Document breaking changes in release notes

### Release Workflow

1. Update all version numbers before tagging
2. Update manifest files with latest versions
3. Create a tag locally: `git tag v1.0.0`
4. Push tag to trigger workflow: `git push origin v1.0.0`
5. Monitor workflow in GitHub Actions
6. Verify release appears on GitHub

### Maintenance

- Review workflow logs regularly for issues
- Update Node.js version in workflow as needed
- Keep dependencies updated with `npm update`
- Archive old releases if repository gets large

---

**Last updated**: 2024-12-09
