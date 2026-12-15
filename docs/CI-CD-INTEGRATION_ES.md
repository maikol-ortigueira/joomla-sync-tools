# Guía de Integración CI/CD

Workflow automatizado para creación de releases al hacer push de tags en repositorios de extensiones Joomla (GitHub, GitLab y Gitea), con opción de publicar artefactos en almacenamiento propio.

**[English Guide →](CI-CD-INTEGRATION.md)**

---

## 📋 Tabla de Contenidos

- [Descripción General](#descripción-general)
- [Cómo Funciona](#cómo-funciona)
- [Inicio Rápido](#inicio-rápido)
- [Detalles del Workflow](#detalles-del-workflow)
- [Generación de Notas de Release](#generación-de-notas-de-release)
- [Solución de Problemas](#solución-de-problemas)

---

## 🎯 Descripción General

La integración CI/CD automatiza la creación de releases cuando haces push de un tag a tu repositorio. El workflow:

1. **Empaqueta todas las extensiones Joomla** usando el script de empaquetado
2. **Organiza los archivos** por tipo de extensión (componentes, módulos, plugins, etc.)
3. **Publica artefactos en el destino configurado** (release del proveedor o storage propio)
4. **Adjunta todos los archivos ZIP** al release
5. **Genera notas de release** automáticamente con información de versiones
6. **Opcionalmente registra múltiples variantes de actualización** (por ejemplo `free` y `pro`)

---

## 🔄 Cómo Funciona

### Disparar un Release

Simplemente haz push de un tag a tu repositorio:

```bash
git tag v1.2.0
git push origin v1.2.0
```

### Workflow Automático

Cuando se hace push de un tag:

1. El motor CI dispara el workflow/pipeline de release
2. Se descarga el repositorio con todo el historial
3. Se configura el entorno Node.js con dependencias cacheadas
4. Se ejecuta el comando `npm run package` generando archivos ZIP
5. El script `publish-release.js` publica los artefactos en el destino configurado
6. Se adjuntan todos los archivos ZIP generados al release (si aplica)
7. Se generan automáticamente las notas del release

### Estructura del Release

Los releases se organizan por tipo de extensión y contexto (cuando aplica):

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

Si hay `variants` habilitadas, la salida se separa por variante:

```
releases/
├── free/
│   └── ...
└── pro/
    └── ...
```

---

## 🚀 Inicio Rápido

### Requisitos Previos

- Repositorio con CI configurado (GitHub/GitLab/Gitea) y joomla-sync-tools
- `extensions-config.json` en la raíz del repositorio (o ruta personalizada en el workflow)
- Archivo `.env` con `JOOMLA_ROOT` para ejecución local (CI lo genera en runtime)
- Archivos de manifiesto válidos para todas las extensiones
- Secretos del repositorio configurados (opcional para GitHub Actions)

### Convención de Nombres para Tags

Usa versionado semántico para los tags:

```
v1.0.0      (Mayor.Menor.Parche)
v2.1.0
v1.0.0-rc.1  (Candidato a release)
```

El nombre del tag se usará como nombre del release en el proveedor configurado.

### Estabilidad del servidor de actualizaciones

Al registrar un release con `register-update-release.js`, la estabilidad de Joomla se detecta automáticamente a partir del tag:

| Tag | Estabilidad |
|-----|-------------|
| `v1.2.3` | `stable` |
| `v1.2.3-rc.1` | `rc` |
| `v1.2.3-beta.1` | `beta` |
| `v1.2.3-alpha.1` | `alpha` |
| `v1.2.3-dev.1` | `dev` |

Configura `UPDATE_STABILITY` solo como override manual. Consulta la [Guía de Tags y Estabilidad](TAG-VERSIONING-GUIDE.md).

Mantén un `changelog.md` junto al manifiesto de cada extensión. Pasa
`PROJECT_WORKSPACE` al registrador de releases; los prerreleases reutilizan las
notas de la versión base salvo que exista una sección específica. Consulta la
[Guía de Changelog](CHANGELOG-GUIDE.md).

Guarda la configuración no sensible del update server en `release-config.json`
por extensión. Mantén únicamente secretos en GitHub Secrets. Consulta
[Configuración de release por extensión](EXTENSION-RELEASE-CONFIG.md).

`register-update-release.js` limita la búsqueda de `release-config.json`
usando `extensions-config.json` (`extensionsRoot` + rutas de extensiones).

### Configuración Manual

Plantillas disponibles:

- GitHub Actions: `templates/release.yml.template` → `.github/workflows/release.yml`
- GitLab CI: `templates/gitlab-ci.template.yml` → `.gitlab-ci.yml`
- Gitea Actions: `templates/gitea-release.yml.template` → `.gitea/workflows/release.yml`

Para publicar en storage propio, usa:

- `RELEASE_PROVIDER=custom`
- `CUSTOM_STORAGE_UPLOAD_BASE_URL`
- `CUSTOM_STORAGE_PUBLIC_BASE_URL`
- `CUSTOM_STORAGE_TOKEN` (opcional)

---

## 📋 Detalles del Workflow

### Ubicación del Archivo de Workflow

Depende del proveedor CI:

- GitHub Actions: `.github/workflows/release.yml`
- GitLab CI: `.gitlab-ci.yml`
- Gitea Actions: `.gitea/workflows/release.yml`

### Disparadores del Workflow

El workflow/pipeline se ejecuta cuando:
- **Se hace push de un tag**: Cualquier tag que coincida con el patrón `v*` (ej: `v1.0.0`)

### Pasos del Workflow

1. **Checkout**: Clona el repositorio con historial completo
2. **Setup Node.js**: Instala Node.js 22
3. **Instalar Dependencias**: Ejecuta `npm install --production`
4. **Empaquetar Extensiones**: Ejecuta `npm run package` para generar ZIPs
5. **Publicar Release**: Ejecuta `publish-release.js` para publicar en GitHub/GitLab/Gitea/custom-storage
   y generar `releases/published-artifacts.json`
6. **Registrar release(s) en update server**:
   - Modo legacy: un registro
   - Modo variantes: iteración sobre `UPDATE_VARIANTS` (CSV, ej. `free,pro`)
   - Si existe `releases/published-artifacts.json`, `register-update-release.js` usa
     esas URLs de descarga (sin depender de assets de GitHub)
7. **Cargar Artefactos**: En caso de fallo, carga los logs para debugging

### Nota operativa de despliegue (obligatoria para storage propio)

Si vas a registrar releases desde `releases/published-artifacts.json` (URLs externas),
primero aplica la migración de base de datos y reinicia el update server:

```bash
# Local
DATABASE_URL=postgres://... npm run update-server:migrate

# Docker
docker compose -f docker-compose.update-server.yml --profile tools run --rm migrate
docker compose -f docker-compose.update-server.yml restart update-server
```

### Permisos

El workflow requiere:
- `contents: write` - Para crear releases y hacer push de commits
- `repository-projects: read` - Para leer proyectos del repositorio (opcional)

Estos permisos están configurados en el archivo del workflow y no requieren configuración adicional.

---

## 🎨 Generación de Notas de Release

### Generación Automática de Notas

Las notas de release se generan automáticamente e incluyen:

- **Título del release** y nombre del tag
- **Fecha del release** en formato ISO
- **Extensiones Incluidas** con información de versión
- **Sección de Descargas** organizada por tipo de extensión
- **Tamaños de archivo** para cada ZIP

### Ejemplo de Notas Generadas

```markdown
# Release v1.2.0

Publicado el 2024-12-15

## Extensiones Incluidas

- **My Component** (componente) v1.0.0
- **My Module** (módulo) v1.5.0
- **My Plugin** (plugin) v2.0.0

## Descargas Disponibles

### Componentes

- components/com_mycomponent.v1.0.0.zip (256.42 KB)

### Módulos

- modules/mod_mymodule.v1.5.0.zip (128.15 KB)

### Plugins

- plugins/plg_system_myplugin.v2.0.0.zip (64.78 KB)
```

### Personalizar Notas

Para personalizar las notas del release:

1. Edita la función `generateReleaseNotes()` en `lib/release/release-notes.js`
2. Modifica el formato de las notas o agrega información personalizada
3. Prueba con un push de tag para verificar los cambios

---

## 🔧 Configuración

### Variables de Entorno

El workflow automáticamente configura estas variables de entorno:

| Variable | Fuente | Propósito |
|----------|--------|-----------|
| `GITHUB_TOKEN` | Secretos de GitHub | Autenticación con GitHub API |
| `GITHUB_REPOSITORY` | Contexto de GitHub | Identificador del repositorio (owner/repo) |
| `GITHUB_REF` | Contexto de GitHub | Referencia siendo pusheada (refs/tags/v1.0.0) |
| `GITHUB_WORKSPACE` | Contexto de GitHub | Ruta del directorio de trabajo |

Variables opcionales para variantes:

| Variable | Propósito |
|----------|-----------|
| `UPDATE_VARIANTS` | Variantes separadas por coma a registrar (`free,pro`) |
| `UPDATE_VARIANT` | Variante única explícita (usada por invocación) |

Cuando se define `UPDATE_VARIANT`, `register-update-release.js` resuelve
`UPDATES_CONFIG_FILE` desde `extensions-config.json -> variants.<name>.releaseConfigFile`
salvo que `UPDATES_CONFIG_FILE` ya esté definido.

### Configuración del Proyecto

Asegúrate de que el `.env` del proyecto incluya al menos:

```env
JOOMLA_ROOT=/path/to/joomla
```

`PROJECT_NAME`, rutas de extensiones y secciones habilitadas deben definirse en
`extensions-config.json`.

---

## ✅ Probar el Workflow

### Prueba Local

Puedes probar el empaquetado localmente:

```bash
npm run package
```

Esto ejecuta el mismo comando de empaquetado que el workflow sin crear un release en GitHub.

### Prueba de Pre-release

Para probar sin crear un release en producción:

1. Haz push de un tag a una rama de desarrollo
2. Crea un release draft manualmente
3. Verifica la salida del empaquetado
4. Elimina el release draft
5. Haz push del tag de producción cuando esté listo

### Estado del Workflow

Monitorea la ejecución del workflow:

1. Ve a la pestaña Actions del repositorio GitHub
2. Haz clic en el workflow "Create Release"
3. Mira las ejecuciones recientes del workflow
4. Haz clic en una ejecución para ver los logs
5. Cada paso muestra el estado de éxito/fallo

---

## 🐛 Solución de Problemas

### El Workflow Falla en el Paso de Empaquetado

**Problema**: El comando `npm run package` falla

**Soluciones**:
1. Verifica la configuración `.env` localmente: `npm run package`
2. Comprueba que todos los manifiestos de extensiones sean XML válido
3. Asegúrate de que las rutas en `.env` sean correctas y accesibles
4. Revisa los logs del workflow para mensajes de error detallados

### Sin Archivos Adjuntos al Release

**Problema**: Se crea el release pero no se adjuntan archivos ZIP

**Soluciones**:
1. Verifica que el directorio `releases/` exista
2. Comprueba que el empaquetado se completó exitosamente
3. Verifica que el nombre de los archivos sigue el patrón esperado (ej: `com_name.vX.X.X.zip`)
4. Revisa los logs en la ejecución del workflow

### Release No Se Crea

**Problema**: El workflow se ejecuta pero el release no se crea en GitHub

**Soluciones**:
1. Verifica que `GITHUB_TOKEN` tenga los permisos adecuados
2. Comprueba que el tag coincida con el patrón `v*`
3. Revisa los logs del workflow para errores de GitHub API
4. Asegúrate de que el tag se hizo push correctamente: `git push origin v1.0.0`

### Límite de Tasa de GitHub API

**Problema**: Error "API rate limit exceeded"

**Soluciones**:
1. Espera a que se reinicie el límite de tasa (generalmente 1 hora)
2. Usa un Token de Acceso Personal con límites más altos (opcional)
3. Agrupa los releases para evitar llamadas frecuentes a la API

### Errores de Permisos del Workflow

**Problema**: Error "Resource not accessible by integration"

**Soluciones**:
1. Verifica las reglas de protección de ramas del repositorio
2. Verifica los permisos del workflow en `.github/workflows/release.yml`
3. Asegúrate de que el alcance de `GITHUB_TOKEN` incluya releases
4. Contacta al administrador del repositorio si es necesario

---

## 📚 Recursos Adicionales

- [Documentación de GitHub Actions](https://docs.github.com/es/actions)
- [GitHub Releases API](https://docs.github.com/es/rest/releases)
- [Versionado Semántico](https://semver.org/lang/es/)
- [Desarrollo de Extensiones Joomla](https://docs.joomla.org/Extending_Joomla)

---

## 💡 Consejos y Mejores Prácticas

### Gestión de Versiones

- Mantén números de versión sincronizados en:
  - Manifiestos de extensiones
  - Manifiesto del paquete
  - Tags de Git
- Usa versionado semántico para consistencia
- Documenta cambios significativos en las notas del release

### Workflow de Release

1. Actualiza todos los números de versión antes de crear un tag
2. Actualiza los archivos de manifiesto con las versiones más recientes
3. Crea un tag localmente: `git tag v1.0.0`
4. Haz push del tag para disparar el workflow: `git push origin v1.0.0`
5. Monitorea el workflow en GitHub Actions
6. Verifica que el release aparezca en GitHub

### Mantenimiento

- Revisa regularmente los logs del workflow para problemas
- Actualiza la versión de Node.js en el workflow según sea necesario
- Mantén las dependencias actualizadas con `npm update`
- Archiva releases antiguos si el repositorio se hace muy grande

---

**Última actualización**: 2024-12-09
