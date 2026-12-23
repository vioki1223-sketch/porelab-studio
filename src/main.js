// PoreLab Steam Edition · 主总装控制入口
// 串联：空间化诊所工作台 + WebGL2 软陶弹性引擎 + 全屏迷雾星图 + 陈列馆 + 5大差异化首领 + 毕业演出 + Foley/BGM + Steamworks

import { soundEngine } from './audio/audioEngine.js';
import {
  SAVE_KEY,
  TOOLS,
  VISUAL_MODES,
  ZONES,
  formatDuration,
  formatNum,
  getZoneUnlockCost,
} from './core/config.js';
import { getDerivedStats } from './core/economy.js';
import { applyDomTranslations, setLanguage } from './core/i18n.js';
import {
  OFFLINE_MAX_SEC,
  addEssence,
  checkAchievements,
  computeSmoothAwayReward,
  createInitialState,
  decodeSave,
  encodeSave,
  loadState,
  mergeLoadedState,
  performPrestige,
  recordSpecimen,
  rollNewClientOrder,
  saveState,
} from './core/state.js';
import { PoreCanvasEngine } from './render/canvasEngine.js';
import { ArchiveModalUI } from './ui/achievementsUI.js';
import { GraduationUI, showClientGlowCard } from './ui/graduationUI.js';
import { ICONS, TOOL_SVG_KEYS, getIcon } from './ui/icons.js';
import { MuseumUI } from './ui/museumUI.js';
import { StarMapUI } from './ui/starMapUI.js';

