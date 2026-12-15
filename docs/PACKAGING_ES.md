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
│   └── mod_mimodulo.v1.0.0.zip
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
modules/mod_mimodulo/
├── admin/
├── site/
└── language/
```

### Plantillas

**Nombre del ZIP:** `<nombre>.v<version>.zip` o `tpl_<nombre>.v<version>.zip`

**Ejemplo:** `miseno.v1.0.0.zip`

**Estructura de directorio:**
```
templates/miseno/
├── html/
├── css/
├── images/
└── template.xml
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

Las versiones se extraen automáticamente de los archivos manifest. El sistema busca:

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

Al empaquetar un paquete/conjunto, el sistema actualiza automáticamente:

1. **Nombres de archivos** - Usa nombres de ZIP normalizados
2. **Atributos de versión** - Actualiza atributos `version=""`
3. **Fecha de creación** - Actualiza `<creationDate>` a hoy

### Ejemplo de Actualización de Manifest

**Antes:**
```xml
<extension type="package" method="upgrade">
    <name>PKG_MIAPP</name>
    <creationDate>2026-06-06</creationDate>
    <files>
        <file id="com_miapp" type="component">old_component.zip</file>
        <file id="miplugin" type="plugin" group="system">old_plugin.zip</file>
    </files>
</extension>
```

**Después:**
```xml
<extension type="package" method="upgrade">
    <name>PKG_MIAPP</name>
    <creationDate>2026-12-09</creationDate>
    <files>
        <file id="com_miapp" type="component" version="2.6.1">com_miapp.v2.6.1.zip</file>
        <file id="miplugin" type="plugin" group="system" version="1.0.0">plg_system_miplugin.v1.0.0.zip</file>
    </files>
</extension>
```

### Lógica de Matching

El sistema usa matching inteligente para asociar ZIPs con entradas del manifest:

1. ✅ Coincidencia exacta de ID (máxima prioridad)
2. ✅ Validación de prefijo (com_, plg_[grupo]_, mod_, etc.)
3. ✅ Validación de grupo (para plugins)
4. ✅ Coincidencia semántica (partes del componente coincidiendo)

Esto garantiza el matching correcto incluso con esquemas de nombres complejos.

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
│   ├── system_miplugin/
│   │   ├── system/
│   │   │   └── miplugin/
│   │   └── miplugin.xml
│   └── content_filter/
│       ├── content/
│       │   └── filter/
│       └── filter.xml
├── modules/
│   └── mod_helper/
│       ├── admin/
│       ├── site/
│       └── mod_helper.xml
├── packages/
│   └── pkg_completo/
│       └── pkg_completo.xml
└── releases/  ← Directorio de salida
    ├── components/
    ├── plugins/
    ├── modules/
    └── packages/
```

### Configuración

El empaquetado se configura en `.env`:

```env
# Rutas del proyecto para empaquetado
COMPONENTS_DIR=components/com_miapp
PLUGINS_DIR=plugins/system_miplugin
MODULES_DIR=modules/mod_helper
PACKAGES_DIR=packages/pkg_completo

# Manifest del paquete (para actualizaciones de paquete)
PACKAGE_MANIFEST=packages/pkg_completo/pkg_completo.xml

# Directorio de salida para releases
RELEASES_DIR=releases
```

---

## 🔧 Ejemplos de Uso

### Ejemplo 1: Componente Único

```bash
# .env configurado para un único componente
COMPONENTS_DIR=components/com_miapp
COMPONENTS_ENABLED=true
MODULES_ENABLED=false
PLUGINS_ENABLED=false

# Ejecutar empaquetado
npm run package

# Resultado:
# releases/components/com_miapp.v2.6.1.zip
```

### Ejemplo 2: Paquete Componente + Plugins

```bash
# .env configurado para múltiples extensiones
COMPONENTS_DIR=components/com_miapp
COMPONENTS_ENABLED=true

PLUGINS_DIR=plugins/system_helper
PLUGINS_GROUP=system
PLUGINS_ENABLED=true

# Ejecutar empaquetado
npm run package

# Resultado:
# releases/components/com_miapp.v2.6.1.zip
# releases/plugins/system/plg_system_helper.v1.0.0.zip
```

### Ejemplo 3: Paquete Completo con Auto-Actualización

```bash
# .env configurado para paquete
PACKAGES_DIR=packages/pkg_completo
PACKAGES_ENABLED=true

COMPONENTS_DIR=components/com_miapp
COMPONENTS_ENABLED=true

PLUGINS_DIR=plugins/system_helper
PLUGINS_ENABLED=true

PACKAGE_MANIFEST=packages/pkg_completo/pkg_completo.xml

# Ejecutar empaquetado
npm run package

# Resultado:
# - Todas las extensiones empaquetadas
# - releases/pkg_completo.v1.0.0.zip creado
# - Manifest actualizado con nuevos nombres de ZIP y versiones
# - Fecha de creación actualizada a hoy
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

3. Habilita logging de depuración:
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

3. Verifica que el directorio de extensión coincide con la configuración:
   ```env
   COMPONENTS_DIR=components/com_miext  # Debe coincidir con el directorio actual
   ```

### El manifest no se actualiza

**Problema:** El manifest del paquete no se actualiza

**Solución:**
1. Asegúrate de que PACKAGE_MANIFEST está configurado:
   ```env
   PACKAGE_MANIFEST=packages/pkg_completo/pkg_completo.xml
   ```

2. Verifica que el archivo manifest existe y se puede leer:
   ```bash
   ls -la packages/pkg_completo/pkg_completo.xml
   ```

3. Verifica permisos:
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
Actualizando manifest del paquete
============================================================

[14:32:12] ℹ   📅 Fecha de creación: 2026-06-06 → 2026-12-09
[14:32:12] ✓ ✓ Manifest actualizado correctamente
```

---

## 🚀 Características Avanzadas

### Empaquetado por Lotes

Empaqueta todas las extensiones de una vez:

```bash
# Configurar todas las extensiones en .env
COMPONENTS_ENABLED=true
MODULES_ENABLED=true
PLUGINS_ENABLED=true
TEMPLATES_ENABLED=true
PACKAGES_ENABLED=true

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
