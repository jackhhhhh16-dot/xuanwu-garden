const SCHEMA = 1;
const MAX_BALANCE = 9999;
const MAX_TIMESTAMP = Number.MAX_SAFE_INTEGER;
const MINUTE_MS = 60_000;
const MAX_ELAPSED_MS = 120 * MINUTE_MS;

export const PLANTS = Object.freeze([
  Object.freeze({
    id: 'fern', name: '蕨类', kind: 'fern', cost: 0, reward: 8,
    description: '羽毛形的嫩叶从种植床舒展开。',
  }),
  Object.freeze({
    id: 'flower', name: '花朵', kind: 'flower', cost: 12, reward: 10,
    description: '小花开成一簇，给玻璃舱添上一点暖色。',
  }),
  Object.freeze({
    id: 'clover', name: '三叶草', kind: 'clover', cost: 18, reward: 12,
    description: '圆润的叶片贴着种植床，长成一片浅绿。',
  }),
]);

const ACHIEVEMENTS = [
  {
    id: 'first-water', title: '第一滴水', description: '为植物浇水 1 次', reward: 2,
    achieved: state => state.records.water >= 1,
  },
  {
    id: 'gentle-paws', title: '温柔的手', description: '抚摸团团 3 次', reward: 3,
    achieved: state => state.pet.pats >= 3,
  },
  {
    id: 'growing', title: '绿意渐浓', description: '让任意植物达到 65% 成长', reward: 4,
    achieved: state => state.plots.some(plot => plot.unlocked && plot.growth >= 65),
  },
  {
    id: 'new-neighbor', title: '花园新邻居', description: '解锁 2 个种植位', reward: 4,
    achieved: state => state.plots.filter(plot => plot.unlocked).length >= 2,
  },
  {
    id: 'first-harvest', title: '第一袋种子', description: '收集成熟种子 1 次', reward: 6,
    achieved: state => state.records.harvest >= 1,
  },
  {
    id: 'little-forest', title: '小小绿洲', description: '解锁全部 3 个种植位', reward: 8,
    achieved: state => state.plots.every(plot => plot.unlocked),
  },
];

