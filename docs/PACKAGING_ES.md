# Guía de Empaquetado

Guía completa para empaquetar extensiones Joomla con versionado automático y actualización de manifest.

**[Guide in English →](PACKAGING.md)**

---

## 📋 Tabla de Contenidos

- [Descripción General](#descripción-general)
- [Inicio Rápido](#inicio-rápido)
- [Tipos de Extensiones](#tipos-de-extensiones)
- [Versionado Automático](#versionado-automático)
- [Actualización de Manifest](#actualización-de-manifest)
- [Estructura de Paquetes](#estructura-de-paquetes)
- [Solución de Problemas](#solución-de-problemas)

---

## 🎯 Descripción General

El sistema de empaquetado crea archivos ZIP instalables para extensiones Joomla con estas características:

- 📦 **Creación automática de ZIP** - Empaqueta todos los archivos de extensión
- 🔢 **Extracción de versiones** - Lee versiones de archivos manifest automáticamente
- 📅 **Actualización de manifest** - Actualiza automáticamente el manifest del paquete con últimas versiones
- 📂 **Salida organizada** - Separa ZIPs por tipo de extensión (components/, plugins/system/, etc.)
- ✨ **Sincronización de fecha** - Actualiza la fecha de creación en el manifest automáticamente
- 🔗 **Soporte multi-extensión** - Maneja componentes, módulos, plugins, plantillas, librerías y paquetes
- 📌 **Selección determinista de ZIP** - Si hay múltiples ZIP candidatos, selecciona la versión semántica más alta (o usa fecha de modificación como fallback)
- 📚 **Procesamiento multi-package** - Procesa todos los directorios de paquetes configurados en una sola ejecución

---

## 🚀 Inicio Rápido

### Empaquetado Básico

Crea archivos ZIP instalables desde tu extensión:

```bash
npm run package
```

Esto hará:
1. ✅ Escanear tu proyecto en busca de extensiones
2. ✅ Crear archivos ZIP con nombres correctos
3. ✅ Organizar ZIPs por tipo (components/, plugins/system/, etc.)
4. ✅ Actualizar el manifest del paquete con nuevas versiones
5. ✅ Actualizar la fecha de creación a hoy

### Empaquetado de variantes Free/Pro

Si `extensions-config.json` define `variants` habilitadas, `npm run package`
construye cada variante de forma aislada y escribe los ZIPs en:

```text
releases/<variante>/...
```

Ejemplo:

```text
releases/free/packages/pkg_example-free.v1.2.3.zip
releases/pro/packages/pkg_example-pro.v1.2.3.zip
```

Cada variante se ensambla en staging temporal (`.build/variants/*`) usando
`layers` ordenadas y `excludePatterns` específicas por variante.

### Patrón de desarrollo por variante dentro de una extensión

Cuando Free y Pro comparten la mayor parte de la lógica, organiza el código en
capas y sobrescribe solo lo que cambia:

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

Flujo recomendado:
1. Implementar la lógica común en `shared`.
2. Aplicar restricciones Free en `free` (por ejemplo límites o acciones deshabilitadas).
3. Sobrescribir en `pro` solo los archivos necesarios.
4. Construir ambas variantes con `npm run package`.
5. Verificar resultado en `releases/free/...` y `releases/pro/...`.

#### Ejemplo real de código (`ReportsModel`)

Base compartida:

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

Override Pro (misma ruta/nombre, capa de mayor prioridad):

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

Resultado:
- La variante Free empaqueta la clase de `src/free` (o de `src/shared` si no existe override Free).
- La variante Pro empaqueta la clase de `src/pro` cuando está presente.

### Ubicación de Salida

Por defecto, las extensiones empaquetadas se colocan en:

```
releases/
├── components/
│   └── com_miext.v2.1.0.zip
├── plugins/
│   ├── system/
│   │   └── plg_system_miplugin.v1.0.0.zip
│   └── content/
│       └── plg_content_miplugin.v2.0.0.zip
├── modules/
│   ├── site/
│   │   └── mod_mimodulo.v1.0.0.zip
│   └── admin/
│       └── mod_mimodulo_admin.v1.0.0.zip
└── packages/
    └── pkg_mipaquete.v1.0.0.zip
```

---

## 📦 Tipos de Extensiones

### Componentes

**Nombre del ZIP:** `com_<nombre>.v<version>.zip`

**Ejemplo:** `com_miapp.v2.6.1.zip`

**Estructura de directorio:**
```
components/com_miapp/
├── admin/
├── site/
├── api/
├── media/
└── com_miapp.xml
```

### Plugins

**Nombre del ZIP:** `plg_<grupo>_<nombre>.v<version>.zip`

**Ejemplos:**
- `plg_system_maintenance.v1.0.0.zip`
- `plg_content_myfilter.v2.0.0.zip`
- `plg_webservices_api.v1.5.0.zip`

**Estructura de directorio:**
```
plugins/<grupo>_<nombre>/
├── <grupo>/
│   └── <nombre>/
└── language/
```

### Módulos

**Nombre del ZIP:** `mod_<nombre>.v<version>.zip`

**Ejemplo:** `mod_helpermodulo.v1.0.0.zip`

**Estructura de directorio:**
```
modules/
├── site/
│   └── mod_mimodulo/
│       ├── mod_mimodulo.xml
│       └── language/
└── admin/
    └── mod_mimodulo_admin/
        ├── mod_mimodulo_admin.xml
        └── language/
```

### Plantillas

**Nombre del ZIP:** `<nombre>.v<version>.zip` o `tpl_<nombre>.v<version>.zip`

**Ejemplo:** `miseno.v1.0.0.zip`

**Estructura de directorio:**
```
templates/
├── site/
│   └── miseno/
│       ├── html/
│       ├── css/
│       ├── images/
│       └── template.xml
└── admin/
    └── miseno_admin/
        ├── html/
        ├── css/
        ├── images/
        └── templateDetails.xml
```

### Paquetes

**Nombre del ZIP:** `pkg_<nombre>.v<version>.zip`

**Ejemplo:** `pkg_completo.v1.0.0.zip`

**Estructura de directorio:**
```
packages/pkg_completo/
├── pkg_completo.xml
├── components/
│   └── com_*.zip
├── plugins/
│   └── plg_*.zip
└── modules/
    └── mod_*.zip
```

---

## 🔢 Versionado Automático

### Extracción de Versiones

Las versiones se extraen automáticamente de los manifests de cada extensión.

**Archivo manifest XML:** `<version>2.6.1</version>`

Archivos manifest soportados:
- Componente: `<componente>.xml` o `<componente>.manifest.xml`
- Módulo: `mod_<módulo>.xml` o `mod_<módulo>.manifest.xml`
- Plugin: `<plugin>.xml` o `<plugin>.manifest.xml`
- Plantilla: `template.xml` o `template.manifest.xml`
- Paquete: `pkg_<paquete>.xml` o `pkg_<paquete>.manifest.xml`

### Nombre del ZIP

El sistema crea automáticamente ZIPs correctamente nombrados:

```
Versión en manifest: 2.6.1
Nombre del componente: com_miapp

Resultado: com_miapp.v2.6.1.zip
```

### Uso de Wildcards (`{version}` y `{date}`)

Para autocompletar valores en el manifest durante el empaquetado:

- `<version>{version}</version>` o `<version></version>`
- `<creationDate>{date}</creationDate>` o `<creationDate></creationDate>`

Comportamiento:

1. Si `<version>` ya tiene un valor fijo (ej: `2.6.1`), se usa ese valor.
2. Si hay `{version}` o está vacío, el sistema intenta resolver la versión en este orden:
   - `extensions-config.json` (`version`)
   - `.env` del proyecto (`VERSION`)
   - `git tag` actual
   - variable de entorno `VERSION`
3. Si no puede resolver la versión cuando se requiere `{version}`, el empaquetado falla.
4. `{date}` se reemplaza por la fecha actual (YYYY-MM-DD) cuando está presente o vacío.

### Formato de Versión

Las versiones siguen el formato de versionado semántico:

```
MAYOR.MENOR.PARCHE[.BUILD]

Ejemplos:
- 1.0.0
- 2.6.1
- 3.0.0.1
- 1.0.0-beta
```

---

## 📅 Actualización de Manifest

### Actualizaciones Automáticas

Al empaquetar un package (`pkg_*`), el sistema sincroniza automáticamente el bloque
`<files>` del manifest del package:

1. **Reconstruye entradas `<file>`** con lo generado en `releases/`
2. **Normaliza nombres** a formato base sin versión (`.zip`)
3. **Mantiene metadatos de tipo/contexto** (`type`, `group`, `client`)

> Nota: en el flujo actual no se actualizan automáticamente atributos `version=""`
> ni `<creationDate>` del manifest del package.

### Ejemplo de Actualización de Manifest

**Antes:**
```xml
<extension type="package" method="upgrade">
    <name>PKG_MIAPP</name>
    <files>
        <file id="com_miapp" type="component">cualquier.zip</file>
        <file id="miplugin" type="plugin" group="system">otro.zip</file>
    </files>
</extension>
```

**Después:**
```xml
<extension type="package" method="upgrade">
    <name>PKG_MIAPP</name>
    <files>
        <file type="component" id="com_miapp">com_miapp.zip</file>
        <file type="module" id="mod_mimodulo" client="site">mod_mimodulo.zip</file>
        <file type="plugin" id="plg_system_miplugin" group="system">plg_system_miplugin.zip</file>
    </files>
</extension>
```

---

## 📁 Estructura de Paquete

### Estructura del Proyecto para Empaquetado

Para que el sistema empaquete correctamente tus extensiones:

```
tu-proyecto/
├── components/
│   └── com_miext/
│       ├── admin/
│       ├── site/
│       ├── media/
│       └── com_miext.xml
├── plugins/
│   ├── system/
│   │   └── miplugin/
│   │       ├── miplugin.xml
│   │       └── language/
│   └── content/
│       └── mifiltro/
│           ├── mifiltro.xml
│           └── language/
├── modules/
│   ├── site/
│   │   └── mod_helper/
│   │       └── mod_helper.xml
│   └── admin/
│       └── mod_helper_admin/
│           └── mod_helper_admin.xml
├── templates/
│   ├── site/
│   │   └── mitemplate/
│   │       └── templateDetails.xml
│   └── admin/
│       └── miadmin/
│           └── templateDetails.xml
├── packages/
│   └── pkg_completo/
│       └── pkg_completo.xml
└── releases/  ← Directorio de salida
    ├── components/
    ├── plugins/
    ├── modules/
    ├── templates/
    └── packages/
```

### Configuración

Configuración recomendada: `extensions-config.json` (el `.env` del proyecto se
usa para `JOOMLA_ROOT`).

```json
{
  "extensionsRoot": ".",
  "paths": {
    "componentsDir": "components/com_miapp",
    "pluginsDir": "plugins",
    "modulesSiteDir": "modules/site",
    "modulesAdminDir": "modules/admin",
    "templatesSiteDir": "templates/site",
    "templatesAdminDir": "templates/admin",
    "packagesDir": "packages/pkg_completo"
  },
  "packaging": {
    "outputDir": "releases",
    "useVersion": true
  }
}
```

`.env` del proyecto (mínimo):

```env
JOOMLA_ROOT=/ruta/a/joomla
```

Compatibilidad legacy (`.env` con rutas):

```env
# Rutas del proyecto para empaquetado
COMPONENTS_DIR=components/com_miapp
PLUGINS_DIR=plugins
MODULES_SITE_DIR=modules/site
MODULES_ADMIN_DIR=modules/admin
TEMPLATES_SITE_DIR=templates/site
TEMPLATES_ADMIN_DIR=templates/admin
PACKAGES_DIR=packages/pkg_completo

# Directorio de salida para releases
PACKAGE_OUTPUT_DIR=releases
```

---

## 🔧 Ejemplos de Uso

### Ejemplo 1: Componente Único

`extensions-config.json`:

```json
{
  "paths": {
    "componentsDir": "components/com_miapp"
  },
  "enabled": {
    "components": ["com_miapp"],
    "modules": { "site": [], "admin": [] },
    "plugins": false,
    "templates": { "site": [], "admin": [] },
    "packages": []
  }
}
```

```bash
# Ejecutar empaquetado
npm run package

# Resultado:
# releases/components/com_miapp.v2.6.1.zip
```

### Ejemplo 2: Paquete Componente + Plugins

`extensions-config.json`:

```json
{
  "paths": {
    "componentsDir": "components/com_miapp",
    "pluginsDir": "plugins"
  },
  "enabled": {
    "components": ["com_miapp"],
    "plugins": { "system": ["helper"] }
  }
}
```

```bash
# Ejecutar empaquetado
npm run package

# Resultado:
# releases/components/com_miapp.v2.6.1.zip
# releases/plugins/system/plg_system_helper.v1.0.0.zip
```

### Ejemplo 3: Paquete Completo con Auto-Actualización

`extensions-config.json`:

```json
{
  "paths": {
    "componentsDir": "components/com_miapp",
    "pluginsDir": "plugins",
    "packagesDir": "packages"
  },
  "enabled": {
    "components": ["com_miapp"],
    "plugins": { "system": ["helper"] },
    "packages": ["pkg_completo"]
  }
}
```

```bash
# Ejecutar empaquetado
npm run package

# Resultado:
# - Todas las extensiones empaquetadas
# - releases/pkg_completo.v1.0.0.zip creado
# - Manifest del package sincronizado (bloque <files> normalizado)
```

---

## 🐛 Solución de Problemas

### No se crean ZIPs

**Problema:** Ejecutar `npm run package` no crea ningún archivo

**Verifica:**
1. Verifica que JOOMLA_ROOT existe:
   ```bash
   ls $JOOMLA_ROOT
   ```

2. Verifica que los directorios de extensión existen:
   ```bash
   ls -la components/com_miext/
   ls -la plugins/system_miplugin/
   ```

3. Verifica que `extensions-config.json` tenga rutas y `enabled` correctos:
   ```bash
   grep -n "componentsDir\\|pluginsDir\\|packagesDir\\|enabled" extensions-config.json
   ```

4. Habilita logging de depuración:
   ```env
   LOG_LEVEL=debug
   ```

### Nombres incorrectos de ZIP

**Problema:** Los archivos ZIP tienen formato de nombre incorrecto

**Solución:**
1. Verifica que existen archivos manifest y se pueden leer:
   ```bash
   ls components/com_miext/com_miext.xml
   ```

2. Verifica el formato de versión en manifest:
   ```bash
   grep "<version>" components/com_miext/com_miext.xml
   ```

3. Verifica que el path de la extensión coincide con `extensions-config.json`:
   ```bash
   grep -n "componentsDir" extensions-config.json
   ```

> Compatibilidad legacy: si usas `.env` con rutas antiguas, revisa `COMPONENTS_DIR`.

### El manifest no se actualiza

**Problema:** El manifest del paquete no se actualiza

**Solución:**
1. Verifica que el archivo `pkg_*.xml` existe dentro del directorio del package:
   ```bash
   ls -la packages/pkg_completo/pkg_completo.xml
   ```

2. Verifica permisos:
   ```bash
   chmod 644 packages/pkg_completo/pkg_completo.xml
   ```

### Versión no extraída correctamente

**Problema:** La versión en manifest no coincide con el nombre del archivo ZIP

**Solución:**
1. Verifica el formato de versión en manifest:
   ```xml
   <version>2.6.1</version>
   ```
   La versión debe ser: `MAYOR.MENOR.PARCHE`

2. Verifica que no hay espacios extras:
   ```bash
   grep -n "version" tu-manifest.xml
   # Debe mostrar: <version>2.6.1</version>
   # No: <version> 2.6.1 </version>
   ```

---

## 📊 Ejemplo de Salida

El empaquetado exitoso produce esta salida:

```
============================================================
JOOMLA EXTENSION PACKAGER v1.0.0
============================================================

[14:32:10] ℹ Empaquetando: com_miapp (v2.6.1) [component]
[14:32:12] ✓ Paquete creado: com_miapp.v2.6.1.zip (~1618 archivos, 6.18 MB)
[14:32:12] ℹ Empaquetando: plg_system_helper (v1.0.0) [plugin]
[14:32:12] ✓ Paquete creado: plg_system_helper.v1.0.0.zip (~12 archivos, 25 KB)
[14:32:12] ✓ Empaquetado completado: 2 éxito, 0 errores

============================================================
Actualizando manifests de package
============================================================

[14:32:12] ℹ Manifest: packages/pkg_completo/pkg_completo.xml
[14:32:12] ✓ ✓ Entradas sincronizadas: 2
```

---

## 🚀 Características Avanzadas

### Empaquetado por Lotes

Empaqueta todas las extensiones de una vez:

`extensions-config.json`:

```json
{
  "enabled": {
    "components": true,
    "modules": { "site": true, "admin": true },
    "plugins": true,
    "templates": { "site": true, "admin": true },
    "libraries": true,
    "packages": true
  }
}
```

```bash
# Ejecutar una vez
npm run package

# Todas las extensiones empaquetadas en una operación
```

### Organización de Salida

Los ZIPs se organizan automáticamente:

```
releases/
├── components/           ← Todos los ZIPs de componentes
├── modules/              ← Todos los ZIPs de módulos
├── plugins/
│   ├── system/           ← Plugins del sistema
│   ├── content/          ← Plugins de contenido
│   └── ...
├── templates/            ← Todos los ZIPs de plantillas
├── libraries/            ← Todos los ZIPs de librerías
└── packages/             ← Todos los ZIPs de paquetes
```

---

## 💡 Consejos

1. **Mantén manifests actualizados** - La versión en el manifest determina el nombre del ZIP
2. **Usa versionado semántico** - Facilita el seguimiento de versiones
3. **Prueba ZIPs antes de distribuir** - Instala en Joomla de prueba
4. **Automatiza empaquetado** - Ejecuta antes de cada release
5. **Mantén ZIPs antiguos** - Útil para historial de versiones
6. **Actualiza manifest del paquete** - Mantiene paquetes sincronizados con versiones de componentes

---

**Ver también:** [Guía de Sincronización](SYNC_ES.md) | [README Principal](../README_ES.md)
