# Ejemplo: Ejecutar Setup CI/CD

## Interacción Ejemplo

```bash
$ npm run setup:ci-cd

🚀 GitHub Actions CI/CD Setup para Joomla Extensions

============================================================

📝 Nombre del proyecto (ej: mi_proyecto): miproyecto
📁 Carpeta de extensiones relativa al repo [.] :
🔷 COMPONENTS_DIR (ej: components/mi_proyecto): components/micomponente
🔌 PLUGINS_DIR [plugins]:
📦 MODULES_SITE_DIR [modules/site]:
📦 MODULES_ADMIN_DIR [modules/admin]:
🎨 TEMPLATES_SITE_DIR [templates/site]:
🎨 TEMPLATES_ADMIN_DIR [templates/admin]:
📚 LIBRARIES_DIR [libraries]:
📋 PACKAGES_DIR [packages]:
🖼️ MEDIA_DIR [media]:

✅ Configuración completada!

📄 Archivos generados:
   - .github/workflows/release.yml
   - extensions-config.json
   - .env

📌 Próximos pasos:
   1. Editar .env y definir JOOMLA_ROOT
   2. Revisar extensions-config.json
   3. git add .github/workflows/release.yml extensions-config.json .env
   4. git commit -m "ci: Configurar pipeline de release"
```

## Archivo generado: `.github/workflows/release.yml`

```yaml
env:
  EXTENSIONS_CONFIG_FILE: "extensions-config.json"
  PROJECT_ENV_FILE: ".env"
  UPDATE_VARIANTS: ""
```

## Archivo generado: `extensions-config.json` (ejemplo)

```json
{
  "projectName": "miproyecto",
  "extensionsRoot": ".",
  "paths": {
    "componentsDir": "components/micomponente",
    "pluginsDir": "plugins",
    "modulesSiteDir": "modules/site",
    "modulesAdminDir": "modules/admin",
    "templatesSiteDir": "templates/site",
    "templatesAdminDir": "templates/admin",
    "librariesDir": "libraries",
    "packagesDir": "packages",
    "mediaDir": "media"
  }
}
```

## Resultado en GitHub

Cuando hagas:
```bash
git tag v1.0.0
git push origin v1.0.0
```

GitHub Actions ejecutará automáticamente y creará una release con:

```
Release v1.0.0
├── 📄 Release Notes:
│   miproyecto v1.0.0 - Joomla Extensions Package
│   
│   📦 Extensiones incluidas:
│   - 🔷 com_micomponente (v1.0.0)
│   - 🔌 plg_system_miplugin (v1.0.0)
│   - 🔌 plg_webservices_miapi (v1.0.0)
│   
│   Descargar desde Assets abajo ⬇️
│
├── 📦 com_micomponente.v1.0.0.zip (1.2 MB)
├── 🔌 plg_system_miplugin.v1.0.0.zip (45 KB)
├── 🔌 plg_webservices_miapi.v1.0.0.zip (120 KB)
└── 📋 pkg_miproyecto.v1.0.0.zip (1.5 MB)
```

## Modificar Configuración Después

Si posteriormente añades nuevas extensiones o rutas, edita `extensions-config.json`.
No necesitas tocar la estructura del workflow.

```json
{
  "paths": {
    "componentsDir": "components/micomponente",
    "pluginsDir": "plugins"
  }
}
```

