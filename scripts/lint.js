'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const SKIP = new Set(['node_modules', '.git', '.tmp', 'fixtures']);

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const files = walk(ROOT);
const errors = [];

for (const file of files) {
  const rel = path.relative(ROOT, file).split(path.sep).join('/');
  if (file.endsWith('.json')) {
    try {
      JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (error) {
      errors.push(`${rel}: JSON 解析失败 (${error.message})`);
    }
  }
  if (file.endsWith('.js')) {
    try {
      execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
    } catch (error) {
      errors.push(`${rel}: JS 语法错误`);
    }
    const text = fs.readFileSync(file, 'utf8');
    if (rel !== 'scripts/lint.js' && (/\b(TODO|FIXME)\b/.test(text) || text.includes('待开发'))) {
      errors.push(`${rel}: 含 TODO/FIXME/待开发`);
    }
    if (/(sk-[A-Za-z0-9]{16,}|ghp_[A-Za-z0-9]{20,}|api[_-]?key\s*[:=]\s*['"][^'"]{12,})/i.test(text)) {
      errors.push(`${rel}: 疑似硬编码密钥`);
    }
  }
}

const appJsonPath = path.join(ROOT, 'miniprogram', 'app.json');
const appJson = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
for (const page of appJson.pages) {
  for (const ext of ['js', 'json', 'wxml', 'wxss']) {
    const file = path.join(ROOT, 'miniprogram', `${page}.${ext}`);
    if (!fs.existsSync(file)) errors.push(`缺少页面文件：${page}.${ext}`);
  }
}

for (const required of ['README.md', 'docs/PRD.md', 'docs/architecture.md', 'docs/test.md']) {
  if (!fs.existsSync(path.join(ROOT, required))) errors.push(`缺少文档：${required}`);
}

if (errors.length) {
  console.error(`lint failed (${errors.length})`);
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(`lint ok: ${files.length} files, ${appJson.pages.length} pages`);