'use strict';

const catalog = require('../../data/schools');
const { confidenceOf, lineText } = require('../../core/format');

const SOURCE_LABELS = {
  'word-template': '官方 Word 模板',
  'docx-probe': 'Word 文档实测',
  latex: 'LaTeX 宏包',
  'latex-probe': 'LaTeX 实测',
  'pdf-spec': '规范 PDF 原文',
  'glm-from-spec': '规范原文抽取',
  'spec-manual': '人工核对',
};

function valueOr(value, suffix = '') {
  if (value === null || value === undefined || value === '') return '未规定';
  return `${value}${suffix}`;
}

Page({
  data: {
    school: null,
    pageRows: [],
    bodyRows: [],
    headings: [],
    coverage: [],
    sources: [],
    warnings: [],
    confidence: null,
  },

  onLoad(options) {
    const name = decodeURIComponent(options.name || '');
    const school = catalog.schools.find((item) => item.name === name);
    if (!school) {
      wx.setNavigationBarTitle({ title: '学校不存在' });
      return;
    }
    const page = school.page || {};
    const body = school.body || {};
    const pageRows = [
      { key: 'top', label: '上边距', value: valueOr(page.top, ' cm'), raw: page.top },
      { key: 'bottom', label: '下边距', value: valueOr(page.bottom, ' cm'), raw: page.bottom },
      { key: 'left', label: '左边距', value: valueOr(page.left, ' cm'), raw: page.left },
      { key: 'right', label: '右边距', value: valueOr(page.right, ' cm'), raw: page.right },
      { key: 'header', label: '页眉距', value: valueOr(page.header, ' cm'), raw: page.header },
      { key: 'footer', label: '页脚距', value: valueOr(page.footer, ' cm'), raw: page.footer },
      { key: 'gutter', label: '装订线', value: valueOr(page.gutter, ' cm'), raw: page.gutter },
    ];
    const bodyRows = [
      { label: '正文字体', value: valueOr(body.font), missing: !body.font },
      { label: '正文字号', value: valueOr(body.size, ' pt'), missing: !body.size },
      { label: '正文行距', value: body.line ? lineText(body.line) : '未收录', missing: !body.line },
    ];
    const headings = ['h1', 'h2', 'h3'].map((level) => {
      const item = (school.headings || {})[level];
      return {
        level: level.toUpperCase(),
        label: level === 'h1' ? '一级标题' : level === 'h2' ? '二级标题' : '三级标题',
        font: item && item.font ? item.font : '—',
        size: item && item.size ? `${item.size} pt` : '—',
        bold: item && item.bold ? '加粗' : '—',
        exists: Boolean(item),
      };
    });
    const coverage = [
      { label: '页面', value: Math.round(((school.coverage && school.coverage.page) || 0) * 100) },
      { label: '正文', value: Math.round(((school.coverage && school.coverage.body) || 0) * 100) },
      { label: '标题', value: Math.round(((school.coverage && school.coverage.headings) || 0) * 100) },
    ];
    const sources = (school.sources || []).map((code) => SOURCE_LABELS[code] || code);
    this.setData({
      school,
      pageRows,
      bodyRows,
      headings,
      coverage,
      sources,
      warnings: school.warnings || [],
      confidence: confidenceOf(school.confidence),
    });
    wx.setNavigationBarTitle({ title: school.name });
  },

  startCheck() {
    if (!this.data.school) return;
    const name = this.data.school.name;
    wx.navigateTo({ url: `/pages/check/index?school=${encodeURIComponent(name)}` });
  },

  goSchools() {
    wx.navigateBack({
      fail: () => wx.reLaunch({ url: '/pages/schools/index' }),
    });
  },

  goHome() {
    wx.reLaunch({ url: '/pages/home/index' });
  },

  onShareAppMessage() {
    const school = this.data.school;
    if (!school) {
      return { title: '论文尺 · 138 所高校格式规则库', path: '/pages/schools/index' };
    }
    return {
      title: `${school.name} 论文格式规则`,
      path: `/pages/school/index?name=${encodeURIComponent(school.name)}`,
    };
  },
});