# Guía de Sincronización

Guía completa de las características de sincronización y configuración de Joomla Sync Tools.

**[Guide in English →](SYNC.md)**

---

## 📋 Tabla de Contenidos

- [Descripción General](#descripción-general)
- [Modos de Sincronización](#modos-de-sincronización)
- [Mapeo de Componentes](#mapeo-de-componentes)
- [Configuración](#configuración)
- [Solución de Problemas](#solución-de-problemas)

---

## 🎯 Descripción General

El sistema de sincronización proporciona tres modos diferentes para mantener tus extensiones Joomla de desarrollo sincronizadas con tu código fuente:

1. **Modo Watch-Sync** - Monitoreo continuo y sincronización automática
2. **Modo Copy** - Sincronización única
3. **Modo Symlinks** - Crear enlaces simbólicos para acceso directo

---

## 🔄 Modos de Sincronización

### Modo Watch-Sync (Recomendado)

Vigila tus carpetas de desarrollo y sincroniza automáticamente los cambios en tiempo real.

**Configuración:**
```env
SYNC_MODE=watch-sync
```

**Uso:**
```bash
npm run sync
```

> **Nota:** los modos de sincronización operan sobre la estructura base del
> proyecto. Actualmente `variants` (`free`/`pro`) se aplican solo en empaquetado,
> no en sync watch/copy/symlinks.

**Comportamiento:**
- Vigila cambios de archivos en tus directorios de desarrollo
- Copia o vincula cambios automáticamente a Joomla
- Muestra logs en tiempo real de operaciones de sincronización
- Continúa ejecutándose hasta detenerlo (Ctrl+C)

**Mejor para:**
- Desarrollo activo con cambios frecuentes
- Retroalimentación inmediata mientras codificas
- Entornos de desarrollo local

---

### Modo Copy

Realiza una sincronización única de todos los archivos desde carpetas de desarrollo a Joomla.

**Configuración:**
```env
SYNC_MODE=copy
```

**Uso:**
```bash
npm run sync
```

**Comportamiento:**
- Copia todos los archivos desde directorios configurados
- Sincroniza archivos de idioma, media y todos los recursos
- Se completa y sale después de sincronizar
- Útil para configuración inicial o despliegue

**Mejor para:**
- Configuración inicial de entorno de desarrollo
- Sincronización única antes de pruebas
- Scripts de despliegue automatizado

---

### Modo Symlinks

Crea enlaces simbólicos en lugar de copiar archivos, permitiendo acceso directo a archivos de desarrollo.

**Configuración:**
```env
SYNC_MODE=symlinks
```

**Uso:**
```bash
npm run sync
```

**Comportamiento:**
- Crea enlaces simbólicos apuntando a tus carpetas de desarrollo
- Evita duplicación de archivos
- Los cambios en archivos fuente son inmediatamente visibles
- Más rápido que modo copy
- Puede no funcionar en todos los sistemas (Windows requiere configuración especial)

**Mejor para:**
- Sistemas con restricciones de espacio en disco
- Entornos de desarrollo compartido
- Sistemas de archivos de solo lectura

---

## 📂 Mapeo de Componentes

El sistema mapea de forma inteligente tu estructura de carpetas de desarrollo a la estructura interna de Joomla.

### Componentes

```
Tu estructura:              Destino en Joomla:
components/com_miext/
├── admin/              →    administrator/components/com_miext/
├── site/               →    components/com_miext/
├── api/                →    api/components/com_miext/
├── media/              →    media/com_miext/
└── com_miext.xml       →    administrator/components/com_miext/
```

Archivos de idioma:
```
components/com_miext/
├── admin/language/es-ES/   →  administrator/language/es-ES/
└── site/language/es-ES/    →  language/es-ES/
```

### Plugins

```
Tu estructura:          Destino en Joomla:
plugins/miplugin/
├── content/            →    plugins/content/miplugin/
├── system/             →    plugins/system/miplugin/
└── language/           →    administrator/language/
```

Estructura de grupo:
```
plugins/miplugin/
└── <grupo>/            →    plugins/<grupo>/miplugin/
```

### Módulos

```
Tu estructura:          Destino en Joomla:
modules/site/mod_mimodulo/   →   modules/mod_mimodulo/
modules/admin/mod_mimodulo/  →   administrator/modules/mod_mimodulo/

Idioma módulo site:
modules/site/mod_mimodulo/language/<tag>/   →   language/<tag>/

Idioma módulo admin:
modules/admin/mod_mimodulo/language/<tag>/  →   administrator/language/<tag>/
```

### Plantillas

```
Tu estructura:          Destino en Joomla:
templates/site/miplantilla/   →   templates/miplantilla/

Plantillas de admin:
templates/admin/miplantilla/  →   administrator/templates/miplantilla/
```

---

## ⚙️ Configuración

### Variables de Entorno

La sincronización usa dos niveles de configuración:

1. **`joomla-sync-tools/.env` (sistema)**  
   Define el proyecto activo y modo de sync.

2. **`<tu-proyecto>/extensions-config.json` (proyecto)**  
   Define rutas y extensiones habilitadas.

3. **`<tu-proyecto>/.env` (proyecto)**  
   Define `JOOMLA_ROOT`.

Ejemplo mínimo de `.env` del sistema:

```env
PROJECT_PATH=/ruta/a/tu/proyecto
SYNC_MODE=watch-sync
LOG_LEVEL=info
```

Ejemplo mínimo de `.env` del proyecto:

```env
JOOMLA_ROOT=/ruta/a/joomla
```

Ejemplo de `extensions-config.json`:

```json
{
  "extensionsRoot": ".",
  "paths": {
    "componentsDir": "components/com_miapp",
    "modulesSiteDir": "modules/site",
    "modulesAdminDir": "modules/admin",
    "pluginsDir": "plugins"
  },
  "enabled": {
    "components": ["com_miapp"],
    "modules": { "site": ["mod_mi_modulo"], "admin": [] },
    "plugins": { "system": ["mi_plugin"] }
  }
}
```

> **Compatibilidad:** también se soporta el modo legacy con variables de
> extensiones en `.env`, pero la configuración recomendada es
> `extensions-config.json` + `.env` solo para `JOOMLA_ROOT`.

### Mejores Prácticas de Configuración

1. **Usa `extensions-config.json` como fuente principal** - Define ahí rutas y extensiones.
2. **Mantén `.env` del proyecto mínimo** - Solo `JOOMLA_ROOT`.
3. **Cambia de proyecto con `switch-project.sh`** - Evita editar `PROJECT_PATH` manualmente.
4. **Habilita solo extensiones necesarias** - Reduce sobrecarga de sincronización.
5. **Prueba primero en desarrollo** - Siempre prueba en un entorno local.
6. **Respalda Joomla antes de sincronizar** - Protege tu instalación.

---

## 🔧 Ejemplos de Uso

### Ejemplo 1: Desarrollo de Componentes

```json
{
  "extensionsRoot": ".",
  "paths": {
    "componentsDir": "components/com_miapp"
  },
  "enabled": {
    "components": ["com_miapp"],
    "modules": { "site": [], "admin": [] },
    "plugins": {},
    "templates": { "site": [], "admin": [] }
  }
}
```

### Ejemplo 2: Plugin de Sistema con Múltiples Archivos

```json
{
  "extensionsRoot": ".",
  "paths": {
    "pluginsDir": "plugins"
  },
  "enabled": {
    "components": false,
    "modules": { "site": [], "admin": [] },
    "plugins": { "system": ["mantenimiento"] }
  }
}
```

### Ejemplo 3: Paquete Plantilla y Módulo

```json
{
  "extensionsRoot": ".",
  "paths": {
    "templatesSiteDir": "templates/site",
    "modulesSiteDir": "modules/site"
  },
  "enabled": {
    "templates": { "site": ["miseno"], "admin": [] },
    "modules": { "site": ["mod_template_helpers"], "admin": [] }
  }
}
```

---

## 🐛 Solución de Problemas

### La sincronización no funciona

1. **Verifica la ruta de Joomla:**
   ```bash
   ls $JOOMLA_ROOT
   ```

2. **Verifica permisos de archivo:**
   ```bash
   ls -la $JOOMLA_ROOT/components/
   ```

3. **Habilita logging de depuración:**
   ```env
   LOG_LEVEL=debug
   ```

4. **Verifica configuración:**
   ```bash
   npm run sync  # Validará en el inicio
   ```

### Los archivos no se copian

**Problema:** Los archivos en el directorio fuente no se sincronizan

**Solución:**
1. Asegúrate de que SYNC_MODE esté configurado en 'watch-sync' o 'copy'
2. Verifica que LOG_LEVEL esté en 'debug' para más detalles
3. Verifica que la estructura de carpetas coincida con el mapeo esperado
4. Reinicia el proceso de sincronización

### Los enlaces simbólicos no funcionan (Windows)

**Problema:** Los enlaces simbólicos no funcionan en Windows

**Solución:**
1. Usa modo 'copy' o 'watch-sync' en su lugar
2. O habilita Modo de Desarrollador en Windows 10+ para soporte de enlaces simbólicos
3. Ejecuta con privilegios de administrador

### Errores de permiso denegado

**Problema:** No puede escribir en directorios de Joomla

**Solución:**
1. Verifica propiedad del archivo:
   ```bash
   ls -la $JOOMLA_ROOT
   ```

2. Corrige permisos:
   ```bash
   chmod 755 $JOOMLA_ROOT/components
   chmod 755 $JOOMLA_ROOT/plugins
   ```

3. Ejecuta como usuario apropiado (no siempre con sudo)

---

## 🚀 Configuración Avanzada

### Múltiples Proyectos

Puedes gestionar múltiples proyectos cambiando `PROJECT_PATH` en
`joomla-sync-tools/.env` (recomendado con `./scripts/switch-project.sh`):

```bash
# Cambiar proyecto activo
./scripts/switch-project.sh

# Ejecutar sincronización desde joomla-sync-tools
npm run sync
```

### Sincronización Condicional

Controla qué se sincroniza según tu flujo de trabajo:

```env
# Solo frontend
MODULES_ENABLED=true
TEMPLATES_ENABLED=true
COMPONENTS_ENABLED=false

# Solo backend
COMPONENTS_ENABLED=true
MODULES_ENABLED=false
TEMPLATES_ENABLED=false
```

---

## 📊 Salida de Logs

Comprensión de los logs de sincronización:

```
[14:32:10] ℹ Validando configuración
[14:32:10] ✓ La configuración es válida
[14:32:10] ℹ Iniciando Modo Watch-Sync
[14:32:10] 👁 Vigilando: components/com_miext
[14:32:12] ✓ Archivo sincronizado: admin/models/model.php
[14:32:15] ⚠ Sincronización omitida: .gitignore
```

**Iconos:**
- `ℹ` - Información
- `✓` - Éxito
- `⚠` - Advertencia
- `✗` - Error
- `👁` - Vigilando

---

## 💡 Consejos

1. **Usa watch-sync para desarrollo activo** - Retroalimentación inmediata en cambios
2. **Usa modo copy para CI/CD** - Sincronización única y confiable
3. **Mantén .env en .gitignore** - Evita compartir rutas entre desarrolladores
4. **Monitorea logs** - Ayuda a entender qué se está sincronizando
5. **Prueba exhaustivamente** - Siempre verifica archivos en Joomla después de sincronizar

---

**Ver también:** [Guía de Empaquetado](PACKAGING_ES.md) | [README Principal](../README_ES.md)
