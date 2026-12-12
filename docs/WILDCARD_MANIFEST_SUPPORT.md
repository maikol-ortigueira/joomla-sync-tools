# Soporte de Wildcards en Manifiestos

## Descripción

Se ha añadido soporte para usar wildcards en los archivos de manifiesto XML de las extensiones. Esto permite actualizar automáticamente la fecha de creación y la versión durante el empaquetado.

## Wildcards Soportados

### 1. `{date}` en `<creationDate>`

**Comportamiento:**
- Si `<creationDate>` está vacío (`</creationDate>`) o contiene `{date}`, se reemplaza con la fecha actual en formato `YYYY-MM-DD`
- Si contiene otro valor, se mantiene sin cambios

**Ejemplos:**

```xml
<!-- Antes (vacío) -->
<creationDate></creationDate>

<!-- Después (se rellena con fecha actual) -->
<creationDate>2026-12-12</creationDate>
```

```xml
<!-- Antes (con wildcard) -->
<creationDate>{date}</creationDate>

<!-- Después (se rellena con fecha actual) -->
<creationDate>2026-12-12</creationDate>
```

```xml
<!-- Antes (valor específico) -->
<creationDate>junio 2025</creationDate>

<!-- Después (SIN cambios) -->
<creationDate>junio 2025</creationDate>
```

### 2. `{version}` en `<version>`

**Comportamiento:**
- Si `<version>` contiene `{version}` o está vacío, se reemplaza usando la versión de este orden de precedencia:
  1. **Archivo `.env` del Proyecto** (ej: `VERSION=1.7.0`)
  2. **Git Tag** (ej: `v1.0.0` → `1.0.0`)
  3. **Variable de entorno `VERSION`**
  4. Si ninguna de las anteriores existe, se genera un error y se aborta el empaquetado
- Si contiene otro valor, se mantiene sin cambios

**Ejemplos:**

```xml
<!-- Antes (con wildcard) -->
<version>{version}</version>

<!-- Después (si existe versión) -->
<version>1.6.9</version>

<!-- O error si NO existe versión -->
Error: Manifest tiene wildcard {version} o está vacío, pero no hay versión disponible
```

```xml
<!-- Antes (vacío) -->
<version></version>

<!-- Después (si existe versión) -->
<version>1.6.9</version>

<!-- O error si NO existe versión -->
Error: Manifest tiene wildcard {version} o está vacío, pero no hay versión disponible
```

```xml
<!-- Antes (valor específico) -->
<version>1.6.9</version>

<!-- Después (SIN cambios) -->
<version>1.6.9</version>
```

## Resolución de Versión

La versión se resuelve en el siguiente orden de precedencia:

1. **Archivo `.env` del Proyecto**: Si existe `.env` en la raíz del proyecto con la variable `VERSION`, se usa ese valor
2. **Git Tag**: Si el empaquetado se ejecuta en un commit que tiene un tag (ej: `v1.0.0`), se usa ese tag sin el prefijo "v"
3. **Variable de Entorno**: Si existe la variable `VERSION` en el entorno del sistema, se usa ese valor
4. **Error**: Si ninguna de las anteriores existe y el manifiesto requiere versión, se genera error

### Ejemplos de Resolución

```bash
# Escenario 1: .env del proyecto contiene VERSION=1.7.0
$ cat joomla_extensions/.env | grep VERSION
VERSION=1.7.0

# Resultado: version = 1.7.0 ✓ (se usa primero)

# Escenario 2: Sin .env del proyecto, pero con git tag v1.6.9
$ git describe --tags --exact-match HEAD
v1.6.9

# Resultado: version = 1.6.9 ✓

# Escenario 3: Sin .env del proyecto ni tag, pero con VERSION en env
export VERSION=2.0.0

# Resultado: version = 2.0.0 ✓

# Escenario 4: Sin ninguna de las anteriores
# Resultado: ERROR si el manifest tiene {version} o está vacío
```

## Cambios Implementados

### archivo: `lib/packager.js`

**Nuevos Métodos:**

1. **`resolveVersion()`**
   - Obtiene la versión desde git tag o variable `VERSION`
   - Retorna `null` si ninguna está disponible

2. **`getCurrentDate()`**
   - Retorna la fecha actual en formato `YYYY-MM-DD`

3. **`replaceManifestWildcards(xmlContent, version)`**
   - Reemplaza `{date}` y `{version}` en el contenido XML
   - Valida que la versión esté disponible si es necesaria
   - Retorna objeto con:
     - `updated`: contenido XML modificado
     - `replacements`: objeto con flags de qué se reemplazó
     - `errors`: array de errores encontrados

4. **`updateManifestWildcards(manifestPath, version)`**
   - Lee el manifest desde disco
   - Aplica los reemplazos de wildcards
   - Escribe el archivo actualizado
   - Retorna resultado con estado y errores

**Métodos Modificados:**

