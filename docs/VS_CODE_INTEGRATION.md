# 🔧 Integración con VS Code

Este archivo contiene configuraciones para integrar el sistema de sincronización con VS Code.

## Opción 1: Tasks automáticas en VS Code

Crear archivo `.vscode/tasks.json` en tu proyecto:

```json
{
  "version": "2.0.0",
  "tasks": [
    {
      "label": "🔄 Joomla Sync - Watch",
      "type": "shell",
      "command": "npm",
      "args": ["run", "sync:watch"],
      "cwd": "/ruta/a/joomla-sync-tools",
      "presentation": {
        "echo": true,
        "reveal": "always",
        "focus": false,
        "panel": "new"
      },
      "problemMatcher": {
        "pattern": {
          "regexp": "^Error: (.*)$",
          "message": 1
        },
        "background": {
          "activeOnStart": true,
          "beginsPattern": "^.*Sistema de vigilancia activo.*$",
          "endsPattern": "^.*Sistema de vigilancia activo.*$"
        }
      }
    },
    {
      "label": "📋 Joomla Sync - Copy Once",
      "type": "shell",
      "command": "npm",
      "args": ["run", "sync:copy"],
      "cwd": "/ruta/a/joomla-sync-tools",
      "presentation": {
        "reveal": "always"
      }
    },
    {
      "label": "🔗 Joomla Sync - Symlinks",
      "type": "shell",
      "command": "npm",
      "args": ["run", "sync:symlinks"],
      "cwd": "/ruta/a/joomla-sync-tools",
      "presentation": {
        "reveal": "always"
      }
    },
    {
      "label": "📂 Switch Project",
      "type": "shell",
      "command": "bash",
      "args": ["/ruta/a/joomla-sync-tools/scripts/switch-project.sh"],
      "presentation": {
        "reveal": "always"
      }
    }
  ]
}
```

**Uso en VS Code:**

1. Presionar `Ctrl+Shift+P`
2. Escribir "Tasks: Run Task"
3. Seleccionar la tarea deseada

---

## Opción 2: Ejecutar automáticamente al abrir proyecto

Agregar a `.vscode/tasks.json`:

```json
{
  "runOptions": {
    "runOn": "folderOpen"
  }
}
```

En la tarea:

```json
{
  "label": "🔄 Joomla Sync - Auto Start",
  "type": "shell",
  "command": "npm",
  "args": ["run", "sync:watch"],
  "cwd": "/ruta/a/joomla-sync-tools",
  "runOptions": {
    "runOn": "folderOpen"
  },
  "presentation": {
    "reveal": "always",
    "panel": "new"
  },
  "problemMatcher": {
    "background": {
      "activeOnStart": true,
      "beginsPattern": "^.*Sistema de vigilancia activo.*$",
      "endsPattern": "^never$"
    }
  }
}
```

Si trabajas desde VS Code en Windows con proyectos montados en WSL (`\\wsl.localhost\...`), agrega `options.shell` en la task para forzar Bash y evitar que VS Code lance `CMD.EXE` en una ruta UNC:

```json
{
  "label": "Start Sync",
  "type": "shell",
  "command": "npm",
  "args": ["run", "sync"],
  "options": {
    "cwd": "${workspaceFolder:Joomla Sync}",
    "shell": {
      "executable": "/bin/bash",
      "args": ["-lc"]
    }
  }
}
```

Si además `npm` apunta a la instalación de Windows, ejecuta el script directo para evitar `npm run`:

```json
{
  "label": "Start Sync",
  "type": "shell",
  "command": "node",
  "args": ["scripts/sync.js"],
  "options": {
    "cwd": "${workspaceFolder:Joomla Sync}",
    "shell": {
      "executable": "/bin/bash",
      "args": ["-lc"]
    }
  }
}
```

---

## Opción 3: Lanzador (launch configuration)

Crear `.vscode/launch.json` (si no existe):

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "🔄 Joomla Sync",
      "type": "node",
      "request": "launch",
      "program": "${workspaceFolder}/../joomla-sync-tools/scripts/sync.js",
      "console": "integratedTerminal",
      "skipFiles": ["<node_internals>/**"]
    }
  ]
}
```

---

## Opción 4: Snippets para terminal integrada

Crear `.vscode/settings.json` en tu proyecto:

```json
{
  "terminal.integrated.env.linux": {
    "JOOMLA_SYNC_PATH": "/ruta/a/joomla-sync-tools"
  }
}
```

Luego puedes usar en la terminal integrada:

```bash
cd $JOOMLA_SYNC_PATH && npm run sync
```

---

## Opción 5: Keybindings personalizados

Agregar a `.vscode/keybindings.json` (usuario o proyecto):

```json
[
  {
    "key": "ctrl+shift+j",
    "command": "workbench.action.tasks.runTask",
    "args": "🔄 Joomla Sync - Watch"
  },
  {
    "key": "ctrl+shift+k",
    "command": "workbench.action.tasks.runTask",
    "args": "📋 Joomla Sync - Copy Once"
  }
]
```

**Uso:**

- `Ctrl+Shift+J` - Iniciar vigilancia
- `Ctrl+Shift+K` - Copia única

---

## Opción 6: Extension para automatizar

Crear `SyncVSCode.code-workspace` en la raíz del proyecto:

```json
{
  "folders": [
    {
      "path": "."
    },
    {
      "path": "/ruta/a/joomla-sync-tools",
      "name": "Joomla Sync"
    }
  ],
  "settings": {
    "terminal.integrated.defaultProfile.linux": "bash",
    "files.watcherExclude": {
      "**/.git": true,
      "**/node_modules": true,
      "**/.env*": true
    }
  },
  "tasks": {
    "version": "2.0.0",
    "tasks": [
      {
        "label": "Start Sync",
        "type": "shell",
        "command": "npm",
        "args": ["run", "sync"],
        "cwd": "${workspaceFolder:Joomla Sync}",
        "isBackground": true,
        "problemMatcher": {
          "pattern": {
            "regexp": "^.*$"
          },
          "background": {
            "activeOnStart": true,
            "beginsPattern": ".*JOOMLA FILE SYNC.*",
            "endsPattern": ".*vigilancia activo.*"
          }
        }
      }
    ]
  }
}
```

---

## Opción 7: Status Bar personalizada

Crear archivo `.vscode/extensions.json` para instalar extensiones recomendadas:

```json
{
  "recommendations": [
    "bmewburn.vscode-intelephense-client",
    "philsinatra.nested-comments",
    "ms-vscode.makefile-tools"
  ]
}
```

Crear script `run-sync.sh`:

```bash
#!/bin/bash
# Script que se puede ejecutar desde VS Code

