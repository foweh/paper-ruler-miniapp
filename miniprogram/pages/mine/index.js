'use strict';

const { snapshot, grantBonus } = require('../../core/entitlement');
const history = require('../../core/history');
const { getSurvey, saveError, getErrors } = require('../../core/feedback');
const { formatDate, gradeOf } = require('../../core/format');
const { APP_VERSION, DEFAULT_API_BASE, apiBase } = require('../../core/config');

Page({
  data: {
    quota: null,
    planLabel: '',
    expireText: '',
    history: [],
    surveyDone: false,
    errorCount: 0,
    version: APP_VERSION,
    apiBase: DEFAULT_API_BASE,
  },

  onShow() {
    this.refresh();
  },

  refresh() {
    const quota = snapshot();
    const list = history.listHistory().map((item) => ({
      ...item,
      dateText: formatDate(item.createdAt),
      gradeLabel: gradeOf(item.grade).label,
      gradeTone: gradeOf(item.grade).tone,
    }));
    const planLabel = quota.plan.name;
    const expireText =
      quota.plan.id === 'monthly' && quota.raw.expireAt
        ? `有效期至 ${formatDate(quota.raw.expireAt).slice(0, 10)}`
        : quota.plan.id === 'lifetime'
          ? '一次买断，长期有效'
          : '升级后每天更多次';
    this.setData({
      quota,
      planLabel,
      expireText,
      history: list,
      surveyDone: Boolean(getSurvey()),
      errorCount: getErrors().length,
      apiBase: apiBase(),
    });
  },

  goMember() {
    wx.navigateTo({ url: '/pages/member/index' });
  },

  goSurvey() {
    wx.navigateTo({ url: '/pages/survey/index' });
  },

  openReport(event) {
    const id = event.currentTarget.dataset.id;
    const report = history.getReport(id);
    if (!report) {
      wx.showToast({ title: '这条记录已清理', icon: 'none' });
      return;
    }
    getApp().globalData.lastReport = report;
    wx.navigateTo({ url: `/pages/report/index?id=${encodeURIComponent(id)}` });
  },

  feedback() {
    const errors = getErrors();
    if (!errors.length) {
      this.promptFeedback();
      return;
    }
    wx.showActionSheet({
      itemList: [`查看异常记录（${errors.length} 条）`, '补充一条新反馈'],
      success: (res) => {
        if (res.tapIndex === 0) this.showErrors();
        else this.promptFeedback();
      },
    });
  },

  showErrors() {
    const errors = getErrors().slice(0, 3);
    if (!errors.length) {
      wx.showToast({ title: '还没有异常记录', icon: 'none' });
      return;
    }
    const content = errors
      .map((item, index) => `${index + 1}. ${item.date} · ${item.code}\n${item.message}\n${item.steps || '未填写操作步骤'}`)
      .join('\n\n');
    wx.showModal({
      title: '最近的异常',
      content: content.slice(0, 900),
      confirmText: '复制最近一条',
      cancelText: '关闭',
      success: (res) => {
        if (!res.confirm) return;
        wx.setClipboardData({
          data: JSON.stringify(errors[0], null, 2),
          success: () => wx.showToast({ title: '已复制，可直接发给我', icon: 'none' }),
        });
      },
    });
  },

  promptFeedback() {
    const that = this;
    wx.showModal({
      title: '哪里不对？',
      editable: true,
      placeholderText: '写一下你刚才做了什么、看到了什么，越具体越好',
      confirmText: '提交',
      cancelText: '取消',
      success(res) {
        if (!res.confirm) return;
        const text = String(res.content || '').trim();
        if (!text) {
          wx.showToast({ title: '写一句也行', icon: 'none' });
          return;
        }
        saveError({ message: text, page: 'mine', steps: '用户从“我的”页提交' });
        const bonus = grantBonus('report');
        that.refresh();
        wx.showModal({
          title: bonus.ok ? `收到，+${bonus.bonus} 次` : '已记录',
          content: bonus.ok ? '今天的反馈奖励已到账，明天还可以再领。' : '今天已经领过反馈奖励了，这条记录仍会保留。',
          showCancel: false,
        });
      },
    });
  },

  clearHistory() {
    if (!this.data.history.length) {
      wx.showToast({ title: '还没有记录', icon: 'none' });
      return;
    }
    const that = this;
    wx.showModal({
      title: '清空体检记录？',
      content: '只删除本机的报告缓存，不影响服务端，也不影响额度。',
      confirmText: '清空',
      confirmColor: '#B23A2B',
      success(res) {
        if (!res.confirm) return;
        history.clearHistory();
        that.refresh();
        wx.showToast({ title: '已清空', icon: 'success' });
      },
    });
  },

  showApi() {
    const that = this;
    wx.showModal({
      title: '接口地址',
      content: this.data.apiBase,
      editable: true,
      placeholderText: 'http://电脑局域网IP:8090',
      confirmText: '保存',
      success(res) {
        if (!res.confirm) return;
        const value = String(res.content || '').trim().replace(/\/+$/, '');
        if (!/^https?:\/\/[^\s]+$/.test(value)) {
          wx.showToast({ title: '要以 http:// 开头', icon: 'none' });
          return;
        }
        wx.setStorageSync('paper_ruler_api', value);
        that.setData({ apiBase: value });
        wx.showToast({ title: '已保存', icon: 'success' });
      },
    });
  },

  showData() {
    wx.showModal({
      title: '数据从哪里来',
      content:
        '规则来自 138 所高校公开的 Word 模板、LaTeX 宏包与撰写规范原文，只提取页边距、字号、行距等事实性参数。\n\n不收集、不分发学校模板文件。每条规则都带置信度，缺口会明确标“未收录”。',
      showCancel: false,
      confirmText: '知道了',
    });
  },

  showAbout() {
    wx.showModal({
      title: '论文尺',
      content: `版本 ${APP_VERSION}\n\n一个只做“论文格式体检”的小工具。不上传云端长期保存，不做 AI 代写，不碰学术不端。\n\n接口：${this.data.apiBase}`,
      showCancel: false,
      confirmText: '好',
    });
  },

  goHome() {
    wx.reLaunch({ url: '/pages/home/index' });
  },

  onShareAppMessage() {
    return {
      title: '论文尺 · 交之前再量一遍',
      path: '/pages/home/index',
    };
  },
});