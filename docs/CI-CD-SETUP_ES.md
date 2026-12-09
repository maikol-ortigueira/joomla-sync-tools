# Guía de Configuración de GitHub Actions CI/CD

Guía para configurar GitHub Actions CI/CD de forma automática para tus proyectos de extensiones Joomla.

## 🚀 Configuración Rápida

### 1. Ejecutar Setup Interactivo

```bash
npm run setup:ci-cd
```

El script te hará preguntas sobre:
- **Nombre del proyecto** (ej: mi_proyecto)
- **Propietario del repositorio** (tu usuario de GitHub)
- **Nombre del repositorio** (nombre del proyecto en GitHub)
- **Componentes** (carpeta,nombre_en_manifest)
- **Plugins** (grupo:carpeta,nombre_en_manifest|grupo:carpeta,nombre_en_manifest)
- **Módulos** (site/admin - opcional)
- **Templates** (site/admin - opcional)
- **Librerías** (opcional)
- **Package** (carpeta,nombre_en_manifest)

### 2. Personalizar Configuración

El setup genera `.github/workflows/release.yml` con las variables al inicio del archivo.

Puedes editar manualmente si necesitas hacer cambios:

```yaml
env:
  PROJECT_NAME: "mi_proyecto"
  OWNER: "tu_usuario"
  REPO: "mi_proyecto"
  COMPONENTS: "mi_componente,com_mi_componente"
  PLUGINS: "system:mi_plugin,plg_system_mi_plugin"
  PACKAGE: "mi_proyecto,pkg_mi_proyecto"
```

### 3. Hacer Push y Crear Tag

```bash
git add .github/
git commit -m "ci: Configurar GitHub Actions CI/CD"
git push

# Crear tag para disparar el workflow
git tag v1.0.0
git push origin v1.0.0
```

## 📋 Formato de Configuración

### Componentes
```
componente_carpeta,com_componente_manifest
```

**Ejemplo:**
```
mi_componente,com_mi_componente
```

### Plugins
Formato: `grupo:carpeta,prefijo_en_manifest|grupo:carpeta,prefijo_en_manifest`

**Ejemplo:**
```
system:mi_plugin,plg_system_mi_plugin|webservices:mi_api,plg_webservices_mi_api
```

Grupos disponibles: `system`, `webservices`, `authentication`, `user`, etc.

### Módulos/Templates/Librerías
```
nombre_carpeta
```

Dejar vacío si no tiene.

### Package
```
carpeta_package,pkg_nombre_manifest
```

Dejar vacío si no empaqueta todo junto.

## 🔄 Qué Hace el Workflow

1. **Descarga joomla-sync-tools** desde GitHub
2. **Crea configuración .env** con las rutas de extensiones
3. **Ejecuta empaquetado** (genera ZIPs de todas las extensiones)
4. **Copia ZIPs** de releases/ a la carpeta del package (si existe)
5. **Crea release** en GitHub con todos los ZIPs adjuntos
6. **Genera notas** automáticas con versiones y tamaños

## 📦 Output

Cuando se dispara el workflow (push de tag), GitHub genera:

```
GitHub Release v1.0.0
├── 📄 Notas (con versiones y extensiones)
├── 📦 com_mi_componente.v1.0.0.zip
├── 🔌 plg_system_mi_plugin.v1.0.0.zip
└── 📋 pkg_mi_proyecto.v1.0.0.zip
```

Todos los ZIPs se adjuntan automáticamente a la release.

## 🔧 Resolución de Problemas

### "Archivo generado no encontrado en releases/"
- Verificar que las extensiones existen en las carpetas configuradas
- Revisar nombres en COMPONENTS, PLUGINS, etc.

### "Package ZIP vacío"
- El script copia automáticamente los ZIPs generados
- Verificar que PACKAGE está configurado si lo necesita

### Ver logs del workflow
1. Ir a GitHub → Actions
2. Seleccionar el workflow "Create Release"
3. Ver el log completo de la ejecución

## 🎯 Avanzado: Modificar Template

El template base está en `joomla-sync-tools/templates/release.yml.template`

Puedes:
- Modificar pasos del workflow
- Cambiar versión de Node.js
- Añadir pasos adicionales

Cambios en el template afectarán futuras ejecuciones de `npm run setup:ci-cd`

## 📚 Más Información

- [Documentación de GitHub Actions](https://docs.github.com/es/actions)
- [API de Releases de GitHub](https://docs.github.com/es/rest/releases)
