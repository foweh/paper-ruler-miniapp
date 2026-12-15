'use strict';

const FONT_ALIASES = [
  ['宋体', 'simsun', 'songti', '宋体（正文）'],
  ['黑体', 'simhei', 'heiti'],
  ['楷体', 'kaiti', '楷体_gb2312', 'kaiti_gb2312'],
  ['仿宋', 'fangsong', '仿宋_gb2312', 'fangsong_gb2312'],
  ['微软雅黑', 'microsoft yahei', 'msyh'],
  ['times new roman', 'times'],
];

function normText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[（）()]/g, '')
    .trim();
}

function fontsEqual(actual, expected) {
  const a = normText(actual);
  const e = normText(expected);
  if (!a || !e) return null;
  if (a === e) return true;
  for (const group of FONT_ALIASES) {
    if (group.some((name) => a.includes(normText(name))) && group.some((name) => e.includes(normText(name)))) {
      return true;
    }
  }
  return false;
}

function fmt(value, digits = 2) {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return Number(value).toFixed(digits).replace(/\.?0+$/, '');
}

function marginStatus(actual, expected) {
  if (actual === null || actual === undefined) return { status: 'warn', delta: null, text: '文档未读取到该值' };
  const delta = Math.abs(actual - expected);
  if (delta <= 0.05) return { status: 'pass', delta, text: '符合' };
  if (delta <= 0.15) return { status: 'warn', delta, text: `偏差 ${fmt(delta)} cm` };
  return { status: 'fail', delta, text: `偏差 ${fmt(delta)} cm` };
}

function numberStatus(actual, expected, passTolerance, warnTolerance, unit, digits = 1) {
  if (actual === null || actual === undefined) return { status: 'warn', delta: null, text: '文档未读取到该值' };
  const delta = Math.abs(actual - expected);
  if (delta <= passTolerance) return { status: 'pass', delta, text: '符合' };
  if (delta <= warnTolerance) return { status: 'warn', delta, text: `偏差 ${fmt(delta, digits)} ${unit}` };
  return { status: 'fail', delta, text: `偏差 ${fmt(delta, digits)} ${unit}` };
}

function lineText(line) {
  if (!line) return '未设置';
  if (line.type === 'fixed') return `固定值 ${fmt(line.value, 1)} 磅`;
  return `${fmt(line.value, 2)} 倍行距`;
}

function lineStatus(actual, expected) {
  if (!expected) return { status: 'skip', delta: null, text: '该校未收录行距要求' };
  if (!actual) return { status: 'warn', delta: null, text: '文档未读取到行距' };
  if (actual.type !== expected.type) {
    return { status: 'fail', delta: null, text: `文档为${lineText(actual)}，要求${lineText(expected)}` };
  }
  const passTolerance = expected.type === 'fixed' ? 1 : 0.08;
  const warnTolerance = expected.type === 'fixed' ? 2 : 0.2;
  return numberStatus(actual.value, expected.value, passTolerance, warnTolerance, expected.type === 'fixed' ? '磅' : '倍', expected.type === 'fixed' ? 1 : 2);
}

function addCheck(list, check) {
  list.push({
    id: check.id,
    group: check.group,
    label: check.label,
    actual: check.actual ?? null,
    expected: check.expected ?? null,
    actualText: check.actualText || (check.actual === null || check.actual === undefined ? '未读取到' : String(check.actual)),
    expectedText: check.expectedText || (check.expected === null || check.expected === undefined ? '未收录' : String(check.expected)),
    unit: check.unit || '',
    status: check.status || 'skip',
    delta: check.delta ?? null,
    hint: check.hint || '',
    fixable: Boolean(check.fixable),
    weight: check.weight || 1,
  });
}

