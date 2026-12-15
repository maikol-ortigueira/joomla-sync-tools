# Joomla Update Server

The update server publishes Joomla-compatible update feeds and serves release assets stored in private GitHub repositories. It is designed to run in Docker behind an existing Nginx or compatible reverse proxy.

All examples use fictional names. Do not replace them in public documentation with private repositories, production domains, real extension names, accounts, or credentials.

## Architecture

```text
Joomla
  -> HTTPS reverse proxy
  -> update-server:3000
  -> PostgreSQL
  -> GitHub REST API
```

Only the reverse proxy publishes ports 80/443. The application and PostgreSQL use Docker networks and do not publish host ports.

## Requirements

- Node.js 20 or newer
- PostgreSQL 13 or newer
- Docker and Docker Compose for deployment
- A GitHub App installed only on the repositories containing release assets

## Joomla integration

Declare the update server in an extension manifest:

```xml
<updateservers>
  <server type="extension" priority="1" name="Example updates">
    https://updates.example.com/joomla/example-extension/updates.xml
  </server>
</updateservers>
```

Paid extensions also declare:

```xml
<dlid prefix="download_key=" suffix=""/>
```

Joomla appends the saved `download_key` to the ZIP URL. Free extensions omit `<dlid>`.

## Configuration

Copy the template:

```bash
cp .env.update-server.example .env.update-server
chmod 600 .env.update-server
```

Required values:

```dotenv
DATABASE_URL=postgres://joomla_updates:secret@localhost:5432/joomla_updates
SERVICE_API_TOKEN=replace-with-a-long-random-secret
DOWNLOAD_KEY_HASH_PEPPER=replace-with-a-long-random-secret
PUBLIC_BASE_URL=https://updates.example.com
```

For a GitHub App:

```dotenv
GITHUB_APP_ID=123456
GITHUB_APP_INSTALLATION_ID=12345678
GITHUB_APP_PRIVATE_KEY_PATH=/run/secrets/github-app-private-key
```

A fine-grained personal access token can be used temporarily during local development:

```dotenv
GITHUB_TOKEN=github_pat_example
```

The GitHub App is the recommended production option. Configure only read access to repository contents and install it only on the required repositories.

## Database migration

Local:

```bash
DATABASE_URL=postgres://... npm run update-server:migrate
```

Docker:

```bash
docker compose -f docker-compose.update-server.yml build
docker compose -f docker-compose.update-server.yml up -d postgres
docker compose -f docker-compose.update-server.yml --profile tools run --rm migrate
```

After migrations, restart the update-server service so runtime code and schema stay aligned:

```bash
docker compose -f docker-compose.update-server.yml restart update-server
```

## Docker deployment

1. Ensure the external `proxy` Docker network exists:

   ```bash
   docker network inspect proxy
   ```

2. Create `.env.update-server`.
3. Put the GitHub App private key at `secrets/github-app.pem` when App authentication is used.
4. Build and start:

   ```bash
   docker compose -f docker-compose.update-server.yml build
   docker compose -f docker-compose.update-server.yml up -d
   ```

5. Configure the reverse proxy using [the Nginx example](../examples/nginx-update-server.conf).
6. Verify:

   ```bash
   curl -f https://updates.example.com/health/live
   curl -f https://updates.example.com/health/ready
   ```

The application trusts forwarded client IP headers only when the request passes through the trusted reverse proxy.

## Public endpoints

### Update feed

```http
GET /joomla/{extension}/updates.xml
```

Returns an XML `<updates>` feed. This endpoint is public.

### Changelog feed

```http
GET /joomla/{extension}/changelog.xml
HEAD /joomla/{extension}/changelog.xml
```

Returns Joomla-compatible `<changelogs>` XML for all published releases that
have changelog data. Every update entry links to this endpoint through
`<changelogurl>`, even when a legacy release has no stored changelog yet.

### Release download

```http
GET /joomla/{extension}/releases/{version}/{asset}
GET /joomla/{extension}/releases/{version}/{asset}?download_key=...
HEAD /joomla/{extension}/releases/{version}/{asset}?download_key=...
```

- Free extensions: no key.
- Paid extensions: `download_key` required.
- Invalid, expired, or revoked keys: `403`.
- Missing key: `401`.
- Unknown asset: `404`.

Release assets are fetched server-side from GitHub and streamed to Joomla.

Download responses include a `Content-Disposition` header with the registered ZIP filename. This prevents Joomla from deriving a temporary filename from the query string containing `download_key`.

## Administrative API

Every administrative request requires:

```http
Authorization: Bearer <SERVICE_API_TOKEN>
```

Mutating requests support `Idempotency-Key`. The same key and payload returns the original safe result. Reusing a key with different payload returns `409`. One-time download keys are never stored in idempotency records.

### Register or update an extension

```http
POST /api/v1/extensions
Content-Type: application/json
Idempotency-Key: extension-example
```

```json
{
  "slug": "example-extension",
  "name": "Example Extension",
  "element": "pkg_example",
  "extensionType": "package",
  "client": "site",
  "folder": "",
  "githubOwner": "example-owner",
  "githubRepository": "example-repository",
  "requiresLicense": true
}
```

### Register a release

```http
POST /api/v1/extensions/example-extension/releases
Content-Type: application/json
Idempotency-Key: example-extension-1.0.0
```

```json
{
  "version": "1.0.0",
  "assetName": "pkg_example.v1.0.0.zip",
  "assetId": 123456789,
  "releaseTag": "v1.0.0",
  "description": "Initial release",
  "sha256": "replace-with-the-64-character-package-hash",
  "lengthBytes": 1234567,
  "stability": "stable",
  "phpMinimum": "8.1",
  "infoUrl": "https://updates.example.com/releases/1.0.0",
  "infoUrlTitle": "Example Extension 1.0.0",
  "joomlaVersions": ["4", "5", "6"]
}
```

