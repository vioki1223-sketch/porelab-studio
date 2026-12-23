// PoreLab Steam Edition · 五桶防崩坏乘区引擎、批量购买精算与流派/羁绊求解器

import {
  CLIENTS,
  MUSEUM_SYNERGIES,
  PRESTIGE_LIFETIME_BASE,
  SERUM_SYNERGIES,
  STAR_NODES,
  TOOLS,
  ZONES,
  getStarNodeCost,
} from './config.js';

export const MAX_SAFE_ESSENCE = 1e300;
export const MAX_SAFE_STARDUST = 5000;

export function calcLifetimeTotalStardust(lifetimeEarned) {
  if (!Number.isFinite(lifetimeEarned) || lifetimeEarned < PRESTIGE_LIFETIME_BASE) return 0;
  const x = Math.log10(lifetimeEarned / PRESTIGE_LIFETIME_BASE);
  // 首达 8e7 -> 4 颗星尘；8e8 -> 9 颗；8e10 -> 21 颗；8e13 -> 46 颗
  return Math.min(MAX_SAFE_STARDUST, Math.floor(4 + 4.8 * Math.pow(Math.max(0, x), 1.32)));
}

export function calcNextStardustTarget(currentTotal) {
  const capped = Math.min(MAX_SAFE_STARDUST, Math.max(0, Math.floor(Number(currentTotal) || 0)));
  if (capped >= MAX_SAFE_STARDUST) return Infinity;
  const nextTotal = Math.max(4, capped + 1);
  if (nextTotal <= 4) return PRESTIGE_LIFETIME_BASE;
  const x = Math.pow((nextTotal - 4) / 4.8, 1 / 1.32);
  if (!Number.isFinite(x) || x > 280) return Infinity;
  let target = Math.ceil(PRESTIGE_LIFETIME_BASE * Math.pow(10, x));
  let guard = 0;
  while (Number.isFinite(target) && calcLifetimeTotalStardust(target) < nextTotal && guard < 64) {
    target = Math.ceil(target * 1.0005 + 1);
    guard++;
  }
  return target;
}

// 计算当前激活的双流派化学连携列表
export function getActiveSerumSynergies(state) {
  if (!state.starLevels?.n_serum_synergy) return [];
  const eq = new Set(state.equippedSerums || []);
  return SERUM_SYNERGIES.filter((syn) => eq.has(syn.pair[0]) && eq.has(syn.pair[1]));
}

// 计算陈列馆当前激活的馆藏羁绊与总展品评分
export function evaluateMuseum(state) {
  const displayIds = state.museumDisplay || [];
  const vault = state.specimenVault || [];
  const byId = new Map(vault.map((sp) => [sp.uid, sp]));
  const items = displayIds.map((uid) => byId.get(uid)).filter(Boolean);

  const activeSynergies = MUSEUM_SYNERGIES.filter((syn) => syn.check(items));
  let itemBonusPct = 0;
  for (const sp of items) {
    const tierScore =
      sp.kind === 'boss'
        ? 0.48
        : sp.kind === 'rainbow'
        ? 0.36
        : sp.kind === 'golden'
        ? 0.22
        : sp.kind === 'twin'
        ? 0.14
        : sp.kind === 'deep'
        ? 0.10
        : 0.06;
    const lenFactor = 1 + Math.min(2.5, (sp.lengthMm || 2) / 30);
    itemBonusPct += tierScore * lenFactor * (sp.polished ? 1.35 : 1.0);
  }

  let synPct = 0;
  let goldenFlat = 0;
  let twinFlat = 0;
  let rainbowFlat = 0;
  let pullEase = 0;
  let lengthPct = 0;
  let bossPower = 0;
  let orderReward = 0;
  let perfectBonus = 0;
  let rareValue = 0;
  let bossKillsReduce = 0;
  let autoSpeed = 0;
  let fiveKingsReady = false;

  for (const syn of activeSynergies) {
    const e = syn.effect || {};
    if (e.museumPct) synPct += e.museumPct;
    if (e.goldenFlat) goldenFlat += e.goldenFlat;
    if (e.twinFlat) twinFlat += e.twinFlat;
    if (e.rainbowFlat) rainbowFlat += e.rainbowFlat;
    if (e.pullEase) pullEase += e.pullEase;
    if (e.lengthPct) lengthPct += e.lengthPct;
    if (e.bossPower) bossPower += e.bossPower;
    if (e.orderReward) orderReward += e.orderReward;
    if (e.perfectBonus) perfectBonus += e.perfectBonus;
    if (e.rareValue) rareValue += e.rareValue;
    if (e.bossKillsReduce) bossKillsReduce += e.bossKillsReduce;
    if (e.autoSpeed) autoSpeed += e.autoSpeed;
    if (e.fiveKingsReady) fiveKingsReady = true;
  }

  return {
    items,
    activeSynergies,
    itemBonusPct,
    synPct,
    goldenFlat,
    twinFlat,
    rainbowFlat,
    pullEase,
    lengthPct,
    bossPower,
    orderReward,
    perfectBonus,
    rareValue,
    bossKillsReduce,
    autoSpeed,
    fiveKingsReady,
  };
}

