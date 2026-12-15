'use strict';

const DEFAULT_API_BASE = 'http://127.0.0.1:8090';

function apiBase() {
  return (wx.getStorageSync('paper_ruler_api') || DEFAULT_API_BASE).replace(/\/+$/, '');
}

module.exports = {
  APP_NAME: '论文尺',
  APP_VERSION: '0.1.0',
  DEFAULT_API_BASE,
  apiBase,
  SUPPORT_EMAIL: 'paper-ruler@example.com',
  FREE_DAILY: 3,
  SURVEY_BONUS: 3,
  REPORT_BONUS: 3,
};