function buildChecks(parsed, school) {
  const checks = [];
  const page = school.page || {};

  const pageDefs = [
    ['top', '上边距'],
    ['bottom', '下边距'],
    ['left', '左边距'],
    ['right', '右边距'],
    ['header', '页眉距'],
    ['footer', '页脚距'],
    ['gutter', '装订线'],
  ];
  for (const [key, label] of pageDefs) {
    const expected = page[key];
    const actual = parsed.margins ? parsed.margins[key] : null;
    if (expected === null || expected === undefined) {
      addCheck(checks, {
        id: `page.${key}`,
        group: '页面设置',
        label,
        actual,
        expected: null,
        unit: 'cm',
        status: 'skip',
        hint: '该校官方文件未明确这一项',
        fixable: false,
        weight: 3,
      });
      continue;
    }
    const result = marginStatus(actual, expected);
    addCheck(checks, {
      id: `page.${key}`,
      group: '页面设置',
      label,
      actual,
      expected,
      unit: 'cm',
      actualText: actual === null || actual === undefined ? '未读取到' : `${fmt(actual)} cm`,
      expectedText: `${fmt(expected)} cm`,
      status: result.status,
      delta: result.delta,
      hint: result.status === 'pass' ? '' : `Word 页面布局 → 页边距，改成 ${fmt(expected)} cm`,
      fixable: result.status !== 'pass',
      weight: key === 'gutter' ? 1 : 3,
    });
  }

  if (page.size) {
    const expected = String(page.size).toUpperCase();
    const width = parsed.pageSize && parsed.pageSize.width;
    const height = parsed.pageSize && parsed.pageSize.height;
    const isA4 = width && height && Math.abs(width - 21) < 0.2 && Math.abs(height - 29.7) < 0.2;
    const status = !width || !height ? 'warn' : expected === 'A4' && !isA4 ? 'fail' : 'pass';
    addCheck(checks, {
      id: 'page.size',
      group: '页面设置',
      label: '纸张',
      actual: width && height ? `${fmt(width)} × ${fmt(height)} cm` : null,
      expected,
      actualText: width && height ? `${fmt(width)} × ${fmt(height)} cm` : '未读取到',
      expectedText: expected,
      status,
      hint: status === 'fail' ? '页面布局 → 纸张大小，改为 A4' : '',
      fixable: false,
      weight: 2,
    });
  }

  const body = school.body || {};
  if (body.size) {
    const result = numberStatus(parsed.body.size, body.size, 0.25, 0.5, 'pt', 1);
    addCheck(checks, {
      id: 'body.size',
      group: '正文',
      label: '正文字号',
      actual: parsed.body.size,
      expected: body.size,
      unit: 'pt',
      actualText: parsed.body.size ? `${fmt(parsed.body.size, 1)} pt` : '未读取到',
      expectedText: `${fmt(body.size, 1)} pt`,
      status: result.status,
      delta: result.delta,
      hint: result.status === 'pass' ? '' : `正文样式字号改为 ${fmt(body.size, 1)} 磅（约${body.size >= 12 ? '小四' : '五号'}）`,
      fixable: result.status !== 'pass',
      weight: 3,
    });
  } else {
    addCheck(checks, {
      id: 'body.size',
      group: '正文',
      label: '正文字号',
      actual: parsed.body.size,
      expected: null,
      unit: 'pt',
      status: 'skip',
      hint: '该校规则未收录正文字号，本次不判定',
      weight: 2,
    });
  }

  if (body.font) {
    const equal = fontsEqual(parsed.body.font, body.font);
    const status = equal === null ? 'warn' : equal ? 'pass' : 'fail';
    addCheck(checks, {
      id: 'body.font',
      group: '正文',
      label: '正文字体',
      actual: parsed.body.font,
      expected: body.font,
      actualText: parsed.body.font || '未读取到',
      expectedText: body.font,
      status,
      hint: status === 'pass' ? '' : `正文样式字体改为 ${body.font}`,
      fixable: status !== 'pass',
      weight: 3,
    });
  } else {
    addCheck(checks, {
      id: 'body.font',
      group: '正文',
      label: '正文字体',
      actual: parsed.body.font,
      expected: null,
      status: 'skip',
      hint: '该校规则未收录正文字体，本次不判定',
      weight: 2,
    });
  }

  const lineResult = lineStatus(parsed.body.line, body.line);
  addCheck(checks, {
    id: 'body.line',
    group: '正文',
    label: '正文行距',
    actual: parsed.body.line ? parsed.body.line.value : null,
    expected: body.line ? body.line.value : null,
    actualText: lineText(parsed.body.line),
    expectedText: lineText(body.line),
    status: lineResult.status,
    delta: lineResult.delta,
    hint: lineResult.status === 'pass' || lineResult.status === 'skip' ? '' : `正文样式行距改为${lineText(body.line)}`,
    fixable: lineResult.status !== 'pass' && lineResult.status !== 'skip',
    weight: 2,
  });

  if (parsed.body.firstLine) {
    const expected = parsed.body.size ? Math.round(parsed.body.size * 2 * 10) / 10 : null;
    const actualPt = parsed.body.firstLine.type === 'pt' ? parsed.body.firstLine.value : null;
    const status = expected && actualPt ? (Math.abs(actualPt - expected) <= 2 ? 'pass' : 'warn') : 'skip';
    addCheck(checks, {
      id: 'body.firstLine',
      group: '正文',
      label: '首行缩进',
      actual: actualPt,
      expected,
      unit: 'pt',
      actualText: parsed.body.firstLine.type === 'chars' ? `${fmt(parsed.body.firstLine.value)} 字符` : `${fmt(actualPt, 1)} pt`,
      expectedText: expected ? `约 ${fmt(expected, 1)} pt（2 字符）` : '—',
      status,
      hint: status === 'warn' ? '正文段落首行缩进建议 2 字符' : '',
      fixable: false,
      weight: 1,
    });
  }

  const headings = school.headings || {};
  for (const level of ['h1', 'h2', 'h3']) {
    const expected = headings[level];
    if (!expected) continue;
    const quote = String(expected.quote || '');
    if (/关键词|分类号|摘要|目录|封面|致谢|参考文献/.test(quote) && !/标题/.test(quote)) {
      addCheck(checks, {
        id: `heading.${level}`,
        group: '标题',
        label: `${level.toUpperCase()} 标题`,
        actual: (parsed.headings[level] || {}).size || null,
        expected: null,
        status: 'skip',
        hint: '该校这条规则的原文指向摘要/关键词等特殊段落，未作为分级标题判定',
        weight: 1,
      });
      continue;
    }
    const actual = parsed.headings[level] || { count: 0 };
    if (!actual.count) {
      addCheck(checks, {
        id: `heading.${level}`,
        group: '标题',
        label: `${level.toUpperCase()} 标题`,
        actual: 0,
        expected: expected,
        actualText: '未识别到',
        expectedText: [expected.font, expected.size ? `${fmt(expected.size, 1)} pt` : ''].filter(Boolean).join(' / '),
        status: 'skip',
        hint: '没有识别到该级标题，本次不扣分；如果确实有标题，请用 Word 的“标题 1/2/3”样式',
        weight: 2,
      });
      continue;
    }
    if (expected.size) {
      const result = numberStatus(actual.size, expected.size, 0.25, 0.5, 'pt', 1);
      addCheck(checks, {
        id: `heading.${level}.size`,
        group: '标题',
        label: `${level.toUpperCase()} 字号`,
        actual: actual.size,
        expected: expected.size,
        unit: 'pt',
        actualText: actual.size ? `${fmt(actual.size, 1)} pt` : '未读取到',
        expectedText: `${fmt(expected.size, 1)} pt`,
        status: result.status,
        delta: result.delta,
        hint: result.status === 'pass' ? '' : `把 ${level.toUpperCase()} 标题字号改为 ${fmt(expected.size, 1)} 磅`,
        weight: 2,
      });
    }
    if (expected.font) {
      const equal = fontsEqual(actual.font, expected.font);
      addCheck(checks, {
        id: `heading.${level}.font`,
        group: '标题',
        label: `${level.toUpperCase()} 字体`,
        actual: actual.font,
        expected: expected.font,
        actualText: actual.font || '未读取到',
        expectedText: expected.font,
        status: equal === null ? 'warn' : equal ? 'pass' : 'fail',
        hint: equal === false ? `把 ${level.toUpperCase()} 标题字体改为 ${expected.font}` : '',
        weight: 1,
      });
    }
  }

  if (parsed.sectionCount > 1) {
    addCheck(checks, {
      id: 'structure.sections',
      group: '文档结构',
      label: '分节',
      actual: parsed.sectionCount,
      expected: 1,
      actualText: `${parsed.sectionCount} 节`,
      expectedText: '1 节（或按封面/正文分节）',
      status: 'warn',
      hint: '检测到多个节；封面、目录、正文分节是正常的，但各节边距可能不同，请逐节确认',
      weight: 1,
    });
  }

  addCheck(checks, {
    id: 'structure.content',
    group: '文档结构',
    label: '内容识别',
    actual: parsed.paragraphCount,
    expected: null,
    actualText: `${parsed.paragraphCount} 段 / ${parsed.tableCount} 表 / ${parsed.imageCount} 图`,
    expectedText: '—',
    status: parsed.paragraphCount > 0 ? 'pass' : 'warn',
    hint: parsed.paragraphCount > 0 ? '' : '没有识别到正文段落，请确认文档不是扫描件',
    weight: 1,
  });

  return checks;
}

