# Guía de Configuración de GitHub Actions CI/CD

Guía para generar la configuración base de CI/CD con el modelo actual:
`extensions-config.json` + `.env` del proyecto (solo `JOOMLA_ROOT`).

## 🚀 Configuración rápida

### 1) Ejecutar setup interactivo

```bash
npm run setup:ci-cd
```

El script pregunta por:
- `projectName`
- `extensionsRoot`
- rutas en `paths` (`componentsDir`, `pluginsDir`, `modulesSiteDir`, etc.)

### 2) Archivos generados

El setup crea:
- `.github/workflows/release.yml`
- `extensions-config.json`
- `.env`

### 3) Revisar configuración

1. Edita `.env` y define `JOOMLA_ROOT`.
2. Ajusta `extensions-config.json` (rutas, `enabled`, `variants` si aplica).
3. Si usas variantes de update server, define `UPDATE_VARIANTS` en el workflow (por ejemplo: `free,pro`).

### 4) Hacer push y crear tag

```bash
git add .github/workflows/release.yml extensions-config.json .env
git commit -m "ci: configurar pipeline de release"
git push

git tag v1.0.0
git push origin v1.0.0
```

## 🧩 Variables del workflow

El workflow actual se basa en:

```yaml
env:
  EXTENSIONS_CONFIG_FILE: "extensions-config.json"
  PROJECT_ENV_FILE: ".env"
  UPDATE_VARIANTS: ""
```

No necesitas declarar `COMPONENTS`, `PLUGINS`, etc. en el workflow: se leen desde
`extensions-config.json`.

## 🔄 Qué hace el workflow

1. Prepara runtime de `joomla-sync-tools`
2. Valida `extensions-config.json`
3. Crea `.env` temporal para CI
4. Ejecuta `scripts/package.js`
5. Crea la release en GitHub
6. Registra el release en update server (single o variantes)

## 📚 Más información

- [CI-CD-INTEGRATION_ES.md](./CI-CD-INTEGRATION_ES.md)
- [Documentación de GitHub Actions](https://docs.github.com/es/actions)
