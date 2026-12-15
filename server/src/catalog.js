'use strict';

const fs = require('fs');
const path = require('path');

const DATA_PATH = path.join(__dirname, '..', 'data', 'schools.json');

let cached = null;

function loadCatalog() {
  if (cached) return cached;
  const raw = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
  const schools = raw.schools.map((school) => {
    const warnings = [];
    if (school.body && school.body.size && school.body.size > 15) {
      warnings.push('正文字号疑似混入标题字号，已标记待核验');
    }
    if (!school.body || (!school.body.size && !school.body.font && !school.body.line)) {
      warnings.push('正文规则未收录');
    }
    if (!school.headings || !Object.keys(school.headings).length) {
      warnings.push('分级标题规则未收录');
    }
    return { ...school, warnings };
  });
  const byName = new Map(schools.map((school) => [school.name, school]));
  cached = { schema: raw.schema, generated: raw.generated, stats: raw.stats, schools, byName };
  return cached;
}

function listSchools(query = {}) {
  const catalog = loadCatalog();
  const q = String(query.q || '').trim().toLowerCase();
  const confidence = String(query.confidence || '').trim();
  let items = catalog.schools;
  if (q) {
    items = items.filter((school) => school.name.toLowerCase().includes(q));
  }
  if (confidence) {
    items = items.filter((school) => school.confidence === confidence);
  }
  if (query.limit) {
    const limit = Math.max(1, Math.min(200, Number(query.limit) || 0));
    items = items.slice(0, limit);
  }
  return { stats: catalog.stats, total: items.length, items };
}

function getSchool(name) {
  return loadCatalog().byName.get(String(name || '').trim()) || null;
}

module.exports = { loadCatalog, listSchools, getSchool };