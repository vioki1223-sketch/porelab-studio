// PoreLab Steam Edition · 统一状态管理、v6 迁移、Steam Cloud 适配、多标签同步与安全边界校验

import {
  ACHIEVEMENTS,
  CLIENTS,
  CORE_OVERCLOCK,
  LEGACY_SAVE_KEY_V6,
  SAVE_KEY,
  SERUM_BUILDS,
  SPECIMEN_SPECIES,
  STAR_NODES,
  TOOLS,
  VISUAL_MODES,
  ZONES,
  getCoreOverclockCost,
  getStarNodeCost,
} from './config.js';
import {
  MAX_SAFE_ESSENCE,
  MAX_SAFE_STARDUST,
  calcStarNodeBuyPlan,
  getDerivedStats,
  isStarNodeUnlockedForBuy,
} from './economy.js';

export const OFFLINE_MAX_SEC = 4 * 3600;
export const OFFLINE_EFFICIENCY = 0.35;
const VALID_VISUAL_MODES = new Set(VISUAL_MODES.map((m) => m.id));

function safeNum(val, fallback = 0, min = 0, max = MAX_SAFE_ESSENCE) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function rollNewClientOrder(state, currentCleanPct = 0) {
  const zone = ZONES.find((z) => z.id === state.currentZoneId) || ZONES[0];
  const completed = state.stats?.ordersCompleted || 0;
  const tier = Math.min(10, Math.floor(completed / 2));
  const prevId = state.activeOrder?.clientId || '';

  const pool = CLIENTS.filter((c) => {
    if (c.minOrders && completed < c.minOrders) return false;
    if (prevId && c.id === prevId) return false;
    if (c.orderType === 'reach_clean' && currentCleanPct >= 56) return false;
    return true;
  });

  const candidates = pool.length > 0 ? pool : CLIENTS.filter((c) => c.orderType !== 'reach_clean');
  const chosen = candidates[Math.floor(Math.random() * candidates.length)] || CLIENTS[0];
  const target = chosen.targetFn(tier, zone);

  return {
    clientId: chosen.id,
    client: chosen.name,
    title: chosen.title,
    portrait: chosen.portrait,
    quote: chosen.quote,
    happyQuote: chosen.happyQuote,
    traitName: chosen.traitName,
    traitDesc: chosen.traitDesc,
    type: chosen.orderType,
    target,
    progress: 0,
    label: chosen.labelFn(target),
    rewardMult: chosen.rewardMult + tier * 4,
    coreReward: chosen.coreReward,
  };
}

export function createInitialState() {
  const starLevels = {};
  for (const n of STAR_NODES) starLevels[n.id] = 0;

  const codexMaxMm = {};
  for (const sp of SPECIMEN_SPECIES) codexMaxMm[sp.id] = 0;

  const base = {
    version: 7,
    lang: 'zh-CN',
    visualMode: 'clay', // 'clay' | 'soft' | 'candy'
    buyMode: '1',       // '1' | '10' | 'max'

    essence: 0,
    runEarned: 0,
    lifetimeEarned: 0,

    bossCores: 0,
    coreOverclockLevel: 0,
    unlockedSerums: {},
    equippedSerums: [],

    bossCharge: 0,
    bossTierByZone: {},

    activeOrder: null,
    orderSkipCooldown: 0,

    feverTimer: 0,
    feverMaxDuration: 8.5,

    stardust: 0,
    claimedStardust: 0,
    prestigeCount: 0,

    toolIndex: 0,
    starLevels,
    unlockedZones: { nose_tip: true },
    currentZoneId: 'nose_tip',
    zoneMeta: {},

    stripCharge: 0,
    steamCooldown: 0,
    steamBuffTimer: 0,
    combo: 0,
    comboTimer: 0,

    // 微距标本陈列馆（第二循环）
    specimenVault: [],      // 最多保留 60 件高价值藏品（展台上的永不淘汰）
    museumDisplay: [],      // 当前摆上展台的 uid 列表（6 -> 12 -> 18）
    recentSpecimens: [],    // 收集瓶视觉最近 18 根
    geneTargetSpecies: '',  // 定向培育目标物种 ('twin' | 'golden' | 'rainbow' | '')
    nextSpecimenUid: 1,

    // 终局与无尽/速通模式
    graduated: false,
    graduatedAtPlaySec: 0,
    endlessMode: false,
    speedrunVisible: false,
    playTimeSec: 0,

    // 四路独立音频混音设置
    audio: {
      master: 0.85,
      bgm: 0.45,
      sfx: 0.90,
      ui: 0.65,
      muted: false,
    },

    unclaimedOfflineReward: 0,
    unclaimedOfflineSec: 0,

    unlockedAchievements: {},
    codexMaxMm,

    stats: {
      totalPulled: 0,
      manualPulled: 0,
      autoPulled: 0,
      perfectPulled: 0,
      snappedCount: 0,
      goldenPulled: 0,
      rainbowPulled: 0,
      stripsUsed: 0,
      maxStripPull: 0,
      bossesDefeated: 0,
      ordersCompleted: 0,
      chainsTriggered: 0,
      feverCount: 0,
      coopPulls: 0,
      candyModePulled: 0,
      maxActiveMuseumSyn: 0,
      maxSerumSyn: 0,
      maxLengthMm: 0,
      totalLengthMm: 0,
      maxCombo: 0,
    },

    lastSavedAt: Date.now(),
  };

  base.activeOrder = rollNewClientOrder(base, 15);
  return base;
}

