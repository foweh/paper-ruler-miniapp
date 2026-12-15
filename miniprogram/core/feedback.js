'use strict';

const SURVEY_KEY = 'paper_ruler_survey_v1';
const ERRORS_KEY = 'paper_ruler_errors_v1';

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getSurvey() {
  const value = wx.getStorageSync(SURVEY_KEY);
  return value && value.date === today() ? value : null;
}

function saveSurvey(answers) {
  const value = { date: today(), answers, createdAt: Date.now() };
  wx.setStorageSync(SURVEY_KEY, value);
  return value;
}

function getErrors() {
  const value = wx.getStorageSync(ERRORS_KEY);
  return Array.isArray(value) ? value : [];
}

function saveError({ message, code, page, steps, contact }) {
  const list = getErrors();
  const item = {
    id: `err-${Date.now()}`,
    date: today(),
    code: String(code || 'UNKNOWN').slice(0, 40),
    message: String(message || '').slice(0, 500),
    page: String(page || ''),
    steps: String(steps || '').slice(0, 1000),
    contact: String(contact || '').slice(0, 80),
    createdAt: Date.now(),
  };
  list.unshift(item);
  wx.setStorageSync(ERRORS_KEY, list.slice(0, 20));
  return item;
}

function clearErrors() {
  wx.removeStorageSync(ERRORS_KEY);
}

function updateError(id, patch) {
  const list = getErrors();
  const index = list.findIndex((item) => item.id === id);
  if (index < 0) return null;
  list[index] = { ...list[index], ...patch, updatedAt: Date.now() };
  wx.setStorageSync(ERRORS_KEY, list.slice(0, 20));
  return list[index];
}

module.exports = { today, getSurvey, saveSurvey, getErrors, saveError, updateError, clearErrors };