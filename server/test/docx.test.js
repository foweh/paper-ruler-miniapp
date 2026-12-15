'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { parseDocx, fixDocx, DocxError } = require('../src/lib/docx');
const { getSchool } = require('../src/catalog');

const FIXTURES = path.join(__dirname, 'fixtures');
const sample = fs.readFileSync(path.join(FIXTURES, '中南大学.docx'));
const broken = fs.readFileSync(path.join(FIXTURES, '故意排错.docx'));

test('parseDocx 读取中南大学样例的页面与正文', () => {
  const parsed = parseDocx(sample);
  assert.equal(parsed.pageSize.width, 21);
  assert.equal(parsed.pageSize.height, 29.7);
  assert.equal(parsed.margins.top, 3.17);
  assert.equal(parsed.margins.left, 2.54);
  assert.equal(parsed.sectionCount, 1);
  assert.equal(parsed.body.font, '宋体');
  assert.equal(parsed.body.size, 12);
  assert.equal(parsed.body.line.type, 'fixed');
  assert.equal(parsed.body.line.value, 20);
  assert.equal(parsed.headings.h1.count, 1);
  assert.equal(parsed.headings.h1.font, '黑体');
  assert.ok(parsed.paragraphCount > 5);
});

test('fixDocx 修复边距、纸张与正文样式', () => {
  const school = getSchool('中南大学');
  const result = fixDocx(broken, school);
  assert.ok(result.changed.includes('页面边距'));
  assert.ok(result.changed.includes('纸张大小'));
  assert.ok(result.changed.includes('正文样式'));
  const parsed = parseDocx(result.buffer);
  assert.equal(parsed.margins.top, 3.17);
  assert.equal(parsed.margins.bottom, 3.17);
  assert.equal(parsed.margins.left, 2.54);
  assert.equal(parsed.margins.right, 2.54);
  assert.equal(parsed.pageSize.width, 21);
  assert.equal(parsed.pageSize.height, 29.7);
  assert.equal(parsed.body.font, '宋体');
  assert.equal(parsed.body.size, 12);
  assert.equal(parsed.body.line.value, 20);
});

test('非 docx 输入抛出可读错误', () => {
  assert.throws(() => parseDocx(Buffer.from('not a zip')), (error) => {
    assert.ok(error instanceof DocxError);
    assert.equal(error.code, 'NOT_DOCX');
    return true;
  });
});

test('空文件被拒绝', () => {
  assert.throws(() => parseDocx(Buffer.alloc(0)), (error) => {
    assert.equal(error.code, 'EMPTY_FILE');
    return true;
  });
});