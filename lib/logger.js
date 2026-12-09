const fs = require('fs');
const path = require('path');

class Logger {
  constructor(options = {}) {
    this.level = options.level || 'info';
    this.levels = { silent: 0, error: 1, warn: 2, info: 3, debug: 4 };
    this.colors = {
      reset: '\x1b[0m',
      bright: '\x1b[1m',
      error: '\x1b[31m',
      warn: '\x1b[33m',
      success: '\x1b[32m',
      info: '\x1b[36m',
      debug: '\x1b[35m',
      path: '\x1b[90m'
    };
  }

  timestamp() {
    return new Date().toLocaleTimeString('es-ES');
  }

  format(type, message) {
    const time = this.timestamp();
    const icon = {
      error: '✗',
      warn: '⚠',
      info: 'ℹ',
      success: '✓',
      debug: '◆'
    }[type] || '•';

    return `${this.colors[type]}[${time}] ${icon} ${message}${this.colors.reset}`;
  }

  log(type, message, data = null) {
    if (this.levels[this.level] < this.levels[type]) return;

    console.log(this.format(type, message));
    if (data && this.level === 'debug') {
      console.log(this.colors.debug, JSON.stringify(data, null, 2), this.colors.reset);
    }
  }

  error(message, data) { this.log('error', message, data); }
  warn(message, data) { this.log('warn', message, data); }
  info(message, data) { this.log('info', message, data); }
  success(message, data) { this.log('success', message, data); }
  debug(message, data) { this.log('debug', message, data); }

  section(title) {
    console.log(`\n${this.colors.bright}${this.colors.info}${'='.repeat(60)}${this.colors.reset}`);
    console.log(`${this.colors.bright}${this.colors.info}${title}${this.colors.reset}`);
    console.log(`${this.colors.bright}${this.colors.info}${'='.repeat(60)}${this.colors.reset}\n`);
  }

  relPath(fullPath, basePath) {
    return path.relative(basePath, fullPath);
  }
}

module.exports = Logger;
