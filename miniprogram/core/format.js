'use strict';

const CONFIDENCE = {
  high: { label: '高置信', tone: 'green', desc: '两类以上独立来源' },
  medium: { label: '中置信', tone: 'amber', desc: '有官方来源，建议核对原文' },
  low: { label: '待核验', tone: 'red', desc: '单一来源，不建议无人值守' },
};

const STATUS = {
  pass: { label: '通过', tone: 'green' },
  warn: { label: '注意', tone: 'amber' },
  fail: { label: '偏差', tone: 'red' },
  skip: { label: '未收录', tone: 'ghost' },
};

const GRADE = {
  excellent: { label: '格式很干净', tone: 'green' },
  good: { label: '小修即可', tone: 'amber' },
  needsWork: { label: '建议先修', tone: 'red' },
};

function confidenceOf(value) {
  return CONFIDENCE[value] || CONFIDENCE.low;
}

function statusOf(value) {
  return STATUS[value] || STATUS.skip;
}

function gradeOf(value) {
  return GRADE[value] || GRADE.needsWork;
}

function formatDate(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${y}.${m}.${d} ${hh}:${mm}`;
}

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function marginSummary(page) {
  if (!page) return '边距未收录';
  const parts = [];
  if (page.top !== null && page.top !== undefined) parts.push(`上${page.top}`);
  if (page.bottom !== null && page.bottom !== undefined) parts.push(`下${page.bottom}`);
  if (page.left !== null && page.left !== undefined) parts.push(`左${page.left}`);
  if (page.right !== null && page.right !== undefined) parts.push(`右${page.right}`);
  return parts.length ? `${parts.join(' · ')} cm` : '边距未收录';
}

function lineText(line) {
  if (!line) return '未收录';
  if (line.type === 'fixed') return `${line.value} 磅固定值`;
  return `${line.value} 倍`;
}

function bodySummary(body) {
  if (!body) return '正文规则未收录';
  const parts = [];
  if (body.font) parts.push(body.font);
  if (body.size) parts.push(`${body.size}pt`);
  if (body.line) parts.push(lineText(body.line));
  return parts.length ? parts.join(' · ') : '正文规则未收录';
}

function planLabel(plan) {
  if (!plan) return '免费版';
  if (plan.id === 'monthly') return '单月会员';
  if (plan.id === 'lifetime') return '永久买断';
  return '免费版';
}

module.exports = {
  confidenceOf,
  statusOf,
  gradeOf,
  formatDate,
  formatBytes,
  marginSummary,
  bodySummary,
  lineText,
  planLabel,
};