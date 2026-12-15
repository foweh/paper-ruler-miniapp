'use strict';

const { getSurvey, saveSurvey } = require('../../core/feedback');
const { grantBonus, snapshot } = require('../../core/entitlement');

const QUESTIONS = [
  {
    id: 'stage',
    title: '你现在处于哪个阶段？',
    options: ['本科', '硕士', '博士', '已经工作'],
  },
  {
    id: 'pain',
    title: '最常被退回的格式问题是？',
    options: ['页边距/纸张', '字号/行距/字体', '标题层级', '目录与页码', '参考文献'],
  },
  {
    id: 'value',
    title: '如果只能保留一个功能，你选？',
    options: ['逐项体检报告', '一键生成修复版', '学校规则查询', '模板来源链接'],
  },
  {
    id: 'price',
    title: '19.9 买断 / 9.9 单月，你能接受吗？',
    options: ['买断更合适', '单月更合适', '都偏高', '免费就够'],
  },
];

Page({
  data: {
    questions: QUESTIONS,
    answers: {},
    submitted: false,
    quota: null,
    progress: 0,
  },

  onLoad() {
    const saved = getSurvey();
    if (saved) {
      this.setData({ submitted: true, answers: saved.answers || {} });
    }
    this.setData({ quota: snapshot() });
  },

  chooseOption(event) {
    if (this.data.submitted) return;
    const { q, option } = event.currentTarget.dataset;
    const answers = { ...this.data.answers, [q]: option };
    const answered = QUESTIONS.filter((item) => answers[item.id]).length;
    this.setData({
      answers,
      progress: Math.round((answered / QUESTIONS.length) * 100),
    });
  },

  submit() {
    if (this.data.submitted) return;
    const answers = this.data.answers;
    if (QUESTIONS.some((item) => !answers[item.id])) {
      wx.showToast({ title: '还有一题没选', icon: 'none' });
      return;
    }
    saveSurvey(answers);
    const bonus = grantBonus('survey');
    this.setData({
      submitted: true,
      quota: snapshot(),
    });
    wx.showModal({
      title: bonus.ok ? `谢谢，+${bonus.bonus} 次` : '今天已经领过了',
      content: bonus.ok ? '奖励已到账，明天还可以再填一次。' : '答案已记录；奖励每天只能领一次。',
      showCancel: false,
      confirmText: '去体检',
      success: () => wx.redirectTo({ url: '/pages/check/index' }),
    });
  },

  goBack() {
    wx.navigateBack();
  },
});