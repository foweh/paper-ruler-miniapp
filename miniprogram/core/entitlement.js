'use strict';

const { FREE_DAILY, SURVEY_BONUS, REPORT_BONUS } = require('./config');

const KEYS = {
  plan: 'paper_ruler_plan_v1',
  daily: 'paper_ruler_daily_v1',
};

const PLANS = {
  free: {
    id: 'free',
    name: '免费版',
    shortName: '免费',
    price: 0,
    daily: FREE_DAILY,
    days: 0,
    desc: '每天 3 次体检，够改一轮',
  },
  monthly: {
    id: 'monthly',
    name: '单月会员',
    shortName: '单月',
    price: 9.9,
    daily: 200,
    days: 30,
    desc: '30 天，每天 200 次',
  },
  lifetime: {
    id: 'lifetime',
    name: '永久买断',
    shortName: '买断',
    price: 19.9,
    daily: 100,
    days: 0,
    desc: '一次买断，每天 100 次',
  },
};

function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function readPlan() {
  const value = wx.getStorageSync(KEYS.plan);
  if (!value || !value.planId || !PLANS[value.planId]) return { planId: 'free', expireAt: 0, startedAt: 0 };
  return value;
}

function activePlan(raw = readPlan()) {
  if (raw.planId === 'monthly' && raw.expireAt && raw.expireAt < Date.now()) {
    const fallback = { planId: 'free', expireAt: 0, startedAt: 0 };
    wx.setStorageSync(KEYS.plan, fallback);
    return fallback;
  }
  return raw;
}

function readDaily() {
  const value = wx.getStorageSync(KEYS.daily);
  const today = todayKey();
  if (!value || value.date !== today) {
    return { date: today, used: 0, survey: false, report: false };
  }
  return value;
}

function writeDaily(value) {
  wx.setStorageSync(KEYS.daily, value);
}

function ensureDaily() {
  const daily = readDaily();
  writeDaily(daily);
  return daily;
}

function limitOf(planId, daily) {
  if (planId === 'monthly') return PLANS.monthly.daily;
  if (planId === 'lifetime') return PLANS.lifetime.daily;
  const bonus = (daily.survey ? SURVEY_BONUS : 0) + (daily.report ? REPORT_BONUS : 0);
  return FREE_DAILY + bonus;
}

function snapshot() {
  const raw = activePlan();
  const plan = PLANS[raw.planId] || PLANS.free;
  const daily = ensureDaily();
  const limit = limitOf(plan.id, daily);
  const used = Math.max(0, Number(daily.used) || 0);
  return {
    plan,
    raw,
    daily,
    limit,
    used,
    remaining: Math.max(0, limit - used),
    isMember: plan.id !== 'free',
    expireAt: raw.expireAt || 0,
    surveyDone: Boolean(daily.survey),
    reportDone: Boolean(daily.report),
  };
}

function consume(count = 1) {
  const state = snapshot();
  if (state.remaining < count) return false;
  const daily = { ...state.daily, used: state.used + count };
  writeDaily(daily);
  return true;
}

function refund(count = 1) {
  const daily = readDaily();
  daily.used = Math.max(0, (Number(daily.used) || 0) - count);
  writeDaily(daily);
}

function activate(planId) {
  if (!PLANS[planId] || planId === 'free') return { ok: false, message: '套餐不存在' };
  const plan = PLANS[planId];
  const now = Date.now();
  const value = {
    planId,
    startedAt: now,
    expireAt: plan.days ? now + plan.days * 24 * 60 * 60 * 1000 : 0,
  };
  wx.setStorageSync(KEYS.plan, value);
  return { ok: true, plan, value };
}

function grantBonus(type) {
  const daily = ensureDaily();
  if (type === 'survey') {
    if (daily.survey) return { ok: false, message: '今天已经领过调查奖励了' };
    daily.survey = true;
    writeDaily(daily);
    return { ok: true, bonus: SURVEY_BONUS };
  }
  if (type === 'report') {
    if (daily.report) return { ok: false, message: '今天已经领过异常反馈奖励了' };
    daily.report = true;
    writeDaily(daily);
    return { ok: true, bonus: REPORT_BONUS };
  }
  return { ok: false, message: '未知奖励类型' };
}

function resetForTest() {
  wx.removeStorageSync(KEYS.plan);
  wx.removeStorageSync(KEYS.daily);
}

module.exports = {
  KEYS,
  PLANS,
  todayKey,
  snapshot,
  consume,
  refund,
  activate,
  grantBonus,
  ensureDaily,
  resetForTest,
};