export function addEssence(state, amount) {
  if (!Number.isFinite(amount) || amount <= 0) return;
  state.essence = Math.min(MAX_SAFE_ESSENCE, state.essence + amount);
  state.runEarned = Math.min(MAX_SAFE_ESSENCE, state.runEarned + amount);
  state.lifetimeEarned = Math.min(MAX_SAFE_ESSENCE, state.lifetimeEarned + amount);
}

// 标本入库与智能自动保优（展台上的标本永远锁定不被淘汰）
export function recordSpecimen(state, specimen) {
  const sp = {
    uid: `sp_${state.nextSpecimenUid++}`,
    kind: specimen.kind || 'plug',
    lengthMm: Number(safeNum(specimen.lengthMm, 2.0, 0.5, 299).toFixed(1)),
    radius: Number(safeNum(specimen.radius, 6.0, 2.5, 22).toFixed(1)),
    curveSign: specimen.curveSign === -1 ? -1 : 1,
    curveStrength: Number(safeNum(specimen.curveStrength, 0.4, 0.1, 1.0).toFixed(2)),
    perfect: Boolean(specimen.perfect),
    polished: Boolean(specimen.polished),
    bossZoneId: specimen.bossZoneId || '',
    bossName: specimen.bossName || '',
    createdAt: Date.now(),
  };

  state.recentSpecimens.push(sp);
  if (state.recentSpecimens.length > 18) state.recentSpecimens.shift();

  // 更新物种最长图鉴
  const newTiers = [];
  const spDef = SPECIMEN_SPECIES.find((c) => c.id === sp.kind);
  if (spDef) {
    const prev = state.codexMaxMm[sp.kind] || 0;
    if (sp.lengthMm > prev) {
      state.codexMaxMm[sp.kind] = sp.lengthMm;
      const tierNames = ['普通', '巨型', '传说'];
      spDef.tiers.forEach((th, idx) => {
        if (prev < th && sp.lengthMm >= th) {
          newTiers.push(`${spDef.name} · ${tierNames[idx]}`);
        }
      });
    }
  }

  // 决定是否收入陈列馆标本库（稀有、Boss、完美大栓、或库存未满）
  const isNoteworthy =
    sp.kind === 'boss' ||
    sp.kind === 'rainbow' ||
    sp.kind === 'golden' ||
    sp.kind === 'twin' ||
    sp.lengthMm >= 3.2 ||
    state.specimenVault.length < 24;

  if (isNoteworthy) {
    state.specimenVault.push(sp);
    // 若陈列馆已开且展台有空位，自动摆上高价值新标本（极大提升顺手度！）
    const derived = getDerivedStats(state);
    if (derived.unlockMuseum && state.museumDisplay.length < derived.museumSlots) {
      const autoWorthy =
        sp.kind === 'boss' ||
        sp.kind === 'rainbow' ||
        sp.kind === 'golden' ||
        sp.kind === 'twin' ||
        sp.lengthMm >= 3.5;
      if (autoWorthy) {
        state.museumDisplay.push(sp.uid);
      }
    }

    // 控制标本库上限 60 件：绝不删除展台上的藏品与 Boss 标本
    if (state.specimenVault.length > 60) {
      const displaySet = new Set(state.museumDisplay);
      const scoreOf = (x) =>
        (displaySet.has(x.uid) ? 1e9 : 0) +
        (x.kind === 'boss' ? 1e7 : 0) +
        (x.kind === 'rainbow' ? 5e5 : 0) +
        (x.kind === 'golden' ? 2e5 : 0) +
        (x.kind === 'twin' ? 8e4 : 0) +
        (x.lengthMm || 0) * 100 +
        (x.perfect ? 200 : 0);

      state.specimenVault.sort((a, b) => scoreOf(b) - scoreOf(a));
      state.specimenVault.length = 60;
    }
  }

  return { specimen: sp, newTiers };
}

