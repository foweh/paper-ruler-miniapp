'use strict';

const { apiBase } = require('./config');

function parsePayload(data) {
  if (typeof data === 'string') {
    try {
      return JSON.parse(data);
    } catch (error) {
      return null;
    }
  }
  return data || null;
}

function normalizeError(statusCode, payload, fallback) {
  const message =
    (payload && payload.error && payload.error.message) ||
    (statusCode === 413 ? '文件超过 15MB，请精简后再试' : '') ||
    (statusCode === 0 ? '网络连接失败，请检查网络或后端地址' : '') ||
    fallback ||
    '服务暂时不可用';
  const error = new Error(message);
  error.code = payload && payload.error ? payload.error.code : 'NETWORK';
  error.statusCode = statusCode;
  error.rawMessage = fallback || '';
  return error;
}

function request(path, options = {}) {
  return new Promise((resolve, reject) => {
    wx.request({
      url: `${apiBase()}${path}`,
      method: options.method || 'GET',
      data: options.data || {},
      timeout: options.timeout || 15000,
      header: { 'content-type': 'application/json' },
      success(res) {
        const payload = parsePayload(res.data);
        if (res.statusCode >= 200 && res.statusCode < 300 && payload && payload.ok !== false) {
          resolve(payload);
        } else {
          reject(normalizeError(res.statusCode, payload));
        }
      },
      fail(error) {
        reject(normalizeError(0, null, error.errMsg || '网络连接失败'));
      },
    });
  });
}

function checkDocx({ filePath, school, action = 'fix', onProgress }) {
  return new Promise((resolve, reject) => {
    const task = wx.uploadFile({
      url: `${apiBase()}/api/check`,
      filePath,
      name: 'file',
      timeout: 90000,
      formData: { school, action },
      success(res) {
        const payload = parsePayload(res.data);
        if (res.statusCode >= 200 && res.statusCode < 300 && payload && payload.ok) {
          resolve(payload.report);
        } else {
          reject(normalizeError(res.statusCode, payload));
        }
      },
      fail(error) {
        reject(normalizeError(0, null, error.errMsg || '上传失败，请检查网络'));
      },
    });
    if (task && task.onProgressUpdate && typeof onProgress === 'function') {
      task.onProgressUpdate((event) => onProgress(event.progress || 0));
    }
  });
}

function downloadAndOpen(url) {
  return new Promise((resolve, reject) => {
    wx.downloadFile({
      url,
      timeout: 60000,
      success(res) {
        if (res.statusCode !== 200) {
          reject(new Error('下载失败，请重新生成修复版'));
          return;
        }
        wx.openDocument({
          filePath: res.tempFilePath,
          fileType: 'docx',
          showMenu: true,
          success: () => resolve(res.tempFilePath),
          fail: () => reject(new Error('无法打开文档，请确认微信有文件打开权限')),
        });
      },
      fail() {
        reject(new Error('下载失败，请检查网络'));
      },
    });
  });
}

module.exports = {
  request,
  checkDocx,
  downloadAndOpen,
  parsePayload,
  normalizeError,
};