The server resolves GitHub owner, repository, and asset ID internally; clients cannot provide an arbitrary download URL.

### Register releases from CI/CD

After creating the GitHub release and uploading its assets, run:

```bash
node scripts/register-update-release.js
```

Required workflow secrets and variables:

```text
UPDATES_SERVER_API_TOKEN
PROJECT_WORKSPACE
```

The release creator uploads ZIPs using only their basename. The registrar reads
non-sensitive metadata from each extension's `release-config.json` and derives
the expected package name from `updateServer.extensionSlug` and the tag. For
compatibility with existing releases, GitHub-renamed names such as
`packages.pkg_example-extension.v1.2.3.zip` are also accepted.

The registrar reads GitHub's `asset.digest`, converts `sha256:<hash>` into `sha256`, and sends it to the update server. The generated feed contains `<sha256>...</sha256>`, allowing Joomla to validate the downloaded ZIP and avoid the missing-checksum warning.

Set optional workflow overrides only when needed. If not defined, the registrar
reads values from `release-config.json` and then applies internal defaults.

Additional optional variables:

```text
PHP_MINIMUM=8.1
UPDATE_STABILITY=stable
UPDATE_INFO_URL=https://updates.example.com/releases/{version}
UPDATE_INFO_URL_TITLE=Release notes
PROJECT_WORKSPACE=/path/to/joomla_extensions
UPDATES_EXTENSION_TYPE=package
UPDATE_VARIANT=free
UPDATES_CONFIG_FILE=packages/mi_package/release-config.json
UPDATE_CHANGELOG_FILE=
```

`UPDATE_VARIANT` resolves `UPDATES_CONFIG_FILE` from
`extensions-config.json -> variants.<name>.releaseConfigFile`. Use
`UPDATES_CONFIG_FILE` for explicit overrides.

By default, `UPDATE_STABILITY` is detected from the Git tag:

| Tag pattern                         | Stability sent to Joomla |
| ----------------------------------- | ------------------------ |
| `v1.2.3`                            | `stable`                 |
| `v1.2.3-rc.1`                       | `rc`                     |
| `v1.2.3-beta.1`                     | `beta`                   |
| `v1.2.3-alpha.1`                    | `alpha`                  |
| `v1.2.3-dev.1` or `dev-feature-xyz` | `dev`                    |

Set `UPDATE_STABILITY` only to override automatic detection. Its value must be `stable`, `rc`, `beta`, `alpha`, or `dev`.

`UPDATE_INFO_URL` supports `{version}` and `{tag}` placeholders. The generated feed includes `<length>` from GitHub's asset size and uses a single `<targetplatform>` regular expression, avoiding overwritten compatibility metadata.

If the extension folder contains `changelog.md`, the registrar parses the
section for the current release and sends it with the administrative payload.
Prerelease tags such as `v1.2.3-rc.1` reuse the `## 1.2.3` section when no exact
prerelease section exists. Re-registering the same release updates notes when
the file changes.

The server exposes the accumulated history at
`/joomla/{extension}/changelog.xml` and adds `<changelogurl>` to every update
entry. See [CHANGELOG-GUIDE.md](CHANGELOG-GUIDE.md) for the full
format and supported categories.

See [EXTENSION-RELEASE-CONFIG.md](EXTENSION-RELEASE-CONFIG.md) for the JSON
schema, discovery rules, and migration from repository variables.

### Create a license

```http
POST /api/v1/licenses
Idempotency-Key: order-example-1
```

```json
{
  "accountId": "account-example-1",
  "email": "customer@example.com",
  "extension": "example-extension",
  "expiresAt": "2030-12-31T23:59:59Z"
}
```

The response includes `downloadKey` once. Only its HMAC hash is stored. A replay response does not contain the key.

### Query licenses

```http
GET /api/v1/licenses/{id}
GET /api/v1/licenses?accountId=account-example-1
GET /api/v1/licenses?extension=example-extension
```

### Renew a license

```http
PUT /api/v1/licenses/{id}/expiration
Idempotency-Key: renewal-example-1
```

```json
{
  "expiresAt": "2031-12-31T23:59:59Z"
}
```

The caller should calculate renewal as `max(currentExpiration, now) + purchasedPeriod`. This operation changes the expiration only; the download key remains unchanged.

### Revoke or reactivate a license

```http
PUT /api/v1/licenses/{id}/status
Idempotency-Key: status-example-1
```

```json
{
  "status": "revoked",
  "reason": "refund"
}
```

### Rotate a download key

```http
POST /api/v1/licenses/{id}/rotate
Idempotency-Key: rotate-example-1
```

The old key becomes invalid immediately.

## GitHub credentials

Official references:

- [Register a GitHub App](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/registering-a-github-app)
- [Authenticate as an installation](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/authenticating-as-a-github-app-installation)
- [Manage fine-grained personal access tokens](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens)
- [Download release assets](https://docs.github.com/en/rest/releases/assets#get-a-release-asset)

The App requires read-only contents access. It generates installation tokens with a one-hour lifetime; the server keeps them in memory and refreshes them automatically.

## Logging and security

- Never log query strings containing `download_key`.
- Never log `Authorization`.
- Do not expose PostgreSQL or the application port on the host.
- Mount the GitHub App private key read-only.
- Do not include secrets in the image or repository.
- Use HTTPS at the reverse proxy.
- Keep the administrative endpoint behind bearer authentication and, where possible, a VPN or IP allowlist.
- Hash only the client IP used for abuse investigation.

## Tests

```bash
npm test
```

The tests cover key hashing, feed escaping, public/private access, expiration, and one-time-key idempotency.
