import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const requiredFiles = [
  'package.json',
  'README.md',
  '.gitignore',
  'CHANGELOG.md',
  'RELEASE_NOTES.md',
  'docs/TESTING_CHECKLIST.md',
  'docs/RELEASE_CHECKLIST.md',
  'docs/GITHUB_RELEASE_v0.7.0.md',
  'docs/FEEDBACK_TEMPLATE.md',
  'docs/PUBLISH_GUIDE.md',
  'docs/USER_TEST_PACKAGE.md',
  'docs/CODE_SIGNING.md',
  'docs/SECURITY.md',
  'docs/TROUBLESHOOTING.md',
  'src/db/schema.sql',
  'electron/main.js',
];
const ignoredDirectories = new Set([
  '.git',
  '.cache',
  'node_modules',
  'dist',
  'release',
  'out',
  'logs',
  'user-data',
]);
const textExtensions = new Set([
  '.js',
  '.jsx',
  '.json',
  '.md',
  '.sql',
  '.css',
  '.html',
  '.txt',
  '.example',
  '',
]);
const apiKeyPatterns = [
  /sk-or-[A-Za-z0-9_-]{20,}/g,
  /sk-proj-[A-Za-z0-9_-]{20,}/g,
  /sk-[A-Za-z0-9_-]{32,}/g,
];

const errors = [];

function exists(relativePath) {
  return fs.existsSync(path.join(root, relativePath));
}

function runGit(args) {
  try {
    return execFileSync('git', args, {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  } catch {
    return '';
  }
}

function walk(directory, files = []) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (ignoredDirectories.has(entry.name)) continue;
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath, files);
    } else {
      files.push(fullPath);
    }
  }
  return files;
}

for (const file of requiredFiles) {
  if (!exists(file)) errors.push(`缺少必要文件：${file}`);
}

if (exists('package.json')) {
  const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  if (packageJson.version !== '0.7.0') errors.push(`package.json 版本应为 0.7.0，当前为 ${packageJson.version || '未设置'}`);
}

if (!exists('build/icon.png') && !exists('build/icon.ico')) {
  errors.push('缺少应用图标：请至少提供 build/icon.png 或 build/icon.ico');
}

if (exists('.env')) {
  errors.push('检测到 .env 文件。请不要把本地环境变量文件放入发布或提交范围。');
}

const gitignore = exists('.gitignore') ? fs.readFileSync(path.join(root, '.gitignore'), 'utf8') : '';
for (const pattern of ['node_modules/', 'dist/', 'release/', 'out/', '.env', '*.db', '*.sqlite', '*.sqlite3', 'logs/', '.cache/', 'local-config.json', 'user-data/']) {
  if (!gitignore.includes(pattern)) errors.push(`.gitignore 缺少规则：${pattern}`);
}

if (runGit(['rev-parse', '--is-inside-work-tree']) === 'true') {
  if (!runGit(['check-ignore', 'release/'])) {
    errors.push('release/ 未被 Git 忽略，请检查 .gitignore。');
  }

  const trackedFiles = runGit(['ls-files']).split(/\r?\n/).filter(Boolean);
  const riskyTrackedFiles = trackedFiles.filter((file) => (
    file === '.env'
    || file === '.env.local'
    || file.startsWith('release/')
    || file.startsWith('node_modules/')
    || file.startsWith('logs/')
    || file.endsWith('.db')
    || file.endsWith('.sqlite')
    || file.endsWith('.sqlite3')
    || file.endsWith('.log')
    || file.includes('local-config.json')
  ));
  for (const file of riskyTrackedFiles) errors.push(`存在不应提交的风险文件：${file}`);
}

for (const filePath of walk(root)) {
  const relativePath = path.relative(root, filePath).replaceAll('\\', '/');
  const extension = path.extname(filePath);
  if (!textExtensions.has(extension) && !relativePath.endsWith('.env.example')) continue;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const pattern of apiKeyPatterns) {
    const matches = content.match(pattern) || [];
    if (matches.length) {
      errors.push(`疑似真实 API Key：${relativePath}`);
      break;
    }
  }
}

if (errors.length) {
  console.error('TokenHub 发布前检查失败：');
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log('TokenHub 发布前检查通过。');