function bounded(value, min, max, fallback = min) {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

function percent(value, fallback) {
  return bounded(value, 0, 100, fallback);
}

function count(value, fallback) {
  return Math.floor(bounded(value, 0, MAX_BALANCE, fallback));
}

function timestamp(value, limit = MAX_TIMESTAMP, fallback = 0) {
  return Math.floor(bounded(value, 0, limit, fallback));
}

function lastActionTime(value, now) {
  return Number.isFinite(value) && value >= 0 ? timestamp(value, now) : null;
}

function inRange(value, min, max) {
  return Number.isFinite(value) && value >= min && value <= max;
}

export function createGarden(now) {
  return {
    schema: SCHEMA,
    updatedAt: timestamp(now),
    leaves: 14,
    records: { water: 0, care: 0, harvest: 0 },
    claimed: [],
    plots: PLANTS.map(({ id }, index) => ({
      id,
      unlocked: index === 0,
      growth: index === 0 ? 18 : 0,
      moisture: 56,
      lastWater: null,
      lastCare: null,
    })),
    pet: { hunger: 68, energy: 84, bond: 0, pats: 0, sleeping: false, lastPat: null },
  };
}

export function normalizeGarden(input, now) {
  const base = createGarden(now);
  if (input?.schema !== SCHEMA) return base;

  const clock = base.updatedAt;
  const records = input.records;
  const pet = input.pet;
  const plots = Array.isArray(input.plots) ? input.plots : [];
  const claimed = Array.isArray(input.claimed) ? input.claimed : [];
  return {
    schema: SCHEMA,
    updatedAt: timestamp(input.updatedAt, clock, clock),
    leaves: count(input.leaves, base.leaves),
    records: {
      water: count(records?.water),
      care: count(records?.care),
      harvest: count(records?.harvest),
    },
    claimed: ACHIEVEMENTS.filter(({ id }) => claimed.includes(id)).map(({ id }) => id),
    plots: base.plots.map((initial, index) => {
      const saved = plots[index];
      const unlocked = initial.unlocked || saved?.unlocked === true;
      if (!unlocked) return initial;
      return {
        id: initial.id,
        unlocked,
        growth: percent(saved?.growth, initial.growth),
        moisture: percent(saved?.moisture, initial.moisture),
        lastWater: lastActionTime(saved?.lastWater, clock),
        lastCare: lastActionTime(saved?.lastCare, clock),
      };
    }),
    pet: {
      hunger: percent(pet?.hunger, base.pet.hunger),
      energy: percent(pet?.energy, base.pet.energy),
      bond: count(pet?.bond),
      pats: count(pet?.pats),
      sleeping: pet?.sleeping === true,
      lastPat: lastActionTime(pet?.lastPat, clock),
    },
  };
}

export function resolveEnvironment({ mode, demo, sample, link, now, reverseLight = true } = {}) {
  if (mode !== 'device') {
    return {
      source: 'demo', valid: true, reason: '', rawLight: null,
      temp: bounded(demo?.temp, -10, 45, 24),
      humi: percent(demo?.humi, 62),
      light: percent(demo?.light, 70),
    };
  }

  const waiting = reason => ({
    source: 'device', valid: false, reason, temp: null, humi: null, light: null, rawLight: null,
  });
  if (link !== 'online') return waiting('等待开发板连接');

  const data = sample?.data;
  if (!data || !inRange(data.period_ms, 1000, 10000) || !inRange(sample.receivedAt, 0, MAX_TIMESTAMP)) {
    return waiting('等待开发板采样');
  }
  const observedAt = sample.receivedAt;
  const validUntil = observedAt + Math.max(8000, data.period_ms * 2.5);
  if (!inRange(now, observedAt, validUntil)) {
    return waiting('采样已过期，等待新数据');
  }
  if (data.dht_ok !== true || !inRange(data.temp, 0, 80) || !inRange(data.humi, 0, 100)) {
    return waiting('等待有效的温湿度采样');
  }
  if (data.adc_ok !== true || data.light_connected !== true || !inRange(data.light, 0, 4095)) {
    return waiting('等待有效的光照采样');
  }

  const light = Math.round(data.light / 4095 * 100);
  return {
    source: 'device', valid: true, reason: '',
    temp: data.temp, humi: data.humi, light: reverseLight ? 100 - light : light, rawLight: data.light,
    observedAt, validUntil,
  };
}

export function advanceGarden(state, now, env) {
  const clock = timestamp(now);
  const next = normalizeGarden(state, Math.max(clock, timestamp(state?.updatedAt)));
  const elapsed = bounded(clock - next.updatedAt, 0, MAX_ELAPSED_MS);
  if (elapsed === 0) return next;

  const minutes = elapsed / MINUTE_MS;
  const intervalStart = clock - elapsed;
  next.updatedAt = clock;
  next.pet.hunger = percent(next.pet.hunger - 0.5 * minutes);
  next.pet.energy = percent(next.pet.energy + (next.pet.sleeping ? 2 : -0.2) * minutes);

  const valid = env?.valid === true && inRange(env.humi, 0, 100) && inRange(env.light, 0, 100);
  const dryingRate = valid ? 0.18 + (100 - env.humi) * 0.003 : 0.25;
  const isDevice = env?.source === 'device';
  const growthStart = isDevice ? Math.max(intervalStart, env.observedAt ?? Infinity) : intervalStart;
  const growthEnd = isDevice ? Math.min(clock, env.validUntil ?? -Infinity) : clock;
  const grows = valid && growthEnd > growthStart && inRange(env.temp, 15, 32);
  for (const plot of next.plots) {
    if (!plot.unlocked) continue;
    if (grows) {
      // Growth needs both a valid environment and moisture in the healthy band.
      const entersBand = (plot.moisture - 85) / dryingRate;
      const leavesBand = (plot.moisture - 25) / dryingRate;
      const from = Math.max((growthStart - intervalStart) / MINUTE_MS, entersBand);
      const until = Math.min((growthEnd - intervalStart) / MINUTE_MS, leavesBand);
      const growingMinutes = Math.max(0, until - from);
      plot.growth = percent(plot.growth + growingMinutes * 0.9 * env.light / 100);
    }
    plot.moisture = percent(plot.moisture - dryingRate * minutes);
  }
  awardAchievements(next);
  return next;
}

export function getAchievements(state) {
  return ACHIEVEMENTS.map(({ id, title, description, reward, achieved }) => {
    const claimed = state.claimed.includes(id);
    return { id, title, description, reward, done: claimed || achieved(state), claimed };
  });
}

function awardAchievements(state, harvested = false) {
  const rewards = [];
  for (const achievement of getAchievements(state)) {
    // A successful harvest met the growth threshold before resetting the plot.
    const reached = achievement.done || (harvested && achievement.id === 'growing');
    if (achievement.claimed || !reached) continue;
    state.claimed.push(achievement.id);
    state.leaves = count(state.leaves + achievement.reward);
    rewards.push({ ...achievement, done: true, claimed: true });
  }
  return rewards;
}

export function performAction(state, action, now) {
  const clock = timestamp(now);
  const next = normalizeGarden(state, Math.max(clock, timestamp(state?.updatedAt)));
  const reject = message => ({ state: next, ok: false, message, rewards: [] });
  const type = action?.type;
  const index = action?.index;
  const plot = Number.isInteger(index) ? next.plots[index] : undefined;
  const pet = next.pet;
  const onCooldown = (last, delay) => last !== null && clock - last < delay;
  if (['unlock', 'water', 'care', 'harvest'].includes(type)) {
    if (!plot) return reject('找不到这个种植位。');
    if (type !== 'unlock' && !plot.unlocked) return reject('请先解锁这个种植位。');
  }

  let message;
  switch (type) {
    case 'unlock': {
      const plant = PLANTS[index];
      if (plot.unlocked) return reject('这个种植位已经解锁。');
      if (next.leaves < plant.cost) return reject(`解锁${plant.name}需要 ${plant.cost} 枚叶币。`);
      next.leaves -= plant.cost;
      plot.unlocked = true;
      message = `${plant.name}已经种下。`;
      break;
    }
    case 'water':
      if (onCooldown(plot.lastWater, 8000)) return reject('刚浇过水，等一会儿再浇。');
      if (plot.moisture >= 90) return reject('种植床还有足够的水分。');
      plot.moisture = percent(plot.moisture + 22);
      if (inRange(plot.moisture, 25, 85)) plot.growth = percent(plot.growth + 6);
      plot.lastWater = clock;
      next.records.water = count(next.records.water + 1);
      message = '浇水完成，种植床湿润了一些。';
      break;
    case 'care':
      if (onCooldown(plot.lastCare, 10_000)) return reject('刚照料过，让植物歇一会儿。');
      plot.growth = percent(plot.growth + 12);
      plot.lastCare = clock;
      next.leaves = count(next.leaves + 1);
      next.records.care = count(next.records.care + 1);
      message = '照料完成，获得 1 枚叶币。';
      break;
    case 'harvest': {
      if (plot.growth < 100) return reject('植物还在生长，成熟后就能收集种子。');
      const { name, reward } = PLANTS[index];
      plot.growth = 28;
      next.leaves = count(next.leaves + reward);
      next.records.harvest = count(next.records.harvest + 1);
      message = `收集了${name}种子，获得 ${reward} 枚叶币。`;
      break;
    }
    case 'pat':
      if (onCooldown(pet.lastPat, 500)) return reject('团团还在回味刚才的抚摸。');
      pet.bond = count(pet.bond + 1);
      pet.pats = count(pet.pats + 1);
      pet.sleeping = false;
      pet.lastPat = clock;
      message = '团团蹭了蹭你的手。';
      break;
    case 'feed':
      if (pet.hunger >= 95) return reject('团团已经吃饱了。');
      if (next.leaves < 3) return reject('一份猫粮需要 3 枚叶币。');
      next.leaves -= 3;
      pet.hunger = percent(pet.hunger + 25);
      pet.energy = percent(pet.energy + 8);
      pet.bond = count(pet.bond + 2);
      message = '团团吃了一份猫粮。';
      break;
    case 'sleep':
      pet.sleeping = !pet.sleeping;
      message = pet.sleeping ? '团团蜷起来睡着了。' : '团团伸了个懒腰。';
      break;
    default:
      return reject('找不到这个动作。');
  }

  next.updatedAt = Math.max(clock, next.updatedAt);
  const rewards = awardAchievements(next, type === 'harvest');
  return { state: next, ok: true, message, rewards };
}
