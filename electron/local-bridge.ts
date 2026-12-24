import path from 'node:path';
import type { Stats } from 'node:fs';

const BLOCKED_SEGMENTS = new Set(['..']);

/**
 * Names and name fragments that must never be exposed through the workspace
 * reader, even when the file has a text extension such as `.json` or `.txt`.
 */
const SENSITIVE_NAME = /(^|[._-])(env|pem|key|p12|pfx|keystore|kdbx|secret|credential|password|token|private)([._-]|$)|(^|[._-])id_(rsa|dsa|ecdsa|ed25519)([._-]|$)/i;
const SENSITIVE_JSON_NAME = /(^|[._-])(service[-_.]?account(?:[-_.]?key)?|firebase[-_.]?adminsdk|credentials?|api[-_.]?key|client[-_.]?secret|oauth(?:[-_.]?client)?|access[-_.]?token|refresh[-_.]?token)([-_.].*)?\.json$/i;
const SENSITIVE_DIRECTORY_NAMES = new Set([
  '.aws', '.git', '.gnupg', '.kube', '.npm', '.ssh', 'cert', 'certs', 'certificates',
  'credential', 'credentials', 'key', 'keys', 'password', 'passwords', 'private',
  'secret', 'secrets', 'ssh', 'token', 'tokens',
]);
const TEXT_EXTENSIONS = new Set([
  '.txt', '.md', '.markdown', '.json', '.jsonc', '.ts', '.tsx', '.js', '.jsx',
  '.mjs', '.cjs', '.css', '.scss', '.html', '.htm', '.xml', '.yaml', '.yml',
  '.toml', '.ini', '.log', '.csv', '.sql', '.sh', '.ps1', '.bat', '.cmd',
]);

export interface WorkspaceEntry {
  name: string;
  kind: 'file' | 'directory' | 'blocked';
  size: number | null;
}

export interface WorkspaceGrant {
  id: string;
  name: string;
  rootPath: string;
}

/**
 * Compares the identity returned by stat(2)/GetFileInformationByHandle rather
 * than trusting a pathname that may have been replaced during an approval.
 * A missing inode is treated as unverifiable so callers can fail closed.
 */
export function hasSameFileIdentity(expected: Pick<Stats, 'dev' | 'ino'>, actual: Pick<Stats, 'dev' | 'ino'>): boolean {
  return (
    expected.dev !== 0 &&
    actual.dev !== 0 &&
    expected.ino !== 0 &&
    actual.ino !== 0 &&
    expected.dev === actual.dev &&
    expected.ino === actual.ino
  );
}

export function isPathInside(rootPath: string, candidatePath: string): boolean {
  const relative = path.relative(path.resolve(rootPath), path.resolve(candidatePath));
  return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
}

/** Accepts a workspace-relative path only; rejects traversal and absolute paths. */
export function resolveWorkspaceRelativePath(rootPath: string, relativePath: unknown): string | null {
  if (typeof relativePath !== 'string' || !relativePath.trim() || relativePath.length > 1024) return null;
  if (relativePath.includes('\0') || path.isAbsolute(relativePath) || /^[a-zA-Z]:/.test(relativePath) || relativePath.startsWith('\\\\')) {
    return null;
  }

  const segments = relativePath.replace(/\\/g, '/').split('/');
  if (segments.some((segment) => !segment || BLOCKED_SEGMENTS.has(segment) || segment === '.' || segment.includes(':') || /[\u0000-\u001f]/.test(segment))) return null;

  const candidate = path.resolve(rootPath, ...segments);
  return isPathInside(rootPath, candidate) ? candidate : null;
}

export function isSensitiveWorkspaceFilename(filename: string): boolean {
  const base = path.basename(filename).toLowerCase();
  return (
    base.startsWith('.env.') ||
    base === '.env' ||
    base === '.npmrc' ||
    base === '.netrc' ||
    base === 'credentials' ||
    SENSITIVE_NAME.test(base) ||
    SENSITIVE_JSON_NAME.test(base)
  );
}

/** Blocks sensitive directory segments too, so `secrets/config.json` is not a bypass. */
export function isSensitiveWorkspacePath(filename: string): boolean {
  const segments = filename.replace(/\\/g, '/').split('/').filter(Boolean);
  const directorySegments = segments.slice(0, -1).map((segment) => segment.toLowerCase());
  return isSensitiveWorkspaceFilename(filename) || directorySegments.some(
    (segment) => SENSITIVE_DIRECTORY_NAMES.has(segment) || SENSITIVE_NAME.test(segment),
  );
}

export function isAllowedWorkspaceTextFile(filename: string): boolean {
  return !isSensitiveWorkspacePath(filename) && TEXT_EXTENSIONS.has(path.extname(filename).toLowerCase());
}

export function sanitizeWorkspaceEntries(entries: Array<{
  name: string;
  isDirectory: boolean;
  isFile: boolean;
  isSymbolicLink: boolean;
  size: number;
}>): WorkspaceEntry[] {
  return entries.slice(0, 100).map((entry) => {
    if (entry.isSymbolicLink) return { name: entry.name, kind: 'blocked', size: null };
    if (entry.isDirectory) return { name: entry.name, kind: 'directory', size: null };
    if (!entry.isFile || !isAllowedWorkspaceTextFile(entry.name)) {
      return { name: entry.name, kind: 'blocked', size: null };
    }
    return { name: entry.name, kind: 'file', size: entry.size };
  });
}
