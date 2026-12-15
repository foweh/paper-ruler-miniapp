'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createApp } = require('../src/app');

const fixtures = path.join(__dirname, 'fixtures');
let server;
let base;
let tmpDir;

test.before(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'paper-ruler-'));
  const app = createApp({ tmpDir, logErrors: false });
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('健康检查返回 138 所学校', async () => {
  const response = await fetch(`${base}/api/health`);
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.ok, true);
  assert.equal(data.schools, 138);
});

test('学校列表支持搜索与置信度筛选', async () => {
  const response = await fetch(`${base}/api/schools?q=${encodeURIComponent('中南')}`);
  const data = await response.json();
  assert.equal(data.ok, true);
  assert.ok(data.items.some((item) => item.name === '中南大学'));
  assert.ok(data.total >= 1);

  const high = await fetch(`${base}/api/schools?confidence=high&limit=5`).then((r) => r.json());
  assert.equal(high.items.length, 5);
  assert.ok(high.items.every((item) => item.confidence === 'high'));
});

test('学校详情与 404', async () => {
  const response = await fetch(`${base}/api/schools/${encodeURIComponent('中南大学')}`);
  const data = await response.json();
  assert.equal(data.ok, true);
  assert.equal(data.school.name, '中南大学');
  assert.equal(data.school.page.top, 3.17);

  const missing = await fetch(`${base}/api/schools/${encodeURIComponent('不存在大学')}`);
  assert.equal(missing.status, 404);
});

test('上传 docx 返回报告并生成可下载修复版', async () => {
  const buffer = fs.readFileSync(path.join(fixtures, '故意排错.docx'));
  const form = new FormData();
  form.append('school', '中南大学');
  form.append('action', 'fix');
  form.append('file', new Blob([buffer]), '我的论文.docx');
  const response = await fetch(`${base}/api/check`, { method: 'POST', body: form });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.ok, true);
  assert.ok(data.report.score < 60);
  assert.equal(data.report.file.name, '我的论文.docx');
  assert.equal(data.report.canFix, true);
  assert.ok(data.report.downloadUrl);
  assert.deepEqual(data.report.fixSummary.changed, ['页面边距', '纸张大小', '正文样式']);

  const download = await fetch(data.report.downloadUrl);
  assert.equal(download.status, 200);
  const bytes = Buffer.from(await download.arrayBuffer());
  assert.equal(bytes.subarray(0, 2).toString('ascii'), 'PK');
  assert.ok(bytes.length > 1000);
});

test('拒绝非 docx 文件与未知学校', async () => {
  const badForm = new FormData();
  badForm.append('school', '中南大学');
  badForm.append('action', 'check');
  badForm.append('file', new Blob([Buffer.from('hello')]), 'note.txt');
  const bad = await fetch(`${base}/api/check`, { method: 'POST', body: badForm });
  assert.equal(bad.status, 400);

  const noSchoolForm = new FormData();
  noSchoolForm.append('school', '不存在大学');
  noSchoolForm.append('action', 'check');
  noSchoolForm.append('file', new Blob([fs.readFileSync(path.join(fixtures, '中南大学.docx'))]), 'ok.docx');
  const noSchool = await fetch(`${base}/api/check`, { method: 'POST', body: noSchoolForm });
  assert.equal(noSchool.status, 400);
});

test('损坏的 docx 返回 422 而不是 500', async () => {
  const form = new FormData();
  form.append('school', '中南大学');
  form.append('action', 'check');
  form.append('file', new Blob([Buffer.from('not a zip')]), 'broken.docx');
  const response = await fetch(`${base}/api/check`, { method: 'POST', body: form });
  assert.equal(response.status, 422);
  const data = await response.json();
  assert.equal(data.error.code, 'NOT_DOCX');
});