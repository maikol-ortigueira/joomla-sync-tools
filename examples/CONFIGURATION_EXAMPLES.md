# 📚 Ejemplos de Configuración

Este archivo contiene ejemplos de cómo configurar el sistema para diferentes tipos de proyectos Joomla.

> ⚠️ Nota: este documento contiene ejemplos en formato `.env` legacy (compatibilidad).
> Para proyectos nuevos, usa `extensions-config.json` como fuente principal y deja `.env`
> del proyecto solo con `JOOMLA_ROOT`. Ver [docs/EXTENSIONS-CONFIG.md](../docs/EXTENSIONS-CONFIG.md)
> y [docs/SYNC_ES.md](../docs/SYNC_ES.md).

## Ejemplo 1: Componente simple

**Proyecto:** `my-component`  
**Ubicación:** `/ruta/a/mi-componente`

### Estructura del proyecto:
```
my-component/
├── .env
├── components/
│   └── my-component/
│       ├── my-component.xml
│       └── ...
└── plugins/
    └── system/
        └── my-plugin/
            └── ...
```

### Archivo `.env`:
```env
JOOMLA_ROOT=/ruta/a/tu/joomla
PROJECT_NAME=my-component

# Rutas
COMPONENTS_DIR=components/my-component
COMPONENTS_ENABLED=true

PLUGINS_DIR=plugins
PLUGINS_ENABLED=true

MODULES_ENABLED=false
TEMPLATES_ENABLED=false
LIBRARIES_ENABLED=false

IGNORE_PATTERNS=node_modules,dist,.git,vendor
AUTO_SYNC=true
```

### Cambiar a este proyecto:
```bash
# Opción 1: Script automático
/ruta/a/joomla-sync-tools/scripts/switch-project.sh
# Ingresar: /ruta/a/mi-componente

# Opción 2: Manual
nano /ruta/a/joomla-sync-tools/.env
# Cambiar: PROJECT_PATH=/ruta/a/mi-componente
```

---

## Ejemplo 2: Componente con módulos y plantillas

**Proyecto:** `advanced-extension`  
**Ubicación:** `/ruta/advanced-extension`

### Estructura del proyecto:
```
advanced-extension/
├── .env
├── components/
│   └── advanced-ext/
├── modules/
│   ├── site/
│   │   └── mod_*/
│   └── admin/
│       └── mod_*/
├── plugins/
│   ├── system/
│   │   └── plugin_*/
│   └── webservices/
│       └── plugin_*/
└── templates/
    ├── site/
    │   └── template_*/
    └── admin/
        └── template_*/
```

### Archivo `.env`:
```env
JOOMLA_ROOT=/ruta/joomla

PROJECT_NAME=advanced-ext

# Componentes
COMPONENTS_DIR=components/advanced-ext
COMPONENTS_ENABLED=true

# Módulos
MODULES_SITE_DIR=modules/site
MODULES_ADMIN_DIR=modules/admin
MODULES_ENABLED=true

# Plugins
PLUGINS_DIR=plugins
PLUGINS_ENABLED=true

# Plantillas
TEMPLATES_SITE_DIR=templates/site
TEMPLATES_ADMIN_DIR=templates/admin
TEMPLATES_ENABLED=true

# Desactivadas
LIBRARIES_ENABLED=false
PACKAGES_ENABLED=false

IGNORE_PATTERNS=node_modules,dist,vendor,.git,*.bak,*.log
AUTO_SYNC=true
```

---

## Ejemplo 3: Solo plantillas

**Proyecto:** `joomla-templates`  
**Ubicación:** `/ruta/joomla-templates`

### Estructura del proyecto:
```
joomla-templates/
├── .env
└── templates/
    ├── site/
    │   └── my-template/
    └── admin/
        └── my-admin-template/
```

### Archivo `.env`:
```env
JOOMLA_ROOT=/ruta/a/tu/joomla

PROJECT_NAME=templates

# Solo plantillas habilitadas
TEMPLATES_SITE_DIR=templates/site
TEMPLATES_ADMIN_DIR=templates/admin
TEMPLATES_ENABLED=true

# Desactivar todo lo demás
COMPONENTS_ENABLED=false
MODULES_ENABLED=false
PLUGINS_ENABLED=false
LIBRARIES_ENABLED=false

IGNORE_PATTERNS=node_modules,dist,.git
AUTO_SYNC=true
```

---

## Ejemplo 4: Solo librerías

**Proyecto:** `joomla-libraries`  
**Ubicación:** `/ruta/joomla-libraries`

### Estructura del proyecto:
```
joomla-libraries/
├── .env
└── libraries/
    ├── vendor-library-1/
    └── vendor-library-2/
```

### Archivo `.env`:
```env
JOOMLA_ROOT=/ruta/joomla

PROJECT_NAME=libraries

# Solo librerías
LIBRARIES_DIR=libraries
LIBRARIES_ENABLED=true

# Desactivar todo lo demás
COMPONENTS_ENABLED=false
MODULES_ENABLED=false
PLUGINS_ENABLED=false
TEMPLATES_ENABLED=false

IGNORE_PATTERNS=node_modules,dist,.git,vendor
AUTO_SYNC=true
```

---

## Ejemplo 5: Multipaquete

**Proyecto:** `joomla-multipackage`  
**Ubicación:** `/ruta/joomla-multipackage`

### Estructura del proyecto:
```
joomla-multipackage/
├── .env
└── packages/
    ├── pkg_*/
    ├── components/
    ├── modules/
    └── plugins/
```