// 批量购买（x1 / x10 / Max）精确计算
export function calcStarNodeBuyPlan(node, currentLevel, budget, buyMode = '1') {
  const remain = Math.max(0, node.maxLevel - currentLevel);
  if (remain <= 0) return { count: 0, totalCost: 0 };

  const maxWanted = buyMode === 'max' ? remain : Math.min(remain, Number(buyMode) || 1);
  let count = 0;
  let totalCost = 0;
  for (let i = 0; i < maxWanted; i++) {
    const nextCost = getStarNodeCost(node, currentLevel + i);
    if (totalCost + nextCost <= budget) {
      totalCost += nextCost;
      count++;
    } else {
      break;
    }
  }
  if (count === 0) {
    return { count: 0, totalCost: getStarNodeCost(node, currentLevel), affordable: false };
  }
  return { count, totalCost, affordable: true };
}

export function isStarNodeVisible(node, state) {
  if (node.stardustOnly && (state.prestigeCount || 0) <= 0 && (state.claimedStardust || 0) <= 0) {
    return false;
  }
  if (!node.requires || node.requires.length === 0) return true;
  if ((state.starLevels?.[node.id] || 0) > 0) return true;
  // 开局首开星图即展示核心四周 4 大枝干的迷雾轮廓，消除空旷黑屏感
  if (node.requires.includes('n_origin')) return true;
  // 战争迷雾规则：只要任意 1 个前置节点已点亮，即揭开轮廓；全部前置点亮后可购买
  return node.requires.some((reqId) => (state.starLevels?.[reqId] || 0) > 0);
}

export function isStarNodeUnlockedForBuy(node, state) {
  if (node.stardustOnly && (state.prestigeCount || 0) <= 0 && (state.claimedStardust || 0) <= 0) {
    return false;
  }
  if (!node.requires || node.requires.length === 0) return true;
  return node.requires.every((reqId) => (state.starLevels?.[reqId] || 0) > 0);
}

// 轻量状态指纹缓存：避免 60/120fps 渲染热路径每帧重复分配 Set/Map 与遍历星图
let _cachedStateRef = null;
let _cachedKey = '';
let _cachedDerived = null;

function buildDerivedCacheKey(s) {
  const sl = s.starLevels || {};
  let starSum = 0;
  for (const k in sl) starSum = (starSum * 31 + (sl[k] || 0)) | 0;
  return `${s.toolIndex}|${s.currentZoneId}|${s.combo}|${s.feverTimer > 0 ? 1 : 0}|${s.steamBuffTimer > 0 ? 1 : 0}|${s.claimedStardust}|${s.stardust}|${s.coreOverclockLevel}|${starSum}|${(s.equippedSerums || []).join(',')}|${(s.museumDisplay || []).join(',')}|${s.geneTargetSpecies}|${s.activeOrder?.clientId}|${Object.keys(s.unlockedAchievements || {}).length}|${Math.floor(Math.log10(Math.max(1, s.lifetimeEarned)) * 20)}`;
}

// ==================== 核心衍生面板求解器（五桶可控防崩坏模型 + 零 GC 缓存） ====================
export function getDerivedStats(state) {
  const key = buildDerivedCacheKey(state);
  if (_cachedStateRef === state && _cachedKey === key && _cachedDerived) {
    return _cachedDerived;
  }
  const result = computeDerivedStatsFresh(state);
  _cachedStateRef = state;
  _cachedKey = key;
  _cachedDerived = result;
  return result;
}

