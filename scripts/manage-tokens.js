#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const readline = require('readline');

class TokenManager {
  constructor(tokensFile = path.join(__dirname, '..', 'update-tokens.json')) {
    this.tokensFile = tokensFile;
    this.tokens = this.loadTokens();
  }

  /**
   * Carga tokens desde archivo
   */
  loadTokens() {
    if (!fs.existsSync(this.tokensFile)) {
      return {};
    }

    try {
      const content = fs.readFileSync(this.tokensFile, 'utf8');
      return JSON.parse(content);
    } catch (err) {
      console.error(`Error cargando tokens: ${err.message}`);
      return {};
    }
  }

  /**
   * Genera hash de un token (SHA256)
   */
  hashToken(token) {
    return crypto
      .createHash('sha256')
      .update(token)
      .digest('hex');
  }

  /**
   * Genera un token aleatorio
   */
  generateToken(length = 32) {
    return crypto
      .randomBytes(Math.ceil(length / 2))
      .toString('hex')
      .slice(0, length);
  }

  /**
   * Agrega un nuevo usuario
   */
  addUser(username, extensions = ['*']) {
    const token = this.generateToken();
    const hashedToken = this.hashToken(token);

    this.tokens[username] = {
      token: hashedToken,
      created: new Date().toISOString(),
      expires: null,
      access: Array.isArray(extensions) ? extensions : [extensions]
    };

    this.save();

    return {
      username,
      token, // Mostrar una sola vez
      hashedToken,
      extensions
    };
  }

  /**
   * Elimina un usuario
   */
  removeUser(username) {
    if (delete this.tokens[username]) {
      this.save();
      return true;
    }
    return false;
  }

  /**
   * Actualiza el acceso de un usuario
   */
  updateUserAccess(username, extensions) {
    if (!this.tokens[username]) {
      return false;
    }

    this.tokens[username].access = Array.isArray(extensions) ? extensions : [extensions];
    this.save();
    return true;
  }

  /**
   * Lista todos los usuarios
   */
  listUsers() {
    return Object.entries(this.tokens).map(([username, data]) => ({
      username,
      created: data.created,
      expires: data.expires,
      access: data.access
    }));
  }

  /**
   * Guarda tokens en archivo
   */
  save() {
    const content = JSON.stringify(this.tokens, null, 2);
    fs.writeFileSync(this.tokensFile, content, 'utf8');
  }
}

// CLI
async function runCLI() {
  const manager = new TokenManager();
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  const question = (query) => new Promise(resolve => rl.question(query, resolve));

  console.log('\n🔑 Token Manager para Joomla Update Server\n');
  console.log('='.repeat(60));

  let running = true;
  while (running) {
    console.log('\n1. Agregar usuario');
    console.log('2. Listar usuarios');
    console.log('3. Actualizar acceso de usuario');
    console.log('4. Eliminar usuario');
    console.log('5. Salir');

    const choice = await question('\nSelecciona una opción: ');

    switch (choice) {
      case '1': {
        const username = await question('Usuario (email o nombre): ');
        const extensionsInput = await question('Extensiones permitidas (ej: miext,otra o * para todas): ');
        const extensions = extensionsInput === '*' ? ['*'] : extensionsInput.split(',').map(e => e.trim());

        const result = manager.addUser(username, extensions);
        console.log('\n✅ Usuario creado:');
        console.log(`   Username: ${result.username}`);
        console.log(`   Token: ${result.token}`);
        console.log(`   Acceso: ${result.extensions.join(', ')}`);
        console.log('\n📌 Guarda el token en un lugar seguro. Solo se muestra una vez.');
        break;
      }

      case '2': {
        const users = manager.listUsers();
        if (users.length === 0) {
          console.log('\nNo hay usuarios registrados');
        } else {
          console.log('\n📋 Usuarios:');
          users.forEach(user => {
            console.log(`   - ${user.username} (Creado: ${user.created.split('T')[0]})`);
            console.log(`     Acceso: ${user.access.join(', ')}`);
          });
        }
        break;
      }

      case '3': {
        const users = manager.listUsers();
        if (users.length === 0) {
          console.log('\nNo hay usuarios registrados');
          break;
        }

        console.log('\nUsuarios disponibles:');
        users.forEach((user, index) => {
          console.log(`   ${index + 1}. ${user.username}`);
        });

        const userIndex = parseInt(await question('Selecciona usuario (número): ')) - 1;
        if (userIndex < 0 || userIndex >= users.length) {
          console.log('Usuario inválido');
          break;
        }

        const username = users[userIndex].username;
        const extensionsInput = await question('Nuevas extensiones permitidas (ej: miext,otra o * para todas): ');
        const extensions = extensionsInput === '*' ? ['*'] : extensionsInput.split(',').map(e => e.trim());

        if (manager.updateUserAccess(username, extensions)) {
          console.log(`\n✅ Acceso actualizado para ${username}`);
          console.log(`   Nuevo acceso: ${extensions.join(', ')}`);
        }
        break;
      }

      case '4': {
        const users = manager.listUsers();
        if (users.length === 0) {
          console.log('\nNo hay usuarios registrados');
          break;
        }

        console.log('\nUsuarios disponibles:');
        users.forEach((user, index) => {
          console.log(`   ${index + 1}. ${user.username}`);
        });

        const userIndex = parseInt(await question('Selecciona usuario a eliminar (número): ')) - 1;
        if (userIndex < 0 || userIndex >= users.length) {
          console.log('Usuario inválido');
          break;
        }

        const username = users[userIndex].username;
        const confirm = await question(`¿Estás seguro de eliminar ${username}? (s/n): `);

        if (confirm.toLowerCase() === 's' || confirm.toLowerCase() === 'y') {
          if (manager.removeUser(username)) {
            console.log(`\n✅ Usuario eliminado`);
          }
        }
        break;
      }

      case '5': {
        running = false;
        console.log('\n👋 ¡Hasta luego!\n');
        break;
      }

      default:
        console.log('Opción inválida');
    }
  }

  rl.close();
}

// Ejecutar CLI
if (require.main === module) {
  runCLI().catch(err => {
    console.error('Error:', err.message);
    process.exit(1);
  });
}

module.exports = TokenManager;
