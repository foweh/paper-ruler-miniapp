'use strict';

const INDEX_KEY = 'paper_ruler_history_v1';
const REPORT_PREFIX = 'paper_ruler_report_';
const MAX_HISTORY = 30;
// 历史里每一条都要能重新打开；报告 JSON 约 10–20KB，30 条仍在 10MB storage 限额内。
const MAX_FULL_REPORTS = MAX_HISTORY;

function readIndex() {
  const value = wx.getStorageSync(INDEX_KEY);
  return Array.isArray(value) ? value : [];
}

function writeIndex(list) {
  wx.setStorageSync(INDEX_KEY, list);
}

function saveCheck({ report, schoolName, file }) {
  const id = report.reportId || `local-${Date.now()}`;
  const item = {
    id,
    school: schoolName,
    score: report.score,
    grade: report.grade,
    title: report.title,
    fileName: file ? file.name : '',
    createdAt: Date.now(),
  };
  const list = readIndex().filter((row) => row.id !== id);
  list.unshift(item);
  const kept = list.slice(0, MAX_HISTORY);
  const removed = list.slice(MAX_HISTORY);
  for (const row of removed) {
    wx.removeStorageSync(`${REPORT_PREFIX}${row.id}`);
  }
  writeIndex(kept);
  wx.setStorageSync(`${REPORT_PREFIX}${id}`, report);
  const full = kept.slice(0, MAX_FULL_REPORTS);
  for (const row of kept) {
    if (!full.some((x) => x.id === row.id)) {
      wx.removeStorageSync(`${REPORT_PREFIX}${row.id}`);
    }
  }
  return item;
}

function listHistory() {
  return readIndex();
}

function getReport(id) {
  return wx.getStorageSync(`${REPORT_PREFIX}${id}`) || null;
}

function clearHistory() {
  for (const row of readIndex()) {
    wx.removeStorageSync(`${REPORT_PREFIX}${row.id}`);
  }
  wx.removeStorageSync(INDEX_KEY);
}

function removeHistory(id) {
  writeIndex(readIndex().filter((row) => row.id !== id));
  wx.removeStorageSync(`${REPORT_PREFIX}${id}`);
}

module.exports = {
  saveCheck,
  listHistory,
  getReport,
  clearHistory,
  removeHistory,
};