export function buyStarNode(state, nodeId, buyMode = state.buyMode || '1') {
  const node = STAR_NODES.find((n) => n.id === nodeId);
  if (!node) return { bought: 0, totalCost: 0 };
  if (!isStarNodeUnlockedForBuy(node, state)) return { bought: 0, totalCost: 0 };

  const curLv = state.starLevels[node.id] || 0;
  const isStardust = node.currency === 'stardust';
  const budget = isStardust ? state.stardust : state.essence;
  const plan = calcStarNodeBuyPlan(node, curLv, budget, buyMode);
  if (!plan.affordable || plan.count <= 0) return { bought: 0, totalCost: plan.totalCost };

  if (isStardust) {
    state.stardust = Math.max(0, state.stardust - plan.totalCost);
  } else {
    state.essence = Math.max(0, state.essence - plan.totalCost);
  }
  state.starLevels[node.id] = curLv + plan.count;

  // 立即生效型机制节点奖励
  if (node.id === 'n_charcoal_strip' && curLv === 0) {
    state.stripCharge = 100;
  } else if (node.id === 'sd_memory_kit' && curLv === 0) {
    if (state.toolIndex < 1) state.toolIndex = 1;
    state.starLevels.n_charcoal_strip = Math.max(1, state.starLevels.n_charcoal_strip || 0);
    state.starLevels.n_arm_1 = Math.max(1, state.starLevels.n_arm_1 || 0);
    state.stripCharge = 100;
  }

  return { bought: plan.count, totalCost: plan.totalCost, node };
}

export function unlockOrToggleSerum(state, serum) {
  const derived = getDerivedStats(state);
  if (!state.unlockedSerums[serum.id]) {
    if (state.bossCores < serum.costCores) return { action: 'cant_afford' };
    state.bossCores -= serum.costCores;
    state.unlockedSerums[serum.id] = true;
    if (state.equippedSerums.length < derived.maxSerumSlots) {
      state.equippedSerums.push(serum.id);
      syncSynergyStats(state);
      return { action: 'unlocked_and_equipped' };
    }
    return { action: 'unlocked' };
  }

  const idx = state.equippedSerums.indexOf(serum.id);
  if (idx >= 0) {
    state.equippedSerums.splice(idx, 1);
    return { action: 'unequipped' };
  }
  if (state.equippedSerums.length >= derived.maxSerumSlots) {
    return { action: 'slots_full', max: derived.maxSerumSlots };
  }
  state.equippedSerums.push(serum.id);
  syncSynergyStats(state);
  return { action: 'equipped' };
}

export function syncSynergyStats(state) {
  const d = getDerivedStats(state);
  if (d.activeSerumSyns.length > (state.stats.maxSerumSyn || 0)) {
    state.stats.maxSerumSyn = d.activeSerumSyns.length;
  }
  if (d.museum.activeSynergies.length > (state.stats.maxActiveMuseumSyn || 0)) {
    state.stats.maxActiveMuseumSyn = d.museum.activeSynergies.length;
  }
}