function buildReport(parsed, school, meta = {}) {
  const checks = buildChecks(parsed, school);
  const graded = checks.filter((check) => check.status !== 'skip');
  const summary = { pass: 0, warn: 0, fail: 0, skip: 0 };
  for (const check of checks) summary[check.status] += 1;
  let penalty = 0;
  for (const check of graded) {
    if (check.status === 'fail') penalty += 10 * check.weight;
    else if (check.status === 'warn') penalty += 4 * check.weight;
  }
  const maxPenalty = Math.max(1, graded.reduce((sum, check) => sum + 10 * check.weight, 0));
  const score = Math.max(35, Math.round(100 - (penalty / maxPenalty) * 65));
  const grade = score >= 90 ? 'excellent' : score >= 75 ? 'good' : 'needsWork';
  const headline =
    grade === 'excellent'
      ? '格式很干净，可以直接交'
      : grade === 'good'
        ? '有几处小偏差，改完更稳'
        : '先修边距和正文，再交盲审';
  const issues = checks.filter((check) => check.status === 'fail' || check.status === 'warn');
  const canFix = checks.some((check) => check.fixable && check.status !== 'pass');
  const dataNotice = [];
  if (school.confidence === 'low') dataNotice.push('该校规则只有单一来源，建议再对照学校官网原文。');
  if (!school.body || (!school.body.size && !school.body.font && !school.body.line)) {
    dataNotice.push('该校正文规则未收录，本次只检测页面设置。');
  }
  if (!school.headings || !Object.keys(school.headings).length) {
    dataNotice.push('该校分级标题规则未收录，标题部分未做判定。');
  }
  return {
    schema: 'paper-ruler-report/1',
    reportId: meta.reportId || null,
    createdAt: new Date().toISOString(),
    school: {
      name: school.name,
      confidence: school.confidence,
      sources: school.sources || [],
      coverage: school.coverage || {},
    },
    file: meta.file || null,
    title: parsed.title || '未命名文档',
    score,
    grade,
    headline,
    summary,
    checks,
    issues,
    canFix,
    dataNotice,
    parsed: {
      sectionCount: parsed.sectionCount,
      paragraphCount: parsed.paragraphCount,
      tableCount: parsed.tableCount,
      imageCount: parsed.imageCount,
      docMargins: parsed.margins,
      docBody: parsed.body,
      docHeadings: parsed.headings,
    },
  };
}

module.exports = {
  buildReport,
  buildChecks,
  fontsEqual,
  lineText,
  _internal: { marginStatus, numberStatus, lineStatus, normText },
};