cd /ruta/a/joomla-sync-tools

# Si ya está ejecutándose, mostrar mensaje
if pgrep -f "npm.*sync" > /dev/null; then
    echo "✓ Sincronización ya está activa"
    exit 0
fi

# Si no, iniciar
npm run sync:watch
```

---

## Configuración completa recomendada

Crear `.vscode/settings.json` completo:

```json
{
  // Terminal
  "terminal.integrated.defaultProfile.linux": "bash",
  "terminal.integrated.fontSize": 12,
  "terminal.integrated.copyOnSelection": true,

  // PHP/Joomla
  "intelephense.environment.includePaths": ["/ruta/a/tu/joomla"],
  "intelephense.files.associations": ["*.php", "*.phtml"],
  "php.validate.executablePath": "/usr/bin/php",

  // Archivo watcher
  "files.watcherExclude": {
    "**/.git/objects/**": true,
    "**/.git/subtree-cache/**": true,
    "**/node_modules/*/**": true,
    "**/.env*": true,
    "**/.DS_Store": true
  },

  // Formateo
  "editor.formatOnSave": false,
  "editor.codeActionsOnSave": {
    "source.fixAll.eslint": "explicit"
  },

  // Buscar
  "search.exclude": {
    "**/node_modules": true,
    "**/.git": true,
    "**/dist": true
  },

  // Joomla Sync
  "terminal.integrated.env.linux": {
    "JOOMLA_SYNC": "/ruta/a/joomla-sync-tools"
  }
}
```

---

## Crear comando personalizado

En `.vscode/tasks.json`, agregar task que ejecute comando:

```json
{
  "label": "🌍 Open Joomla",
  "type": "shell",
  "command": "xdg-open",
  "args": ["http://localhost/joomla"],
  "presentation": {
    "reveal": "silent"
  }
}
```

---

## Workflow recomendado en VS Code

1. **Instalar extensiones recomendadas:**
   - Intelephense (PHP)
   - PHP Debug
   - Makefile Tools (opcional)

2. **Crear tareas en `.vscode/tasks.json`**

3. **Al abrir proyecto:**
   - VS Code ejecuta automáticamente `Joomla Sync - Auto Start`
   - Se inicia vigilancia en segundo plano

4. **Mientras desarrollas:**
   - Editas archivos
   - Se sincronizan automáticamente
   - Puedes probar en Joomla sin recargar

5. **Al cerrar proyecto:**
   - VS Code cierra la tarea automáticamente

---

## Troubleshooting en VS Code

### Las tareas no aparecen

```bash
# Verificar que el archivo .vscode/tasks.json existe
ls -la .vscode/tasks.json

# Sintaxis JSON correcta (usar validador online)
```

### La sincronización no inicia automáticamente

```bash
# Verificar que `runOn: folderOpen` está configurado
# Verificar que el `cwd` apunta a ruta correcta
```

### Terminal se cierra inmediatamente

```json
{
  "problemMatcher": {
    "background": {
      "activeOnStart": true,
      "beginsPattern": "patrón_de_inicio",
      "endsPattern": "nunca"
    }
  }
}
```

---

## Integración con extension2joomla (si existe)

Si tienes configurado el workspace de extension2joomla, puedes usar:

```json
{
  "folders": [
    {
      "path": ".",
      "name": "Proyecto"
    },
    {
      "path": "/ruta/a/tu/joomla",
      "name": "Joomla"
    },
    {
      "path": "/ruta/a/joomla-sync-tools",
      "name": "Sync"
    }
  ]
}
```

---

## Tips finales

✨ **Mejor integración:**

- Usar `runOn: folderOpen` para auto-iniciar
- Usar `isBackground: true` para no bloquear editor
- Monitorear terminal integrada para ver cambios

⚡ **Productividad:**

- Keybindings para acciones frecuentes
- Status bar para visualizar estado
- Watch mode para desarrollo activo

🛡️ **Seguridad:**

- `.gitignore` para `.env`
- No commitar archivos sensibles
- Usar `files.watcherExclude` para ignorar cambios

---

¿Necesitas ayuda configurando VS Code? 💬