function computeDerivedStatsFresh(state) {
  const tool = TOOLS[state.toolIndex] || TOOLS[0];
  const zone = ZONES.find((z) => z.id === state.currentZoneId) || ZONES[0];
  const sl = state.starLevels || {};
  const equipped = new Set(state.equippedSerums || []);
  const activeSerumSyns = getActiveSerumSynergies(state);
  const synNames = new Set(activeSerumSyns.map((s) => s.name));
  const museum = evaluateMuseum(state);

  const clientDef = CLIENTS.find((c) => c.id === state.activeOrder?.clientId) || CLIENTS[0];
  const cTrait = clientDef?.traitEffect || {};

  // 汇聚全部星图节点效果（严格桶内加法，防爆炸！）
  let starGlobalPct = 0;
  let starManualPct = 0;
  let starAutoPct = 0;
  let starPullEasePct = 0;
  let starSnapReduce = 0;
  let starLengthPct = 0;
  let starPerfectAdd = 0;
  let starShrinkBonus = 0;
  let starRadiusPct = 0;
  let starBossPowerPct = 0;
  let starBossRewardPct = 0;
  let starBossExtraCore = 0;
  let starSpawnPct = 0;
  let starGrowPct = 0;
  let starAutoSpeedPct = 0;
  let starBaseAutoEps = 0;
  let starComboDurPct = 0;
  let starComboCapAdd = 0;
  let starChainChanceAdd = 0;
  let starChainLinksAdd = 0;
  let starChainMultAdd = 0;
  let starStripChargePct = 0;
  let starStripRewardPct = 0;
  let starFeverDurAdd = 0;
  let starFeverMultAdd = 0;
  let starTwinAdd = 0;
  let starGoldenAdd = 0;
  let starRainbowAdd = 0;
  let starRareValuePct = 0;
  let starOrderRewardPct = 0;
  let starMuseumBoostPct = 0;
  let starCapacityPct = 0;
  let starStardustAmp = 0;
  let starStardustLoopLv = 0;

  let mechArms = 0;
  let microPatchLv = 0;
  let droneLv = 0;
  let museumSlots = 0;
  let extraSerumSlot = 0;
  let autoToolShare = 0;
  let manualMultKey = 1;
  let zoneDiscount = 1;

  let unlockStrip = false;
  let unlockMuseum = false;
  let unlockSynergies = false;
  let unlockGeneLab = false;
  let unlockFinalExam = false;
  let steamEntity = false;
  let coopPreLoosen = false;
  let coopMult = 1;
  let mechChargesSkills = false;
  let dominoEcho = false;
  let chainCascade = false;
  let honeycombStrip = false;
  let feverAutoBurst = false;
  let hyperRegen = false;
  let steamMaster = false;
  let orderSkipFast = false;

  for (const node of STAR_NODES) {
    const lv = sl[node.id] || 0;
    if (lv <= 0) continue;
    const e = node.effect || {};
    if (e.manualPct) starManualPct += e.manualPct;
    if (e.manualPctPerLv) starManualPct += e.manualPctPerLv * lv;
    if (e.globalPctPerLv) starGlobalPct += e.globalPctPerLv * lv;
    if (e.autoPctPerLv) starAutoPct += e.autoPctPerLv * lv;
    if (e.pullEasePerLv) starPullEasePct += e.pullEasePerLv * lv;
    if (e.snapReducePerLv) starSnapReduce += e.snapReducePerLv * lv;
    if (e.lengthPct) starLengthPct += e.lengthPct;
    if (e.lengthPctPerLv) starLengthPct += e.lengthPctPerLv * lv;
    if (e.perfectBonusPerLv) starPerfectAdd += e.perfectBonusPerLv * lv;
    if (e.shrinkBonusPerLv) starShrinkBonus += e.shrinkBonusPerLv * lv;
    if (e.radiusPctPerLv) starRadiusPct += e.radiusPctPerLv * lv;
    if (e.bossPowerPerLv) starBossPowerPct += e.bossPowerPerLv * lv;
    if (e.bossRewardPerLv) starBossRewardPct += e.bossRewardPerLv * lv;
    if (e.bossExtraCore) starBossExtraCore += e.bossExtraCore;
    if (e.spawnPctPerLv) starSpawnPct += e.spawnPctPerLv * lv;
    if (e.growPctPerLv) starGrowPct += e.growPctPerLv * lv;
    if (e.autoSpeedPerLv) starAutoSpeedPct += e.autoSpeedPerLv * lv;
    if (e.baseAutoEpsPerLv) starBaseAutoEps += e.baseAutoEpsPerLv * lv;
    if (e.comboDurPerLv) starComboDurPct += e.comboDurPerLv * lv;
    if (e.comboCapPerLv) starComboCapAdd += e.comboCapPerLv * lv;
    if (e.chainChancePerLv) starChainChanceAdd += e.chainChancePerLv * lv;
    if (e.chainLinksPerLv) starChainLinksAdd += e.chainLinksPerLv * lv;
    if (e.chainMultPerLv) starChainMultAdd += e.chainMultPerLv * lv;
    if (e.stripChargePerLv) starStripChargePct += e.stripChargePerLv * lv;
    if (e.stripRewardPerLv) starStripRewardPct += e.stripRewardPerLv * lv;
    if (e.feverDurPerLv) starFeverDurAdd += e.feverDurPerLv * lv;
    if (e.feverMultPerLv) starFeverMultAdd += e.feverMultPerLv * lv;
    if (e.twinChancePerLv) starTwinAdd += e.twinChancePerLv * lv;
    if (e.goldenChancePerLv) starGoldenAdd += e.goldenChancePerLv * lv;
    if (e.rainbowChancePerLv) starRainbowAdd += e.rainbowChancePerLv * lv;
    if (e.goldenFlat) starGoldenAdd += e.goldenFlat;
    if (e.rainbowFlat) starRainbowAdd += e.rainbowFlat;
    if (e.rareValuePerLv) starRareValuePct += e.rareValuePerLv * lv;
    if (e.orderRewardPerLv) starOrderRewardPct += e.orderRewardPerLv * lv;
    if (e.museumBoost) starMuseumBoostPct += e.museumBoost;
    if (e.capacityPct) starCapacityPct += e.capacityPct;
    if (e.stardustAmp) starStardustAmp += e.stardustAmp;
    if (e.stardustLoopMultPerLv) starStardustLoopLv += lv;

    if (e.mechArms) mechArms += e.mechArms;
    if (e.microPatchLv) microPatchLv += lv;
    if (e.droneLv) droneLv += lv;
    if (e.museumSlots) museumSlots += e.museumSlots;
    if (e.extraSerumSlot) extraSerumSlot += e.extraSerumSlot;
    if (e.autoToolShare) autoToolShare += e.autoToolShare;
    if (e.manualMultKey) manualMultKey *= e.manualMultKey;
    if (e.zoneDiscount) zoneDiscount = Math.min(zoneDiscount, e.zoneDiscount);

    if (e.unlockStrip) unlockStrip = true;
    if (e.unlockMuseum) unlockMuseum = true;
    if (e.unlockSynergies) unlockSynergies = true;
    if (e.unlockGeneLab) unlockGeneLab = true;
    if (e.unlockFinalExam) unlockFinalExam = true;
    if (e.steamEntity) steamEntity = true;
    if (e.coopPreLoosen) {
      coopPreLoosen = true;
      coopMult = Math.max(coopMult, e.coopMult || 3.0);
    }
    if (e.mechChargesSkills) mechChargesSkills = true;
    if (e.dominoEcho) dominoEcho = true;
    if (e.chainCascade) chainCascade = true;
    if (e.honeycombStrip) honeycombStrip = true;
    if (e.feverAutoBurst) feverAutoBurst = true;
    if (e.hyperRegen) hyperRegen = true;
    if (e.steamMaster) steamMaster = true;
    if (e.orderSkipFast) orderSkipFast = true;
  }

  // 星尘外环记忆肌底保障
  if (sl.sd_memory_kit) {
    unlockStrip = true;
    if (mechArms < 1) mechArms = 1;
  }

  const hasSerumChain = equipped.has('serum_chain');
  const hasSerumBoss = equipped.has('serum_boss');
  const hasSerumFever = equipped.has('serum_fever');
  const hasSerumStrip = equipped.has('serum_strip');
  const hasSerumRare = equipped.has('serum_rare');
  const hasSerumAuto = equipped.has('serum_auto');

  const maxSerumSlots = 3 + extraSerumSlot;

  // ====== 五桶可控乘区计算 ======
  // 桶 1：基础器械威力 (tool.pullPower)
  // 桶 2：部位倍率 (zone.multiplier)
  // 桶 3：星图全局 + 成就 + 淬炼桶（严格加法收束，再乘独立星尘升维倍率）
  const achCount = Object.keys(state.unlockedAchievements || {}).length;
  const overclockLv = state.coreOverclockLevel || 0;
  const starBucketMult = 1 + starGlobalPct + achCount * 0.04 + overclockLv * 0.18;

  const claimedSD = Math.max(state.claimedStardust || 0, state.stardust || 0);
  const rawStardustMult = claimedSD > 0 ? 1 + 0.65 * Math.pow(claimedSD, 0.52) : 1;
  const stardustMult =
    rawStardustMult * (1 + starStardustAmp * 0.55) * (1 + starStardustLoopLv * 0.28);

  // 桶 4：微距标本陈列馆羁绊桶（稳健增幅，防止过早数值雪崩）
  const museumBucketMult = 1 + (museum.itemBonusPct + museum.synPct) * 0.36 * (1 + starMuseumBoostPct * 0.5);

  // 汇总通用全局乘区
  const globalCoreMult = zone.multiplier * starBucketMult * stardustMult * museumBucketMult;

  // 桶 5：手操主动乘区 vs 实体自动化乘区（严格分轨，锁死活跃手操 58-70% & 实体自动 30-42%！）
  const steamBuffActive = (state.steamBuffTimer || 0) > 0;
  const feverActive = (state.feverTimer || 0) > 0;
  const steamManualMult = steamBuffActive ? (steamMaster ? 1.45 : 1.25) : 1.0;
  const feverRewardMult = 1.8 + starFeverMultAdd * 0.5 + (hasSerumFever ? 0.55 : 0);
  const feverManualMult = feverActive ? feverRewardMult : 1.0;

  const manualBucketMult =
    (1 + starManualPct * 0.8) * manualMultKey * steamManualMult * feverManualMult;

  // 单颗手操基准价值（不含物种稀有度、整根暴击与连击）
  const baseManualPullValue = tool.pullPower * globalCoreMult * manualBucketMult;

  // 实体机械臂单颗拔出基准价值（稳占活跃游玩 32-44% 产出奇观，手操稳占 56-68%！）
  const autoToolPower = tool.pullPower * (0.95 + autoToolShare);
  const autoBucketMult = (1 + starAutoPct * 1.15) * (hasSerumAuto ? 1.55 : 1.0) * 1.95;
  const baseAutoPullValue = autoToolPower * globalCoreMult * autoBucketMult;

  // 机械臂速度、周期与估算自动化等效速率（用于 HUD 展示与离线收益）
  const feverAutoSpeedMult = feverActive && synNames.has('全军超频狂舞') ? 2.0 : 1.0;
  const mechSpeedMult =
    (1 + starAutoSpeedPct + museum.autoSpeed) * (hasSerumAuto ? 1.4 : 1.0) * feverAutoSpeedMult;
  const armPopsPerSec = mechArms * 1.35 * mechSpeedMult;
  const patchPopsPerSec = microPatchLv > 0 ? (0.85 + microPatchLv * 0.35) * mechSpeedMult : 0;
  const dronePopsPerSec = droneLv > 0 ? (1.65 + droneLv * 0.85) * mechSpeedMult : 0;
  const passiveBaseEps = (starBaseAutoEps + (claimedSD > 0 ? claimedSD * 4 : 0)) * globalCoreMult * 0.25;
  const estimatedAutoEps =
    (armPopsPerSec + patchPopsPerSec * 0.85 + dronePopsPerSec * 1.25) * baseAutoPullValue * 2.95 + passiveBaseEps;

  // 手操暴击与连击参数
  const perfectBonus =
    tool.perfectBonus + starPerfectAdd + museum.perfectBonus + (cTrait.perfectBonusAdd || 0);
  const comboMaxBonus = 2.6 + starComboCapAdd;
  const comboBonus = Math.min(1 + (state.combo || 0) * 0.085, comboMaxBonus);
  const tensionShrink = Math.max(0.48, 1 - Math.min(state.combo || 0, 50) * 0.011);
  const comboDuration =
    3.2 * (1 + starComboDurPct) * (cTrait.comboMult || 1) * tensionShrink;

  // 挤压顺滑与断根率
  const pullEase =
    (1 + starPullEasePct + museum.pullEase) *
    (steamBuffActive ? 1.5 : 1.0) *
    (feverActive ? 1.75 : 1.0);
  const squeezeSpeed = tool.squeezeSpeed * pullEase;
  const snapChance = feverActive
    ? 0
    : Math.max(0, tool.snapChance * Math.max(0.15, 1 - starSnapReduce));

  // 物种刷新概率（含基因诱变定向培育槽加成！）
  const geneTarget = state.geneTargetSpecies || '';
  const rareSerumMult = hasSerumRare ? 1.8 : 1.0;
  const clientRareMult = cTrait.rareMult || 1.0;
  const feverRareMult = feverActive && synNames.has('虹彩多巴胺雨') ? 2.0 : 1.0;

  let twinChance =
    (0.03 + (zone.twinBonus || 0) + starTwinAdd + museum.twinFlat + (geneTarget === 'twin' ? 0.06 : 0)) *
    rareSerumMult *
    clientRareMult;
  let goldenChance =
    (0.015 + starGoldenAdd + museum.goldenFlat + (geneTarget === 'golden' ? 0.035 : 0)) *
    rareSerumMult *
    (cTrait.goldenMult || 1.0) *
    feverRareMult;
  let rainbowChance =
    (unlockGeneLab || sl.sd_rainbow_gene
      ? (0.008 + (zone.rainbowBonus || 0) + starRainbowAdd + museum.rainbowFlat + (geneTarget === 'rainbow' ? 0.025 : 0)) *
        rareSerumMult *
        clientRareMult *
        feverRareMult
      : 0);

  twinChance = Math.min(0.42, twinChance);
  goldenChance = Math.min(0.24, goldenChance);
  rainbowChance = Math.min(0.14, rainbowChance);

  const rareValueMult =
    (1 + starRareValuePct + museum.rareValue + overclockLv * 0.12) *
    (synNames.has('皇冠巨栓赏金') ? 1.45 : 1.0);

  const lengthMult =
    (zone.lengthBias || 1.0) *
    (1 + starLengthPct + museum.lengthPct) *
    (hasSerumRare ? 1.35 : 1.0) *
    (cTrait.lengthMult || 1.0);

  // 连环子母链
  const chainQueenChance = Math.min(
    0.45,
    0.10 + starChainChanceAdd + (hasSerumChain ? 0.16 : 0) + (cTrait.chainAdd || 0)
  );
  const chainMaxLinks =
    4 +
    starChainLinksAdd +
    (hasSerumChain ? 3 : 0) +
    (feverActive && synNames.has('狂热鞭炮嘉年华') ? 3 : 0);
  const chainBonusMult = (1.2 + starChainMultAdd) * (hasSerumChain ? 1.6 : 1.0);

  // 鼻贴参数
  const stripChargeMult =
    (1 + starStripChargePct) *
    (hasSerumStrip ? 2.0 : 1.0) *
    (feverActive && synNames.has('高燃极速撕贴') ? 1.8 : 1.0);
  const stripRewardMult =
    (1 + starStripRewardPct) * (synNames.has('雷霆撕拉风暴') ? 1.6 : 1.0);

  // FEVER 参数
  const feverThreshold = hasSerumFever ? 10 : 15;
  const feverDuration = 8.5 + starFeverDurAdd + (hasSerumFever ? 5.0 : 0);

  // 首领参数
  const bossKillsNeeded = Math.max(
    7,
    (hasSerumBoss ? 10 : 15) - museum.bossKillsReduce
  );
  const bossPowerMult =
    (1 + starBossPowerPct + museum.bossPower) *
    (hasSerumBoss ? 2.0 : 1.0) *
    (synNames.has('机械臂协同牵引') ? 1.35 : 1.0);
  const bossRewardMult =
    (1 + starBossRewardPct) * (cTrait.bossRewardMult || 1.0);
  const bossExtraCore = starBossExtraCore + (hasSerumBoss ? 1 : 0);

  // 刷新率与容量（保证后期机械军团 + 高阶器具永远有草可割，不出现空窗！）
  const toolSpawnAssist = tool.vacuumMode ? 2.4 : tool.swipeMode ? 1.65 : 1.0;
  const mechSpawnAssist = 1 + mechArms * 0.25 + droneLv * 0.18;
  const spawnRateMult =
    (1 + starSpawnPct) *
    toolSpawnAssist *
    mechSpawnAssist *
    (hyperRegen ? 2.2 : 1.0) *
    (feverActive ? 1.9 : 1.0) *
    (cTrait.spawnMult || 1.0);
  const growSpeedMult =
    (1 + starGrowPct) * (hyperRegen ? 2.2 : 1.0) * (feverActive ? 1.6 : 1.0);
  const effectiveMaxPores = Math.round(
    zone.maxPores * (1 + starCapacityPct) * (1 + mechArms * 0.08)
  );

  // 协同预顶松暴击倍率
  const effectiveCoopMult = synNames.has('馆长自动预顶松') ? 5.0 : coopMult;

  // 星尘待领
  const lifetimeTargetSD = calcLifetimeTotalStardust(state.lifetimeEarned);
  const pendingStardust = Math.max(0, lifetimeTargetSD - claimedSD);
  const nextStardustAt = calcNextStardustTarget(claimedSD + pendingStardust);

  // 终局解锁检测（点亮星图顶点 + 陈列馆集齐五王镇馆阵）
  const canStartFinalExam = Boolean(unlockFinalExam && museum.fiveKingsReady);

  return {
    tool,
    zone,
    clientDef,
    activeSerumSyns,
    synNames,
    museum,
    starBucketMult,
    stardustMult,
    museumBucketMult,
    globalCoreMult,
    baseManualPullValue,
    baseAutoPullValue,
    passiveBaseEps,
    estimatedAutoEps,
    perfectBonus,
    comboDuration,
    comboMaxBonus,
    comboBonus,
    pullEase,
    squeezeSpeed,
    snapChance,
    twinChance,
    goldenChance,
    rainbowChance,
    rareValueMult,
    lengthMult,
    chainQueenChance,
    chainMaxLinks,
    chainBonusMult,
    stripUnlocked: unlockStrip,
    stripChargeMult,
    stripRewardMult,
    honeycombStrip,
    feverThreshold,
    feverDuration,
    feverActive,
    feverRewardMult,
    feverAutoBurst,
    bossKillsNeeded,
    bossPowerMult,
    bossRewardMult,
    bossExtraCore,
    actionRadius: tool.radius * (1 + starRadiusPct),
    shrinkBonus: starShrinkBonus + (cTrait.shrinkAdd || 0),
    orderRewardMult: 1 + starOrderRewardPct + museum.orderReward,
    orderSkipCooldownSec: steamMaster ? 0 : orderSkipFast ? 8 : 18,
    steamDuration: steamMaster ? 16 : 10,
    steamCooldownSec: steamMaster ? 7 : 14,
    steamBuffActive,
    steamEntity,
    mechArms,
    microPatchLv,
    droneLv,
    mechSpeedMult,
    mechChargesSkills,
    coopPreLoosen,
    coopMult: effectiveCoopMult,
    dominoEcho,
    chainCascade,
    unlockMuseum,
    museumSlots,
    unlockSynergies,
    unlockGeneLab,
    unlockFinalExam,
    canStartFinalExam,
    maxSerumSlots,
    zoneDiscount,
    spawnRateMult,
    growSpeedMult,
    effectiveMaxPores,
    pendingStardust,
    nextStardustAt,
    hasSerumStrip,
    hasSerumAuto,
    hasSerumBoss,
    hasSerumChain,
    hasSerumFever,
    hasSerumRare,
    polishedSpecimens: Boolean(sl.n_master_hand),
  };
}
