# Tag and Update Stability Guide

## Supported tag patterns

| Pattern | Example | Joomla stability |
|---------|---------|------------------|
| Stable semantic version | `v1.6.8` | `stable` |
| Release candidate | `v1.6.8-rc.1` | `rc` |
| Beta | `v1.6.8-beta.1` | `beta` |
| Alpha | `v1.6.8-alpha.1` | `alpha` |
| Development | `v1.6.8-dev.1` | `dev` |
| Development branch tag | `dev-feature-xyz` | `dev` |

The short prerelease forms `-b.N` and `-a.N` are also detected as `beta` and `alpha`.

## Detection behavior

The update release registrar detects stability after reading `GITHUB_REF`. Detection precedence is:

1. `rc`
2. `beta`
3. `alpha`
4. `dev`
5. `stable`

`UPDATE_STABILITY` is an optional manual override. Allowed values are `stable`, `rc`, `beta`, `alpha`, and `dev`.

```bash
UPDATE_STABILITY=beta node scripts/register-update-release.js
```

## Recommended workflow

```bash
git tag v1.6.8-alpha.1
git push origin v1.6.8-alpha.1
```

Progress through testing as needed:

```text
v1.7.0-alpha.1
v1.7.0-beta.1
v1.7.0-rc.1
v1.7.0
```

Joomla users see only releases allowed by their update channel stability settings. The generated update feed contains the detected value in `<tags><tag>...`.
