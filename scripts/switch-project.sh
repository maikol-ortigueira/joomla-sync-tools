#!/bin/bash
# Script para cambiar fácilmente entre proyectos

set -e

# Detectar la ruta del script y usar la carpeta padre como SYSTEM_DIR
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SYSTEM_DIR="$(dirname "$SCRIPT_DIR")"
ENV_FILE="$SYSTEM_DIR/.env"
TEMPLATE_FILE="$SYSTEM_DIR/templates/.env.project-template"

# Colores para output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;36m'
NC='\033[0m' # No Color

echo -e "${BLUE}=== Cambiar Proyecto de Sincronización ===${NC}\n"

# Pedir ruta del nuevo proyecto
read -p "Ruta del proyecto (ej: /ruta/a/tu/proyecto): " PROJECT_PATH

# Validar que existe
if [ ! -d "$PROJECT_PATH" ]; then
    echo -e "${RED}❌ Error: La ruta no existe${NC}"
    exit 1
fi

# Si se indicó extensionsRoot, resolver la raíz del repositorio mediante extensions-config.json
if [ -f "$PROJECT_PATH/extensions-config.json" ]; then
    PROJECT_ROOT="$PROJECT_PATH"
else
    PROJECT_ROOT="$PROJECT_PATH"
    while [ "$PROJECT_ROOT" != "/" ]; do
        PROJECT_ROOT="$(dirname "$PROJECT_ROOT")"
        if [ -f "$PROJECT_ROOT/extensions-config.json" ]; then
            CONFIGURED_ROOT=$(node -e "const fs=require('fs'),p=require('path');const c=JSON.parse(fs.readFileSync(process.argv[1]));process.stdout.write(p.resolve(p.dirname(process.argv[1]), c.extensionsRoot || '.'))" "$PROJECT_ROOT/extensions-config.json")"
            [ "$CONFIGURED_ROOT" = "$(cd "$PROJECT_PATH" && pwd)" ] && break
        fi
    done
fi

if [ ! -f "$PROJECT_ROOT/extensions-config.json" ]; then
    PROJECT_ROOT="$PROJECT_PATH"
fi

ENV_PATH="$PROJECT_ROOT/.env"
if [ ! -f "$ENV_PATH" ] && [ -f "$PROJECT_PATH/.env" ]; then
    ENV_PATH="$PROJECT_PATH/.env"
fi

# Validar que tiene .env
if [ ! -f "$ENV_PATH" ]; then
    echo -e "${YELLOW}⚠️  El proyecto no tiene .env${NC}"
    read -p "¿Deseas crear uno basado en la plantilla? (s/n): " CREATE_ENV
    
    if [ "$CREATE_ENV" = "s" ]; then
        cp "$TEMPLATE_FILE" "$PROJECT_ROOT/.env"
        ENV_PATH="$PROJECT_ROOT/.env"
        echo -e "${GREEN}✓ .env creado en $PROJECT_ROOT${NC}"
        echo -e "${YELLOW}⚠️  Debes personalizar $PROJECT_ROOT/.env${NC}"
        read -p "¿Abrir para editar? (s/n): " EDIT_ENV
        if [ "$EDIT_ENV" = "s" ]; then
            nano "$ENV_PATH"
        fi
    else
        echo -e "${RED}❌ No se puede continuar sin .env${NC}"
        exit 1
    fi
fi

# Validar JOOMLA_ROOT
JOOMLA_ROOT=$(grep "^JOOMLA_ROOT=" "$ENV_PATH" | cut -d'=' -f2)
if [ ! -d "$JOOMLA_ROOT" ]; then
    echo -e "${RED}❌ Error: JOOMLA_ROOT en .env no es válido${NC}"
    exit 1
fi

# Actualizar .env del sistema
cp "$ENV_FILE" "$ENV_FILE.bak"
sed -i "s|^PROJECT_PATH=.*|PROJECT_PATH=$PROJECT_ROOT|" "$ENV_FILE"

echo -e "\n${GREEN}✓ Configuración actualizada${NC}"
echo -e "${BLUE}Proyecto:${NC} $PROJECT_ROOT"
echo -e "${BLUE}Joomla:${NC} $JOOMLA_ROOT"
echo -e "\n${YELLOW}Próximos pasos:${NC}"
echo "1. cd $SYSTEM_DIR"
echo "2. npm run sync"
echo ""
echo -e "${YELLOW}Backup guardado en:${NC} $ENV_FILE.bak"
