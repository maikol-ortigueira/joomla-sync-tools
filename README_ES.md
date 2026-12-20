# Joomla Sync Tools

Sistema profesional y reutilizable para sincronización de archivos y empaquetado de extensiones Joomla durante el desarrollo.

**📖 Documentation available in:** [English (README.md)](README.md)

---

## 🎯 Características

- 🔄 **Sincronización en tiempo real** (Watch-Sync Mode) - Detecta y sincroniza cambios automáticamente
- 📋 **Modo copia única** (Copy Mode) - Sincronización única de archivos
- 🔗 **Enlaces simbólicos** (Symlinks Mode) - Crea enlaces a carpetas de desarrollo
- 📦 **Empaquetado automático** de extensiones
  - Crea archivos ZIP listos para instalar automáticamente
  - Extrae versiones del manifest automáticamente
  - Compatible con Joomla 3.x, 4.x y 5.x
  - Actualización automática de fecha en el manifest
  - Staging opcional de variantes Free/Pro desde un único repositorio
- 🌐 **Soporte completo** para:
  - Componentes
  - Módulos (Frontend & Backend)
  - Plantillas (Frontend & Backend)
  - Plugins (Todos los grupos)
  - Librerías
  - Paquetes
  - Media/Assets
- ⚙️ **Configuración flexible** - Reutilizable en múltiples proyectos
- 📊 **Logs coloreados y detallados**
- 🛡️ **Validación robusta** de configuración
- 🌐 **Servidor de actualizaciones Joomla** con feeds públicos, assets privados protegidos, licencias y PostgreSQL

---

## 📋 Tabla de Contenidos

