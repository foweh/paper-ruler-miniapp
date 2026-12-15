'use strict';

const catalog = require('../../data/schools');
const { snapshot } = require('../../core/entitlement');
const history = require('../../core/history');
const { formatDate, gradeOf } = require('../../core/format');

Page({
  data: {
    stats: catalog.stats,
    query: '',
    suggestions: [],
    recent: [],
    quota: null,
    checkCount: 17,
  },

  onShow() {
    this.refresh();
  },

  refresh() {
    const quota = snapshot();
    const recent = history.listHistory().slice(0, 3).map((item) => ({
      ...item,
      dateText: formatDate(item.createdAt),
      gradeLabel: gradeOf(item.grade).label,
      gradeTone: gradeOf(item.grade).tone,
    }));
    this.setData({ quota, recent });
  },

  onQuery(event) {
    const query = String(event.detail.value || '').trim();
    if (!query) {
      this.setData({ query, suggestions: [] });
      return;
    }
    const lower = query.toLowerCase();
    const suggestions = catalog.schools
      .filter((school) => school.name.toLowerCase().includes(lower))
      .slice(0, 6)
      .map((school) => ({
        name: school.name,
        confidence: school.confidence,
        meta: `${school.page.top ?? '—'} / ${school.page.bottom ?? '—'} / ${school.page.left ?? '—'} / ${school.page.right ?? '—'} cm`,
      }));
    this.setData({ query, suggestions });
  },

  submitSearch() {
    const query = this.data.query.trim();
    wx.navigateTo({ url: `/pages/schools/index?q=${encodeURIComponent(query)}` });
  },

  openSuggestion(event) {
    const name = event.currentTarget.dataset.name;
    wx.navigateTo({ url: `/pages/school/index?name=${encodeURIComponent(name)}` });
  },

  goSchools() {
    wx.navigateTo({ url: '/pages/schools/index' });
  },

  goCheck() {
    wx.navigateTo({ url: '/pages/check/index' });
  },

  goMember() {
    wx.navigateTo({ url: '/pages/member/index' });
  },

  openRecent(event) {
    const id = event.currentTarget.dataset.id;
    const report = history.getReport(id);
    if (!report) {
      wx.showToast({ title: '这条记录已清理', icon: 'none' });
      return;
    }
    getApp().globalData.lastReport = report;
    wx.navigateTo({ url: `/pages/report/index?id=${encodeURIComponent(id)}` });
  },

  onShareAppMessage() {
    return {
      title: '论文尺 · 138 所高校论文格式体检',
      path: '/pages/home/index',
    };
  },
});