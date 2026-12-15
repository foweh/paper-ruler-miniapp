'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { parseDocx } = require('../src/lib/docx');
const { buildReport, fontsEqual } = require('../src/lib/rules');
const { getSchool } = require('../src/catalog');

const FIXTURES = path.join(__dirname, 'fixtures');

test('合规样例得到 100 分且没有待修项', () => {
  const school = getSchool('中南大学');
  const parsed = parseDocx(fs.readFileSync(path.join(FIXTURES, '中南大学.docx')));
  const report = buildReport(parsed, school, { file: { name: 'ok.docx' } });
  assert.equal(report.score, 100);
  assert.equal(report.grade, 'excellent');
  assert.equal(report.summary.fail, 0);
  assert.equal(report.summary.warn, 0);
  assert.equal(report.canFix, false);
  assert.equal(report.issues.length, 0);
});

test('排错样例能定位边距、纸张、正文与标题偏差', () => {
  const school = getSchool('中南大学');
  const parsed = parseDocx(fs.readFileSync(path.join(FIXTURES, '故意排错.docx')));
  const report = buildReport(parsed, school, { file: { name: 'bad.docx' } });
  assert.ok(report.score < 60);
  assert.equal(report.grade, 'needsWork');
  assert.ok(report.summary.fail >= 8);
  assert.equal(report.canFix, true);
  const ids = new Set(report.issues.map((item) => item.id));
  for (const id of ['page.top', 'page.size', 'body.size', 'body.font', 'body.line']) {
    assert.ok(ids.has(id), `缺少 ${id}`);
  }
});

test('字体别名按同一字体处理', () => {
  assert.equal(fontsEqual('宋体', 'SimSun'), true);
  assert.equal(fontsEqual('黑体', 'SimHei'), true);
  assert.equal(fontsEqual('楷体', 'KaiTi'), true);
  assert.equal(fontsEqual('宋体', '黑体'), false);
  assert.equal(fontsEqual('', '宋体'), null);
});

test('规则缺口会写入报告而不是猜值', () => {
  const school = {
    name: '测试大学',
    confidence: 'low',
    sources: ['pdf-spec'],
    coverage: { page: 1, body: 0, headings: 0 },
    page: { size: 'A4', top: 2.5, bottom: 2.5, left: 2.5, right: 2.5, header: null, footer: null, gutter: null },
    body: { font: null, size: null, line: null },
    headings: {},
  };
  const parsed = parseDocx(fs.readFileSync(path.join(FIXTURES, '中南大学.docx')));
  const report = buildReport(parsed, school, {});
  assert.ok(report.dataNotice.some((text) => text.includes('单一来源')));
  assert.ok(report.dataNotice.some((text) => text.includes('正文规则未收录')));
  assert.ok(report.dataNotice.some((text) => text.includes('分级标题规则未收录')));
  assert.ok(report.checks.some((item) => item.id === 'body.size' && item.status === 'skip'));
});