### Archivo `.env`:
```env
JOOMLA_ROOT=/ruta/joomla

PROJECT_NAME=multipackage

# Todo habilitado
COMPONENTS_DIR=components
COMPONENTS_ENABLED=true

MODULES_SITE_DIR=modules/site
MODULES_ADMIN_DIR=modules/admin
MODULES_ENABLED=true

PLUGINS_DIR=plugins
PLUGINS_ENABLED=true

PACKAGES_DIR=packages
PACKAGES_ENABLED=true

IGNORE_PATTERNS=node_modules,dist,.git,vendor
AUTO_SYNC=true
```

---

## Configuración del Sistema para múltiples proyectos

Una vez que tienes el sistema configurado, cambiar entre proyectos es muy simple:

### Opción 1: Script interactivo (recomendado)

```bash
/ruta/a/joomla-sync-tools/scripts/switch-project.sh
```

Pasos:
1. Pide la ruta del nuevo proyecto
2. Valida que existe `.env`
3. Si no existe, ofrece crear uno
4. Actualiza la configuración del sistema
5. Muestra los próximos pasos

### Opción 2: Edición manual

```bash
# Editar configuración del sistema
nano /ruta/a/joomla-sync-tools/.env

# Cambiar la línea PROJECT_PATH a:
PROJECT_PATH=/nuevo/proyecto

# Reiniciar sincronización
npm run sync
```

### Opción 3: Alias de shell (para powerusers)

Agregar al `~/.bashrc` o `~/.zshrc`:

```bash
# Reemplaza /ruta/a/joomla-sync-tools con tu ruta real
alias joomla-sync-myproject="PROJECT_PATH=/ruta/a/mi-proyecto npm --prefix /ruta/a/joomla-sync-tools run sync"
alias joomla-sync-myext="PROJECT_PATH=/ruta/a/mi-componente npm --prefix /ruta/a/joomla-sync-tools run sync"

# Uso:
# $ joomla-sync-myproject
# $ joomla-sync-myext
```

Luego ejecutar `source ~/.bashrc` para activar los aliases.

---

## Crear nuevo proyecto desde cero

```bash
# 1. Crear estructura
mkdir -p /ruta/nuevo-proyecto/{components,plugins,modules/site,modules/admin}
cd /ruta/nuevo-proyecto

# 2. Copiar plantilla de configuración
cp /ruta/a/joomla-sync-tools/templates/.env.project-template .env

# 3. Personalizar
nano .env
# Cambiar:
# - JOOMLA_ROOT
# - PROJECT_NAME
# - Rutas de directorios según necesidad

# 4. Cambiar en el sistema
/ruta/a/joomla-sync-tools/scripts/switch-project.sh

# 5. Iniciar sincronización
cd /ruta/a/joomla-sync-tools
npm run sync
```

---

## Troubleshooting por tipo de proyecto

### Componente no se sincroniza
```bash
# Verificar que la carpeta existe:
ls -la /tu/proyecto/components/tu-componente/

# Verificar nombre en .env:
grep PROJECT_NAME /tu/proyecto/.env

# Verificar destino esperado:
ls -la /tu/joomla/components/com_tu-componente/
```

### Módulos no se sincronizan
```bash
# Verificar estructura:
ls -la /tu/proyecto/modules/site/
ls -la /tu/proyecto/modules/admin/

# Verificar habilitación:
grep MODULES_ENABLED /tu/proyecto/.env

# Verificar destinos:
ls -la /tu/joomla/modules/
ls -la /tu/joomla/administrator/modules/
```

### Plantillas no se sincronizan
```bash
# Verificar habilitación:
grep TEMPLATES_ENABLED /tu/proyecto/.env

# Debe ser 'true':
# TEMPLATES_ENABLED=true

# Reiniciar sincronización después de cambios en .env
```

---

## Tips y trucos

### Ver qué se está sincronizando
```bash
# Modo debug
nano /ruta/a/joomla-sync-tools/.env
# Cambiar: LOG_LEVEL=debug

npm run sync
```

### Sincronización rápida de desarrollo
```bash
# Terminal 1: Vigilancia continua
npm run sync

# Terminal 2: Editar archivos
cd /tu/proyecto
nano components/tu-componente/src/View/...
```

### Validar cambios en Joomla
```bash
# Monitorear cambios recientes en Joomla
watch -n 1 'find /tu/joomla/components/com_tu-componente -type f -mmin -1'
```

### Ignorar archivos específicos
En el `.env` del proyecto:
```env
IGNORE_PATTERNS=node_modules,dist,.git,vendor,*.log,*.swp,.DS_Store
```

### Cambiar modo de sincronización temporalmente
```bash
# En lugar de editar .env cada vez, usar variable de entorno:
LOG_LEVEL=debug SYNC_MODE=copy npm --prefix /ruta/a/joomla-sync-tools run sync
```

---

## Automatización con cron (avanzado)

Para sincronizar automáticamente en horarios específicos:

```bash
# Editar crontab
crontab -e

# Agregar (cada 30 minutos):
*/30 * * * * cd /ruta/a/joomla-sync-tools && npm run sync:copy >> /tmp/joomla-sync.log 2>&1

# Verificar logs:
tail -f /tmp/joomla-sync.log
```

---

## Integración con VS Code

Crear `.vscode/tasks.json` en tu proyecto:

```json
{
  "version": "2.0.0",
  "tasks": [
    {
      "label": "Start Joomla Sync",
      "type": "shell",
      "command": "npm",
      "args": ["run", "sync"],
      "cwd": "/ruta/a/joomla-sync-tools",
      "presentation": {
        "reveal": "always"
      },
      "runOptions": {
        "runOn": "folderOpen"
      }
    }
  ]
}
```

Luego desde VS Code:
- Presionar `Ctrl+Shift+D`
- Seleccionar "Start Joomla Sync"
- Se ejecutará automáticamente al abrir el proyecto

---

¿Necesitas más ejemplos para tu caso específico? 📧
