# Ejemplo: Ejecutar Setup CI/CD

## Interacción Ejemplo

```bash
$ npm run setup:ci-cd

🚀 GitHub Actions CI/CD Setup para Joomla Extensions

============================================================

📝 Nombre del proyecto (ej: mi_proyecto): miproyecto
👤 Propietario del repositorio (ej: tu_usuario): tu_usuario
📦 Nombre del repositorio (ej: miproyecto): miproyecto

📋 Extensiones del proyecto

🔷 Componentes (nombre_carpeta,nombre_en_manifest - vacío si no): micomponente,com_micomponente
  Formato: grupo:nombre_carpeta,nombre_en_manifest
  Ejemplo: system:mi_plugin,plg_system_mi_plugin
  Múltiples: separar por |
🔌 Plugins (vacío si no): system:miplugin,plg_system_miplugin|webservices:miapi,plg_webservices_miapi
📦 Módulos Frontend (nombre_carpeta - vacío si no): 
📦 Módulos Backend (nombre_carpeta - vacío si no): 
🎨 Templates Frontend (nombre_carpeta - vacío si no): 
🎨 Templates Backend (nombre_carpeta - vacío si no): 
📚 Librerías (nombre_carpeta - vacío si no): 
📋 ¿Tiene package/distribución? (s/n): s
  Nombre package (carpeta,nombre_en_manifest): miproyecto,pkg_miproyecto

✅ Configuración completada!

📄 Archivo generado: .github/workflows/release.yml

📌 Próximos pasos:
   1. git add .github/
   2. git commit -m "ci: Configurar GitHub Actions CI/CD"
   3. git push
   4. git tag vX.X.X && git push origin vX.X.X
```

## Archivo Generado: `.github/workflows/release.yml`

```yaml
env:
  PROJECT_NAME: "miproyecto"
  OWNER: "tu_usuario"
  REPO: "miproyecto"
  
  COMPONENTS: "micomponente,com_micomponente"
  PLUGINS: "system:miplugin,plg_system_miplugin|webservices:miapi,plg_webservices_miapi"
  
  MODULES_SITE: ""
  MODULES_ADMIN: ""
  
  TEMPLATES_SITE: ""
  TEMPLATES_ADMIN: ""
  
  LIBRARIES: ""
  
  PACKAGE: "miproyecto,pkg_miproyecto"
```

(Resto del workflow igual que template)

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

Si posteriormente añades nuevas extensiones, solo necesitas editar las variables en el archivo `.github/workflows/release.yml`:

```yaml
env:
  # Añadir nuevo componente
  COMPONENTS: "micomponente,com_micomponente"
  
  # Añadir nuevo plugin
  PLUGINS: "system:miplugin,plg_system_miplugin|webservices:miapi,plg_webservices_miapi|system:nuevo,plg_system_nuevo"
```

¡Sin necesidad de editar el workflow completo!