export function buyCoreOverclock(state) {
  const lv = state.coreOverclockLevel || 0;
  const cost = getCoreOverclockCost(lv);
  if (state.bossCores < cost) return false;
  state.bossCores -= cost;
  state.coreOverclockLevel = lv + 1;
  return true;
}

export function checkAchievements(state) {
  syncSynergyStats(state);
  const newly = [];
  for (const ach of ACHIEVEMENTS) {
    if (!state.unlockedAchievements[ach.id] && ach.check(state)) {
      state.unlockedAchievements[ach.id] = Date.now();
      newly.push(ach);
      if (typeof window !== 'undefined' && window.porelabSteam?.unlockAchievement) {
        window.porelabSteam.unlockAchievement(ach.id);
      }
    }
  }
  return newly;
}

export function performPrestige(state) {
  const derived = getDerivedStats(state);
  if (derived.pendingStardust <= 0) return { gain: 0, newAchievements: [] };

  const gain = derived.pendingStardust;
  const fresh = createInitialState();

  // 永久跨周目保留项（绝不让玩家心血白费！）
  fresh.lang = state.lang;
  fresh.visualMode = state.visualMode;
  fresh.buyMode = state.buyMode;
  fresh.audio = { ...state.audio };
  fresh.stardust = Math.min(MAX_SAFE_STARDUST, state.stardust + gain);
  fresh.claimedStardust = Math.min(
    MAX_SAFE_STARDUST,
    Math.max(state.claimedStardust || 0, state.stardust) + gain
  );
  fresh.prestigeCount = (state.prestigeCount || 0) + 1;
  fresh.lifetimeEarned = state.lifetimeEarned;
  fresh.bossCores = state.bossCores;
  fresh.coreOverclockLevel = state.coreOverclockLevel || 0;
  fresh.unlockedSerums = { ...(state.unlockedSerums || {}) };
  fresh.equippedSerums = [...(state.equippedSerums || [])];
  fresh.bossTierByZone = { ...(state.bossTierByZone || {}) };

  // 陈列馆藏品与布展永久保留！（星尘大焕新保留全部标本与馆藏，让二周目更爽）
  fresh.specimenVault = [...(state.specimenVault || [])];
  fresh.museumDisplay = [...(state.museumDisplay || [])];
  fresh.recentSpecimens = [...(state.recentSpecimens || [])];
  fresh.geneTargetSpecies = state.geneTargetSpecies || '';
  fresh.nextSpecimenUid = state.nextSpecimenUid || 1;
  fresh.codexMaxMm = { ...(state.codexMaxMm || {}) };
  fresh.unlockedAchievements = { ...(state.unlockedAchievements || {}) };
  fresh.stats = { ...state.stats };
  fresh.playTimeSec = state.playTimeSec || 0;
  fresh.graduated = Boolean(state.graduated);
  fresh.graduatedAtPlaySec = state.graduatedAtPlaySec || 0;
  fresh.endlessMode = Boolean(state.endlessMode);
  fresh.speedrunVisible = Boolean(state.speedrunVisible);

  // 永久保留星尘外环节点与陈列馆开张资格
  for (const n of STAR_NODES) {
    if (n.stardustOnly && state.starLevels?.[n.id]) {
      fresh.starLevels[n.id] = state.starLevels[n.id];
    }
  }
  if (state.starLevels?.n_museum_open) fresh.starLevels.n_museum_open = 1;
  if (state.starLevels?.n_museum_wing2) fresh.starLevels.n_museum_wing2 = 1;
  if (state.starLevels?.n_museum_wing3) fresh.starLevels.n_museum_wing3 = 1;

  // 若已激活记忆肌底，起手自带压环 + 满能鼻贴 + 1 号机械臂
  if (fresh.starLevels.sd_memory_kit) {
    fresh.toolIndex = 1;
    fresh.starLevels.n_origin = 1;
    fresh.starLevels.n_steam_nozzle = 1;
    fresh.starLevels.n_arm_1 = 1;
    fresh.starLevels.n_charcoal_strip = 1;
    fresh.stripCharge = 100;
  }

  fresh.activeOrder = rollNewClientOrder(fresh, 15);
  Object.assign(state, fresh);
  const newAchievements = checkAchievements(state);
  return { gain, newAchievements };
}

