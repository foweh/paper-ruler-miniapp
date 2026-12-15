'use strict';

const history = require('../../core/history');
const { downloadAndOpen } = require('../../core/api');
const { statusOf, gradeOf, formatDate, confidenceOf } = require('../../core/format');

const MANUAL_CHECKS = [
  '封面：姓名、学号、导师、学院、日期是否齐全',
  '目录：页码是否与正文一致，点“更新域”重排',
  '页眉：文字、奇偶页、分节后是否断掉',
  '页码：封面不编码，摘要/目录/正文是否分节编码',
  '图表：三线表、图题表题、编号是否连续',
  '参考文献：格式、角标、按正文出现顺序编号',
];

function groupChecks(checks, onlyIssues) {
  const filtered = onlyIssues ? checks.filter((check) => check.status === 'fail' || check.status === 'warn') : checks;
  const order = ['页面设置', '正文', '标题', '文档结构'];
  const groups = [];
  for (const name of order) {
    const list = filtered.filter((check) => check.group === name);
    if (!list.length) continue;
    groups.push({
      name,
      count: list.length,
      checks: list.map((check) => {
        const status = statusOf(check.status);
        return {
          ...check,
          tone: status.tone,
          statusLabel: status.label,
        };
      }),
    });
  }
  return groups;
}

Page({
  data: {
    report: null,
    schoolName: '',
    dateText: '',
    fileName: '',
    gradeLabel: '',
    gradeTone: '',
    ringStyle: '',
    groups: [],
    onlyIssues: true,
    summary: null,
    dataNotice: [],
    manualChecks: MANUAL_CHECKS,
    isDemo: false,
    downloading: false,
    confidence: null,
  },

  onLoad(options) {
    const isDemo = options.demo === '1';
    let report = null;
    if (isDemo) {
      report = require('../../data/demo-report');
    } else if (getApp().globalData.lastReport) {
      report = getApp().globalData.lastReport;
    } else if (options.id) {
      report = history.getReport(decodeURIComponent(options.id));
    }
    if (!report) {
      wx.setNavigationBarTitle({ title: '报告不可用' });
      return;
    }
    const grade = gradeOf(report.grade);
    const score = Math.max(0, Math.min(100, Number(report.score) || 0));
    const ringColor = grade.tone === 'green' ? '#4F6B57' : grade.tone === 'amber' ? '#A66B22' : '#B23A2B';
    const groups = groupChecks(report.checks || [], true);
    this.setData({
      report,
      schoolName: report.school ? report.school.name : '',
      dateText: formatDate(report.createdAt),
      fileName: report.file ? report.file.name : report.title,
      gradeLabel: grade.label,
      gradeTone: grade.tone,
      ringStyle: `background: conic-gradient(${ringColor} 0 ${score}%, #ece6db ${score}% 100%)`,
      groups,
      summary: report.summary,
      dataNotice: report.dataNotice || [],
      isDemo,
      confidence: confidenceOf(report.school && report.school.confidence),
    });
    wx.setNavigationBarTitle({ title: isDemo ? '示例报告' : '体检报告' });
  },

  setFilter(event) {
    if (!this.data.report) return;
    const onlyIssues = event.currentTarget.dataset.key === 'issues';
    this.setData({
      onlyIssues,
      groups: groupChecks(this.data.report.checks || [], onlyIssues),
    });
  },

  async downloadFixed() {
    const { report, downloading } = this.data;
    if (this._downloading || downloading || !report) return;
    if (!report.downloadUrl) {
      wx.showToast({ title: '这份报告没有修复版', icon: 'none' });
      return;
    }
    this._downloading = true;
    this.setData({ downloading: true });
    wx.showLoading({ title: '下载修复版…', mask: true });
    try {
      await downloadAndOpen(report.downloadUrl);
      wx.hideLoading();
      wx.showToast({ title: '已打开，可另存', icon: 'success' });
    } catch (error) {
      wx.hideLoading();
      wx.showModal({
        title: '下载失败',
        content: `${error.message || '请稍后重试'}\n\n修复版文件只在服务端保留 30 分钟；过期或服务重启后需要重新生成。`,
        confirmText: '重新体检',
        cancelText: '稍后再试',
        success: (res) => {
          if (res.confirm) this.goCheck();
        },
      });
    } finally {
      this._downloading = false;
      this.setData({ downloading: false });
    }
  },

  goMember() {
    wx.navigateTo({ url: '/pages/member/index' });
  },

  goCheck() {
    const school = this.data.schoolName;
    const query = school ? `?school=${encodeURIComponent(school)}` : '';
    wx.redirectTo({ url: `/pages/check/index${query}` });
  },

  goHome() {
    wx.reLaunch({ url: '/pages/home/index' });
  },

  onShareAppMessage() {
    if (!this.data.report) {
      return { title: '论文尺 · 交之前再量一遍', path: '/pages/home/index' };
    }
    return {
      title: `${this.data.schoolName} 论文格式体检 · ${this.data.report.score} 分`,
      path: '/pages/home/index',
    };
  },
});