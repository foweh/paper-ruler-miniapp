'use strict';

const catalog = require('../../data/schools');
const { snapshot, consume, refund, grantBonus } = require('../../core/entitlement');
const { checkDocx } = require('../../core/api');
const history = require('../../core/history');
const { saveError, updateError } = require('../../core/feedback');
const { marginSummary, bodySummary, formatBytes, confidenceOf } = require('../../core/format');

Page({
  data: {
    school: null,
    schoolMeta: null,
    confidence: null,
    file: null,
    fileSizeText: '',
    withFix: true,
    checking: false,
    progress: 0,
    quota: null,
    errorText: '',
  },

  onLoad(options) {
    if (options.school) {
      const name = decodeURIComponent(options.school);
      const school = catalog.schools.find((item) => item.name === name);
      if (school) this.setSchool(school);
    }
    this.refreshQuota();
  },

  onShow() {
    const app = getApp();
    if (app.globalData.pendingSchool) {
      const school = catalog.schools.find((item) => item.name === app.globalData.pendingSchool);
      app.globalData.pendingSchool = null;
      if (school) this.setSchool(school);
    }
    this.refreshQuota();
  },

  setSchool(school) {
    this.setData({
      school,
      schoolMeta: {
        margin: marginSummary(school.page),
        body: bodySummary(school.body),
      },
      confidence: confidenceOf(school.confidence),
    });
  },

  refreshQuota() {
    this.setData({ quota: snapshot() });
  },

  chooseSchool() {
    wx.navigateTo({ url: '/pages/schools/index?mode=select' });
  },

  chooseFile() {
    if (this._checking || this.data.checking) return;
    wx.chooseMessageFile({
      count: 1,
      type: 'file',
      extension: ['docx'],
      success: (res) => {
        const file = res.tempFiles && res.tempFiles[0];
        if (!file) return;
        if (!/\.docx$/i.test(file.name || '')) {
          wx.showToast({ title: '只支持 .docx 文件', icon: 'none' });
          return;
        }
        if (file.size > 15 * 1024 * 1024) {
          wx.showToast({ title: '文件超过 15MB', icon: 'none' });
          return;
        }
        this.setData({
          file: { name: file.name, size: file.size, path: file.path },
          fileSizeText: formatBytes(file.size),
          errorText: '',
        });
      },
      fail: (error) => {
        if (String(error.errMsg || '').includes('cancel')) return;
        wx.showToast({ title: '没有选到文件', icon: 'none' });
      },
    });
  },

  removeFile() {
    if (this._checking || this.data.checking) return;
    this.setData({ file: null, fileSizeText: '', progress: 0, errorText: '' });
  },

  onFixChange(event) {
    this.setData({ withFix: Boolean(event.detail.value) });
  },

  goMember() {
    wx.navigateTo({ url: '/pages/member/index' });
  },

  openSample() {
    wx.navigateTo({ url: '/pages/report/index?demo=1' });
  },

  async startCheck() {
    const { school, file, checking } = this.data;
    if (this._checking || checking) return;
    if (!school) {
      wx.showToast({ title: '先选学校', icon: 'none' });
      return;
    }
    if (!file) {
      wx.showToast({ title: '先选 .docx 文件', icon: 'none' });
      return;
    }
    const quota = snapshot();
    if (quota.remaining < 1) {
      wx.showModal({
        title: '今日次数用完了',
        content: `免费版每天 ${quota.limit} 次。升级会员或做一次使用调查，都能继续。`,
        confirmText: '去升级',
        cancelText: '知道了',
        success: (res) => {
          if (res.confirm) this.goMember();
        },
      });
      return;
    }
    this._checking = true;
    consume(1);
    this.refreshQuota();
    this.setData({ checking: true, progress: 0, errorText: '' });
    try {
      const report = await checkDocx({
        filePath: file.path,
        school: school.name,
        action: this.data.withFix ? 'fix' : 'check',
        onProgress: (progress) => this.setData({ progress }),
      });
      history.saveCheck({ report, schoolName: school.name, file });
      getApp().globalData.lastReport = report;
      this.setData({ checking: false, progress: 100 });
      wx.navigateTo({ url: `/pages/report/index?id=${encodeURIComponent(report.reportId || '')}` });
    } catch (error) {
      const raw = error.rawMessage ? `；原始错误=${error.rawMessage}` : '';
      const steps = `学校=${school.name}；文件=${file.name || '未知'}；生成修复版=${this.data.withFix ? '是' : '否'}${raw}`;
      const record = saveError({
        message: error.message || '体检失败',
        code: error.code || 'CHECK_FAILED',
        page: 'check',
        steps,
      });
      refund(1);
      this.refreshQuota();
      this.setData({
        checking: false,
        progress: 0,
        errorText: error.message || '体检失败，请稍后再试',
      });
      wx.showModal({
        title: '体检没有完成',
        content: `${error.message || '服务暂时不可用'}\n\n次数已退回。补充你刚才的操作，首次提交 +3 次。`,
        editable: true,
        placeholderText: '刚才选了什么学校/文件？卡在哪一步？',
        confirmText: '提交并 +3',
        cancelText: '先不填',
        success: (res) => {
          if (!res.confirm) return;
          const note = String(res.content || '').trim();
          if (!note) return;
          updateError(record.id, { steps: `${steps}；用户补充：${note}` });
          const bonus = grantBonus('report');
          wx.showToast({
            title: bonus.ok ? '+3 次已到账' : '今天已领过反馈奖励',
            icon: 'none',
          });
        },
      });
    } finally {
      this._checking = false;
    }
  },
});