export function computeSmoothAwayReward(eps, awaySec) {
  if (!Number.isFinite(eps) || eps <= 0 || !Number.isFinite(awaySec) || awaySec <= 0) return 0;
  const capped = Math.min(awaySec, OFFLINE_MAX_SEC);
  const fullSec = Math.min(capped, 15);
  const reducedSec = Math.max(0, capped - 15);
  return eps * (fullSec * 1.0 + reducedSec * OFFLINE_EFFICIENCY);
}

export function isValidSaveObject(parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
  return (
    typeof parsed.essence === 'number' ||
    typeof parsed.lifetimeEarned === 'number' ||
    typeof parsed.toolIndex === 'number'
  );
}

export function mergeLoadedState(base, parsed) {
  if (!isValidSaveObject(parsed)) return base;

  const starLevels = { ...base.starLevels };
  for (const n of STAR_NODES) {
    starLevels[n.id] = Math.floor(safeNum(parsed.starLevels?.[n.id], 0, 0, n.maxLevel));
  }

  // 兼容旧版 v6 存档自动迁移
  if (Number(parsed.version || 0) < 7) {
    if (parsed.researchOwned?.charcoal_strip) starLevels.n_charcoal_strip = 1;
    if (parsed.researchOwned?.jojoba_oil) starLevels.n_jojoba = 1;
    if (parsed.researchOwned?.twin_pores) starLevels.n_twin_lens = 1;
    if (parsed.researchOwned?.golden_sebum) starLevels.n_golden_amber = 1;
    if (parsed.autoLevels?.ai_arm > 0) starLevels.n_arm_1 = 1;
    if (parsed.autoLevels?.steamer > 0) starLevels.n_steam_nozzle = Math.min(5, parsed.autoLevels.steamer);
    if (parsed.stats?.totalPulled > 10) {
      starLevels.n_origin = 1;
      starLevels.n_museum_open = 1;
    }
  }

  const codexMaxMm = { ...base.codexMaxMm };
  for (const sp of SPECIMEN_SPECIES) {
    codexMaxMm[sp.id] = safeNum(parsed.codexMaxMm?.[sp.id], 0, 0, 999);
  }

  const validSerumIds = new Set(SERUM_BUILDS.map((s) => s.id));
  const unlockedSerums = {};
  for (const id of validSerumIds) {
    if (parsed.unlockedSerums?.[id]) unlockedSerums[id] = true;
  }
  const maxSlots = starLevels.n_grand_curator ? 4 : 3;
  const equippedSerums = Array.isArray(parsed.equippedSerums)
    ? [...new Set(parsed.equippedSerums.filter((id) => unlockedSerums[id]))].slice(0, maxSlots)
    : [];

  const unlockedZones = { nose_tip: true };
  for (const z of ZONES) {
    if (parsed.unlockedZones?.[z.id]) unlockedZones[z.id] = true;
  }

  const bossTierByZone = {};
  for (const z of ZONES) {
    bossTierByZone[z.id] = Math.floor(safeNum(parsed.bossTierByZone?.[z.id], 0, 0, 999));
  }

  const unlockedAchievements = {};
  for (const a of ACHIEVEMENTS) {
    if (parsed.unlockedAchievements?.[a.id]) unlockedAchievements[a.id] = parsed.unlockedAchievements[a.id];
  }

  const sanitizeSpecimen = (sp, idx) => ({
    uid: String(sp.uid || `sp_m_${idx}_${Date.now()}`),
    kind: typeof sp.kind === 'string' ? sp.kind : 'plug',
    lengthMm: safeNum(sp.lengthMm, 2.0, 0.5, 299),
    radius: safeNum(sp.radius, 6.0, 2.5, 22),
    curveSign: sp.curveSign === -1 ? -1 : 1,
    curveStrength: safeNum(sp.curveStrength, 0.4, 0.1, 1.0),
    perfect: Boolean(sp.perfect),
    polished: Boolean(sp.polished),
    bossZoneId: String(sp.bossZoneId || ''),
    bossName: String(sp.bossName || ''),
    createdAt: safeNum(sp.createdAt, Date.now()),
  });

  const specimenVault = Array.isArray(parsed.specimenVault)
    ? parsed.specimenVault.slice(0, 60).filter((s) => s && typeof s === 'object').map(sanitizeSpecimen)
    : [];
  const vaultSet = new Set(specimenVault.map((s) => s.uid));
  const museumDisplay = Array.isArray(parsed.museumDisplay)
    ? [...new Set(parsed.museumDisplay.filter((uid) => vaultSet.has(uid)))].slice(0, 18)
    : [];
  const recentSpecimens = Array.isArray(parsed.recentSpecimens)
    ? parsed.recentSpecimens.slice(-18).filter((s) => s && typeof s === 'object').map(sanitizeSpecimen)
    : [];

  const visualMode = VALID_VISUAL_MODES.has(parsed.visualMode)
    ? parsed.visualMode
    : parsed.softVisualMode
    ? 'soft'
    : 'clay';

  const curZone = ZONES.some((z) => z.id === parsed.currentZoneId && unlockedZones[z.id])
    ? parsed.currentZoneId
    : 'nose_tip';

  const stardust = Math.floor(safeNum(parsed.stardust, 0, 0, MAX_SAFE_STARDUST));
  const claimedStardust = Math.min(
    MAX_SAFE_STARDUST,
    Math.max(stardust, Math.floor(safeNum(parsed.claimedStardust, stardust, 0, MAX_SAFE_STARDUST)))
  );

  const merged = {
    ...base,
    version: 7,
    lang: typeof parsed.lang === 'string' ? parsed.lang : 'zh-CN',
    visualMode,
    buyMode: ['1', '10', 'max'].includes(parsed.buyMode) ? parsed.buyMode : '1',
    essence: safeNum(parsed.essence, 0),
    runEarned: safeNum(parsed.runEarned, 0),
    lifetimeEarned: safeNum(parsed.lifetimeEarned, 0),
    bossCores: Math.floor(safeNum(parsed.bossCores, 0, 0, 1e9)),
    coreOverclockLevel: Math.floor(safeNum(parsed.coreOverclockLevel, 0, 0, 9999)),
    unlockedSerums,
    equippedSerums,
    bossCharge: safeNum(parsed.bossCharge, 0, 0, 30),
    bossTierByZone,
    stardust,
    claimedStardust,
    prestigeCount: Math.floor(safeNum(parsed.prestigeCount, 0, 0, 1e6)),
    toolIndex: Math.floor(safeNum(parsed.toolIndex, 0, 0, TOOLS.length - 1)),
    starLevels,
    unlockedZones,
    currentZoneId: curZone,
    stripCharge: safeNum(parsed.stripCharge, 0, 0, 100),
    steamCooldown: safeNum(parsed.steamCooldown, 0, 0, 60),
    steamBuffTimer: safeNum(parsed.steamBuffTimer, 0, 0, 30),
    orderSkipCooldown: safeNum(parsed.orderSkipCooldown, 0, 0, 60),
    specimenVault,
    museumDisplay,
    recentSpecimens,
    geneTargetSpecies: ['twin', 'golden', 'rainbow', ''].includes(parsed.geneTargetSpecies)
      ? parsed.geneTargetSpecies
      : '',
    nextSpecimenUid: Math.max(specimenVault.length + 10, Math.floor(safeNum(parsed.nextSpecimenUid, 10, 1, 1e9))),
    graduated: Boolean(parsed.graduated),
    graduatedAtPlaySec: safeNum(parsed.graduatedAtPlaySec, 0, 0, 1e8),
    endlessMode: Boolean(parsed.endlessMode),
    speedrunVisible: Boolean(parsed.speedrunVisible),
    playTimeSec: safeNum(parsed.playTimeSec, 0, 0, 1e8),
    audio: {
      master: safeNum(parsed.audio?.master, 0.85, 0, 1),
      bgm: safeNum(parsed.audio?.bgm, 0.45, 0, 1),
      sfx: safeNum(parsed.audio?.sfx, 0.90, 0, 1),
      ui: safeNum(parsed.audio?.ui, 0.65, 0, 1),
      muted: parsed.audio ? Boolean(parsed.audio.muted) : parsed.soundEnabled === false,
    },
    unclaimedOfflineReward: safeNum(parsed.unclaimedOfflineReward, 0),
    unclaimedOfflineSec: safeNum(parsed.unclaimedOfflineSec, 0, 0, OFFLINE_MAX_SEC),
    unlockedAchievements,
    codexMaxMm,
    stats: {
      ...base.stats,
      ...(parsed.stats && typeof parsed.stats === 'object' ? parsed.stats : {}),
    },
    lastSavedAt: safeNum(parsed.lastSavedAt, Date.now(), 0, Date.now() + 60000),
  };

  if (parsed.activeOrder && CLIENTS.some((c) => c.id === parsed.activeOrder.clientId)) {
    const def = CLIENTS.find((c) => c.id === parsed.activeOrder.clientId);
    merged.activeOrder = {
      clientId: def.id,
      client: def.name,
      title: def.title,
      portrait: def.portrait,
      quote: def.quote,
      happyQuote: def.happyQuote,
      traitName: def.traitName,
      traitDesc: def.traitDesc,
      type: def.orderType,
      target: safeNum(parsed.activeOrder.target, 8, 1, 999),
      progress: safeNum(parsed.activeOrder.progress, 0, 0, 999),
      label: String(parsed.activeOrder.label || def.labelFn(8)),
      rewardMult: safeNum(parsed.activeOrder.rewardMult, 22, 5, 300),
      coreReward: Math.floor(safeNum(parsed.activeOrder.coreReward, 1, 1, 10)),
    };
  } else {
    merged.activeOrder = rollNewClientOrder(merged, 15);
  }

  return merged;
}