const TAB_ID = `tab_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
let lastLocalWriteAt = 0;
let multiTabReadonly = false;
let hardResetArmed = false;

const { state, offlineSec, migratedFromV6 } = loadState();
setLanguage(state.lang || 'zh-CN');
soundEngine.applySettings(state.audio);

let nextFeverCombo = getDerivedStats(state).feverThreshold;
const syncChannel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('porelab_steam_sync_v7') : null;

const dom = {
  demoBadge: document.getElementById('ui-demo-badge'),
  speedrunClock: document.getElementById('ui-speedrun-clock'),
  syncBanner: document.getElementById('ui-sync-banner'),
  btnTakeoverTab: document.getElementById('btn-takeover-tab'),

  essence: document.getElementById('ui-essence'),
  eps: document.getElementById('ui-eps'),
  bossCores: document.getElementById('ui-boss-cores'),
  stardust: document.getElementById('ui-stardust'),
  totalPulled: document.getElementById('ui-total-pulled'),

  btnVisualMode: document.getElementById('btn-visual-mode'),
  visualModeLabel: document.getElementById('ui-visual-mode-label'),
  btnMute: document.getElementById('btn-mute'),
  muteIcon: document.getElementById('ui-mute-icon'),
  btnSettings: document.getElementById('btn-settings'),

  clientAvatarWrap: document.getElementById('ui-client-avatar-wrap'),
  clientPortrait: document.getElementById('ui-client-portrait'),
  clientMood: document.getElementById('ui-client-mood'),
  orderClient: document.getElementById('ui-order-client'),
  orderTrait: document.getElementById('ui-order-trait'),
  orderReward: document.getElementById('ui-order-reward'),
  orderQuote: document.getElementById('ui-order-quote'),
  orderLabel: document.getElementById('ui-order-label'),
  orderProgress: document.getElementById('ui-order-progress'),
  orderBar: document.getElementById('ui-order-bar'),
  btnSkipOrder: document.getElementById('btn-skip-order'),

  steamStatus: document.getElementById('ui-steam-status'),
  btnSteam: document.getElementById('btn-steam-burst'),
  stripLabel: document.getElementById('ui-strip-label'),
  stripPct: document.getElementById('ui-strip-pct'),
  stripBar: document.getElementById('ui-strip-bar'),
  btnStrip: document.getElementById('btn-charcoal-strip'),
  bossChargeText: document.getElementById('ui-boss-charge-text'),
  bossBar: document.getElementById('ui-boss-bar'),
  bossMechName: document.getElementById('ui-boss-mech-name'),
  btnSummonBoss: document.getElementById('btn-summon-boss'),
  waveStat: document.getElementById('ui-wave-stat'),
  maxLen: document.getElementById('ui-max-len'),
  perfectRate: document.getElementById('ui-perfect-rate'),
  maxCombo: document.getElementById('ui-max-combo'),

  lensFrame: document.getElementById('lens-frame'),
  skinGlCanvas: document.getElementById('skin-gl-canvas'),
  canvas: document.getElementById('pore-canvas'),
  bottleCanvas: document.getElementById('specimen-bottle-canvas'),
  comboOverlay: document.getElementById('ui-combo-overlay'),
  comboCount: document.getElementById('ui-combo-count'),
  comboLabel: document.getElementById('ui-combo-label'),
  comboBar: document.getElementById('ui-combo-bar'),
  stripGuide: document.getElementById('ui-strip-guide'),
  btnStripQuick: document.getElementById('btn-strip-quick'),
  btnStripCancel: document.getElementById('btn-strip-cancel'),

  toolHint: document.getElementById('ui-tool-hint'),
  toolRack: document.getElementById('ui-tool-rack'),

  btnOpenStarMap: document.getElementById('btn-open-starmap'),
  starMapBadge: document.getElementById('ui-starmap-badge'),
  starMapSub: document.getElementById('ui-starmap-sub'),
  activeSynPills: document.getElementById('ui-active-synergy-pills'),

  btnOpenMuseum: document.getElementById('btn-open-museum'),
  museumSub: document.getElementById('ui-museum-sub'),
  btnOpenZones: document.getElementById('btn-open-zones'),
  btnOpenAch: document.getElementById('btn-open-ach'),
  zoneStrip: document.getElementById('ui-zone-strip'),
  glowCard: document.getElementById('ui-glow-card'),

  modalPrestige: document.getElementById('modal-prestige'),
  prestigePreview: document.getElementById('ui-prestige-preview'),
  btnClosePrestige: document.getElementById('btn-close-prestige'),
  btnCancelPrestige: document.getElementById('btn-cancel-prestige'),
  btnConfirmPrestige: document.getElementById('btn-confirm-prestige'),

  modalSettings: document.getElementById('modal-settings'),
  btnCloseSettings: document.getElementById('btn-close-settings'),
  visualModeCards: document.getElementById('ui-visual-mode-cards'),
  selectLang: document.getElementById('select-lang'),
  btnToggleSpeedrun: document.getElementById('btn-toggle-speedrun'),
  btnToggleFullscreen: document.getElementById('btn-toggle-fullscreen'),
  btnExportSave: document.getElementById('btn-export-save'),
  btnImportSave: document.getElementById('btn-import-save'),
  saveCodeBox: document.getElementById('save-code-box'),
  btnHardReset: document.getElementById('btn-hard-reset'),

  modalOffline: document.getElementById('modal-offline'),
  btnCloseOffline: document.getElementById('btn-close-offline'),
  offlineText: document.getElementById('ui-offline-text'),
  offlineGain: document.getElementById('ui-offline-gain'),
  btnClaimOffline: document.getElementById('btn-claim-offline'),

  toastStack: document.getElementById('toast-stack'),
};

function showToast(message) {
  while (dom.toastStack.children.length >= 2) dom.toastStack.firstElementChild?.remove();
  const el = document.createElement('div');
  el.className = 'toast-item';
  el.textContent = message;
  dom.toastStack.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 220ms ease-out';
    setTimeout(() => el.remove(), 240);
  }, 2400);
}

function setReadonlyMode(flag) {
  multiTabReadonly = Boolean(flag);
  dom.syncBanner.classList.toggle('hidden', !multiTabReadonly);
}

function persistNow(isUnload = false) {
  if (multiTabReadonly) return false;
  const writeAt = Date.now();
  lastLocalWriteAt = writeAt;
  const refunds = typeof engine !== 'undefined' && engine ? engine.getUnloadRefunds() : { bossRefund: 0, stripRefund: 0 };
  const payload =
    refunds.bossRefund > 0 || refunds.stripRefund > 0
      ? {
          ...state,
          bossCharge: Math.min(30, (state.bossCharge || 0) + refunds.bossRefund),
          stripCharge: Math.min(100, (state.stripCharge || 0) + refunds.stripRefund),
        }
      : state;

  const ok = saveState(payload, TAB_ID, writeAt);
  if (ok && syncChannel && !isUnload) {
    try {
      syncChannel.postMessage({ type: 'saved', tabId: TAB_ID, writeAt });
    } catch {
      // ignore
    }
  }
  return ok;
}

function checkAndNotifyAchievements() {
  const newly = checkAchievements(state);
  for (const a of newly) {
    soundEngine.playCelebration();
    showToast(`成就解锁：${a.name}（永久全产出 +4%）`);
  }
}

function hydrateStaticSvgIcons() {
  const emblem = document.getElementById('ui-brand-emblem');
  if (emblem) emblem.innerHTML = ICONS.brand_star;
  document.querySelectorAll('[data-icon]').forEach((el) => {
    const key = el.getAttribute('data-icon');
    if (key) el.innerHTML = getIcon(key);
  });
}

function clearStripUI() {
  dom.stripGuide.classList.add('hidden');
  dom.canvas.classList.remove('strip-cursor');
}

function pulseClientExpression(mood = 'happy', excited = true) {
  if (!dom.clientMood || !dom.clientAvatarWrap) return;
  dom.clientMood.classList.remove('calm', 'happy', 'ouch');
  dom.clientMood.classList.add(mood === 'ouch' ? 'ouch' : mood === 'happy' ? 'happy' : 'calm');
  if (excited) {
    dom.clientAvatarWrap.classList.add('excited');
    clearTimeout(dom.clientAvatarWrap._t);
    dom.clientAvatarWrap._t = setTimeout(() => {
      dom.clientAvatarWrap.classList.remove('excited');
      dom.clientMood.classList.remove('happy', 'ouch');
      dom.clientMood.classList.add('calm');
    }, 900);
  }
}

function advanceClientOrderBatch(events) {
  if (multiTabReadonly || !state.activeOrder || !events) return;
  const order = state.activeOrder;
  let matched = false;

  if (order.type === 'pull_count' && events.pull > 0) {
    order.progress += events.pull;
    matched = true;
  } else if (order.type === 'perfect_count' && events.perfect > 0) {
    order.progress += events.perfect;
    matched = true;
  } else if (order.type === 'reach_combo' && events.combo > 0) {
    order.progress = Math.max(order.progress, events.combo);
    matched = true;
  } else if (order.type === 'pull_length' && events.length > 0) {
    order.progress = Math.max(order.progress, events.length);
    matched = true;
  } else if (order.type === 'defeat_boss' && events.boss > 0) {
    order.progress += events.boss;
    matched = true;
  } else if (order.type === 'chain_pop' && events.chain > 0) {
    order.progress += events.chain;
    matched = true;
  } else if (order.type === 'reach_clean' && events.clean > 0) {
    order.progress = Math.max(order.progress, events.clean);
    matched = true;
  } else if (order.type === 'pull_rare' && events.rare > 0) {
    order.progress += events.rare;
    matched = true;
  }

  if (!matched) return;

  if (order.progress >= order.target) {
    const derived = getDerivedStats(state);
    const reward = Math.max(55, Math.round(derived.baseManualPullValue * order.rewardMult * derived.orderRewardMult));
    addEssence(state, reward);
    state.bossCores += order.coreReward;
    state.stats.ordersCompleted = (state.stats.ordersCompleted || 0) + 1;

    soundEngine.playCelebration();
    showClientGlowCard(dom.glowCard, { order, rewardEssence: reward, coreReward: order.coreReward });

    const cleanPct = engine ? engine.getCleanPercentage() : 20;
    state.activeOrder = rollNewClientOrder(state, cleanPct);
    checkAndNotifyAchievements();
    renderClientCard();
    updateFastHUD();
    persistNow(false);
  }
}

// ==================== 引擎实例化 ====================

const engine = new PoreCanvasEngine(dom.canvas, dom.skinGlCanvas, dom.bottleCanvas, {
  isReadonly: () => multiTabReadonly,
  getState: () => state,
  getDerived: () => getDerivedStats(state),
  onSnap: () => {
    if (multiTabReadonly) return;
    state.stats.snappedCount = (state.stats.snappedCount || 0) + 1;
    pulseClientExpression('ouch', false);
    checkAndNotifyAchievements();
  },
  onWaveCleared: ({ waveNumber, count }) => {
    if (multiTabReadonly) return 0;
    const d = getDerivedStats(state);
    const bonus = Math.max(35, Math.round(d.baseManualPullValue * (5.5 + Math.min(4, count * 0.12))));
    addEssence(state, bonus);
    pulseClientExpression('happy', true);
    advanceClientOrderBatch({ clean: 100 });
    checkAndNotifyAchievements();
    showToast(`第 ${waveNumber} 轮 100% 水煮蛋清透！瓷釉净肤赏金 +${formatNum(bonus)}`);
    updateFastHUD();
    persistNow(false);
    return bonus;
  },
  onTriggerBonusFever: (sec) => {
    state.feverMaxDuration = Math.max(state.feverMaxDuration || sec, sec);
    state.feverTimer = Math.max(state.feverTimer || 0, sec);
    state.stats.feverCount = (state.stats.feverCount || 0) + 1;
    soundEngine.setBgmMode('fever');
    soundEngine.playFeverStart();
  },
  onExtract: ({ kind, lengthMm, count = 1, valueMult, perfect, wasCoop, source, specimens }) => {
    if (multiTabReadonly) return { reward: 0, combo: state.combo, isNewRecord: false };

    const isManualLike = source === 'manual' || source === 'strip' || source === 'chain';
    if (isManualLike) {
      state.combo += 1;
      const nd = getDerivedStats(state);
      state.comboTimer = nd.comboDuration;
      if (state.combo > state.stats.maxCombo) state.stats.maxCombo = state.combo;

      if (state.feverTimer <= 0 && state.combo >= nextFeverCombo) {
        state.feverMaxDuration = nd.feverDuration;
        state.feverTimer = nd.feverDuration;
        state.stats.feverCount = (state.stats.feverCount || 0) + 1;
        nextFeverCombo = state.combo + nd.feverThreshold;
        soundEngine.setBgmMode('fever');
        soundEngine.playFeverStart();
        if (nd.feverAutoBurst) {
          engine.triggerSteamBurst();
          engine.spawnFeverQueens(3);
        }
        showToast(`FEVER 狂热超频（${nd.feverDuration.toFixed(0)}s）！零断根、极速再生、收益 x${nd.feverRewardMult.toFixed(1)}`);
      }
    }

    const derived = getDerivedStats(state);
    let reward;
    if (source === 'auto') {
      reward = Math.max(1, derived.baseAutoPullValue * valueMult);
      state.stats.autoPulled = (state.stats.autoPulled || 0) + count;
    } else {
      const perfectMult = perfect ? derived.perfectBonus : 1;
      const sourceMult = source === 'strip' ? derived.stripRewardMult : 1;
      reward = Math.max(1, derived.baseManualPullValue * valueMult * perfectMult * derived.comboBonus * sourceMult);
      state.stats.manualPulled = (state.stats.manualPulled || 0) + count;
    }

    addEssence(state, reward);

    state.stats.totalPulled += count;
    if (perfect) state.stats.perfectPulled += count;
    if (wasCoop) state.stats.coopPulls = (state.stats.coopPulls || 0) + 1;
    if (state.visualMode === 'candy') state.stats.candyModePulled = (state.stats.candyModePulled || 0) + count;
    if (kind === 'golden') state.stats.goldenPulled += 1;
    if (kind === 'rainbow') state.stats.rainbowPulled = (state.stats.rainbowPulled || 0) + 1;
    state.stats.totalLengthMm += lengthMm * count;

    let isNewRecord = false;
    if (lengthMm > state.stats.maxLengthMm) {
      state.stats.maxLengthMm = lengthMm;
      isNewRecord = true;
    }

    if (isNewRecord || kind === 'golden' || kind === 'rainbow') {
      pulseClientExpression('happy', true);
    }

    // 推进首领充能（手操 + 2 号机械臂解锁后自动充能）
    if (!engine.hasActiveBoss() && (isManualLike || derived.mechChargesSkills)) {
      const chargeCap = Math.max(15, derived.bossKillsNeeded);
      const clientBossMult = derived.clientDef?.traitEffect?.bossChargeMult || 1;
      const step = (source === 'strip' ? count * 0.5 : source === 'auto' ? count * 0.25 : count) * clientBossMult;
      state.bossCharge = Math.min(chargeCap, (state.bossCharge || 0) + step);
    }

    // 推进鼻贴充能
    if (source !== 'strip' && !engine.strip.active && (isManualLike || derived.mechChargesSkills)) {
      const step = (source === 'auto' ? 1.2 : 4.8) * derived.stripChargeMult;
      state.stripCharge = Math.min(100, (state.stripCharge || 0) + step);
    }

    // 标本入库 + 玻璃瓶清脆叮当
    if (Array.isArray(specimens)) {
      for (const sp of specimens) {
        const { newTiers } = recordSpecimen(state, sp);
        if (newTiers.length > 0) {
          soundEngine.playGlassDrop(0.85);
          showToast(`图鉴新点亮：${newTiers.join(' / ')}`);
        }
      }
    }

    const isRare = kind === 'twin' || kind === 'golden' || kind === 'rainbow' ? 1 : 0;
    advanceClientOrderBatch({
      pull: count,
      perfect: perfect ? count : 0,
      combo: state.combo,
      length: lengthMm,
      rare: isRare,
    });

    checkAndNotifyAchievements();
    return { reward, combo: state.combo, isNewRecord };
  },
  onChainTriggered: () => {
    if (multiTabReadonly) return;
    state.stats.chainsTriggered = (state.stats.chainsTriggered || 0) + 1;
    const d = getDerivedStats(state);
    if (d.synNames.has('雷电破壳共鸣') && !engine.hasActiveBoss()) {
      state.bossCharge = Math.min(30, (state.bossCharge || 0) + 2);
    }
    advanceClientOrderBatch({ chain: 1 });
    checkAndNotifyAchievements();
  },
  onBossDefeated: ({ bossName, lengthMm, zoneId, tier, isFinalExam }) => {
    if (multiTabReadonly) return { reward: 0, coresGained: 0 };
    const derived = getDerivedStats(state);
    const reward = Math.max(
      120,
      Math.round(derived.baseManualPullValue * (isFinalExam ? 180 : 42) * Math.pow(1.38, tier) * derived.bossRewardMult * derived.rareValueMult)
    );
    const coresGained = (isFinalExam ? 8 : 1) + derived.bossExtraCore + Math.floor(Math.sqrt(tier));

    addEssence(state, reward);
    state.bossCores += coresGained;
    if (!isFinalExam) state.bossTierByZone[zoneId] = tier + 1;
    state.stats.bossesDefeated = (state.stats.bossesDefeated || 0) + 1;
    state.stats.totalPulled += 1;
    state.stats.perfectPulled += 1;
    state.stats.totalLengthMm += lengthMm;
    if (lengthMm > state.stats.maxLengthMm) state.stats.maxLengthMm = lengthMm;

    // 镇馆首领巨栓直接收录入馆！
    recordSpecimen(state, {
      kind: isFinalExam ? 'rainbow' : 'boss',
      lengthMm: Number(Math.min(280, lengthMm).toFixed(1)),
      radius: 12.5,
      curveSign: Math.random() > 0.5 ? 1 : -1,
      curveStrength: 0.52,
      perfect: true,
      polished: true,
      bossZoneId: isFinalExam ? '' : zoneId,
      bossName,
    });

    // 连携「巨王软化秘贴」：打完首领直接补满鼻贴！
    if (derived.synNames.has('巨王软化秘贴') && derived.stripUnlocked) {
      state.stripCharge = 100;
      showToast('连携触发：巨王软化秘贴已将竹炭鼻贴充能补满至 100%');
    }

    advanceClientOrderBatch({ boss: 1, pull: 1, perfect: 1, length: lengthMm });

    // 第五幕终局总决战通关毕业仪式！！
    if (isFinalExam) {
      if (!state.graduated) {
        state.graduated = true;
        state.graduatedAtPlaySec = state.playTimeSec || 0;
      }
      checkAndNotifyAchievements();
      setTimeout(() => graduationUI.open(), 900);
    } else {
      checkAndNotifyAchievements();
    }

    renderZoneStrip();
    updateFastHUD();
    persistNow(false);
    return { reward, coresGained };
  },
  onBossAborted: (spent) => {
    if (multiTabReadonly) return;
    state.bossCharge = Math.min(30, (state.bossCharge || 0) + spent);
    showToast(`已暂离首领战，全额返还 ${spent} 点充能`);
  },
  onPoreShrink: () => {
    if (multiTabReadonly) return 0;
    const d = getDerivedStats(state);
    if (d.shrinkBonus <= 0) return 0;
    const bonus = d.baseManualPullValue * d.shrinkBonus;
    addEssence(state, bonus);
    return bonus;
  },
  onStripComplete: ({ count, reward, honeycomb }) => {
    if (multiTabReadonly) return;
    const d = getDerivedStats(state);
    state.stats.stripsUsed += 1;
    if (count > (state.stats.maxStripPull || 0)) state.stats.maxStripPull = count;
    clearStripUI();

    let extra = '';
    if (d.hasSerumStrip) {
      state.bossCores += 1;
      extra += ' · 爆出 +1 角栓核';
    }
    if (honeycomb || d.hasSerumStrip) {
      const c = engine.triggerAllChains();
      if (c > 0) extra += ` · 引爆 ${c} 组残留母核`;
    }
    showToast(`整片撕净！拔出 ${count} 根 (+${formatNum(reward)})${extra}`);
    checkAndNotifyAchievements();
    updateFastHUD();
    persistNow(false);
  },
  onStripClosed: ({ refundPct, pulledCount, totalReward }) => {
    clearStripUI();
    if (multiTabReadonly) return;
    if (refundPct > 0) state.stripCharge = Math.min(100, (state.stripCharge || 0) + refundPct);
    showToast(
      pulledCount > 0
        ? `已收起鼻贴：拔出 ${pulledCount} 根 (+${formatNum(totalReward)})，退还 ${refundPct}% 充能`
        : `已收起鼻贴，全额退还 ${refundPct}% 充能`
    );
    updateFastHUD();
    persistNow(false);
  },
});

// ==================== 子界面控制器实例化 ====================

const starMapUI = new StarMapUI(document.getElementById('overlay-starmap'), {
  getState: () => state,
  onStarBought: ({ node, bought }) => {
    showToast(`✦ 点亮星脉：${node.name}${bought > 1 ? ` (+${bought})` : ''}`);
    checkAndNotifyAchievements();
    renderAllDesktopChrome();
    updateFastHUD();
    persistNow(false);
  },
  onMutate: () => {
    checkAndNotifyAchievements();
    renderAllDesktopChrome();
    updateFastHUD();
    persistNow(false);
  },
  onOpenPrestige: () => openPrestigeModal(),
});

const museumUI = new MuseumUI(document.getElementById('overlay-museum'), {
  getState: () => state,
  onToast: (msg) => showToast(msg),
  onMutate: () => {
    checkAndNotifyAchievements();
    updateFastHUD();
    persistNow(false);
  },
});

const archiveUI = new ArchiveModalUI(
  {
    zonesOverlay: document.getElementById('overlay-zones'),
    achievementsOverlay: document.getElementById('overlay-achievements'),
  },
  {
    getState: () => state,
    onSelectZone: (zone) => selectOrUnlockZone(zone),
    onLaunchFinalExam: () => {
      if (multiTabReadonly || engine.hasActiveBoss() || engine.strip.active) return;
      const res = engine.spawnZoneBoss(0, true);
      if (res.spawned) showToast(`终极委托开启：${res.bossName}！准备迎接五连机制融合大考`);
    },
  }
);

const graduationUI = new GraduationUI(document.getElementById('overlay-graduation'), {
  getState: () => state,
  onToast: (msg) => showToast(msg),
  onEnterEndless: () => {
    showToast('已开启「无尽大师模式」，继续冲刺百米长龙与更高星尘境界！');
    persistNow(false);
  },
});

// ==================== 空间化工作台 UI 渲染函数 ====================

function renderToolRack() {
  if (!dom.toolRack) return;
  dom.toolRack.innerHTML = '';
  const isDemo = Boolean(window.__PORELAB_DEMO_MODE__);
  TOOLS.forEach((tool, idx) => {
    const equipped = idx === state.toolIndex;
    const passed = idx < state.toolIndex;
    const isNext = idx === state.toolIndex + 1;
    const demoCap = isDemo && idx > 2;
    const locked = idx > state.toolIndex + 1 || demoCap;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `rack-slot ${equipped ? 'equipped' : ''}`;
    btn.dataset.rackIdx = String(idx);
    btn.disabled = passed || locked;
    btn.title = `${tool.name}（威力 ${tool.pullPower}x）：${tool.desc}`;

    const sub = demoCap ? '正式版' : equipped ? '使用中' : passed ? '已超越' : formatNum(tool.cost);
    const svgIcon = getIcon(TOOL_SVG_KEYS[idx] || 'tool_fingers');
    btn.innerHTML = `
      <span class="rack-key">${idx + 1}</span>
      <span class="rack-icon">${svgIcon}</span>
      <span class="rack-name">${tool.shortName}</span>
      <span class="rack-sub">${sub}</span>
    `;
    if (isNext && !demoCap) {
      btn.addEventListener('click', () => upgradeNextTool(idx));
    }
    dom.toolRack.appendChild(btn);
  });
}

function upgradeNextTool(idx) {
  if (multiTabReadonly || idx !== state.toolIndex + 1) return;
  const tool = TOOLS[idx];
  if (!tool || state.essence < tool.cost) return;
  state.essence -= tool.cost;
  state.toolIndex = idx;
  soundEngine.playUpgrade();
  showToast(`已换装：${tool.name}`);
  renderToolRack();
  updateFastHUD();
  persistNow(false);
}

function renderZoneStrip() {
  if (!dom.zoneStrip) return;
  const derived = getDerivedStats(state);
  const isDemo = Boolean(window.__PORELAB_DEMO_MODE__);
  dom.zoneStrip.innerHTML = '';

  for (const z of ZONES) {
    const unlocked = Boolean(state.unlockedZones[z.id]);
    const active = state.currentZoneId === z.id;
    const cost = getZoneUnlockCost(z, derived.zoneDiscount);
    const demoLocked = isDemo && z.id !== 'nose_tip';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `zone-thumb-btn ${active ? 'active' : ''} ${unlocked ? '' : 'locked'}`;
    btn.dataset.zoneId = z.id;
    btn.innerHTML = `
      <img src="${z.image}" alt="${z.shortName}" />
      <div class="zone-thumb-meta">
        <strong>${z.shortName}</strong>
        <span>${demoLocked ? '正式版解锁' : unlocked ? `${z.multiplier}x · 首领 ${state.bossTierByZone?.[z.id] || 0}胜` : `解锁 ${formatNum(cost)}`}</span>
      </div>
    `;
    btn.addEventListener('click', () => {
      if (demoLocked) {
        showToast('新品节试玩版开放「立体鼻尖」完整体验，正式版解锁全部 5 大部位与五王终局！');
        return;
      }
      selectOrUnlockZone(z);
    });
    dom.zoneStrip.appendChild(btn);
  }
}

function selectOrUnlockZone(zone) {
  if (multiTabReadonly || state.currentZoneId === zone.id) return;
  const derived = getDerivedStats(state);
  const unlocked = Boolean(state.unlockedZones[zone.id]);
  const cost = getZoneUnlockCost(zone, derived.zoneDiscount);
  if (!unlocked) {
    if (state.essence < cost) {
      showToast(`解锁「${zone.name}」需要 ${formatNum(cost)} 清爽精华`);
      return;
    }
    state.essence -= cost;
    state.unlockedZones[zone.id] = true;
    soundEngine.playCelebration();
    showToast(`解锁全新软陶诊区：${zone.name}`);
  } else {
    soundEngine.playUpgrade();
  }
  state.currentZoneId = zone.id;
  engine.resetForZone(false);
  clearStripUI();
  renderZoneStrip();
  updateFastHUD();
  persistNow(false);
}

function renderClientCard() {
  const o = state.activeOrder;
  if (!o) return;
  if (dom.clientPortrait && dom.clientPortrait.getAttribute('src') !== o.portrait) {
    dom.clientPortrait.src = o.portrait;
  }
  dom.orderClient.textContent = o.client;
  dom.orderTrait.textContent = `${o.traitName} · ${o.traitDesc}`;
  dom.orderReward.textContent = `赏金：+${o.coreReward} 黄金角栓核 + 大额精华`;
  dom.orderQuote.textContent = `「${o.quote}」`;
  dom.orderLabel.textContent = o.label;
}

function renderVisualModeControls() {
  const cur = VISUAL_MODES.find((m) => m.id === state.visualMode) || VISUAL_MODES[0];
  if (dom.visualModeLabel) dom.visualModeLabel.textContent = cur.label;
  if (dom.visualModeCards) {
    dom.visualModeCards.innerHTML = VISUAL_MODES.map(
      (m) => `
      <button type="button" class="mode-opt-card ${m.id === state.visualMode ? 'active' : ''}" data-vmode="${m.id}">
        <strong>${m.label}</strong>
        <span>${m.desc}</span>
      </button>
    `
    ).join('');
    dom.visualModeCards.querySelectorAll('[data-vmode]').forEach((b) => {
      b.addEventListener('click', () => {
        state.visualMode = b.getAttribute('data-vmode') || 'clay';
        soundEngine.playUpgrade();
        renderVisualModeControls();
        engine.renderSpecimenBottle(true);
        persistNow(false);
      });
    });
  }
}

function cycleVisualMode() {
  const ids = VISUAL_MODES.map((m) => m.id);
  const next = ids[(ids.indexOf(state.visualMode) + 1) % ids.length];
  state.visualMode = next;
  const info = VISUAL_MODES.find((m) => m.id === next);
  soundEngine.playUpgrade();
  renderVisualModeControls();
  engine.renderSpecimenBottle(true);
  showToast(`已切换为「${info.label}」：${info.desc}`);
  persistNow(false);
}

function renderAllDesktopChrome() {
  hydrateStaticSvgIcons();
  renderClientCard();
  renderToolRack();
  renderZoneStrip();
  renderVisualModeControls();
  applyDomTranslations(document);
  if (dom.selectLang) dom.selectLang.value = state.lang || 'zh-CN';
  if (dom.demoBadge) dom.demoBadge.classList.toggle('hidden', !window.__PORELAB_DEMO_MODE__);
  if (dom.muteIcon) dom.muteIcon.innerHTML = state.audio?.muted ? ICONS.sound_off : ICONS.sound_on;
}

// ==================== 高频差量 HUD 刷新 ====================

function updateFastHUD() {
  const derived = getDerivedStats(state);

  dom.essence.textContent = formatNum(state.essence);
  dom.eps.textContent = `${formatNum(derived.estimatedAutoEps)} / 秒`;
  dom.bossCores.textContent = formatNum(state.bossCores);
  dom.stardust.textContent = formatNum(state.stardust);
  dom.totalPulled.textContent = `${formatNum(state.stats.totalPulled)} 颗`;

  if (dom.waveStat) dom.waveStat.textContent = `第 ${engine.waveNumber || 1} 轮 · ${engine.getCleanPercentage()}%`;
  if (dom.maxLen) dom.maxLen.textContent = `${(state.stats.maxLengthMm || 0).toFixed(1)} mm`;
  if (dom.perfectRate) {
    const pct = state.stats.totalPulled > 0 ? Math.round((state.stats.perfectPulled / state.stats.totalPulled) * 100) : 100;
    dom.perfectRate.textContent = `${pct}%`;
  }
  if (dom.maxCombo) dom.maxCombo.textContent = `${state.stats.maxCombo || 0} 连`;

  if (dom.speedrunClock) {
    dom.speedrunClock.classList.toggle('hidden', !state.speedrunVisible);
    if (state.speedrunVisible) dom.speedrunClock.textContent = formatDuration(state.playTimeSec);
  }

  // 顾客进度条
  const o = state.activeOrder;
  if (o) {
    const isFloat = o.type === 'pull_length';
    const cur = isFloat ? o.progress.toFixed(1) : Math.floor(o.progress);
    const tgt = isFloat ? o.target.toFixed(1) : o.target;
    dom.orderProgress.textContent = o.type === 'reach_clean' ? `${cur}% / ${tgt}%` : `${cur} / ${tgt}`;
    const pct = Math.min(100, Math.round((o.progress / Math.max(0.01, o.target)) * 100));
    dom.orderBar.style.width = `${pct}%`;
  }

  if (dom.btnSkipOrder) {
    if (state.orderSkipCooldown > 0) {
      dom.btnSkipOrder.textContent = `${Math.ceil(state.orderSkipCooldown)}s`;
      dom.btnSkipOrder.disabled = true;
    } else {
      dom.btnSkipOrder.textContent = '换客';
      dom.btnSkipOrder.disabled = multiTabReadonly;
    }
  }

  // 底部器械提示（全局唯一 Boss 机制提示位，彻底消除双倍重复！）
  if (dom.toolHint) {
    dom.toolHint.textContent = engine.hasActiveBoss()
      ? engine.getBossHint()
      : derived.feverActive
      ? `FEVER 狂热超频（剩 ${state.feverTimer.toFixed(1)}s）：零断根、极速再生、手操暴击 x${derived.feverRewardMult.toFixed(1)}`
      : derived.steamBuffActive
      ? `热敷超软化中（剩 ${Math.ceil(state.steamBuffTimer)}s）：挤压更丝滑、手操收益大幅提升`
      : derived.tool.hint;
  }

  // 热敷技能
  if (state.steamBuffTimer > 0) {
    dom.steamStatus.textContent = `生效 ${Math.ceil(state.steamBuffTimer)}s`;
    dom.btnSteam.textContent = `超软化中 ${Math.ceil(state.steamBuffTimer)}s`;
    dom.btnSteam.disabled = true;
  } else if (state.steamCooldown > 0) {
    dom.steamStatus.textContent = `冷却 ${Math.ceil(state.steamCooldown)}s`;
    dom.btnSteam.textContent = `冷却中 ${Math.ceil(state.steamCooldown)}s`;
    dom.btnSteam.disabled = true;
  } else {
    dom.steamStatus.textContent = '就绪';
    dom.btnSteam.textContent = '释放热敷蒸汽';
    dom.btnSteam.disabled = multiTabReadonly || engine.strip.active;
  }

  // 竹炭鼻贴 / 黄金蜂巢膜
  const spct = Math.floor(state.stripCharge || 0);
  dom.stripPct.textContent = `${spct}%`;
  dom.stripBar.style.width = `${spct}%`;
  const stripModeKey = derived.honeycombStrip ? 'honey' : 'charcoal';
  if (dom.stripLabel.dataset.mode !== stripModeKey) {
    dom.stripLabel.dataset.mode = stripModeKey;
    dom.stripLabel.innerHTML = `${derived.honeycombStrip ? ICONS.honeycomb : ICONS.strip} ${derived.honeycombStrip ? '黄金蜂巢撕拉膜' : '竹炭鼻贴'} <kbd>Q</kbd>`;
  }

  if (!derived.stripUnlocked) {
    dom.btnStrip.textContent = '星图南枝解锁';
    dom.btnStrip.disabled = true;
  } else if (engine.strip.active) {
    dom.btnStrip.textContent = '撕拉中...';
    dom.btnStrip.disabled = true;
  } else if (engine.hasActiveBoss()) {
    dom.btnStrip.textContent = '请先讨伐首领';
    dom.btnStrip.disabled = true;
  } else if (spct >= 100) {
    dom.btnStrip.textContent = derived.honeycombStrip ? '敷上黄金蜂巢膜！' : '敷上鼻贴开撕！';
    dom.btnStrip.disabled = multiTabReadonly;
  } else {
    dom.btnStrip.textContent = `软化充能 ${spct}%`;
    dom.btnStrip.disabled = true;
  }

  // 差异化镇区首领
  const bossNeeded = derived.bossKillsNeeded;
  const bossCharged = Math.min(bossNeeded, Math.floor(state.bossCharge || 0));
  const bossPct = Math.min(100, Math.round(((state.bossCharge || 0) / bossNeeded) * 100));
  const bossFighting = engine.hasActiveBoss();
  const bossReady = !multiTabReadonly && !bossFighting && !engine.strip.active && (state.bossCharge || 0) >= bossNeeded;

  dom.bossChargeText.textContent = `${bossCharged} / ${bossNeeded}`;
  dom.bossBar.style.width = `${bossFighting ? engine.getBossProgressPct() : bossPct}%`;
  dom.bossMechName.textContent = `${derived.zone.boss.name} · ${derived.zone.boss.mechanicTitle}`;
  dom.btnSummonBoss.classList.toggle('ready', bossReady);
  if (bossFighting) {
    dom.btnSummonBoss.textContent = `讨伐中 ${engine.getBossProgressPct()}%`;
    dom.btnSummonBoss.disabled = true;
  } else if (bossReady) {
    dom.btnSummonBoss.textContent = `召唤 ${derived.zone.boss.name}`;
    dom.btnSummonBoss.disabled = false;
  } else {
    dom.btnSummonBoss.textContent = `充能中 ${bossCharged}/${bossNeeded}`;
    dom.btnSummonBoss.disabled = true;
  }

  // 连击 / FEVER 浮标
  if (derived.feverActive) {
    dom.comboOverlay.classList.add('visible', 'fever');
    dom.comboCount.textContent = 'FEVER 狂热';
    dom.comboLabel.textContent = `${state.feverTimer.toFixed(1)}s · ${derived.feverRewardMult.toFixed(1)}x`;
    const ratio = Math.max(0, Math.min(100, (state.feverTimer / Math.max(1, state.feverMaxDuration)) * 100));
    dom.comboBar.style.width = `${ratio}%`;
    dom.comboBar.classList.remove('low');
  } else if (state.combo >= 2 && state.comboTimer > 0) {
    dom.comboOverlay.classList.add('visible');
    dom.comboOverlay.classList.remove('fever');
    dom.comboCount.textContent = `${state.combo} 连拔`;
    dom.comboLabel.textContent = `${derived.comboBonus.toFixed(2)}x`;
    const ratio = Math.max(0, Math.min(100, (state.comboTimer / derived.comboDuration) * 100));
    dom.comboBar.style.width = `${ratio}%`;
    dom.comboBar.classList.toggle('low', ratio < 34);
  } else {
    dom.comboOverlay.classList.remove('visible', 'fever');
  }

  // 右侧星图红点 + 激活连携标签 + 陈列馆摘要
  const buyableStars = starMapUI.countAffordableNodes(state);
  dom.starMapBadge.textContent = String(buyableStars);
  dom.starMapBadge.classList.toggle('hidden', buyableStars <= 0);
  dom.starMapSub.textContent =
    derived.mechArms > 0
      ? `机械臂 ${derived.mechArms}/4 · 精华 ${state.equippedSerums.length}/${derived.maxSerumSlots} 槽`
      : '点亮迷雾星脉 · 解锁机械臂与流派';

  if (dom.activeSynPills) {
    dom.activeSynPills.innerHTML = derived.activeSerumSyns
      .slice(0, 3)
      .map((s) => `<span class="syn-mini-badge">${s.name}</span>`)
      .join('');
  }

  dom.museumSub.textContent = derived.unlockMuseum
    ? `展台 ${derived.museum.items.length}/${derived.museumSlots} · 羁绊 ${derived.museum.activeSynergies.length} 套 (${derived.museumBucketMult.toFixed(2)}x)`
    : '星图西枝开启 · 展台羁绊反哺战力';

  // 更新器械托盘与部位快捷夹可购状态
  dom.toolRack?.querySelectorAll('button[data-rack-idx]').forEach((btn) => {
    const idx = Number(btn.dataset.rackIdx);
    if (idx === state.toolIndex + 1 && !(window.__PORELAB_DEMO_MODE__ && idx > 2)) {
      const can = !multiTabReadonly && state.essence >= TOOLS[idx].cost;
      btn.disabled = !can;
      btn.classList.toggle('affordable-next', can);
    }
  });

  dom.zoneStrip?.querySelectorAll('button[data-zone-id]').forEach((btn) => {
    const z = ZONES.find((item) => item.id === btn.dataset.zoneId);
    if (!z || state.unlockedZones[z.id]) return;
    const can = !multiTabReadonly && state.essence >= getZoneUnlockCost(z, derived.zoneDiscount);
    btn.classList.toggle('affordable', can);
  });

  if (starMapUI.isOpen) starMapUI.updateFastCounters();
}

// ==================== 事件绑定与全局快捷键 ====================

function triggerSteamSkill() {
  if (multiTabReadonly || state.steamCooldown > 0 || state.steamBuffTimer > 0 || engine.strip.active) return;
  const d = getDerivedStats(state);
  state.steamBuffTimer = d.steamDuration;
  state.steamCooldown = d.steamCooldownSec;
  const { spawned } = engine.triggerSteamBurst();
  showToast(`热敷激活！新冒出 ${spawned} 颗角栓，${d.steamDuration} 秒超软化暴击加成`);
  updateFastHUD();
}

function triggerCharcoalStrip() {
  if (multiTabReadonly || engine.hasActiveBoss()) return;
  const d = getDerivedStats(state);
  if (!d.stripUnlocked || state.stripCharge < 100 || engine.strip.active) return;
  state.stripCharge = 0;
  engine.activateCharcoalStrip();
  dom.stripGuide.classList.remove('hidden');
  dom.canvas.classList.add('strip-cursor');
  updateFastHUD();
}

function triggerSummonBoss() {
  if (multiTabReadonly || engine.hasActiveBoss() || engine.strip.active) return;
  const d = getDerivedStats(state);
  if ((state.bossCharge || 0) < d.bossKillsNeeded) return;
  state.bossCharge = Math.max(0, (state.bossCharge || 0) - d.bossKillsNeeded);
  const res = engine.spawnZoneBoss(d.bossKillsNeeded, false);
  if (res.spawned) {
    showToast(`${res.bossName} 降临！机制：${res.mechanicTitle}`);
    persistNow(false);
  }
  updateFastHUD();
}

dom.btnSteam.addEventListener('click', triggerSteamSkill);
dom.btnStrip.addEventListener('click', triggerCharcoalStrip);
dom.btnStripQuick.addEventListener('click', () => engine.quickFinishStrip());
dom.btnStripCancel.addEventListener('click', () => engine.abortStrip(true, false));
dom.btnSummonBoss.addEventListener('click', triggerSummonBoss);

dom.btnSkipOrder.addEventListener('click', () => {
  if (multiTabReadonly || state.orderSkipCooldown > 0) return;
  const d = getDerivedStats(state);
  state.orderSkipCooldown = d.orderSkipCooldownSec;
  state.activeOrder = rollNewClientOrder(state, engine.getCleanPercentage());
  soundEngine.playUpgrade();
  renderClientCard();
  updateFastHUD();
  persistNow(false);
});

dom.btnOpenStarMap.addEventListener('click', () => starMapUI.open('tree'));
dom.btnOpenMuseum.addEventListener('click', () => museumUI.open());
dom.btnOpenZones.addEventListener('click', () => archiveUI.openZones());
dom.btnOpenAch.addEventListener('click', () => archiveUI.openAchievements());
dom.btnVisualMode.addEventListener('click', cycleVisualMode);

dom.btnMute.addEventListener('click', () => {
  state.audio.muted = !state.audio.muted;
  soundEngine.applySettings(state.audio);
  dom.muteIcon.innerHTML = state.audio.muted ? ICONS.sound_off : ICONS.sound_on;
  if (!state.audio.muted) soundEngine.playPop({ size: 1, perfect: true, combo: 2 });
  persistNow(false);
});

// 四路混音台绑定
function bindMixerSlider(id, valId, key) {
  const input = document.getElementById(id);
  const out = document.getElementById(valId);
  if (!input || !out) return;
  input.value = String(Math.round((state.audio?.[key] ?? 0.8) * 100));
  out.textContent = `${input.value}%`;
  input.addEventListener('input', () => {
    const v = Number(input.value) / 100;
    state.audio[key] = v;
    out.textContent = `${input.value}%`;
    soundEngine.applySettings(state.audio);
  });
  input.addEventListener('change', () => persistNow(false));
}
bindMixerSlider('vol-master', 'val-master', 'master');
bindMixerSlider('vol-bgm', 'val-bgm', 'bgm');
bindMixerSlider('vol-sfx', 'val-sfx', 'sfx');
bindMixerSlider('vol-ui', 'val-ui', 'ui');

dom.btnSettings.addEventListener('click', () => {
  hardResetArmed = false;
  dom.btnHardReset.textContent = '清空重玩';
  dom.saveCodeBox.classList.add('hidden');
  renderVisualModeControls();
  dom.btnToggleSpeedrun.textContent = `速通计时：${state.speedrunVisible ? '开' : '关'}`;
  dom.modalSettings.classList.remove('hidden');
});
dom.btnCloseSettings.addEventListener('click', () => dom.modalSettings.classList.add('hidden'));

dom.selectLang?.addEventListener('change', () => {
  state.lang = dom.selectLang.value;
  setLanguage(state.lang);
  applyDomTranslations(document);
  persistNow(false);
});

dom.btnToggleSpeedrun?.addEventListener('click', () => {
  state.speedrunVisible = !state.speedrunVisible;
  dom.btnToggleSpeedrun.textContent = `速通计时：${state.speedrunVisible ? '开' : '关'}`;
  updateFastHUD();
  persistNow(false);
});

dom.btnToggleFullscreen?.addEventListener('click', () => {
  if (window.porelabSteam?.toggleFullscreen) {
    window.porelabSteam.toggleFullscreen();
  } else if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
});

// 大焕新（升维星尘外环）弹窗
function openPrestigeModal() {
  const d = getDerivedStats(state);
  if (d.pendingStardust <= 0) return;
  dom.prestigePreview.innerHTML = `
    <div class="setting-block">
      <h3>本次升维立得 +${formatNum(d.pendingStardust)} 颗焕肤星尘</h3>
      <p>永久点亮星图外环「星尘升维树」，大幅拉升全工坊星尘升维乘区！</p>
    </div>
    <div class="setting-block">
      <h3>永久保留资产</h3>
      <p>微距标本陈列馆全部藏品与展台、黄金角栓核与全部流派精华、五王讨伐纪录、星尘外环天赋、35 项成就与物种图鉴全部永久保留！</p>
    </div>
  `;
  dom.modalPrestige.classList.remove('hidden');
}

const closePrestige = () => dom.modalPrestige.classList.add('hidden');
dom.btnClosePrestige.addEventListener('click', closePrestige);
dom.btnCancelPrestige.addEventListener('click', closePrestige);
dom.btnConfirmPrestige.addEventListener('click', () => {
  if (multiTabReadonly) return;
  engine.silentCancelActivities();
  clearStripUI();
  const { gain } = performPrestige(state);
  closePrestige();
  if (gain > 0) {
    soundEngine.playCelebration();
    nextFeverCombo = getDerivedStats(state).feverThreshold;
    engine.hardResetAllZones();
    renderAllDesktopChrome();
    updateFastHUD();
    persistNow(false);
    showToast(`诊所升维成功！获得 +${formatNum(gain)} 颗星尘，陈列馆与流派精华完整保留`);
  }
});

// 存档导出 / 导入 / 清空
dom.btnExportSave.addEventListener('click', async () => {
  const code = encodeSave(state);
  dom.saveCodeBox.value = code;
  dom.saveCodeBox.classList.remove('hidden');
  try {
    await navigator.clipboard.writeText(code);
    showToast('存档码已复制到剪贴板');
  } catch {
    dom.saveCodeBox.select();
    showToast('存档码已生成，请手动复制');
  }
});

dom.btnImportSave.addEventListener('click', () => {
  if (dom.saveCodeBox.classList.contains('hidden')) {
    dom.saveCodeBox.value = '';
    dom.saveCodeBox.classList.remove('hidden');
    dom.saveCodeBox.focus();
    showToast('请粘贴存档码后再次点击导入');
    return;
  }
  try {
    const imported = decodeSave(dom.saveCodeBox.value.trim());
    engine.silentCancelActivities();
    clearStripUI();
    Object.assign(state, imported);
    soundEngine.applySettings(state.audio);
    setLanguage(state.lang || 'zh-CN');
    engine.hardResetAllZones();
    renderAllDesktopChrome();
    updateFastHUD();
    persistNow(false);
    dom.modalSettings.classList.add('hidden');
    showToast('存档导入成功！');
  } catch {
    showToast('存档码格式无效');
  }
});

dom.btnHardReset.addEventListener('click', () => {
  if (!hardResetArmed) {
    hardResetArmed = true;
    dom.btnHardReset.textContent = '确认彻底清空';
    return;
  }
  engine.silentCancelActivities();
  clearStripUI();
  localStorage.removeItem(SAVE_KEY);
  Object.assign(state, createInitialState());
  soundEngine.applySettings(state.audio);
  nextFeverCombo = getDerivedStats(state).feverThreshold;
  engine.hardResetAllZones();
  renderAllDesktopChrome();
  updateFastHUD();
  dom.modalSettings.classList.add('hidden');
  showToast('已重置开启全新纯净工坊');
});

dom.btnTakeoverTab.addEventListener('click', () => {
  setReadonlyMode(false);
  persistNow(false);
  showToast('已接管本页为活跃存档');
});

// 全局快捷键（全桌面无死角操控）
window.addEventListener('keydown', (e) => {
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

  if (e.key === 'Escape') {
    starMapUI.close();
    museumUI.close();
    archiveUI.closeAll();
    graduationUI.close();
    closePrestige();
    dom.modalSettings.classList.add('hidden');
    dom.modalOffline.classList.add('hidden');
    return;
  }

  const lower = e.key.toLowerCase();
  if (lower === 't') {
    if (starMapUI.isOpen) starMapUI.close();
    else { museumUI.close(); archiveUI.closeAll(); starMapUI.open('tree'); }
    return;
  }
  if (lower === 'm') {
    if (museumUI.isOpen) museumUI.close();
    else { starMapUI.close(); archiveUI.closeAll(); museumUI.open(); }
    return;
  }
  if (lower === 'z') {
    starMapUI.close();
    museumUI.close();
    archiveUI.openZones();
    return;
  }
  if (lower === 'a') {
    starMapUI.close();
    museumUI.close();
    archiveUI.openAchievements();
    return;
  }
  if (lower === 'v') {
    cycleVisualMode();
    return;
  }

  // 若有模态窗口打开，忽略主画布战斗热键
  if (starMapUI.isOpen || museumUI.isOpen || !dom.modalSettings.classList.contains('hidden')) return;

  if (e.code === 'Space') {
    e.preventDefault();
    triggerSteamSkill();
  } else if (lower === 'q') {
    triggerCharcoalStrip();
  } else if (lower === 'e') {
    triggerSummonBoss();
  } else if (e.key >= '1' && e.key <= '6') {
    const idx = Number(e.key) - 1;
    if (idx === state.toolIndex + 1) upgradeNextTool(idx);
  }
});

// 离线收益弹窗与多标签同步
function showOfflineIfPending() {
  if (state.unclaimedOfflineReward >= 1) {
    const mins = Math.floor((state.unclaimedOfflineSec || 0) / 60);
    dom.offlineText.textContent = `离线/后台累计约 ${mins >= 1 ? `${mins} 分钟` : `${Math.max(1, Math.floor(state.unclaimedOfflineSec))} 秒`}，实体机械军团为你净肤沉淀了：`;
    dom.offlineGain.textContent = `+${formatNum(state.unclaimedOfflineReward)} 清爽精华`;
    dom.modalOffline.classList.remove('hidden');
  }
}

function accumulateAwayReward(sec) {
  const d = getDerivedStats(state);
  if (sec >= 5 && d.estimatedAutoEps > 0) {
    const gain = Math.floor(computeSmoothAwayReward(d.estimatedAutoEps, sec));
    if (gain > 0) {
      state.unclaimedOfflineReward += gain;
      state.unclaimedOfflineSec = Math.min(OFFLINE_MAX_SEC, (state.unclaimedOfflineSec || 0) + Math.min(sec, OFFLINE_MAX_SEC));
      persistNow(false);
    }
  }
  showOfflineIfPending();
}

dom.btnCloseOffline.addEventListener('click', () => dom.modalOffline.classList.add('hidden'));
dom.btnClaimOffline.addEventListener('click', () => {
  if (state.unclaimedOfflineReward > 0) {
    addEssence(state, state.unclaimedOfflineReward);
    state.unclaimedOfflineReward = 0;
    state.unclaimedOfflineSec = 0;
    soundEngine.playCelebration();
    updateFastHUD();
    persistNow(false);
  }
  dom.modalOffline.classList.add('hidden');
});

if (syncChannel) {
  syncChannel.onmessage = (e) => {
    const msg = e.data;
    if (!msg || msg.tabId === TAB_ID || msg.type !== 'saved') return;
    try {
      const incoming = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
      if (Number(incoming._writeAt || 0) > lastLocalWriteAt) {
        setReadonlyMode(true);
        Object.assign(state, mergeLoadedState(createInitialState(), incoming));
        engine.hardResetAllZones();
        renderAllDesktopChrome();
        updateFastHUD();
      }
    } catch {
      // ignore
    }
  };
}

// 主逻辑心跳（10 Hz）
let lastTick = performance.now();
let saveAccum = 0;
setInterval(() => {
  const now = performance.now();
  const dt = Math.min(0.5, (now - lastTick) / 1000);
  lastTick = now;
  if (document.hidden || multiTabReadonly) return;

  state.playTimeSec = (state.playTimeSec || 0) + dt;
  const d = getDerivedStats(state);

  // 基础水杨酸微循环被动收益（实体机械臂的主收益由其真实拔出毛孔直接结算！）
  if (d.passiveBaseEps > 0) addEssence(state, d.passiveBaseEps * dt);

  // 流派「机械军团流」自动为首领召唤槽充能
  if (d.hasSerumAuto && d.mechArms > 0 && !engine.hasActiveBoss()) {
    state.bossCharge = Math.min(Math.max(15, d.bossKillsNeeded), (state.bossCharge || 0) + dt * 0.45);
  }

  // 连携「高燃极速撕贴」：撕鼻贴期间暂停 FEVER 倒计时！
  if (state.feverTimer > 0 && !(engine.strip.active && d.synNames.has('高燃极速撕贴'))) {
    state.feverTimer = Math.max(0, state.feverTimer - dt);
    if (state.feverTimer === 0 && !engine.hasActiveBoss()) {
      soundEngine.setBgmMode('calm');
    }
  }

  if (state.comboTimer > 0) {
    state.comboTimer = Math.max(0, state.comboTimer - dt);
    if (state.comboTimer === 0) {
      state.combo = 0;
      nextFeverCombo = d.feverThreshold;
    }
  }
  if (state.steamCooldown > 0) state.steamCooldown = Math.max(0, state.steamCooldown - dt);
  if (state.steamBuffTimer > 0) state.steamBuffTimer = Math.max(0, state.steamBuffTimer - dt);
  if (state.orderSkipCooldown > 0) state.orderSkipCooldown = Math.max(0, state.orderSkipCooldown - dt);

  if (state.activeOrder?.type === 'reach_clean') {
    advanceClientOrderBatch({ clean: engine.getCleanPercentage() });
  }

  saveAccum += dt;
  if (saveAccum >= 5) {
    saveAccum = 0;
    persistNow(false);
  }

  updateFastHUD();
}, 100);

window.addEventListener('beforeunload', () => persistNow(true));
window.addEventListener('pagehide', () => persistNow(true));

// 暴露调试钩子（仅用于浏览器自动化测试核验多阶段演出，不影响正常游玩）
window.__PORELAB_DEBUG__ = { state, engine, starMapUI, museumUI, archiveUI, graduationUI, getDerivedStats };

renderAllDesktopChrome();
updateFastHUD();
if (migratedFromV6) {
  persistNow(false);
  showToast('已自动迁移旧版进度至 PoreLab Steam Edition');
}
accumulateAwayReward(offlineSec);
engine.start();
