'use strict';

const { snapshot, activate, PLANS } = require('../../core/entitlement');
const { planLabel, formatDate } = require('../../core/format');

Page({
  data: {
    quota: null,
    planLabel: '',
    selected: 'lifetime',
    plans: [
      {
        id: 'lifetime',
        name: '永久买断',
        price: '19.9',
        unit: '一次',
        daily: 100,
        tag: '最划算',
        desc: '适合整个毕业季反复改',
        features: ['每天 100 次体检', '修复版不限次下载', '长期有效，不续费', '后续规则库更新可用'],
      },
      {
        id: 'monthly',
        name: '单月会员',
        price: '9.9',
        unit: '30 天',
        daily: 200,
        tag: '短期冲刺',
        desc: '适合送审前集中改格式',
        features: ['每天 200 次体检', '修复版不限次下载', '30 天有效期', '到期自动回免费版'],
      },
    ],
  },

  onShow() {
    this.refresh();
  },

  refresh() {
    const quota = snapshot();
    this.setData({ quota, planLabel: planLabel(quota.plan) });
  },

  choosePlan(event) {
    this.setData({ selected: event.currentTarget.dataset.id });
  },

  activateSelected() {
    const plan = PLANS[this.data.selected];
    if (!plan) return;
    const quota = this.data.quota;
    if (quota && quota.isMember) {
      wx.showToast({ title: '当前已是会员', icon: 'none' });
      return;
    }
    wx.showModal({
      title: `开通${plan.name}`,
      content: `¥${plan.price}，每天 ${plan.daily} 次。\n\n当前是内测阶段：点击确认直接开通，不扣款、不拉起微信支付。`,
      confirmText: '内测开通',
      confirmColor: '#B23A2B',
      success: (res) => {
        if (!res.confirm) return;
        const result = activate(plan.id);
        if (!result.ok) {
          wx.showToast({ title: result.message, icon: 'none' });
          return;
        }
        this.refresh();
        wx.showModal({
          title: '已开通',
          content: `${plan.name}已生效，每天 ${plan.daily} 次。\n${plan.days ? `有效期至 ${formatDate(result.value.expireAt).slice(0, 10)}` : '长期有效。'}`,
          showCancel: false,
          confirmText: '开始体检',
          success: () => wx.redirectTo({ url: '/pages/check/index' }),
        });
      },
    });
  },

  goCheck() {
    wx.redirectTo({ url: '/pages/check/index' });
  },

  onShareAppMessage() {
    return {
      title: '论文尺会员 · 19.9 买断，每天 100 次体检',
      path: '/pages/member/index',
    };
  },
});