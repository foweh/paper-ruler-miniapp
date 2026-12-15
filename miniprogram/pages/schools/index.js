'use strict';

const catalog = require('../../data/schools');
const { confidenceOf, marginSummary, bodySummary, lineText } = require('../../core/format');

const FILTERS = [
  { key: 'all', label: '全部' },
  { key: 'high', label: '高置信' },
  { key: 'template', label: '有模板' },
  { key: 'body', label: '正文完整' },
];

Page({
  data: {
    query: '',
    filter: 'all',
    filters: FILTERS,
    items: [],
    total: catalog.stats.total,
    shown: 0,
    mode: 'browse',
  },

  onLoad(options) {
    const query = options.q ? decodeURIComponent(options.q) : '';
    this.setData({ query, mode: options.mode === 'select' ? 'select' : 'browse' });
    this.apply();
  },

  onShow() {
    this.apply();
  },

  onQuery(event) {
    this.setData({ query: event.detail.value });
    this.apply();
  },

  clearQuery() {
    this.setData({ query: '' });
    this.apply();
  },

  setFilter(event) {
    this.setData({ filter: event.currentTarget.dataset.key });
    this.apply();
  },

  apply() {
    const query = String(this.data.query || '').trim().toLowerCase();
    const filter = this.data.filter;
    const items = catalog.schools
      .filter((school) => (query ? school.name.toLowerCase().includes(query) : true))
      .filter((school) => {
        if (filter === 'high') return school.confidence === 'high';
        if (filter === 'template') return school.files && school.files.template;
        if (filter === 'body') return Boolean(school.body && school.body.size && school.body.font);
        return true;
      })
      .map((school) => ({
        name: school.name,
        confidence: school.confidence,
        confidenceLabel: confidenceOf(school.confidence).label,
        confidenceTone: confidenceOf(school.confidence).tone,
        margin: marginSummary(school.page),
        body: bodySummary(school.body),
        line: lineText(school.body && school.body.line),
        hasTemplate: Boolean(school.files && school.files.template),
        hasHeadings: Boolean(school.headings && Object.keys(school.headings).length),
        warnings: school.warnings || [],
      }));
    this.setData({ items, shown: items.length });
  },

  openSchool(event) {
    const name = event.currentTarget.dataset.name;
    if (this.data.mode === 'select') {
      getApp().globalData.pendingSchool = name;
      wx.navigateBack();
      return;
    }
    wx.navigateTo({ url: `/pages/school/index?name=${encodeURIComponent(name)}` });
  },

  goHome() {
    wx.reLaunch({ url: '/pages/home/index' });
  },

  onShareAppMessage() {
    return {
      title: '138 所高校论文格式规则库',
      path: '/pages/schools/index',
    };
  },
});