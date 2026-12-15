'use strict';

const { ensureDaily } = require('./core/entitlement');
const { saveError } = require('./core/feedback');

function currentRoute() {
  const pages = getCurrentPages();
  const page = pages[pages.length - 1];
  return page && page.route ? page.route : 'app';
}

App({
  globalData: {
    lastReport: null,
    lastFile: null,
    lastSchool: null,
  },
  onLaunch() {
    ensureDaily();
    const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    this.globalData.safeBottom = Math.max(0, (info.screenHeight || 0) - (info.safeArea ? info.safeArea.bottom : 0));
  },
  onError(error) {
    try {
      saveError({
        message: String(error && error.message ? error.message : error || '未知异常'),
        code: 'APP_ERROR',
        page: currentRoute(),
        steps: '小程序全局异常；请在“我的 → 问题反馈”补充异常前操作',
      });
    } catch (_) {
      /* 记录失败不能影响主流程 */
    }
  },
  onUnhandledRejection(event) {
    try {
      const reason = event && event.reason;
      saveError({
        message: String(reason && reason.message ? reason.message : reason || '未处理的 Promise 异常'),
        code: 'UNHANDLED_REJECTION',
        page: currentRoute(),
        steps: '未处理的异步异常；请在“我的 → 问题反馈”补充异常前操作',
      });
    } catch (_) {
      /* 记录失败不能影响主流程 */
    }
  },
});