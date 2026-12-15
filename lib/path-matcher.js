const path = require('path');

function shouldMatchPathPattern(filePath, pattern) {
  const normalizedPath = normalizePath(filePath);
  const normalizedPattern = normalizePath(pattern);
  const basename = path.posix.basename(normalizedPath);

  if (!normalizedPattern.includes('/') && !normalizedPattern.includes('*') && !normalizedPattern.includes('?')) {
    return basename === normalizedPattern || normalizedPath.split('/').includes(normalizedPattern);
  }

  if (normalizedPattern.endsWith('/**')) {
    const prefix = normalizedPattern.slice(0, -3).replace(/\/$/, '');
    return normalizedPath.includes(`/${prefix}/`)
      || normalizedPath.endsWith(`/${prefix}`)
      || normalizedPath === prefix;
  }

  if (!normalizedPattern.includes('/') && (normalizedPattern.includes('*') || normalizedPattern.includes('?'))) {
    return globToRegex(normalizedPattern).test(basename);
  }

  const regex = globToRegex(normalizedPattern);
  const stripped = normalizedPath.split('/').slice(1).join('/');
  return regex.test(normalizedPath) || regex.test(stripped);
}

function shouldMatchAnyPathPattern(filePath, patterns = []) {
  return patterns.some((pattern) => shouldMatchPathPattern(filePath, pattern));
}

function normalizePath(value) {
  return String(value || '').replaceAll('\\', '/');
}

function globToRegex(pattern) {
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '::DOUBLE_STAR::')
    .replace(/\*/g, '[^/]*')
    .replace(/\?/g, '[^/]')
    .replace(/::DOUBLE_STAR::/g, '.*');
  return new RegExp(`(^|.*/)${escaped}$`);
}

module.exports = {
  globToRegex,
  shouldMatchPathPattern,
  shouldMatchAnyPathPattern
};