- [Inicio Rápido](#inicio-rápido)
- [Instalación](#instalación)
- [Uso Básico](#uso-básico)
- [Documentación](#documentación)
- [Requisitos](#requisitos)
- [Licencia](#licencia)

---

## 🚀 Inicio Rápido

### 1. Instalar el sistema

```bash
cd /ruta/a/joomla-sync-tools
npm install
```

### 2. Configurar tu proyecto

Copiar las plantillas a tu proyecto Joomla:

```bash
cp /ruta/a/joomla-sync-tools/templates/.env.project-template /tu/proyecto/.env
cp /ruta/a/joomla-sync-tools/templates/extensions-config.template.json /tu/proyecto/extensions-config.json
cp /ruta/a/joomla-sync-tools/templates/release-config.template.json /tu/proyecto/packages/tu_paquete/release-config.json
```

Editar `.env` solo con tu ruta local de Joomla:

```env
JOOMLA_ROOT=/ruta/a/tu/joomla
```

Editar `extensions-config.json` con la estructura de extensiones (rutas,
elementos habilitados y opciones de empaquetado/sync).

### 3. Ejecutar sincronización

Desde la carpeta de `joomla-sync-tools`:

```bash
npm run sync
```

`sync.js` carga la configuración del sistema desde `joomla-sync-tools/.env`
(incluyendo `PROJECT_PATH`). Si necesitas cambiar de proyecto, usa
`./scripts/switch-project.sh` y vuelve a ejecutar `npm run sync`.

El sistema vigilará cambios y los sincronizará en tiempo real.

> **Nota:** actualmente `sync`/`watch-sync` no aplica `variants` (`free`/`pro`).
> La sincronización en tiempo real funciona sobre la configuración base del
> proyecto (sin staging por variante). Las variantes se aplican en empaquetado.

---

## 📦 Instalación

### Requisitos

- **Node.js:** 20.0.0 o superior
- **npm:** 6.0.0 o superior
- **Sistema operativo:** Linux, macOS o Windows (con WSL)

### Instalación Completa

1. Clonar o descargar el repositorio:

```bash
git clone https://github.com/tuusuario/joomla-sync-tools.git
cd joomla-sync-tools
```

2. Instalar dependencias:

```bash
npm install
```

3. Crear la configuración del proyecto (ver [Uso Básico](#uso-básico))

---

## 🔧 Uso Básico

### Estructura del Archivo de Configuración

`extensions-config.json` contiene la configuración de estructura del proyecto y
de empaquetado/sincronización. `.env` se usa solo para `JOOMLA_ROOT`.

```json
{
  "projectName": "miextension",
  "extensionsRoot": ".",
  "paths": {
    "componentsDir": "components/miextension",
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

### Comandos Disponibles

**Iniciar sincronización:**

```bash
npm run sync
```

**Empaquetar extensión (crea ZIP):**

```bash
npm run package
```

**Cambiar entre proyectos:**

```bash
./scripts/switch-project.sh
```

---

## 📚 Documentación

Documentación detallada de cada característica:

- **[Guía de Sincronización](docs/SYNC_ES.md)** - Guía completa de modos de sincronización y configuración
- **[Guía de Empaquetado](docs/PACKAGING_ES.md)** - Cómo empaquetar y versionear tus extensiones
- **[Guía de Integración CI/CD](docs/CI-CD-INTEGRATION_ES.md)** - Automatiza la creación de releases con GitHub Actions
- **[Servidor de actualizaciones Joomla](docs/UPDATE_SERVER.md)** - Despliegue Docker, feeds, licencias y descargas privadas
- **[Guía de Changelog de Joomla](docs/CHANGELOG-GUIDE.md)** - Changelogs Markdown por extensión y feeds XML
- **[Configuración de extensiones](docs/EXTENSIONS-CONFIG.md)** - Rutas de extensiones y valores por defecto de sync/empaquetado
- **[Configuración de release por extensión](docs/EXTENSION-RELEASE-CONFIG.md)** - Metadatos de release no sensibles por extensión
- **[Ejemplos de Configuración](examples/CONFIGURATION_EXAMPLES.md)** - Ejemplos de configuración del mundo real
- **[Integración con VS Code](docs/VS_CODE_INTEGRATION.md)** - Consejos para usar con VS Code

---

## 🔄 Modos de Sincronización

### Modo Watch-Sync (Recomendado)

Vigila tus carpetas de desarrollo y sincroniza automáticamente los cambios a Joomla:

```bash
SYNC_MODE=watch-sync
npm run sync
```

### Modo Copy

Realiza una copia única de tus archivos:

```bash
SYNC_MODE=copy
npm run sync
```

### Modo Symlinks

Crea enlaces simbólicos en lugar de copiar archivos:

```bash
SYNC_MODE=symlinks
npm run sync
```

---

## 📦 Empaquetado de Extensiones

El sistema de empaquetado crea archivos ZIP listos para instalar con versionado automático:

```bash
npm run package
```

**Características:**

- Extracción automática de versiones del manifest
- Salida organizada por tipo de extensión (components/, plugins/system/, etc.)
- Actualización automática de fecha en el manifest
- Soporte para todos los tipos de extensiones de Joomla

Para instrucciones detalladas de empaquetado, ver [Guía de Empaquetado](docs/PACKAGING_ES.md).

---

## 🤝 Contribuciones

¡Las contribuciones son bienvenidas! Siéntete libre de enviar un Pull Request.

---

## 📄 Licencia

Este proyecto está licenciado bajo la Licencia Pública General de GNU v2 o posterior - ver el archivo [LICENSE](LICENSE) para más detalles.

---

## 💬 Soporte

Para problemas, preguntas o solicitudes de características, abre un issue en GitHub.

---

**Hecho con ❤️ para desarrolladores de Joomla**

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

El workflow centraliza solo variables de runtime en `env`:

```yaml
env:
  EXTENSIONS_CONFIG_FILE: "extensions-config.json"
  PROJECT_ENV_FILE: ".env"
  UPDATE_VARIANTS: "" # opcional: "free,pro"
```

La definición de extensiones (componentes, plugins, paquetes, etc.) ya no vive
en variables del workflow: se obtiene desde `extensions-config.json`.
Cuando añadas nuevas extensiones, actualiza `extensions-config.json`.

### Estabilidad de releases de actualización

El registrador del servidor de actualizaciones detecta automáticamente la estabilidad de Joomla a partir del tag Git:

```text
v1.2.3          -> stable
v1.2.3-rc.1     -> rc
v1.2.3-beta.1   -> beta
v1.2.3-alpha.1  -> alpha
v1.2.3-dev.1    -> dev
```

Usa `UPDATE_STABILITY` solo cuando se necesite sobrescribir manualmente la detección. Consulta la [Guía de Tags y Estabilidad](docs/TAG-VERSIONING-GUIDE.md).

### Ver Documentación Completa

- 📖 [CI-CD-SETUP.md](docs/CI-CD-SETUP.md) - Inglés
- 📖 [CI-CD-SETUP_ES.md](docs/CI-CD-SETUP_ES.md) - Español
- 📖 [EJEMPLO-SETUP.md](docs/EJEMPLO-SETUP.md) - Ejemplo práctico

---