1. **`packageExtension()`**
   - Ahora busca el manifest XML de la extensión
   - Aplica las actualizaciones de wildcards antes de empaquetar
   - Si hay error en validación de versión, aborta el empaquetado
   - Extrae la versión resuelta del manifest para nombrar el ZIP
   - Nuevo parámetro `resolveVersion` para activar la resolución automática

2. **`packageMultiple()`**
   - Ahora pasa `resolveVersion: true` a cada empaquetado

## Uso

No se requiere cambio en la forma de usar el empaquetador. El procesamiento de wildcards es automático si se detectan en los manifiestos.

### Ejemplo en Workflow

```yaml
- name: Run package script
  run: |
    cd ${{ github.workspace }}/joomla_extensions
    node /tmp/joomla-sync-tools/scripts/package.js
  env:
    LOG_LEVEL: info
    # VERSION es opcional - se usará git tag si existe
```

### Ejemplo en Local

```bash
# Opción 1: Usar git tag (si existe)
$ cd tu-proyecto
$ git tag v1.0.0
$ node package.js  # Usará v1.0.0 → 1.0.0

# Opción 2: Usar variable de entorno
$ VERSION=1.0.0 node package.js

# Opción 3: Sin versión (si manifiestos no tienen {version})
$ node package.js
```

## Validación

El proceso de validación ocurre durante el empaquetado:

1. Se busca el manifest principal de cada extensión
2. Se detectan wildcards `{date}` y `{version}`
3. Se resuelve la versión si es necesaria
4. Si hay error (ej: `{version}` sin versión disponible), se aborta el empaquetado de esa extensión
5. El error se muestra de forma clara en el log

## Casos de Error

**Error 1: Versión requerida pero no disponible**
```
❌ Manifest tiene wildcard {version} o está vacío, pero no hay versión disponible. 
   Especifique: 1) git tag (ej: v1.0.0), 2) variable VERSION en .env
```

**Error 2: Manifest no encontrado**
```
❌ Manifest no encontrado: /ruta/a/extension/extension.xml
```

**Error 3: Error al escribir manifest**
```
❌ Error escribiendo manifest: Permission denied
```

## Ejemplos de Manifiestos Válidos

### Ejemplo 1: Usar ambos wildcards

```xml
<?xml version="1.0" encoding="utf-8"?>
<extension type="component" method="upgrade">
    <name>com_micomponente</name>
    <creationDate>{date}</creationDate>
    <copyright>Copyright (c)2025</copyright>
    <license>GNU General Public License version 2</license>
    <author>Mi Nombre</author>
    <version>{version}</version>
    <description>COM_MICOMPONENTE_DESCRIPTION</description>
    ...
</extension>
```

**Resultado después de empaquetado:**
```xml
<?xml version="1.0" encoding="utf-8"?>
<extension type="component" method="upgrade">
    <name>com_micomponente</name>
    <creationDate>2026-12-12</creationDate>
    <copyright>Copyright (c)2025</copyright>
    <license>GNU General Public License version 2</license>
    <author>Mi Nombre</author>
    <version>1.0.0</version>
    <description>COM_MICOMPONENTE_DESCRIPTION</description>
    ...
</extension>
```

### Ejemplo 2: Versión fija, fecha auto

```xml
<?xml version="1.0" encoding="utf-8"?>
<extension type="component" method="upgrade">
    <name>com_micomponente</name>
    <creationDate>{date}</creationDate>
    <version>1.0.0</version>
    ...
</extension>
```

**Resultado:**
```xml
<?xml version="1.0" encoding="utf-8"?>
<extension type="component" method="upgrade">
    <name>com_micomponente</name>
    <creationDate>2026-12-12</creationDate>
    <version>1.0.0</version>
    ...
</extension>
```

### Ejemplo 3: Todo manual (sin wildcards)

```xml
<?xml version="1.0" encoding="utf-8"?>
<extension type="component" method="upgrade">
    <name>com_micomponente</name>
    <creationDate>junio 2025</creationDate>
    <version>1.0.0</version>
    ...
</extension>
```

**Resultado:** Sin cambios

## Notas Importantes

1. **Actualización de Manifiestos**: Los archivos manifest se actualizan **SOLO EN MEMORIA durante el empaquetado**. Los archivos en el repositorio mantienen los wildcards `{date}` y `{version}` sin cambios, permitiendo reutilizarlos en futuros empaquetados.

   - **En Disco**: `<version>{version}</version>`
   - **En el ZIP**: `<version>1.6.9</version>`

2. **Git Tag**: Para que se use automáticamente, se debe hacer un tag antes de empaquetado. En CI/CD, típicamente ocurre en push de tag.

3. **Prioridad**: Si se especifica tanto git tag como VERSION env, se usa el git tag primero.

4. **Formato de Fecha**: Siempre `YYYY-MM-DD` (ISO 8601). Ejemplo: `2026-12-12`

5. **Versión**: Sin prefijo "v". Si git tag es `v1.0.0`, se extrae `1.0.0`

6. **Reversibilidad**: Como los cambios solo están en memoria, el repositorio siempre permanece en su estado original. No se requiere commit de cambios después del empaquetado.