export function saveState(state, tabId = '', writeAt = Date.now()) {
  try {
    state.lastSavedAt = Date.now();
    const json = JSON.stringify({ ...state, version: 7, _tabId: tabId, _writeAt: writeAt });
    localStorage.setItem(SAVE_KEY, json);
    if (typeof window !== 'undefined' && window.porelabSteam?.cloudWrite) {
      window.porelabSteam.cloudWrite('porelab_v7.json', json);
    }
    return true;
  } catch {
    return false;
  }
}

export function loadState() {
  const fallback = createInitialState();
  try {
    let raw = localStorage.getItem(SAVE_KEY);
    let migratedFromV6 = false;
    if (!raw) {
      raw = localStorage.getItem(LEGACY_SAVE_KEY_V6);
      if (raw) migratedFromV6 = true;
    }
    if (!raw) return { state: fallback, offlineSec: 0, migratedFromV6: false };
    const parsed = JSON.parse(raw);
    if (!isValidSaveObject(parsed)) return { state: fallback, offlineSec: 0, migratedFromV6: false };
    const merged = mergeLoadedState(fallback, parsed);
    const now = Date.now();
    const elapsedSec = Math.max(0, Math.min((now - (merged.lastSavedAt || now)) / 1000, OFFLINE_MAX_SEC));
    merged.lastSavedAt = now;
    return { state: merged, offlineSec: elapsedSec, migratedFromV6 };
  } catch {
    return { state: fallback, offlineSec: 0, migratedFromV6: false };
  }
}

export function encodeSave(state) {
  const json = JSON.stringify({ ...state, version: 7 });
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

export function decodeSave(code) {
  const bin = atob(code.trim());
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const json = new TextDecoder().decode(bytes);
  const parsed = JSON.parse(json);
  if (!isValidSaveObject(parsed)) throw new Error('Invalid save payload');
  return mergeLoadedState(createInitialState(), parsed);
}
