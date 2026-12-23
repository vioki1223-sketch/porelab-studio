// PoreLab Steam Edition · 60 FPS 顶级微距物理手感与双层同步渲染引擎
// 核心特性：
// 1. 4 阶段非线性拔脱手感（阻尼压陷 -> 破静摩擦咔哒顶松 -> 软弹簧牵引与实时张力监测 -> 根部球囊 2.2x 阻力峰真空破封）
// 2. 6 节点 Verlet 软体角栓 + 孔口半圆深度裁剪 + 动态双指旋转与细胞夹精准尖端咬合
// 3. CPU/GPU 完全同式形变 + 同步定向弹簧震屏与微缩放（彻底零贴纸漂移！）+ 局部时间缩放顿帧
// 4. 批次清台 100% 水煮蛋瓷釉扫光闭环（彻底根治「越清越脏」负反馈！）
// 5. 抛物线入瓶 + 2D 刚体堆叠薄荷液玻璃标本瓶（实时物理碰撞与上升气泡）

import { soundEngine } from '../audio/audioEngine.js';
import { ZONES, formatNum } from '../core/config.js';
import {
  drawCurvedSebumPlug,
  drawOrganicCap,
  drawPhysicalTool,
  drawVerletSebumPlug,
} from './poreRenderer.js';
import { ElasticSkinRenderer } from './skinShader.js';
import { AutomationSystem } from '../systems/automationSystem.js';
import { BossSystem } from '../systems/bossSystem.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function dist(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  if (l2 < 1e-4) return Math.hypot(px - x1, py - y1);
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / l2, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export class PoreCanvasEngine {
  constructor(canvas, skinCanvas, bottleCanvas, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.skinCanvas = skinCanvas;
    this.skinRenderer = skinCanvas ? new ElasticSkinRenderer(skinCanvas) : null;
    this.bottleCanvas = bottleCanvas;
    this.bCtx = bottleCanvas ? bottleCanvas.getContext('2d') : null;
    this.callbacks = callbacks;

    if (this.skinRenderer) {
      this.skinRenderer.preloadZoneTextures(ZONES);
    }

    this.width = 860;
    this.height = 500;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.activeZoneId = callbacks.getState().currentZoneId || 'nose_tip';
    this.zonePoreCaches = {};
    this.pores = [];
    this.ejectedPlugs = [];
    this.vacuumTubePlugs = [];
    this.ripples = [];
    this.mistParticles = [];
    this.sparkles = [];
    this.floatingTexts = [];
    this.steamClouds = [];
    this.skinRecoils = [];
    this.activeDeforms = [];
    this.chainZaps = [];
    this.chainQueue = [];

    // 同步相机定向反冲弹簧与微缩放（WebGL 皮肤 + 2D 镜头严丝合缝零漂移！）
    this.camX = 0;
    this.camY = 0;
    this.camVx = 0;
    this.camVy = 0;
    this.camZoom = 1.0;
    this.camZoomTarget = 1.0;
    this.camZoomVel = 0;

    // 局部微顿帧（绝不卡死整循环，只慢放世界物理 45-90ms）
    this.localHitstopTimer = 0;
    this.localTimeScale = 1.0;

    // 器械可视化弹簧状态（彻底消除 0 帧跳变）
    this.toolSpringState = { pressT: 0, pressVel: 0, spreadT: 0 };

    // 批次清台 100% 水煮蛋洁净闭环（彻底消灭「边拔边脏」负反馈！）
    this.waveNumber = 1;
    this.waveTotal = 18;
    this.waveState = 'active'; // 'active' | 'celebrating'
    this.waveCelebrateTimer = 0;
    this.cleanSweep = 0;
    this.skinCleanVisual = 0.08;

    // 右侧玻璃标本收集瓶 2D 物理堆积与气泡系统
    this.bottleW = 210;
    this.bottleH = 122;
    this.bottlePlugs = [];
    this.bottleBubbles = [];
    this.bottleWavePhase = 0;
    this.bottleNeedsInit = true;

    this.bossSystem = new BossSystem(this);
    this.automation = new AutomationSystem(this);

    this.nextPoreId = 1;
    this.clock = 0;
    this.lastFrameTime = performance.now();
    this.rafId = null;
    this.running = false;

    this.pointer = {
      x: -200,
      y: -200,
      prevX: -200,
      prevY: -200,
      sweepPrevX: -200,
      sweepPrevY: -200,
      vx: 0,
      vy: 0,
      down: false,
      inside: false,
      activePoreId: null,
      pullingBoss: false,
      holdDuration: 0,
      trail: [],
    };

    this.strip = {
      active: false,
      phase: 'idle',
      applyT: 0,
      peel: 0,
      dragging: false,
      dragLastX: 0,
      rect: { x: 0, y: 0, w: 0, h: 0, shape: 'butterfly' },
      attachedRoots: [],
      pulledCount: 0,
      totalReward: 0,
      finishT: 0,
      honeycomb: false,
    };

    this.handleResize = this.handleResize.bind(this);
    this.bindEvents();
    if (typeof ResizeObserver !== 'undefined' && this.canvas?.parentElement) {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.canvas.parentElement);
    }
    this.handleResize();
    this.seedBottleFromState();
    this.populateWave(true);
  }

  isReadonly() {
    return Boolean(this.callbacks.isReadonly && this.callbacks.isReadonly());
  }

  getVisualMode() {
    return this.callbacks.getState()?.visualMode || 'clay';
  }

  isSoftMode() {
    return this.getVisualMode() === 'soft';
  }

  getPoreVisualScale() {
    return clamp(this.width / 820, 0.62, 1.16);
  }

  hasActiveBoss() {
    return this.bossSystem.hasActiveBoss();
  }

  getBossProgressPct() {
    return this.bossSystem.getProgressPct();
  }

  getBossHint() {
    return this.bossSystem.getActiveHint();
  }

  getCleanPercentage() {
    return Math.round(clamp(this.skinCleanVisual * 100, 0, 100));
  }

  getUnloadRefunds() {
    const bossRefund = this.bossSystem.boss ? this.bossSystem.boss.spentCharge || 15 : 0;
    let stripRefund = 0;
    if (this.strip.active && this.strip.phase !== 'finishing') {
      const untouched = this.strip.peel < 0.05 && this.strip.pulledCount === 0;
      stripRefund = untouched ? 100 : Math.max(0, Math.round((1 - clamp(this.strip.peel, 0, 1)) * 55));
    }
    return { bossRefund, stripRefund };
  }

  silentCancelActivities() {
    soundEngine.stopContinuousStrain(true);
    if (this.strip.active) this.abortStrip(false, true);
    this.bossSystem.clearSilent();
    this.restoreBossHiddenPores();
    this.pointer.down = false;
    this.pointer.activePoreId = null;
    this.pointer.pullingBoss = false;
  }

  restoreBossHiddenPores() {
    for (const p of this.pores) {
      if (p.hiddenByBoss) p.hiddenByBoss = false;
    }
  }

  // 定向弹簧反冲震动（WebGL 皮肤与 2D 镜头 100% 同步零漂移！）
  addDirectionalKick(dx = 0, dy = -1, mag = 3.0) {
    const mult = this.isSoftMode() ? 0.28 : 1.0;
    const len = Math.hypot(dx, dy) || 1;
    const nx = dx / len;
    const ny = dy / len;
    const jitter = (Math.random() - 0.5) * 0.25;
    const kick = Math.min(11, mag) * mult * 36;
    this.camVx += (-nx + jitter * -ny) * kick;
    this.camVy += (-ny + jitter * nx) * kick;
  }

  addShake(amount) {
    const a = Math.random() * Math.PI * 2;
    this.addDirectionalKick(Math.cos(a), Math.sin(a), amount);
  }

  // 局部时间缩放微顿帧 + 微缩放呼吸脉冲
  triggerLocalHitstop(durSec = 0.04, timeScale = 0.12, zoomTarget = 1.024) {
    if (this.isSoftMode()) {
      this.camZoomTarget = Math.max(this.camZoomTarget, 1 + (zoomTarget - 1) * 0.4);
      return;
    }
    this.localHitstopTimer = Math.max(this.localHitstopTimer, durSec);
    this.localTimeScale = Math.min(this.localTimeScale, timeScale);
    this.camZoomTarget = Math.max(this.camZoomTarget, clamp(zoomTarget, 1.0, 1.05));
  }

  spawnSparkle(x, y, scale = 1.0, color = '#fef08a') {
    const cnt = this.isSoftMode() ? 2 : Math.round(3 + scale * 2);
    for (let i = 0; i < cnt; i++) {
      const a = (i / cnt) * Math.PI * 2 + Math.random() * 0.7;
      const spd = (18 + Math.random() * 34) * scale;
      this.sparkles.push({
        x: x + Math.cos(a) * 6 * scale,
        y: y + Math.sin(a) * 6 * scale,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 12,
        size: (4.5 + Math.random() * 4.5) * scale,
        rot: Math.random() * Math.PI,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.26,
        color: i % 2 === 0 ? color : '#ffffff',
      });
    }
  }

  pushFloatingText({ x, y, text, sub = '', color = '#5eead4', scale = 1.0, maxLife = 0.96, isBossBanner = false }) {
    if (isBossBanner) {
      this.floatingTexts = this.floatingTexts.filter((ft) => !ft.isBossBanner);
    }
    // 简易防重叠垂直微避让
    let fy = y;
    for (const other of this.floatingTexts) {
      if (other.life < 0.35 && Math.abs(other.x - x) < 76 && Math.abs(other.y - fy) < 24) {
        fy -= 22;
      }
    }
    if (this.floatingTexts.length > 22) this.floatingTexts.shift();
    this.floatingTexts.push({
      x: clamp(x, 60, this.width - 60),
      y: clamp(fy, 44, this.height - 32),
      vy: -46,
      text,
      sub,
      color,
      alpha: 1,
      scale,
      life: 0,
      maxLife,
      isBossBanner,
    });
  }

  uvToCanvas(u, v) {
    return { x: u * this.width, y: v * this.height };
  }

  canvasToUv(x, y) {
    return { u: clamp(x / Math.max(1, this.width), 0, 1), v: clamp(y / Math.max(1, this.height), 0, 1) };
  }

  handleResize() {
    const rect = this.canvas.getBoundingClientRect();
    let resized = false;
    if (rect.width >= 10 && rect.height >= 10) {
      this.width = rect.width;
      this.height = rect.height;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);

      const nextW = Math.round(this.width * this.dpr);
      const nextH = Math.round(this.height * this.dpr);
      if (this.canvas.width !== nextW || this.canvas.height !== nextH) {
        this.canvas.width = nextW;
        this.canvas.height = nextH;
        resized = true;
      }
      if (this.skinRenderer) this.skinRenderer.resize(this.width, this.height, this.dpr);

      for (const p of this.pores) {
        const pos = this.uvToCanvas(p.u, p.v);
        p.x = pos.x;
        p.y = pos.y;
        p.displayX = pos.x;
        p.displayY = pos.y;
        p.verletPoints = null;
      }
      this.bossSystem.remapFromUV();
      this.updateStripRect();
    }

    if (this.bottleCanvas) {
      const brect = this.bottleCanvas.getBoundingClientRect();
      if (brect.width >= 10 && brect.height >= 10) {
        this.bottleW = brect.width;
        this.bottleH = brect.height;
        const bdpr = Math.min(window.devicePixelRatio || 1, 2);
        const bw = Math.round(this.bottleW * bdpr);
        const bh = Math.round(this.bottleH * bdpr);
        if (this.bottleCanvas.width !== bw || this.bottleCanvas.height !== bh) {
          this.bottleCanvas.width = bw;
          this.bottleCanvas.height = bh;
        }
      }
    }
    this.renderSpecimenBottle(true);
    if (resized && this.running) this.render();
  }

  bindEvents() {
    window.addEventListener('resize', this.handleResize);

    const getPos = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    this.canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (this.isReadonly()) return;
      soundEngine.ensureContext();
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        // ignore synthetic events
      }
      const pos = getPos(e);
      this.pointer.x = pos.x;
      this.pointer.y = pos.y;
      this.pointer.prevX = pos.x;
      this.pointer.prevY = pos.y;
      this.pointer.sweepPrevX = pos.x;
      this.pointer.sweepPrevY = pos.y;
      this.pointer.vx = 0;
      this.pointer.vy = 0;
      this.pointer.down = true;
      this.pointer.inside = true;
      this.pointer.holdDuration = 0;
      this.pointer.trail = [{ x: pos.x, y: pos.y, alpha: 1 }];
      this.onPointerDown(pos.x, pos.y);
    });

    this.canvas.addEventListener('pointermove', (e) => {
      const pos = getPos(e);
      this.pointer.prevX = this.pointer.x;
      this.pointer.prevY = this.pointer.y;
      this.pointer.x = pos.x;
      this.pointer.y = pos.y;
      this.pointer.inside = true;
      if (this.isReadonly()) return;
      if (this.pointer.down) {
        this.pointer.trail.push({ x: pos.x, y: pos.y, alpha: 1 });
        if (this.pointer.trail.length > 18) this.pointer.trail.shift();
      }
      this.onPointerMove(pos.x, pos.y);
    });

    const endPointer = () => {
      if (this.strip.active) this.strip.dragging = false;
      this.pointer.down = false;
      this.pointer.activePoreId = null;
      this.pointer.pullingBoss = false;
      this.pointer.holdDuration = 0;
      soundEngine.stopContinuousStrain(false);
    };

    this.canvas.addEventListener('pointerup', endPointer);
    this.canvas.addEventListener('pointercancel', endPointer);
    this.canvas.addEventListener('pointerleave', () => {
      this.pointer.inside = false;
      for (const p of this.pores) p.hovered = false;
      if (!this.pointer.down) {
        this.pointer.activePoreId = null;
        this.pointer.pullingBoss = false;
        soundEngine.stopContinuousStrain(false);
      }
    });
  }

  // 与 WebGL skinShader.js 完全同式的弹性形变映射（绝不排除自身，拉动毛孔时孔口随皮肤一齐鼓起外翻！）
  getElasticDisplayPos(x, y) {
    let dx = 0;
    let dy = 0;
    const h = Math.max(1, this.height);
    for (const d of this.activeDeforms) {
      if (d.type !== 0 && d.type !== 3) continue;
      const cx = d.u * this.width;
      const cy = d.v * this.height;
      const radPx = d.radiusUv * h;
      const vx = x - cx;
      const vy = y - cy;
      const distPx = Math.hypot(vx, vy);
      if (distPx > radPx * 4.0) continue;
      const nr = distPx / Math.max(1, radPx);

      // 1. 周围皮肤向中心压聚（自身中心 nr=0 时 smoothstep 为 0，不会拉歪自己）
      if (distPx > 0.5) {
        const bunchEnv = Math.exp(-nr * nr * 0.42);
        const pinchPush = -radPx * 0.34 * (d.pressDepth || 0) * bunchEnv * smoothstep(0, 0.72, nr);
        dx += (vx / distPx) * pinchPush;
        dy += (vy / distPx) * pinchPush;
      }

      // 2. 沿拖拽方向软胶鼓起拉扯（自身孔口同步随皮肤前探，彻底消灭皮肤动但孔不动的割裂！）
      const stretchScale = d.type === 3 ? 0.68 : 0.46;
      const stretchEnv = Math.exp(-nr * nr * 0.48);
      dx += (d.pullDirX || 0) * radPx * stretchScale * (d.bulgeOut || 0) * stretchEnv;
      dy += (d.pullDirY || 0) * radPx * stretchScale * (d.bulgeOut || 0) * stretchEnv;
    }
    return { x: x + dx, y: y + dy };
  }

  updateStripRect() {
    const derived = this.callbacks.getDerived();
    const box = derived.zone.stripBox || { u: 0.22, v: 0.22, w: 0.56, h: 0.46, shape: 'rounded' };
    const expand = derived.honeycombStrip ? 0.08 : 0;
    const u = clamp(box.u - expand, 0.08, 0.4);
    const v = clamp(box.v - expand * 0.6, 0.12, 0.4);
    const w = clamp(box.w + expand * 2, 0.35, 0.84);
    const h = clamp(box.h + expand * 1.2, 0.35, 0.72);
    this.strip.rect = {
      x: u * this.width,
      y: v * this.height,
      w: w * this.width,
      h: h * this.height,
      shape: derived.honeycombStrip ? 'honeycomb' : box.shape || 'rounded',
    };
  }

  computeSpeciesValueMult(kind, derived) {
    switch (kind) {
      case 'shallow': return 1.0;
      case 'whitehead': return 2.8;
      case 'plug': return 2.0;
      case 'deep': return 3.8 * Math.min(3.5, derived.rareValueMult);
      case 'twin': return 5.4 * Math.min(4.0, derived.rareValueMult);
      case 'golden': return 13.5 * Math.min(4.5, derived.rareValueMult);
      case 'rainbow': return 34.0 * Math.min(5.0, derived.rareValueMult);
      default: return 2.0;
    }
  }

  resetForZone(forceFresh = false) {
    soundEngine.stopContinuousStrain(true);
    if (this.strip.active) this.abortStrip(true, false);
    if (this.bossSystem.boss) {
      const spent = this.bossSystem.boss.spentCharge || 15;
      this.bossSystem.clearSilent();
      this.restoreBossHiddenPores();
      if (!forceFresh && this.callbacks.onBossAborted) this.callbacks.onBossAborted(spent);
    }

    if (!forceFresh && this.activeZoneId) {
      this.zonePoreCaches[this.activeZoneId] = {
        pores: this.pores.filter((p) => !p.isStripTemp && (p.state === 'mature' || p.state === 'growing')),
        waveTotal: this.waveTotal,
        waveNumber: this.waveNumber,
        savedAt: Date.now(),
      };
    }

    const state = this.callbacks.getState();
    this.activeZoneId = state.currentZoneId || 'nose_tip';
    this.clearTransientFX();
    this.updateStripRect();

    const cached = !forceFresh ? this.zonePoreCaches[this.activeZoneId] : null;
    if (cached && cached.pores.length > 0) {
      const derived = this.callbacks.getDerived();
      this.waveTotal = Math.max(cached.pores.length, cached.waveTotal || 18);
      this.waveNumber = cached.waveNumber || 1;
      this.waveState = 'active';
      this.pores = cached.pores.map((p) => ({
        ...p,
        hiddenByBoss: false,
        hovered: false,
        verletPoints: null,
        dominoTimer: 0,
        valueMult: this.computeSpeciesValueMult(p.kind, derived),
      }));
      for (const p of this.pores) {
        const pos = this.uvToCanvas(p.u, p.v);
        p.x = pos.x;
        p.y = pos.y;
        p.displayX = pos.x;
        p.displayY = pos.y;
      }
      this.skinCleanVisual = clamp(1 - this.pores.length / Math.max(1, this.waveTotal), 0, 1);
      return;
    }

    this.pores = [];
    this.populateWave(true);
  }

  hardResetAllZones() {
    this.silentCancelActivities();
    this.zonePoreCaches = {};
    this.activeZoneId = this.callbacks.getState().currentZoneId || 'nose_tip';
    this.clearTransientFX();
    this.pores = [];
    this.bottlePlugs = [];
    this.waveNumber = 1;
    this.updateStripRect();
    this.seedBottleFromState();
    this.populateWave(true);
    this.renderSpecimenBottle(true);
  }

  clearTransientFX() {
    this.ejectedPlugs = [];
    this.vacuumTubePlugs = [];
    this.ripples = [];
    this.mistParticles = [];
    this.sparkles = [];
    this.floatingTexts = [];
    this.steamClouds = [];
    this.skinRecoils = [];
    this.chainZaps = [];
    this.chainQueue = [];
    this.localHitstopTimer = 0;
    this.localTimeScale = 1.0;
    this.cleanSweep = 0;
    this.pointer.trail = [];
    this.pointer.activePoreId = null;
    this.pointer.pullingBoss = false;
    this.automation.reset();
  }

  // 生成一整批待净化的毛孔波次（玩家每清理一颗洁净度单调递增，直到 100% 水煮蛋扫光！）
  populateWave(instantMature = false) {
    const derived = this.callbacks.getDerived();
    const baseWave = clamp(Math.round(derived.effectiveMaxPores * 0.68), 14, 28);
    let created = 0;
    for (let i = 0; i < baseWave + 6 && created < baseWave; i++) {
      if (this.spawnPore(instantMature)) created++;
    }
    const activeNow = this.pores.filter((p) => !p.hiddenByBoss && (p.state === 'mature' || p.state === 'growing'));
    if (!activeNow.some((p) => p.isChainQueen) && activeNow.length >= 6) {
      activeNow[Math.floor(activeNow.length * 0.45)].isChainQueen = true;
    }
    this.waveTotal = Math.max(1, activeNow.length);
    this.waveState = 'active';
    this.waveCelebrateTimer = 0;
    if (instantMature) this.skinCleanVisual = 0.04;
  }

  sampleZoneUV(zone, insideCanvasRect = null) {
    const regions = zone.spawnRegions;
    const excludes = zone.excludeZones || [];
    const totalWeight = regions.reduce((acc, r) => acc + r.weight, 0);
    const vs = this.getPoreVisualScale();
    const baseGap = insideCanvasRect ? 22 : this.isSoftMode() ? 40 : 32;
    const minGap = Math.max(16, baseGap * vs);

    for (let attempt = 0; attempt < 42; attempt++) {
      let pick = Math.random() * totalWeight;
      let reg = regions[0];
      for (const r of regions) {
        pick -= r.weight;
        if (pick <= 0) {
          reg = r;
          break;
        }
      }

      const angle = Math.random() * Math.PI * 2;
      const rad = Math.sqrt(Math.random());
      const u = reg.cx + Math.cos(angle) * reg.rx * rad;
      const v = reg.cy + Math.sin(angle) * reg.ry * rad;

      let blocked = false;
      for (const ex of excludes) {
        const nu = (u - ex.cx) / ex.rx;
        const nv = (v - ex.cy) / ex.ry;
        if (nu * nu + nv * nv < 1) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      const pos = this.uvToCanvas(u, v);
      if (pos.x < 26 || pos.x > this.width - 26 || pos.y < 48 || pos.y > this.height - 26) continue;

      if (insideCanvasRect) {
        if (
          pos.x < insideCanvasRect.x + 12 ||
          pos.x > insideCanvasRect.x + insideCanvasRect.w - 12 ||
          pos.y < insideCanvasRect.y + 12 ||
          pos.y > insideCanvasRect.y + insideCanvasRect.h - 12
        ) {
          continue;
        }
      }

      if (this.bossSystem.boss && dist(pos.x, pos.y, this.bossSystem.boss.x, this.bossSystem.boss.y) < 52 * vs) {
        continue;
      }

      let tooClose = false;
      for (const other of this.pores) {
        if (other.hiddenByBoss) continue;
        if (dist(pos.x, pos.y, other.x, other.y) < minGap) {
          tooClose = true;
          break;
        }
      }
      if (!tooClose) return { u, v, x: pos.x, y: pos.y, isCore: reg === regions[0] };
    }
    return null;
  }

  spawnPore(instantMature = false, insideCanvasRect = null, isStripTemp = false, forcedKind = '') {
    const derived = this.callbacks.getDerived();
    const zone = derived.zone;
    const activeCount = this.pores.filter((p) => !p.hiddenByBoss && (p.state === 'mature' || p.state === 'growing')).length;
    if (activeCount >= derived.effectiveMaxPores + (isStripTemp ? 16 : 6)) return null;

    const spot = this.sampleZoneUV(zone, insideCanvasRect);
    if (!spot) return null;

    let kind = forcedKind;
    if (!kind) {
      const roll = Math.random();
      if (roll < derived.rainbowChance) {
        kind = 'rainbow';
      } else if (roll < derived.rainbowChance + derived.goldenChance) {
        kind = 'golden';
      } else if (roll < derived.rainbowChance + derived.goldenChance + derived.twinChance) {
        kind = 'twin';
      } else if (zone.whiteheadBias && Math.random() < zone.whiteheadBias * 0.72) {
        kind = 'whitehead';
      } else {
        const depthRoll = Math.random();
        const boost = (spot.isCore ? 0.14 : -0.08) + (derived.clientDef?.traitEffect?.deepBoost || 0);
        if (depthRoll < zone.deepChance * 0.45 + boost) kind = 'deep';
        else if (depthRoll < zone.deepChance + 0.36) kind = 'plug';
        else kind = 'shallow';
      }
    }

    const [minLen, maxLen] = zone.lengthRange;
    let baseLenMm = lerp(minLen, maxLen, Math.random());
    let radius = 6.0;
    let resistance = 1.0;

    switch (kind) {
      case 'shallow': radius = 4.9 + Math.random() * 1.2; baseLenMm *= 0.65; resistance = 0.58; break;
      case 'whitehead': radius = 6.4 + Math.random() * 1.7; baseLenMm *= 0.96; resistance = 0.76; break;
      case 'plug': radius = 6.8 + Math.random() * 1.7; baseLenMm *= 1.18; resistance = 1.12; break;
      case 'deep': radius = 8.1 + Math.random() * 1.9; baseLenMm *= 1.62; resistance = 1.58; break;
      case 'twin': radius = 7.8 + Math.random() * 1.6; baseLenMm *= 1.38; resistance = 1.24; break;
      case 'golden': radius = 8.2 + Math.random() * 1.8; baseLenMm *= 1.78; resistance = 1.38; break;
      case 'rainbow': radius = 8.8 + Math.random() * 1.9; baseLenMm *= 2.15; resistance = 1.48; break;
    }

    const lengthMm = baseLenMm * derived.lengthMult;
    const visualRootPx = clamp(32 + lengthMm * 7.6, 34, 126);
    const currentQueens = this.pores.filter((p) => p.isChainQueen && !p.hiddenByBoss && p.state === 'mature').length;
    const isChainQueen =
      !isStripTemp &&
      currentQueens < 4 &&
      kind !== 'shallow' &&
      Math.random() < derived.chainQueenChance;

    const pore = {
      id: this.nextPoreId++,
      u: spot.u,
      v: spot.v,
      x: spot.x,
      y: spot.y,
      displayX: spot.x,
      displayY: spot.y,
      kind,
      isChainQueen,
      isStripTemp,
      hiddenByBoss: false,
      coopMarked: false,
      radius,
      lengthMm,
      visualRootPx,
      resistance,
      valueMult: this.computeSpeciesValueMult(kind, derived),
      state: instantMature ? 'mature' : 'growing',
      growT: instantMature ? 1 : 0,

      // Phase 2 四阶段非线性力学核心字段
      compress: 0,
      extrude: 0,
      extrudeVel: 0,
      tension: 0,
      overloadTimer: 0,
      stictionBroken: false,
      draggedOut: false,
      pullAngle: -Math.PI / 2 + (Math.random() - 0.5) * 0.45,
      verletPoints: null,
      dominoTimer: 0,

      curveSign: Math.random() > 0.5 ? 1 : -1,
      curveStrength: 0.28 + Math.random() * 0.5,
      snappedOnce: false,
      wobblePhase: Math.random() * Math.PI * 2,
      redness: 0,
      emptyAge: 0,
      shrinkTriggered: false,
      hovered: false,
      seed: Math.random() * 100,
    };

    this.pores.push(pore);
    return pore;
  }

  // ==================== 技能与大招接口 ====================

  spawnZoneBoss(spentCharge = 15, isFinalExam = false) {
    return this.bossSystem.spawnZoneBoss(spentCharge, isFinalExam);
  }

  triggerSteamBurst() {
    soundEngine.playSteam();
    const cloudCount = this.isSoftMode() ? 7 : 15;
    for (let i = 0; i < cloudCount; i++) {
      this.steamClouds.push({
        x: Math.random() * this.width,
        y: this.height * (0.2 + Math.random() * 0.65),
        r: 48 + Math.random() * 76,
        vy: -26 - Math.random() * 30,
        vx: (Math.random() - 0.5) * 18,
        alpha: 0.42,
      });
    }
    let spawned = 0;
    for (let i = 0; i < 14 && spawned < 10; i++) {
      if (this.spawnPore(false)) spawned++;
    }
    let accelerated = 0;
    for (const p of this.pores) {
      if (p.state === 'growing' && !p.hiddenByBoss) {
        p.growT = Math.max(p.growT, 0.82);
        accelerated++;
      }
    }
    const activeNow = this.pores.filter((p) => !p.hiddenByBoss && (p.state === 'mature' || p.state === 'growing')).length;
    if (activeNow > 0) {
      this.waveState = 'active';
      this.waveTotal = Math.max(this.waveTotal, activeNow);
    }
    return { spawned, accelerated };
  }

  spawnFeverQueens(count = 3) {
    let added = 0;
    for (const p of this.pores) {
      if (added >= count) break;
      if (p.state === 'mature' && !p.isChainQueen && !p.hiddenByBoss) {
        p.isChainQueen = true;
        added++;
      }
    }
  }

  activateCharcoalStrip() {
    if (this.strip.active || this.hasActiveBoss()) return false;
    const derived = this.callbacks.getDerived();
    this.updateStripRect();
    soundEngine.playSteam();

    const r = this.strip.rect;
    const count = derived.honeycombStrip ? 22 : 16;
    for (let i = 0; i < count; i++) {
      this.spawnPore(true, r, true);
    }
    if (derived.synNames.has('黄金黑头森林')) {
      this.spawnPore(true, r, true, 'golden');
      this.spawnPore(true, r, true, 'twin');
    }

    this.strip.active = true;
    this.strip.phase = 'applying';
    this.strip.applyT = 0;
    this.strip.peel = 0;
    this.strip.dragging = false;
    this.strip.attachedRoots = [];
    this.strip.pulledCount = 0;
    this.strip.totalReward = 0;
    this.strip.finishT = 0;
    this.strip.honeycomb = derived.honeycombStrip;
    return true;
  }

  abortStrip(refundAllowed = true, silent = false) {
    if (!this.strip.active) return { refundPct: 0, pulledCount: 0, totalReward: 0 };
    const wasFinishing = this.strip.phase === 'finishing';
    const untouched = this.strip.peel < 0.05 && this.strip.pulledCount === 0;
    const refundPct =
      wasFinishing || !refundAllowed
        ? 0
        : untouched
        ? 100
        : Math.max(0, Math.round((1 - clamp(this.strip.peel, 0, 1)) * 55));

    const summary = {
      refundPct,
      pulledCount: wasFinishing ? 0 : this.strip.pulledCount,
      totalReward: wasFinishing ? 0 : this.strip.totalReward,
    };

    this.pores = this.pores.filter((p) => !p.isStripTemp);
    this.strip.active = false;
    this.strip.phase = 'idle';
    this.strip.dragging = false;
    this.strip.attachedRoots = [];

    if (!silent && !wasFinishing && this.callbacks.onStripClosed) {
      this.callbacks.onStripClosed(summary);
    }
    return summary;
  }

  quickFinishStrip() {
    if (!this.strip.active || (this.strip.phase !== 'peeling' && this.strip.phase !== 'applying')) return false;
    this.strip.phase = 'auto_peeling';
    this.strip.dragging = false;
    return true;
  }

  // ==================== 交互核心（4 阶段非线性拔脱手感） ====================

  onPointerDown(x, y) {
    if (this.strip.active) {
      if (this.strip.phase === 'peeling') {
        const r = this.strip.rect;
        const clampedPeel = clamp(this.strip.peel, 0, 1);
        const foldX = r.x + r.w * (1 - clampedPeel);
        const flapW = Math.min(r.w * 0.56, r.w * clampedPeel * 0.88);
        const tabX = flapW > 4 ? Math.max(r.x - 18, foldX - flapW) : foldX;
        const nearStrip =
          (x >= r.x - 36 && x <= r.x + r.w + 48 && y >= r.y - 28 && y <= r.y + r.h + 28) ||
          Math.abs(x - tabX) <= 68;
        if (nearStrip) {
          this.strip.dragging = true;
          this.strip.dragLastX = x;
        }
      }
      return;
    }

    const derived = this.callbacks.getDerived();

    if (this.bossSystem.handlePointerDown(x, y, derived)) {
      return;
    }

    if (derived.tool.swipeMode || derived.tool.vacuumMode) {
      this.spawnMist(x, y, derived.tool.id === 'laser' ? '#38bdf8' : '#2dd4bf', 3);
      return;
    }

    const hit = this.findNearestPore(x, y, derived.actionRadius);
    if (!hit) return;

    this.pointer.activePoreId = hit.id;
    hit.draggedOut = false;
    hit.overloadTimer = 0;

    // 取消 0 帧瞬跳打地鼠！按下即赋予温和初始压入冲量，走真实阻尼蓄力与破静摩擦咔哒
    hit.compress = Math.max(hit.compress, 0.28);
    hit.redness = clamp(hit.redness + 0.22, 0, 1);

    // 若已被机械臂预顶松（coopMarked），轻点或轻拽即极爽秒破封！
    if (hit.coopMarked) {
      hit.stictionBroken = true;
      hit.extrude = Math.max(hit.extrude, 0.72);
    }

    this.ensureVerletChain(hit);
    soundEngine.updateContinuousStrain({
      active: true,
      tension: clamp(0.18 + hit.extrude * 0.6, 0.15, 0.9),
      speed: 0.25,
      panU: hit.u,
      toolType: derived.tool.cursorType,
    });
  }

  onPointerMove(x, y) {
    if (this.strip.active) {
      if (this.strip.phase === 'peeling' && this.strip.dragging) {
        const dx = this.strip.dragLastX - x;
        this.strip.dragLastX = x;
        if (dx > 0.5) {
          // 局部剥离阻尼：折线下方毛孔越密集越有真实粘滞拉扯手感！
          const r = this.strip.rect;
          const foldX = r.x + r.w * (1 - clamp(this.strip.peel, 0, 1));
          let underFold = 0;
          for (const p of this.pores) {
            if (p.state === 'mature' && !p.hiddenByBoss && Math.abs(p.x - foldX) < 26 && p.y >= r.y && p.y <= r.y + r.h) {
              underFold++;
            }
          }
          const dragResistance = 1 + Math.min(1.15, underFold * 0.22);
          const deltaPeel = (dx / Math.max(120, r.w * 0.84)) / dragResistance;
          const nextPeel = clamp(this.strip.peel + deltaPeel, this.strip.peel, 1);
          if (nextPeel > this.strip.peel + 0.001) {
            const vel = clamp(dx / 24, 0.25, 1.4);
            this.advanceStripPeel(nextPeel, vel);
          }
        }
      }
      return;
    }

    const derived = this.callbacks.getDerived();
    const vs = this.getPoreVisualScale();
    const moveD = dist(this.pointer.prevX, this.pointer.prevY, x, y);

    if (this.bossSystem.handlePointerMove(x, y, moveD, derived)) {
      return;
    }

    for (const p of this.pores) {
      p.hovered =
        !p.hiddenByBoss &&
        p.state === 'mature' &&
        dist(x, y, p.displayX || p.x, p.displayY || p.y) <= Math.max(p.radius * vs + 11, derived.actionRadius * 0.72);
    }

    // 区域器械（离子铲/小气泡/光子）统一在 update(dt) 帧率无关执行，彻底消除高刷鼠标收益失衡！
  }

  ensureVerletChain(pore) {
    if (pore.verletPoints && pore.verletPoints.length === 6) return;
    const bx = pore.displayX || pore.x;
    const by = pore.displayY || pore.y;
    pore.verletPoints = Array.from({ length: 6 }, () => ({ x: bx, y: by, ox: bx, oy: by }));
  }

  updateVerletChain(pore, dt, targetTipX, targetTipY) {
    this.ensureVerletChain(pore);
    const pts = pore.verletPoints;
    const bx = pore.displayX || pore.x;
    const by = pore.displayY || pore.y;
    const vs = this.getPoreVisualScale();
    const totalLen = Math.max(6 * vs, pore.extrude * pore.visualRootPx * vs);
    const segLen = totalLen / (pts.length - 1);

    // 柔和下垂重力 + 自然曲率弯度
    const dx = targetTipX - bx;
    const dy = targetTipY - by;
    const dLen = Math.hypot(dx, dy) || 1;
    const nx = -dy / dLen;
    const ny = dx / dLen;
    const bendBias = pore.curveSign * pore.curveStrength * 22 * (1 - clamp(pore.tension * 0.65, 0, 0.65));

    for (let i = 1; i < pts.length; i++) {
      const p = pts[i];
      const vx = (p.x - p.ox) * 0.80;
      const vy = (p.y - p.oy) * 0.80;
      p.ox = p.x;
      p.oy = p.y;
      const t = i / (pts.length - 1);
      const arch = Math.sin(t * Math.PI) * bendBias;
      p.x += vx + nx * arch * dt * 2.2;
      p.y += vy + (56 * dt * dt * 60 + ny * arch * dt * 2.2) * 0.32;
    }

    // 4 次距离约束松弛，根部锁在孔口，尖端软耦合至目标牵引点
    for (let iter = 0; iter < 4; iter++) {
      pts[0].x = bx;
      pts[0].y = by;
      const tip = pts[pts.length - 1];
      tip.x = lerp(tip.x, targetTipX, 0.42);
      tip.y = lerp(tip.y, targetTipY, 0.42);

      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const rx = b.x - a.x;
        const ry = b.y - a.y;
        const rLen = Math.hypot(rx, ry) || 0.001;
        const diff = (rLen - segLen) / rLen;
        if (i === 0) {
          b.x -= rx * diff;
          b.y -= ry * diff;
        } else {
          a.x += rx * diff * 0.5;
          a.y += ry * diff * 0.5;
          b.x -= rx * diff * 0.5;
          b.y -= ry * diff * 0.5;
        }
      }
    }
  }

  // 实时张力过载断根（不再在 100% 抽奖回退，而是真正在中途过载瞬间拉断！）
  triggerRealTimeSnap(pore, forcedRip = true) {
    const vs = this.getPoreVisualScale();
    const cutFrac = clamp(pore.extrude, 0.22, 0.72);
    const tip = pore.verletPoints?.[5] || { x: pore.displayX, y: pore.displayY - 12 };

    pore.snappedOnce = true;
    pore.stictionBroken = true;
    pore.extrude = Math.max(0.24, cutFrac * 0.45);
    pore.tension = 0;
    pore.overloadTimer = 0;
    pore.resistance *= 0.62;
    pore.redness = 0.94;

    soundEngine.playSnapBreak(pore.u);
    this.addDirectionalKick(Math.cos(pore.pullAngle), Math.sin(pore.pullAngle), 3.6);
    this.pointer.activePoreId = null;

    this.ejectedPlugs.push({
      x: tip.x,
      y: tip.y,
      vx: Math.cos(pore.pullAngle) * 140 + (Math.random() - 0.5) * 60,
      vy: Math.sin(pore.pullAngle) * 120 - 95,
      rot: pore.pullAngle + Math.PI / 2,
      vrot: (Math.random() - 0.5) * 13,
      radius: pore.radius * 0.78 * vs,
      len: pore.visualRootPx * cutFrac * 0.52 * vs,
      curveSign: pore.curveSign,
      curveStrength: 0.25,
      kind: pore.kind,
      snapped: true,
      toBottle: false,
      alpha: 1,
      life: 0,
      maxLife: 0.55,
    });

    this.pushFloatingText({
      x: pore.displayX,
      y: pore.displayY - 22,
      text: forcedRip ? '未顶松硬扯拉断！' : '拉力过猛断根！',
      sub: '先按住顶松「咔哒」再稳拽触发整根暴击',
      color: '#fda4af',
      scale: 0.96,
      maxLife: 1.15,
    });
    if (this.callbacks.onSnap) this.callbacks.onSnap();
  }

  advanceStripPeel(nextPeel, velocity = 0.7) {
    const prevPeel = this.strip.peel;
    this.strip.peel = clamp(nextPeel, 0, 1);
    const r = this.strip.rect;
    const foldX = r.x + r.w * (1 - this.strip.peel);
    const derived = this.callbacks.getDerived();

    if (this.strip.peel - prevPeel > 0.004) {
      soundEngine.playStripRip(velocity, foldX / Math.max(1, this.width));
    }

    for (const p of this.pores) {
      if (p.state !== 'mature' || p.hiddenByBoss) continue;
      if (p.x >= foldX && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) {
        const result = this.extractPore(p, {
          perfect: true,
          angle: -Math.PI * 0.25,
          source: 'strip',
          suppressEjectVisual: true,
          allowChain: false,
        });
        if (result) {
          const cnt = p.kind === 'twin' ? 2 : 1;
          this.strip.pulledCount += cnt;
          this.strip.totalReward += result.reward;
          for (let ri = 0; ri < cnt; ri++) {
            this.strip.attachedRoots.push({
              relX: clamp((r.x + r.w - p.x) / r.w + (ri === 1 ? 0.018 : 0), 0, 1),
              relY: clamp((p.y - r.y) / r.h + (ri === 1 ? 0.022 : 0), 0, 1),
              len: p.visualRootPx * (ri === 1 ? 0.62 : 0.74) * this.getPoreVisualScale(),
              radius: p.radius * (ri === 1 ? 0.64 : 0.74) * this.getPoreVisualScale(),
              curveSign: ri === 1 ? -p.curveSign : p.curveSign,
              curveStrength: p.curveStrength,
              kind: p.kind,
            });
          }
          if (derived.synNames.has('雷霆撕拉风暴') && this.strip.pulledCount % 5 === 0) {
            this.triggerChainExplosion(p);
          }
        }
      }
    }

    if (this.strip.peel >= 0.88 && (this.strip.phase === 'peeling' || this.strip.phase === 'auto_peeling')) {
      this.strip.phase = 'finishing';
      this.strip.dragging = false;
      for (const p of this.pores) {
        if (p.state !== 'mature' || p.hiddenByBoss) continue;
        if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) {
          const result = this.extractPore(p, {
            perfect: true,
            angle: -Math.PI * 0.3,
            source: 'strip',
            suppressEjectVisual: true,
            allowChain: false,
          });
          if (result) {
            this.strip.pulledCount += p.kind === 'twin' ? 2 : 1;
            this.strip.totalReward += result.reward;
          }
        }
      }
      for (const p of this.pores) p.isStripTemp = false;
      soundEngine.playCelebration();
      this.addDirectionalKick(-1, -0.35, 7.5);
      this.triggerLocalHitstop(0.055, 0.14, 1.03);
      if (this.callbacks.onStripComplete) {
        this.callbacks.onStripComplete({
          count: this.strip.pulledCount,
          reward: this.strip.totalReward,
          honeycomb: this.strip.honeycomb,
        });
      }
    }
  }

  findNearestPore(x, y, maxRadius) {
    const vs = this.getPoreVisualScale();
    let best = null;
    let bestD = Infinity;
    for (const p of this.pores) {
      if (p.state !== 'mature' || p.hiddenByBoss) continue;
      const px = p.displayX || p.x;
      const py = p.displayY || p.y;
      const d = dist(x, y, px, py);
      const hitLimit = Math.max(26, maxRadius * vs, p.radius * vs + 16);
      if (d <= hitLimit && d < bestD) {
        best = p;
        bestD = d;
      }
    }
    return best;
  }

  // 帧率无关的胶囊线段扫掠（支持离子铲两段式多米诺弹飞 + 小气泡匀速吸取）
  applyAreaToolUpdate(dt, derived) {
    const vs = this.getPoreVisualScale();
    const radius = derived.actionRadius * vs;
    const x1 = this.pointer.sweepPrevX;
    const y1 = this.pointer.sweepPrevY;
    const x2 = this.pointer.x;
    const y2 = this.pointer.y;
    const moveDist = dist(x1, y1, x2, y2);
    const isBlade = derived.tool.id === 'ultrasonic';
    const isVac = derived.tool.vacuumMode;

    let touchedCount = 0;
    let dominoIdx = 0;

    for (const p of this.pores) {
      if (p.state !== 'mature' || p.hiddenByBoss) continue;
      const px = p.displayX || p.x;
      const py = p.displayY || p.y;
      const d = distToSegment(px, py, x1, y1, x2, y2);
      if (d > radius) continue;

      touchedCount++;
      const proximity = 1 - d / radius;
      p.pullAngle = Math.atan2(y2 - py, x2 - px);
      p.redness = clamp(p.redness + dt * 2.2, 0, 1);

      if (isBlade) {
        // 超声波离子铲：先一划成排震松冒头至 48%，再延迟 0.08..0.22s 多米诺连环「啵啵啵」齐飞！
        if (p.dominoTimer <= 0) {
          p.stictionBroken = true;
          p.compress = 0.8;
          p.extrude = Math.max(p.extrude, 0.48 + proximity * 0.14);
          p.dominoTimer = 0.08 + dominoIdx * 0.036;
          dominoIdx++;
          this.ensureVerletChain(p);
          soundEngine.playDetentLoosen(p.u, 'blade');
        }
      } else if (isVac) {
        const power = (1.85 + proximity * 2.4) * dt * derived.squeezeSpeed * (this.pointer.down ? 1.55 : 0.92);
        p.compress = clamp(p.compress + dt * 5.0, 0, 1);
        p.extrude = clamp(p.extrude + power / Math.max(0.55, p.resistance), 0, 1.05);
        p.stictionBroken = true;
        this.ensureVerletChain(p);
        if (p.extrude >= 1.0) {
          this.extractPore(p, {
            perfect: !p.snappedOnce,
            angle: p.pullAngle,
            source: 'manual',
            bonusMult: derived.dominoEcho ? 1.35 : 1.0,
          });
          if (derived.tool.id === 'hydra' && this.vacuumTubePlugs.length < 10) {
            this.vacuumTubePlugs.push({ t: 0, phase: Math.random() * 6, kind: p.kind });
          }
        }
      }
    }

    if (touchedCount > 0 || (this.pointer.down && moveDist > 1)) {
      soundEngine.updateContinuousStrain({
        active: true,
        tension: clamp(0.35 + touchedCount * 0.14, 0.3, 0.95),
        speed: clamp(moveDist / 20, 0.2, 1.0),
        panU: x2 / Math.max(1, this.width),
        toolType: derived.tool.cursorType,
      });
      if (Math.random() < (this.pointer.down ? 0.55 : 0.25)) {
        this.spawnMist(x2, y2, derived.tool.id === 'laser' ? '#38bdf8' : '#2dd4bf', 1);
      }
    } else if (!this.pointer.down) {
      soundEngine.stopContinuousStrain(false);
    }
  }

  // ==================== 连环子母黑头链 ====================

  findChainTargets(queen, maxLinks) {
    const vs = this.getPoreVisualScale();
    const maxDist = 235 * vs;
    const candidates = [];
    for (const p of this.pores) {
      if (p.id === queen.id || p.state !== 'mature' || p.hiddenByBoss) continue;
      const d = dist(queen.x, queen.y, p.x, p.y);
      if (d <= maxDist) candidates.push({ pore: p, d });
    }
    candidates.sort((a, b) => a.d - b.d);
    return candidates.slice(0, maxLinks).map((item) => item.pore);
  }

  triggerChainExplosion(queen) {
    const derived = this.callbacks.getDerived();
    const targets = this.findChainTargets(queen, derived.chainMaxLinks);
    if (targets.length === 0) return 0;

    let prevX = queen.x;
    let prevY = queen.y;
    targets.forEach((target, idx) => {
      this.chainQueue.push({
        fromX: prevX,
        fromY: prevY,
        targetId: target.id,
        delay: (idx + 1) * 0.058,
        step: idx + 1,
        bonusMult: derived.chainBonusMult,
      });
      prevX = target.x;
      prevY = target.y;
    });

    this.pushFloatingText({
      x: queen.x,
      y: queen.y - 26,
      text: `皮下连环引爆 x${targets.length + 1}`,
      color: '#5eead4',
      scale: 1.15,
      maxLife: 1.05,
    });

    if (derived.synNames.has('雷电破壳共鸣') && this.bossSystem.boss) {
      this.bossSystem.applyExternalDamage(this.bossSystem.boss.maxHp * 0.06);
    }

    if (this.callbacks.onChainTriggered) this.callbacks.onChainTriggered({ count: targets.length + 1 });
    return targets.length;
  }

  triggerAllChains() {
    const queens = this.pores.filter((p) => p.state === 'mature' && !p.hiddenByBoss && p.isChainQueen);
    let count = 0;
    for (const q of queens) {
      this.extractPore(q, { perfect: true, angle: -Math.PI / 2, source: 'chain', allowChain: true });
      count++;
    }
    return count;
  }

  spawnMist(x, y, color, count = 3) {
    const actual = this.isSoftMode() ? Math.max(1, Math.ceil(count * 0.4)) : count;
    for (let i = 0; i < actual; i++) {
      this.mistParticles.push({
        x: x + (Math.random() - 0.5) * 20,
        y: y + (Math.random() - 0.5) * 20,
        vx: (Math.random() - 0.5) * 76,
        vy: -24 - Math.random() * 55,
        r: 2 + Math.random() * 2.6,
        color,
        alpha: 0.78,
      });
    }
  }

  // 真实物理弹道：将拔出的角栓甩向右侧玻璃标本收集瓶！
  launchPlugToBottle({ x, y, radius, len, kind = 'plug', curveSign = 1, curveStrength = 0.4, snapped = false, angle = -Math.PI / 2 }) {
    const targetX = this.width + 24;
    const targetY = this.height * (0.38 + Math.random() * 0.14);
    const flightTime = 0.46 + Math.random() * 0.12;
    const g = 520;
    const vx = (targetX - x) / flightTime;
    const vy = (targetY - y - 0.5 * g * flightTime * flightTime) / flightTime;
    this.ejectedPlugs.push({
      x,
      y,
      vx: vx * 0.9 + Math.cos(angle) * 35,
      vy: Math.min(-120, vy),
      g,
      rot: angle + Math.PI / 2,
      vrot: (Math.random() - 0.5) * 10,
      radius,
      len,
      curveSign,
      curveStrength,
      kind,
      snapped,
      toBottle: true,
      alpha: 1,
      life: 0,
      maxLife: flightTime + 0.18,
    });
  }

  extractPore(
    pore,
    {
      perfect = false,
      angle = -Math.PI / 2,
      source = 'manual',
      suppressEjectVisual = false,
      allowChain = true,
      bonusMult = 1,
    } = {}
  ) {
    if (pore.state !== 'mature' || pore.hiddenByBoss) return null;

    const derived = this.callbacks.getDerived();
    const wasQueen = Boolean(pore.isChainQueen);
    const wasCoop = Boolean(pore.coopMarked && source === 'manual');

    if (source === 'chain' && derived.synNames.has('琥珀连锁晶化') && pore.kind !== 'rainbow' && Math.random() < 0.18) {
      pore.kind = 'golden';
      pore.valueMult = this.computeSpeciesValueMult('golden', derived);
    }

    const popX = pore.displayX || pore.x;
    const popY = pore.displayY || pore.y;

    pore.state = 'empty';
    pore.isChainQueen = false;
    pore.isStripTemp = false;
    pore.coopMarked = false;
    pore.emptyAge = 0;
    pore.shrinkTriggered = false;
    pore.compress = 0;
    pore.extrude = 0;
    pore.tension = 0;
    pore.dominoTimer = 0;
    pore.verletPoints = null;
    pore.redness = 0.58;

    const vs = this.getPoreVisualScale();
    if (this.skinRecoils.length < 16) {
      this.skinRecoils.push({
        u: pore.u,
        v: pore.v,
        radiusUv: clamp((pore.radius * 2.8 * vs) / Math.max(1, this.height), 0.024, 0.08),
        phase: 0,
        speed: 1.55,
        blush: perfect ? 0.52 : 0.34,
      });
    }

    const isTwin = pore.kind === 'twin' && !pore.snappedOnce;
    const snapFactor = pore.snappedOnce ? 0.65 : 1.0;
    const coopFactor = wasCoop ? derived.coopMult : 1.0;
    const extractedLenMm = Number((pore.lengthMm * (pore.snappedOnce ? 0.72 : 1.0)).toFixed(1));
    const effectiveValueMult = pore.valueMult * snapFactor * bonusMult * coopFactor;

    const specimens = isTwin
      ? [
          { kind: 'twin', lengthMm: extractedLenMm, radius: pore.radius * 0.88, curveSign: -1, curveStrength: pore.curveStrength, perfect, polished: derived.polishedSpecimens },
          { kind: 'twin', lengthMm: Number((extractedLenMm * 0.86).toFixed(1)), radius: pore.radius * 0.8, curveSign: 1, curveStrength: pore.curveStrength, perfect, polished: derived.polishedSpecimens },
        ]
      : [
          { kind: pore.kind, lengthMm: extractedLenMm, radius: pore.radius, curveSign: pore.curveSign, curveStrength: pore.curveStrength, perfect, polished: derived.polishedSpecimens },
        ];

    const result = this.callbacks.onExtract({
      kind: pore.kind,
      lengthMm: extractedLenMm,
      count: isTwin ? 2 : 1,
      valueMult: effectiveValueMult,
      perfect,
      wasCoop,
      source,
      specimens,
    });

    const isGolden = pore.kind === 'golden';
    const isRainbow = pore.kind === 'rainbow';
    const isBig = pore.kind === 'deep' || isGolden || isRainbow || isTwin;

    if (source !== 'chain') {
      soundEngine.playPop({
        size: isBig ? 1.24 : pore.kind === 'shallow' ? 0.88 : 1.04,
        perfect: perfect || wasCoop,
        golden: isGolden,
        rainbow: isRainbow,
        combo: result.combo,
        panU: pore.u,
        source: source === 'auto' ? 'auto' : 'manual',
        toolType: derived.tool.cursorType,
      });
    }
    if (isTwin && source === 'manual') {
      setTimeout(() => {
        soundEngine.playPop({
          size: 1.12,
          perfect: true,
          combo: result.combo + 1,
          panU: pore.u,
          source: 'manual',
          toolType: derived.tool.cursorType,
        });
      }, 65);
    }

    if (source === 'manual' || source === 'chain') {
      const kickMag = isRainbow ? 7.2 : isGolden || wasCoop ? 5.6 : wasQueen ? 4.4 : isBig ? 3.5 : perfect ? 2.4 : 1.6;
      this.addDirectionalKick(Math.cos(angle), Math.sin(angle), kickMag);
      if (isRainbow || isGolden || wasCoop) {
        this.triggerLocalHitstop(0.044, 0.1, isRainbow ? 1.036 : 1.028);
      } else if (perfect && isBig) {
        this.triggerLocalHitstop(0.022, 0.25, 1.016);
      }
    }

    this.ripples.push({
      x: popX,
      y: popY,
      r: pore.radius * vs * 0.9,
      maxR: pore.radius * vs * (isRainbow ? 6.4 : isGolden ? 5.4 : wasQueen ? 4.8 : perfect ? 3.8 : 2.6),
      alpha: 0.82,
      color: isRainbow ? '#f472b6' : isGolden ? '#f59e0b' : '#5eead4',
    });

    if (isGolden || isRainbow || perfect || wasQueen) {
      this.spawnSparkle(popX, popY, isRainbow ? 1.35 : isGolden ? 1.15 : 0.8, isRainbow ? '#f9a8d4' : isGolden ? '#fde047' : '#99f6e4');
    }

    if (!suppressEjectVisual) {
      const cnt = isTwin ? 2 : 1;
      for (let i = 0; i < cnt; i++) {
        this.launchPlugToBottle({
          x: popX,
          y: popY,
          radius: pore.radius * vs * (cnt === 2 ? 0.82 : 0.98),
          len: pore.visualRootPx * vs * (pore.snappedOnce ? 0.56 : perfect ? 1.02 : 0.74),
          curveSign: cnt === 2 ? (i === 0 ? -1 : 1) : pore.curveSign,
          curveStrength: pore.curveStrength,
          kind: pore.kind,
          snapped: pore.snappedOnce,
          angle: angle + (cnt === 2 ? (i === 0 ? -0.35 : 0.35) : 0),
        });
      }
    } else {
      // 鼻贴撕下时也直接投入玻璃收集瓶产生真实堆积！
      this.dropIntoBottle({ kind: pore.kind, lengthMm: extractedLenMm, radius: pore.radius, curveSign: pore.curveSign, curveStrength: pore.curveStrength }, false);
    }

    if (source !== 'auto' || isBig) {
      let sub = '';
      if (wasCoop) sub = `人机协同 ${derived.coopMult.toFixed(0)}x`;
      else if (isRainbow) sub = `虹彩奇珍 ${extractedLenMm.toFixed(1)} mm`;
      else if (isGolden) sub = `琥珀大金栓 ${extractedLenMm.toFixed(1)} mm`;
      else if (result.isNewRecord) sub = `新纪录 ${extractedLenMm.toFixed(1)} mm`;
      else if (source === 'chain') sub = '连环爆破';
      else if (isTwin) sub = `一孔双生 ${extractedLenMm.toFixed(1)} mm`;
      else if (perfect && extractedLenMm >= 2.8) sub = `整根 ${extractedLenMm.toFixed(1)} mm`;

      this.pushFloatingText({
        x: popX,
        y: popY - 14,
        text: `+${formatNum(result.reward)}`,
        sub,
        color: isRainbow ? '#f9a8d4' : isGolden || wasCoop ? '#fde047' : perfect ? '#5eead4' : '#f5efe6',
        scale: isRainbow ? 1.28 : isGolden || wasCoop ? 1.18 : perfect ? 1.06 : 0.92,
        maxLife: 0.94,
      });
    }

    if (wasQueen && allowChain) {
      this.triggerChainExplosion(pore);
    }
    return result;
  }

  // ==================== 2D 物理堆积薄荷液玻璃标本收集瓶 ====================

  seedBottleFromState() {
    const list = this.callbacks.getState()?.recentSpecimens || [];
    this.bottlePlugs = [];
    const usable = list.slice(-16);
    usable.forEach((sp, i) => {
      const col = (i % 5) / 4;
      const row = Math.floor(i / 5);
      this.bottlePlugs.push({
        x: clamp(28 + col * (this.bottleW - 56) + (Math.random() - 0.5) * 14, 24, this.bottleW - 24),
        y: clamp(this.bottleH - 14 - row * 12, 36, this.bottleH - 12),
        vx: 0,
        vy: 0,
        rot: (Math.random() - 0.5) * 1.4,
        vrot: 0,
        len: clamp(14 + (sp.lengthMm || 2.5) * 1.35, 16, 36),
        radius: clamp((sp.radius || 5) * 0.45, 2.4, 4.8),
        curveSign: sp.curveSign || 1,
        curveStrength: sp.curveStrength || 0.4,
        kind: sp.kind || 'plug',
        settled: true,
      });
    });
    this.bottleNeedsInit = false;
  }

  dropIntoBottle(sp, playSound = true) {
    const w = Math.max(100, this.bottleW);
    if (this.bottlePlugs.length >= 22) {
      this.bottlePlugs.shift();
    }
    const dropX = w * 0.5 + (Math.random() - 0.5) * (w * 0.34);
    this.bottlePlugs.push({
      x: dropX,
      y: 18,
      vx: (Math.random() - 0.5) * 58,
      vy: 42 + Math.random() * 35,
      rot: (Math.random() - 0.5) * 1.6,
      vrot: (Math.random() - 0.5) * 6.5,
      len: clamp(14 + (sp.lengthMm || 2.5) * 1.35, 16, 36),
      radius: clamp((sp.radius || 5) * 0.45, 2.4, 4.8),
      curveSign: sp.curveSign || 1,
      curveStrength: sp.curveStrength || 0.4,
      kind: sp.kind || 'plug',
      settled: false,
    });
    for (let i = 0; i < 3; i++) {
      this.bottleBubbles.push({
        x: dropX + (Math.random() - 0.5) * 16,
        y: 34 + Math.random() * 14,
        r: 1.2 + Math.random() * 1.8,
        vy: -16 - Math.random() * 14,
        alpha: 0.72,
      });
    }
    if (playSound) soundEngine.playGlassDrop(0.88);
  }

  updateBottlePhysics(dt) {
    this.bottleWavePhase += dt * 2.2;
    const w = Math.max(100, this.bottleW);
    const h = Math.max(80, this.bottleH);
    const leftWall = 20;
    const rightWall = w - 20;
    const floorY = h - 12;

    if (Math.random() < dt * 2.4 && this.bottleBubbles.length < 14 && this.bottlePlugs.length > 0) {
      this.bottleBubbles.push({
        x: leftWall + 8 + Math.random() * (rightWall - leftWall - 16),
        y: floorY - 4,
        r: 1 + Math.random() * 1.6,
        vy: -14 - Math.random() * 12,
        alpha: 0.55,
      });
    }

    for (let i = this.bottleBubbles.length - 1; i >= 0; i--) {
      const bb = this.bottleBubbles[i];
      bb.y += bb.vy * dt;
      bb.x += Math.sin(this.bottleWavePhase * 2 + i) * 6 * dt;
      bb.alpha -= dt * 0.14;
      if (bb.y < 30 || bb.alpha <= 0) this.bottleBubbles.splice(i, 1);
    }

    for (let i = 0; i < this.bottlePlugs.length; i++) {
      const bp = this.bottlePlugs[i];
      if (bp.settled) continue;

      // 薄荷浸泡液阻力 + 温和重力
      const inLiquid = bp.y > 32;
      bp.vy += (inLiquid ? 240 : 480) * dt;
      const drag = inLiquid ? Math.pow(0.28, dt) : 0.99;
      bp.vx *= drag;
      bp.vy *= inLiquid ? Math.pow(0.45, dt) : 1;
      bp.vrot *= Math.pow(0.22, dt);

      bp.x += bp.vx * dt;
      bp.y += bp.vy * dt;
      bp.rot += bp.vrot * dt;

      if (bp.x < leftWall) {
        bp.x = leftWall;
        bp.vx = Math.abs(bp.vx) * 0.45;
      } else if (bp.x > rightWall) {
        bp.x = rightWall;
        bp.vx = -Math.abs(bp.vx) * 0.45;
      }

      // 简易圆盘软堆叠（让新落下的角栓自然倾倒叠在底部旧角栓之上！）
      const myR = Math.max(6, bp.radius * 1.9);
      for (let j = 0; j < this.bottlePlugs.length; j++) {
        if (i === j) continue;
        const other = this.bottlePlugs[j];
        const minSep = myR + Math.max(6, other.radius * 1.8);
        const dx = bp.x - other.x;
        const dy = bp.y - other.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.1 && d < minSep) {
          const push = (minSep - d) * 0.55;
          bp.x += (dx / d) * push;
          bp.y += (dy / d) * push;
          bp.vx += (dx / d) * 18;
          bp.vy *= 0.45;
        }
      }

      if (bp.y >= floorY) {
        bp.y = floorY;
        if (Math.abs(bp.vy) < 16) {
          bp.vy = 0;
          bp.vx *= 0.6;
          if (Math.abs(bp.vx) < 4) bp.settled = true;
        } else {
          bp.vy = -bp.vy * 0.28;
          bp.vx *= 0.72;
        }
      }
      bp.x = clamp(bp.x, leftWall, rightWall);
    }
  }

  // ==================== 主心跳更新循环 ====================

  start() {
    if (this.running) return;
    this.running = true;
    this.lastFrameTime = performance.now();
    const tick = (now) => {
      if (!this.running) return;
      const rawDt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
      this.lastFrameTime = now;
      try {
        this.update(rawDt);
        this.render();
      } catch (err) {
        console.error('PoreCanvasEngine error:', err);
      } finally {
        if (this.running) this.rafId = requestAnimationFrame(tick);
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop() {
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }

  update(rawDt) {
    // 1. 实时相机弹簧 & 局部顿帧恢复（不受顿帧卡死，始终 60fps 丝滑！）
    if (this.localHitstopTimer > 0) {
      this.localHitstopTimer = Math.max(0, this.localHitstopTimer - rawDt);
      if (this.localHitstopTimer === 0) this.localTimeScale = 1.0;
    }
    const worldDt = rawDt * this.localTimeScale;
    this.clock += worldDt;

    // 2 阶弹簧阻尼震屏归位
    const springK = 310;
    const damp = 21;
    const ax = -springK * this.camX - damp * this.camVx;
    const ay = -springK * this.camY - damp * this.camVy;
    this.camVx += ax * rawDt;
    this.camVy += ay * rawDt;
    this.camX += this.camVx * rawDt;
    this.camY += this.camVy * rawDt;
    if (Math.hypot(this.camX, this.camY) < 0.05 && Math.hypot(this.camVx, this.camVy) < 0.2) {
      this.camX = 0;
      this.camY = 0;
      this.camVx = 0;
      this.camVy = 0;
    }

    // 微缩放自动弹回 1.0
    this.camZoomTarget = lerp(this.camZoomTarget, 1.0, Math.min(1, rawDt * 12));
    this.camZoom = lerp(this.camZoom, this.camZoomTarget, Math.min(1, rawDt * 18));

    // 器械按压平滑弹簧（消除双指/细胞夹 0 帧跳变）
    const targetPress = this.pointer.down ? 1 : 0;
    const pAcc = 240 * (targetPress - this.toolSpringState.pressT) - 24 * this.toolSpringState.pressVel;
    this.toolSpringState.pressVel += pAcc * rawDt;
    this.toolSpringState.pressT = clamp(this.toolSpringState.pressT + this.toolSpringState.pressVel * rawDt, 0, 1);

    // 100% 清台水煮蛋扫光波推进
    if (this.cleanSweep > 0) {
      this.cleanSweep += rawDt * 1.15;
      if (this.cleanSweep >= 1) this.cleanSweep = 0;
    }

    const state = this.callbacks.getState();
    const derived = this.callbacks.getDerived();
    const vs = this.getPoreVisualScale();

    // 皮肤弹性回弹衰减
    for (let i = this.skinRecoils.length - 1; i >= 0; i--) {
      this.skinRecoils[i].phase += worldDt * this.skinRecoils[i].speed;
      if (this.skinRecoils[i].phase >= 1) this.skinRecoils.splice(i, 1);
    }

    for (let i = this.vacuumTubePlugs.length - 1; i >= 0; i--) {
      this.vacuumTubePlugs[i].t += worldDt * 3.4;
      if (this.vacuumTubePlugs[i].t >= 1) this.vacuumTubePlugs.splice(i, 1);
    }

    // 连环子母链延迟队列
    for (let i = this.chainQueue.length - 1; i >= 0; i--) {
      const item = this.chainQueue[i];
      item.delay -= worldDt;
      if (item.delay <= 0) {
        this.chainQueue.splice(i, 1);
        const target = this.pores.find((p) => p.id === item.targetId && p.state === 'mature' && !p.hiddenByBoss);
        if (target) {
          this.chainZaps.push({ x1: item.fromX, y1: item.fromY, x2: target.displayX || target.x, y2: target.displayY || target.y, alpha: 1 });
          soundEngine.playChainZap(item.step, target.u);
          this.extractPore(target, {
            perfect: !target.snappedOnce,
            angle: Math.atan2(target.y - item.fromY, target.x - item.fromX),
            source: 'chain',
            allowChain: derived.chainCascade && target.isChainQueen,
            bonusMult: item.bonusMult,
          });
        }
      }
    }

    for (let i = this.chainZaps.length - 1; i >= 0; i--) {
      this.chainZaps[i].alpha -= rawDt * 3.4;
      if (this.chainZaps[i].alpha <= 0) this.chainZaps.splice(i, 1);
    }

    // 更新首领系统与实体机械军团
    this.bossSystem.update(worldDt, derived);
    this.automation.update(worldDt, state, derived);

    // 帧率无关的滑擦/真空区域器械更新
    if (!this.isReadonly() && !this.strip.active && !this.pointer.pullingBoss && this.pointer.inside) {
      if ((derived.tool.swipeMode && this.pointer.down) || derived.tool.vacuumMode) {
        this.applyAreaToolUpdate(worldDt, derived);
      }
    }
    this.pointer.sweepPrevX = this.pointer.x;
    this.pointer.sweepPrevY = this.pointer.y;

    // 4 阶段非线性手操拔脱物理（指尖 / 粉刺压环 / 弯头细胞夹）
    if (!this.isReadonly() && !this.strip.active && this.pointer.down && this.pointer.activePoreId !== null) {
      const pore = this.pores.find((p) => p.id === this.pointer.activePoreId && p.state === 'mature' && !p.hiddenByBoss);
      if (pore) {
        this.pointer.holdDuration += worldDt;
        const px = pore.displayX || pore.x;
        const py = pore.displayY || pore.y;
        const dragDist = dist(px, py, this.pointer.x, this.pointer.y);
        const speedNorm = clamp(dist(this.pointer.prevX, this.pointer.prevY, this.pointer.x, this.pointer.y) / 22, 0, 1.4);

        // 平滑压缩递增
        pore.compress = lerp(pore.compress, 1.0, Math.min(1, worldDt * 12));
        if (dragDist > 8 * vs) {
          pore.pullAngle = Math.atan2(this.pointer.y - py, this.pointer.x - px);
        }

        // 阶段阻力曲线：
        // A (0..0.22): 静摩擦阈值（按住压实顶松）
        // B (0.22..0.82): 粘滞顺滑拖出段
        // C (0.82..0.97): 2.2x 根部球囊瓶颈阻力峰（破封瞬间爽度爆棚！）
        let stageRes = 1.0;
        if (!pore.stictionBroken && pore.extrude < 0.22) stageRes = 1.32;
        else if (pore.extrude >= 0.80 && pore.extrude < 0.97) stageRes = 2.05;

        const baseHoldGain = (worldDt * 0.92 * derived.squeezeSpeed) / (Math.max(0.55, pore.resistance) * stageRes);
        const dragReq = clamp((58 * vs * Math.pow(pore.resistance, 0.55)) / Math.pow(derived.pullEase, 0.42), 34, 88);
        const targetDragExtrude = dragDist > 12 * vs ? clamp(dragDist / dragReq, 0, 1.08) : 0;

        if (targetDragExtrude > 0.30) pore.draggedOut = true;

        // 阶段 A：破静摩擦咔哒顶松瞬间！
        const prevExtrude = pore.extrude;
        if (targetDragExtrude > pore.extrude) {
          const pullRate = pore.stictionBroken ? (pore.extrude > 0.80 ? 4.4 : 9.2) : 5.2;
          pore.extrude = lerp(pore.extrude, targetDragExtrude, Math.min(1, worldDt * pullRate * Math.min(1.8, derived.squeezeSpeed)));
        } else {
          pore.extrude = clamp(pore.extrude + baseHoldGain, 0, 1.05);
        }

        if (!pore.stictionBroken && pore.extrude >= 0.22) {
          pore.stictionBroken = true;
          pore.extrude = Math.max(pore.extrude, 0.28); // 顶松小过冲冒头！
          soundEngine.playDetentLoosen(pore.u, derived.tool.cursorType);
          this.addDirectionalKick(Math.cos(pore.pullAngle), Math.sin(pore.pullAngle), 1.7);
        }

        // 实时张力与过载断根判定（未顶松硬扯或极速猛甩才会抬高张力红线！）
        const tryingForcedRip = !pore.stictionBroken && !pore.coopMarked && dragDist > 26 * vs && derived.snapChance > 0;
        const speedStress = derived.snapChance > 0 && !pore.coopMarked && speedNorm > 0.88 && pore.resistance >= 1.1 ? (speedNorm - 0.82) * 1.4 : 0;
        const bulbStress = pore.extrude > 0.80 ? (pore.extrude - 0.80) * 3.1 : 0;
        const targetTension = clamp(
          (tryingForcedRip ? 1.18 : 0.14 + pore.extrude * 0.46 + bulbStress + speedStress),
          0,
          1.25
        );
        pore.tension = lerp(pore.tension, targetTension, Math.min(1, worldDt * 12));
        pore.redness = clamp(0.32 + pore.extrude * 0.62, 0, 1);

        if (derived.snapChance > 0 && !pore.snappedOnce && !pore.coopMarked && pore.tension > 1.02) {
          pore.overloadTimer += worldDt * (0.65 + derived.snapChance * 2.2);
          if (pore.overloadTimer >= 0.11) {
            this.triggerRealTimeSnap(pore, tryingForcedRip);
            return;
          }
        } else {
          pore.overloadTimer = Math.max(0, pore.overloadTimer - worldDt * 2.5);
        }

        // 连续物理调制拉丝声（绝不机枪打点）
        soundEngine.updateContinuousStrain({
          active: true,
          tension: clamp(pore.tension, 0.1, 1.0),
          speed: speedNorm + (pore.extrude - prevExtrude) * 20,
          panU: pore.u,
          toolType: derived.tool.cursorType,
        });

        // 突破根部球囊瓶颈 -> 真空破封整根拔脱！
        if (pore.extrude >= 1.0) {
          const isPerfect =
            !pore.snappedOnce &&
            (pore.coopMarked || (pore.stictionBroken && pore.draggedOut) || derived.tool.id === 'tweezers' || pore.holdDuration >= 0.24);
          this.extractPore(pore, { perfect: isPerfect, angle: pore.pullAngle, source: 'manual' });
          this.pointer.activePoreId = null;
        }
      }
    }

    // 鼻贴推进
    if (this.strip.active) {
      if (this.strip.phase === 'applying') {
        this.strip.applyT = Math.min(1, this.strip.applyT + worldDt * 3.8);
        if (this.strip.applyT >= 1) this.strip.phase = 'peeling';
      } else if (this.strip.phase === 'auto_peeling') {
        this.advanceStripPeel(Math.min(1, this.strip.peel + worldDt * 1.48), 0.95);
      } else if (this.strip.phase === 'finishing') {
        this.strip.peel = Math.min(1.25, this.strip.peel + worldDt * 2.4);
        this.strip.finishT += worldDt * 2.3;
        if (this.strip.finishT >= 1) {
          this.strip.active = false;
          this.strip.phase = 'idle';
        }
      }
    }

    for (let i = this.pointer.trail.length - 1; i >= 0; i--) {
      this.pointer.trail[i].alpha -= rawDt * 4.5;
      if (this.pointer.trail[i].alpha <= 0) this.pointer.trail.splice(i, 1);
    }

    // 更新所有毛孔物理状态（含 Verlet 软体解算 + 离子铲多米诺定时弹飞 + 2 阶欠阻尼空孔闭合）
    let remainingWavePores = 0;
    for (let i = this.pores.length - 1; i >= 0; i--) {
      const p = this.pores[i];
      if (p.hiddenByBoss) continue;
      p.wobblePhase += worldDt * (p.extrude > 0.1 ? 32 : 3);

      // 实时刷新形变后的屏幕坐标
      const disp = this.getElasticDisplayPos(p.x, p.y);
      p.displayX = disp.x;
      p.displayY = disp.y;

      if (p.state === 'growing') {
        remainingWavePores++;
        p.growT += worldDt * 1.65 * derived.growSpeedMult;
        if (p.growT >= 1) {
          p.growT = 1;
          p.state = 'mature';
        }
      } else if (p.state === 'mature') {
        remainingWavePores++;

        // 超声波离子铲二段式多米诺延迟爆出！
        if (p.dominoTimer > 0) {
          p.dominoTimer -= worldDt;
          p.extrude = Math.min(0.95, p.extrude + worldDt * 3.8);
          if (p.dominoTimer <= 0) {
            this.extractPore(p, {
              perfect: !p.snappedOnce,
              angle: p.pullAngle,
              source: 'manual',
              bonusMult: derived.dominoEcho ? 1.35 : 1.0,
            });
            continue;
          }
        }

        const beingHeld = this.pointer.down && this.pointer.activePoreId === p.id;
        const beingArmPulled = this.automation.arms.some((a) => a.targetPoreId === p.id && (a.state === 'gripping' || a.state === 'pulling'));

        if (!beingHeld && !beingArmPulled && !p.coopMarked && p.dominoTimer <= 0) {
          p.redness = Math.max(0, p.redness - worldDt * 0.65);
          p.compress = Math.max(0, p.compress - worldDt * 4.5);
          p.tension = Math.max(0, p.tension - worldDt * 5.0);
          const minKeep = p.snappedOnce ? 0.24 : 0;
          if (p.extrude > minKeep) {
            p.extrude = Math.max(minKeep, p.extrude - worldDt * 0.55);
            if (p.extrude < 0.18 && !p.snappedOnce) p.stictionBroken = false;
          }
        }

        // 更新 6 节点 Verlet 软体角栓链
        if (p.extrude > 0.03) {
          const exposedLen = Math.max(8 * vs, p.extrude * p.visualRootPx * vs);
          const vib = p.tension > 0.45 ? Math.sin(p.wobblePhase * 2.4) * (p.tension - 0.42) * (this.isSoftMode() ? 1.5 : 3.2) * vs : 0;
          let tipX = p.displayX + Math.cos(p.pullAngle) * exposedLen + Math.cos(p.pullAngle + Math.PI / 2) * vib;
          let tipY = p.displayY + Math.sin(p.pullAngle) * exposedLen + Math.sin(p.pullAngle + Math.PI / 2) * vib;
          if (beingHeld && dist(p.displayX, p.displayY, this.pointer.x, this.pointer.y) > 12 * vs) {
            tipX = lerp(tipX, this.pointer.x, 0.35);
            tipY = lerp(tipY, this.pointer.y, 0.35);
          }
          this.updateVerletChain(p, worldDt, tipX, tipY);
        }
      } else if (p.state === 'empty') {
        p.emptyAge += worldDt;
        p.redness = Math.max(0, p.redness - worldDt * 0.9);
        if (!p.shrinkTriggered && p.emptyAge >= 0.48) {
          p.shrinkTriggered = true;
          this.spawnSparkle(p.displayX, p.displayY, 0.55, '#99f6e4');
          if (this.callbacks.onPoreShrink) {
            const bonus = this.callbacks.onPoreShrink(p);
            if (bonus > 0) {
              this.pushFloatingText({
                x: p.displayX,
                y: p.displayY - 8,
                text: `水光闭合 +${formatNum(bonus)}`,
                color: '#5eead4',
                scale: 0.84,
                maxLife: 0.7,
              });
            }
          }
        }
        if (p.emptyAge >= 0.85) this.pores.splice(i, 1);
      }
    }

    // 批次清台 100% 闭环：绝不背地偷补毛孔，清完本批触发「水煮蛋肌瓷釉扫光」+ 奖励，随后顺滑刷下一批！
    if (!this.strip.active && !this.isReadonly()) {
      if (this.waveState === 'active') {
        const cleanRatio = clamp(1 - remainingWavePores / Math.max(1, this.waveTotal), 0, 1);
        this.skinCleanVisual = lerp(this.skinCleanVisual, cleanRatio, Math.min(1, rawDt * 4.5));

        if (remainingWavePores === 0 && !this.hasActiveBoss()) {
          this.waveState = 'celebrating';
          this.skinCleanVisual = 1.0;
          this.cleanSweep = 0.001;
          const fastCycle = derived.mechArms >= 2 || derived.tool.vacuumMode || derived.feverActive;
          this.waveCelebrateTimer = fastCycle ? 0.62 : 1.35;

          soundEngine.playCelebration();
          for (let k = 0; k < 5; k++) {
            this.spawnSparkle(
              this.width * (0.28 + Math.random() * 0.44),
              this.height * (0.28 + Math.random() * 0.44),
              1.1,
              '#fef08a'
            );
          }
          const bonus = this.callbacks.onWaveCleared
            ? this.callbacks.onWaveCleared({ waveNumber: this.waveNumber, count: this.waveTotal })
            : 0;
          this.pushFloatingText({
            x: this.width * 0.5,
            y: this.height * 0.38,
            text: '100% 水煮蛋清透！',
            sub: bonus > 0 ? `第 ${this.waveNumber} 轮全净赏金 +${formatNum(bonus)}` : `第 ${this.waveNumber} 轮全面净透`,
            color: '#fef08a',
            scale: 1.28,
            maxLife: 1.35,
          });
          this.waveNumber++;
        }
      } else if (this.waveState === 'celebrating') {
        this.skinCleanVisual = lerp(this.skinCleanVisual, 1.0, Math.min(1, rawDt * 8));
        this.waveCelebrateTimer -= rawDt;
        if (this.waveCelebrateTimer <= 0) {
          this.populateWave(false);
        }
      }
    }

    // 抛物线飞向玻璃标本瓶的角栓
    for (let i = this.ejectedPlugs.length - 1; i >= 0; i--) {
      const ep = this.ejectedPlugs[i];
      ep.life += rawDt;
      ep.vy += (ep.g || 460) * rawDt;
      ep.x += ep.vx * rawDt;
      ep.y += ep.vy * rawDt;
      ep.rot += ep.vrot * rawDt;

      if (ep.toBottle && ep.x >= this.width - 6) {
        this.dropIntoBottle({
          kind: ep.kind,
          lengthMm: ep.len / Math.max(1, 7.5 * vs),
          radius: ep.radius / vs,
          curveSign: ep.curveSign,
          curveStrength: ep.curveStrength,
        });
        this.ejectedPlugs.splice(i, 1);
        continue;
      }

      ep.alpha = clamp(1 - Math.pow(ep.life / ep.maxLife, 2.2), 0, 1);
      if (ep.life >= ep.maxLife) {
        if (ep.toBottle) {
          this.dropIntoBottle({
            kind: ep.kind,
            lengthMm: ep.len / Math.max(1, 7.5 * vs),
            radius: ep.radius / vs,
            curveSign: ep.curveSign,
            curveStrength: ep.curveStrength,
          });
        }
        this.ejectedPlugs.splice(i, 1);
      }
    }

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.r = lerp(rp.r, rp.maxR, rawDt * 6.5);
      rp.alpha -= rawDt * 1.7;
      if (rp.alpha <= 0.02) this.ripples.splice(i, 1);
    }

    for (let i = this.mistParticles.length - 1; i >= 0; i--) {
      const mp = this.mistParticles[i];
      mp.x += mp.vx * rawDt;
      mp.y += mp.vy * rawDt;
      mp.alpha -= rawDt * 2.2;
      if (mp.alpha <= 0) this.mistParticles.splice(i, 1);
    }

    for (let i = this.sparkles.length - 1; i >= 0; i--) {
      const sp = this.sparkles[i];
      sp.life += rawDt;
      sp.x += sp.vx * rawDt;
      sp.y += sp.vy * rawDt;
      sp.rot += rawDt * 3.5;
      if (sp.life >= sp.maxLife) this.sparkles.splice(i, 1);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life += rawDt;
      ft.y += ft.vy * rawDt;
      ft.vy *= 0.93;
      ft.alpha = clamp(1 - Math.pow(ft.life / ft.maxLife, 2.0), 0, 1);
      if (ft.life >= ft.maxLife) this.floatingTexts.splice(i, 1);
    }

    for (let i = this.steamClouds.length - 1; i >= 0; i--) {
      const sc = this.steamClouds[i];
      sc.x += sc.vx * rawDt;
      sc.y += sc.vy * rawDt;
      sc.r += rawDt * 16;
      sc.alpha -= rawDt * 0.42;
      if (sc.alpha <= 0) this.steamClouds.splice(i, 1);
    }

    // 实时驱动右侧玻璃标本瓶物理与气泡
    this.updateBottlePhysics(rawDt);
  }

  collectSkinDeforms(derived) {
    const list = [];
    const vs = this.getPoreVisualScale();
    const h = Math.max(1, this.height);

    if (this.bossSystem.boss) {
      const b = this.bossSystem.boss;
      const ratio = clamp(b.progress / b.maxHp, 0, 1);
      const px = Math.cos(b.pullAngle);
      const py = Math.sin(b.pullAngle);
      list.push({
        ownerId: 'boss',
        u: b.u,
        v: b.v,
        radiusUv: clamp((b.radius * 3.1 * vs) / h, 0.055, 0.16),
        type: 3,
        pressDepth: b.beingPulled ? 0.96 : 0.32,
        bulgeOut: 0.35 + ratio * 0.95,
        recoilPhase: 0,
        blush: 0.35 + ratio * 0.52,
        pullDirX: px,
        pullDirY: py,
        pinchAxisX: -py,
        pinchAxisY: px,
      });
    }

    for (const p of this.pores) {
      if (p.hiddenByBoss || p.state !== 'mature') continue;
      if (p.extrude > 0.03 || p.compress > 0.05) {
        const px = Math.cos(p.pullAngle);
        const py = Math.sin(p.pullAngle);
        // 动态旋转的双指挤压轴（垂直于拖拽方向，和 drawPhysicalTool 双指严丝合缝！）
        list.push({
          ownerId: p.id,
          u: p.u,
          v: p.v,
          radiusUv: clamp((p.radius * 3.5 * vs) / h, 0.030, 0.10),
          type: 0,
          pressDepth: clamp(Math.max(p.compress, p.extrude * 0.85), 0, 1),
          bulgeOut: clamp(p.extrude * 1.12, 0, 1.12),
          recoilPhase: 0,
          blush: clamp(p.redness, 0, 1),
          pullDirX: px,
          pullDirY: py,
          pinchAxisX: -py,
          pinchAxisY: px,
        });
      }
    }

    for (const rc of this.skinRecoils) {
      list.push({
        u: rc.u,
        v: rc.v,
        radiusUv: rc.radiusUv,
        type: 1,
        pressDepth: 0,
        bulgeOut: 0,
        recoilPhase: rc.phase,
        blush: rc.blush,
        pullDirX: 0,
        pullDirY: -1,
        pinchAxisX: 1,
        pinchAxisY: 0,
      });
    }

    if (!this.strip.active && this.pointer.inside && (derived.tool.swipeMode || derived.tool.vacuumMode)) {
      if (this.pointer.down || derived.tool.vacuumMode) {
        const puv = this.canvasToUv(this.pointer.x, this.pointer.y);
        list.push({
          u: puv.u,
          v: puv.v,
          radiusUv: clamp((derived.actionRadius * 0.9 * vs) / h, 0.04, 0.14),
          type: 2,
          pressDepth: this.pointer.down ? 0.92 : 0.55,
          bulgeOut: derived.tool.vacuumMode ? 1.0 : 0.0,
          recoilPhase: 0,
          blush: 0.18,
          pullDirX: 0,
          pullDirY: -1,
          pinchAxisX: 1,
          pinchAxisY: 0,
        });
      }
    }

    this.activeDeforms = list;
    return list;
  }

  // ==================== 渲染总管线（同步世界层 + 非震动光学屏幕 HUD 层） ====================

  render() {
    const ctx = this.ctx;
    const derived = this.callbacks.getDerived();
    const state = this.callbacks.getState();
    const visualMode = this.getVisualMode();

    const deforms = this.collectSkinDeforms(derived);
    if (this.skinRenderer) {
      this.skinRenderer.render({
        zoneId: derived.zone.id,
        time: this.clock,
        cleanFactor: this.skinCleanVisual,
        cleanSweep: this.cleanSweep,
        steamFactor: derived.steamBuffActive ? 1.0 : 0.0,
        feverFactor: derived.feverActive ? 1.0 : 0.0,
        visualMode,
        cameraOffsetUvX: this.camX / Math.max(1, this.width),
        cameraOffsetUvY: this.camY / Math.max(1, this.height),
        cameraZoom: this.camZoom,
        deforms,
      });
    }

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    // 1. 世界空间（与 WebGL2 皮肤共享完全一致的平移 + 缩放矩阵，绝无贴纸漂移！）
    ctx.save();
    ctx.translate(this.width * 0.5, this.height * 0.5);
    ctx.scale(this.camZoom, this.camZoom);
    ctx.translate(-this.width * 0.5 + this.camX, -this.height * 0.5 + this.camY);

    this.drawChainLinksPreview(ctx, derived);
    this.bossSystem.drawCrater(ctx);
    this.drawPores(ctx, visualMode);
    this.bossSystem.drawWorld(ctx, visualMode);
    this.automation.draw(ctx, derived);
    this.drawChainZaps(ctx);
    this.drawRipples(ctx);
    this.drawMistParticles(ctx);
    this.drawSparkles(ctx);
    this.drawEjectedPlugs(ctx, visualMode);
    if (this.strip.active) this.drawCharcoalStrip(ctx, visualMode);
    this.drawSteamClouds(ctx);
    this.drawOnboardingGesture(ctx, state);

    const activePore = this.pointer.activePoreId
      ? this.pores.find((p) => p.id === this.pointer.activePoreId && p.state === 'mature')
      : null;
    const activeTipPos = activePore?.verletPoints?.[5]
      ? { x: activePore.verletPoints[5].x, y: activePore.verletPoints[5].y }
      : activePore
      ? { x: activePore.displayX, y: activePore.displayY }
      : null;

    if (!this.strip.active && !this.isReadonly()) {
      drawPhysicalTool(ctx, {
        pointer: this.pointer,
        derived,
        boss: this.bossSystem.boss,
        activePore,
        activeTipPos,
        toolSpringState: this.toolSpringState,
        clock: this.clock,
        vs: this.getPoreVisualScale(),
        vacuumTubePlugs: this.vacuumTubePlugs,
      });
    }

    this.drawFloatingTexts(ctx);
    ctx.restore();

    // 2. 屏幕空间（彻底脱离震屏：光学微距镜筒刻度 + 底部固定 Boss 血条 + 顶部洁净度胶囊！）
    if (derived.feverActive) this.drawFeverBorder(ctx);
    this.drawOpticalLensOverlay(ctx);
    this.bossSystem.drawScreenHud(ctx);
    this.drawLensBadge(ctx, derived);
    ctx.restore();

    // 3. 持续刷新右侧薄荷液玻璃标本瓶（实时物理掉落 + 上升微泡）
    this.renderSpecimenBottle(false);
  }

  drawOpticalLensOverlay(ctx) {
    const w = this.width;
    const h = this.height;
    ctx.save();
    // 极细腻四角精密光学微距角标（烘托诊所显微镜仪式感，绝不遮挡视区）
    ctx.strokeStyle = 'rgba(245, 208, 138, 0.28)';
    ctx.lineWidth = 1.4;
    const m = 10;
    const arm = 16;
    const corners = [
      [m, m, 1, 1],
      [w - m, m, -1, 1],
      [m, h - m, 1, -1],
      [w - m, h - m, -1, -1],
    ];
    for (const [cx, cy, sx, sy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * arm, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + sy * arm);
      ctx.stroke();
    }
    if (!this.hasActiveBoss()) {
      ctx.shadowColor = 'rgba(10, 18, 16, 0.75)';
      ctx.shadowBlur = 4;
      ctx.fillStyle = 'rgba(255, 246, 232, 0.56)';
      ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'right';
      ctx.fillText('10× MACRO · f/2.8', w - 18, h - 14);
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }

  drawOnboardingGesture(ctx, state) {
    if ((state.stats?.totalPulled || 0) >= 3 || this.strip.active || this.hasActiveBoss() || this.isReadonly()) return;
    let target = this.pointer.activePoreId
      ? this.pores.find((p) => p.id === this.pointer.activePoreId && p.state === 'mature')
      : null;
    if (!target) {
      let bestScore = Infinity;
      for (const p of this.pores) {
        if (p.state !== 'mature' || p.hiddenByBoss) continue;
        const d = dist(p.x, p.y, this.width * 0.5, this.height * 0.54) - (p.kind === 'plug' ? 28 : 0);
        if (d < bestScore) {
          bestScore = d;
          target = p;
        }
      }
    }
    if (!target) return;

    const vs = this.getPoreVisualScale();
    const px = target.displayX || target.x;
    const py = target.displayY || target.y;
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 5.2);
    const loosened = target.stictionBroken;

    ctx.save();
    ctx.strokeStyle = loosened ? `rgba(45, 212, 191, ${0.75 + pulse * 0.25})` : `rgba(245, 194, 107, ${0.72 + pulse * 0.28})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(px, py, (16 + pulse * 6) * vs, 0, Math.PI * 2);
    ctx.stroke();

    if (loosened) {
      const swipeT = (this.clock * 1.8) % 1;
      const sx = px + 10 * vs;
      const sy = py - 8 * vs;
      const ex = px + 60 * vs;
      const ey = py - 46 * vs;
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.92)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(px + 28 * vs, py - 40 * vs, ex, ey);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(lerp(sx, ex, swipeT), lerp(sy, ey, swipeT), 4.5 * vs, 0, Math.PI * 2);
      ctx.fill();
    }

    const tipText = loosened ? '已咔哒顶松 · 顺势轻拽' : '按住顶松毛孔';
    ctx.font = '700 12.5px -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif';
    const tw = ctx.measureText(tipText).width;
    const pillW = tw + 22;
    const pillH = 27;
    const boxX = clamp(px - pillW * 0.5, 14, this.width - pillW - 14);
    const boxY = clamp(py - 68 * vs, 48, this.height - 42);

    ctx.fillStyle = loosened ? 'rgba(13, 148, 136, 0.94)' : 'rgba(18, 29, 26, 0.90)';
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, pillW, pillH, 13.5);
    ctx.fill();
    ctx.strokeStyle = loosened ? 'rgba(94, 234, 212, 0.8)' : 'rgba(212, 163, 89, 0.72)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.fillText(tipText, boxX + pillW * 0.5, boxY + 18);
    ctx.restore();
  }

  // 有机弯曲皮下微光丝脉（取代生硬 Figma 虚线！）
  drawChainLinksPreview(ctx, derived) {
    if (this.strip.active) return;
    ctx.save();
    for (const p of this.pores) {
      if (p.state !== 'mature' || p.hiddenByBoss || !p.isChainQueen) continue;
      const targets = this.findChainTargets(p, derived.chainMaxLinks);
      if (targets.length === 0) continue;
      const px = p.displayX || p.x;
      const py = p.displayY || p.y;
      const baseAlpha = p.hovered ? 0.55 : 0.24 + Math.sin(this.clock * 3.4 + p.seed) * 0.08;

      for (const t of targets) {
        const tx = t.displayX || t.x;
        const ty = t.displayY || t.y;
        const mx = (px + tx) * 0.5 + (py - ty) * 0.14;
        const my = (py + ty) * 0.5 + (tx - px) * 0.14;

        ctx.strokeStyle = `rgba(94, 234, 212, ${baseAlpha})`;
        ctx.lineWidth = p.hovered ? 2.6 : 1.7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.quadraticCurveTo(mx, my, tx, ty);
        ctx.stroke();

        // 缓慢游走的微光脉冲珠
        const mt = (this.clock * 0.75 + p.seed) % 1;
        const inv = 1 - mt;
        const gx = inv * inv * px + 2 * inv * mt * mx + mt * mt * tx;
        const gy = inv * inv * py + 2 * inv * mt * my + mt * mt * ty;
        ctx.fillStyle = `rgba(204, 251, 241, ${baseAlpha * 1.4})`;
        ctx.beginPath();
        ctx.arc(gx, gy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  drawPores(ctx, visualMode) {
    for (const p of this.pores) {
      if (!p.hiddenByBoss && p.state === 'empty') this.drawEmptyPore(ctx, p);
    }
    for (const p of this.pores) {
      if (!p.hiddenByBoss && (p.state === 'growing' || p.state === 'mature') && p.extrude <= 0.03) {
        this.drawEmbeddedPore(ctx, p, visualMode);
      }
    }
    for (const p of this.pores) {
      if (!p.hiddenByBoss && p.state === 'mature' && p.extrude > 0.03) {
        this.drawPullingPore(ctx, p, visualMode);
      }
    }
  }

  // 二阶欠阻尼弹簧收缩的干净空孔（取代呆板 0.72s 静止黑洞！）
  drawEmptyPore(ctx, p) {
    const t = p.emptyAge;
    const spring = Math.exp(-t * 3.8) * (0.85 + 0.25 * Math.cos(t * 14));
    const r = p.radius * 0.78 * clamp(spring, 0, 1.15) * this.getPoreVisualScale();
    if (r < 0.7) return;
    const px = p.displayX || p.x;
    const py = p.displayY || p.y;

    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    const pit = ctx.createRadialGradient(px - r * 0.14, py - r * 0.14, r * 0.1, px, py, r);
    pit.addColorStop(0, `rgba(148, 92, 74, ${0.46 * clamp(spring, 0, 1)})`);
    pit.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = pit;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (t > 0.35 && t < 0.85) {
      const k = (t - 0.35) / 0.5;
      ctx.strokeStyle = `rgba(94, 234, 212, ${(1 - k) * 0.65})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(px, py, r * (1.2 + k * 1.3), 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // 嵌入式软陶凹窝毛孔（multiply 柔和陷落阴影，彻底零白边贴纸感！）
  drawEmbeddedPore(ctx, p, visualMode) {
    const scale = p.state === 'growing' ? 0.32 + 0.68 * p.growT : 1;
    const hoverScale = p.hovered && !this.strip.active ? 1.14 : 1;
    const r = p.radius * scale * hoverScale * this.getPoreVisualScale();
    const px = p.displayX || p.x;
    const py = p.displayY || p.y;

    // 1. multiply 融合凹窝软影（让颗粒真正「陷在」2K 软陶皮下而非浮在上面！）
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    const dimple = ctx.createRadialGradient(px + r * 0.12, py + r * 0.14, r * 0.15, px, py, r * 1.48);
    dimple.addColorStop(0, 'rgba(138, 84, 66, 0.42)');
    dimple.addColorStop(0.65, 'rgba(162, 108, 88, 0.18)');
    dimple.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = dimple;
    ctx.beginPath();
    ctx.arc(px, py, r * 1.48, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 2. 极克制右下角皮肤倒角微反光弧（顺着左上主灯自然过渡）
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 244, 236, 0.28)';
    ctx.lineWidth = Math.max(1, r * 0.16);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(px, py, r * 0.98, 0.25, 1.32);
    ctx.stroke();
    ctx.restore();

    if (p.isChainQueen && p.state === 'mature') {
      const pulse = 0.45 + 0.35 * Math.sin(this.clock * 4 + p.seed);
      ctx.save();
      ctx.strokeStyle = `rgba(94, 234, 212, ${pulse})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(px, py, r * 1.65, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if ((p.kind === 'golden' || p.kind === 'rainbow') && p.state === 'mature') {
      const pulse = 0.52 + Math.sin(this.clock * 4.5 + p.seed) * 0.28;
      ctx.strokeStyle = p.kind === 'rainbow' ? `rgba(244, 114, 182, ${pulse})` : `rgba(245, 158, 11, ${pulse})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(px, py, r * 1.62, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (p.kind === 'twin') {
      drawOrganicCap(ctx, px - r * 0.35, py - r * 0.08, r * 0.68, 'plug', p.seed, p.snappedOnce, visualMode);
      drawOrganicCap(ctx, px + r * 0.35, py + r * 0.1, r * 0.64, 'plug', p.seed + 2.1, p.snappedOnce, visualMode);
    } else {
      drawOrganicCap(ctx, px, py, r, p.kind, p.seed, p.snappedOnce, visualMode);
    }

    if (p.hovered && !this.strip.active) {
      ctx.strokeStyle = 'rgba(94, 234, 212, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(px, py, r * 1.68, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // 孔口半圆深度裁剪 + 6 节点 Verlet 软体拔脱演出
  drawPullingPore(ctx, p, visualMode) {
    const vs = this.getPoreVisualScale();
    const r = p.radius * vs;
    const pull = p.extrude;
    const px = p.displayX || p.x;
    const py = p.displayY || p.y;

    const stretchedRx = r * (1.14 + pull * 0.24);
    const stretchedRy = r * (0.96 + pull * 0.18);

    // 1. 扩张中的深邃毛孔腔（multiply 混合）
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.translate(px, py);
    ctx.rotate(p.pullAngle + Math.PI / 2);
    ctx.fillStyle = 'rgba(116, 62, 46, 0.72)';
    ctx.beginPath();
    ctx.ellipse(0, 0, stretchedRx, stretchedRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 2. 真实孔口半圆深度裁剪（角栓根部严丝合缝从孔洞深处钻出，绝不溢出孔底！）
    this.ensureVerletChain(p);
    ctx.save();
    ctx.beginPath();
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(p.pullAngle + Math.PI / 2);
    // 裁剪区涵盖孔口下半弧 + 沿拖拽方向（-Y）整片天空
    ctx.moveTo(-260, -260);
    ctx.lineTo(260, -260);
    ctx.lineTo(260, 0);
    ctx.lineTo(stretchedRx * 1.05, 0);
    ctx.ellipse(0, 0, stretchedRx * 1.05, stretchedRy * 0.95, 0, 0, Math.PI);
    ctx.lineTo(-260, 0);
    ctx.closePath();
    ctx.restore();
    ctx.clip();

    drawVerletSebumPlug(ctx, {
      points: p.verletPoints,
      radius: r,
      kind: p.kind,
      snapped: p.snappedOnce,
      tension: p.tension,
      visualMode,
      filamentFrom: pull > 0.62 ? { x: px, y: py } : null,
    });
    ctx.restore();

    // 3. 柔和前缘皮肤唇弧（低透明度融合，绝不画生硬纯白圈）
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(p.pullAngle + Math.PI / 2);
    ctx.strokeStyle = 'rgba(255, 232, 220, 0.46)';
    ctx.lineWidth = Math.max(1.8, r * 0.22);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(0, 0, stretchedRx * 1.02, stretchedRy * 0.98, 0, 0.18, Math.PI - 0.18);
    ctx.stroke();
    ctx.restore();

    // 4. 人机协作预顶松闪耀金环（无丑陋系统 Emoji！）
    if (p.coopMarked) {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(this.clock * 2.4);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([8, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.45, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      ctx.save();
      const label = '协同暴击';
      ctx.font = '700 11px -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif';
      const lw = ctx.measureText(label).width + 14;
      ctx.fillStyle = 'rgba(18, 29, 26, 0.88)';
      ctx.beginPath();
      ctx.roundRect(px - lw * 0.5, py - r * 3.4 - 11, lw, 20, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.7)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.textAlign = 'center';
      ctx.fillText(label, px, py - r * 3.4 + 3);
      ctx.restore();
      return;
    }

    // 5. 极细精密张力/蓄力微距指示弧（红警过载时实时泛红！）
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(px, py, r * 2.15, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = p.tension > 0.88 ? '#fb7185' : p.stictionBroken ? '#2dd4bf' : '#f5d08a';
    ctx.lineWidth = 3.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(px, py, r * 2.15, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, pull));
    ctx.stroke();
    ctx.restore();
  }

  drawChainZaps(ctx) {
    if (this.chainZaps.length === 0) return;
    ctx.save();
    for (const z of this.chainZaps) {
      ctx.globalAlpha = clamp(z.alpha, 0, 1);
      ctx.strokeStyle = '#5eead4';
      ctx.lineWidth = 3.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(z.x1, z.y1);
      ctx.quadraticCurveTo(
        (z.x1 + z.x2) * 0.5 + (Math.random() - 0.5) * 14,
        (z.y1 + z.y2) * 0.5 + (Math.random() - 0.5) * 14,
        z.x2,
        z.y2
      );
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    ctx.restore();
  }

  drawRipples(ctx) {
    for (const rp of this.ripples) {
      ctx.save();
      ctx.globalAlpha = clamp(rp.alpha, 0, 1);
      ctx.strokeStyle = rp.color;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  drawMistParticles(ctx) {
    for (const mp of this.mistParticles) {
      ctx.save();
      ctx.globalAlpha = clamp(mp.alpha, 0, 1);
      ctx.fillStyle = mp.color;
      ctx.beginPath();
      ctx.arc(mp.x, mp.y, mp.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // 精致四角水光星芒（清台与毛孔闭合仪式感）
  drawSparkles(ctx) {
    for (const sp of this.sparkles) {
      const k = sp.life / sp.maxLife;
      const s = sp.size * Math.sin(k * Math.PI);
      if (s < 0.6) continue;
      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.rotate(sp.rot);
      ctx.globalAlpha = clamp(1 - k * 0.85, 0, 1);
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.quadraticCurveTo(s * 0.16, -s * 0.16, s, 0);
      ctx.quadraticCurveTo(s * 0.16, s * 0.16, 0, s);
      ctx.quadraticCurveTo(-s * 0.16, s * 0.16, -s, 0);
      ctx.quadraticCurveTo(-s * 0.16, -s * 0.16, 0, -s);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  drawEjectedPlugs(ctx, visualMode) {
    for (const ep of this.ejectedPlugs) {
      const tailX = ep.x - Math.cos(ep.rot - Math.PI / 2) * ep.len * 0.55;
      const tailY = ep.y - Math.sin(ep.rot - Math.PI / 2) * ep.len * 0.55;
      const headX = ep.x + Math.cos(ep.rot - Math.PI / 2) * ep.len * 0.45;
      const headY = ep.y + Math.sin(ep.rot - Math.PI / 2) * ep.len * 0.45;
      drawCurvedSebumPlug(ctx, {
        baseX: tailX,
        baseY: tailY,
        tipX: headX,
        tipY: headY,
        radius: ep.radius,
        curveSign: ep.curveSign,
        curveStrength: ep.curveStrength,
        kind: ep.kind,
        snapped: ep.snapped,
        alpha: ep.alpha,
        visualMode,
      });
    }
  }

  defineStripPath(ctx, r) {
    ctx.beginPath();
    if (r.shape === 'butterfly') {
      const { x, y, w, h } = r;
      ctx.moveTo(x + w * 0.16, y + h * 0.14);
      ctx.quadraticCurveTo(x + w * 0.5, y - h * 0.04, x + w * 0.84, y + h * 0.14);
      ctx.quadraticCurveTo(x + w * 1.04, y + h * 0.45, x + w * 0.96, y + h * 0.86);
      ctx.quadraticCurveTo(x + w * 0.72, y + h * 1.04, x + w * 0.5, y + h * 0.86);
      ctx.quadraticCurveTo(x + w * 0.28, y + h * 1.04, x + w * 0.04, y + h * 0.86);
      ctx.quadraticCurveTo(x - w * 0.04, y + h * 0.45, x + w * 0.16, y + h * 0.14);
      ctx.closePath();
    } else {
      ctx.roundRect(r.x, r.y, r.w, r.h, 24);
    }
  }

  drawCharcoalStrip(ctx, visualMode) {
    const s = this.strip;
    const r = s.rect;
    const isGold = s.honeycomb;
    const applyScale = s.phase === 'applying' ? 0.92 + 0.08 * s.applyT : 1;
    const globalAlpha = s.phase === 'finishing' ? clamp(1 - s.finishT, 0, 1) : s.phase === 'applying' ? s.applyT : 1;

    ctx.save();
    ctx.globalAlpha = globalAlpha;
    if (s.phase === 'applying') {
      ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
      ctx.scale(applyScale, applyScale);
      ctx.translate(-(r.x + r.w / 2), -(r.y + r.h / 2));
    }

    const clampedPeel = clamp(s.peel, 0, 1);
    const foldX = r.x + r.w * (1 - clampedPeel);
    const remainW = Math.max(0, foldX - r.x);

    if (remainW > 2) {
      ctx.save();
      this.defineStripPath(ctx, r);
      ctx.clip();
      ctx.beginPath();
      ctx.rect(r.x - 20, r.y - 20, remainW + 20, r.h + 40);
      ctx.clip();

      const grad = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
      if (isGold) {
        grad.addColorStop(0, '#92400e');
        grad.addColorStop(0.5, '#78350f');
        grad.addColorStop(1, '#451a03');
      } else {
        grad.addColorStop(0, '#2a3332');
        grad.addColorStop(0.5, '#1b2221');
        grad.addColorStop(1, '#121817');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(r.x - 10, r.y - 10, r.w + 20, r.h + 20);

      ctx.fillStyle = isGold ? 'rgba(253, 224, 71, 0.16)' : 'rgba(255, 255, 255, 0.05)';
      for (let gx = r.x; gx < foldX; gx += 12) {
        for (let gy = r.y; gy < r.y + r.h; gy += 12) ctx.fillRect(gx, gy, 2.5, 2.5);
      }

      ctx.fillStyle = isGold ? 'rgba(254, 240, 138, 0.65)' : 'rgba(255, 255, 255, 0.30)';
      ctx.font = '700 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(isGold ? 'PoreLab · 黄金蜂巢全脸撕拉膜' : 'PoreLab · 蝴蝶翼竹炭鼻贴', r.x + r.w * 0.5, r.y + r.h * 0.3);
      ctx.restore();
    }

    const flapW = Math.min(r.w * 0.56, r.w * clampedPeel * 0.88);
    if (flapW > 4) {
      const flapLeft = Math.max(r.x - 18, foldX - flapW);
      const actualFlapW = foldX - flapLeft;

      ctx.fillStyle = 'rgba(18, 30, 28, 0.24)';
      ctx.beginPath();
      ctx.roundRect(flapLeft - 6, r.y + 10, actualFlapW + 10, r.h - 4, 18);
      ctx.fill();

      const backGrad = ctx.createLinearGradient(flapLeft, r.y, foldX, r.y);
      backGrad.addColorStop(0, isGold ? '#b45309' : '#384442');
      backGrad.addColorStop(1, isGold ? '#f59e0b' : '#52615e');
      ctx.fillStyle = backGrad;
      ctx.beginPath();
      ctx.roundRect(flapLeft, r.y - 2, actualFlapW, r.h + 2, [18, 4, 4, 18]);
      ctx.fill();

      for (const root of s.attachedRoots) {
        const distFromFold = (clampedPeel - root.relX) * r.w * 0.85;
        if (distFromFold < 0 || distFromFold > actualFlapW - 8) continue;
        const rx = foldX - distFromFold;
        const ry = r.y + root.relY * r.h;
        drawCurvedSebumPlug(ctx, {
          baseX: rx,
          baseY: ry,
          tipX: rx - Math.min(root.len, 34) * 0.45,
          tipY: ry - Math.min(root.len, 34) * 0.78,
          radius: root.radius,
          curveSign: root.curveSign,
          curveStrength: root.curveStrength * 0.7,
          kind: root.kind,
          visualMode,
        });
      }
    }

    if ((s.phase === 'peeling' || s.phase === 'auto_peeling') && clampedPeel < 0.88) {
      const tabX = flapW > 4 ? Math.max(r.x - 18, foldX - flapW) : foldX;
      const tabY = r.y + r.h * 0.52;
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(18, 41, 38, 0.28)';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.roundRect(tabX - 18, tabY - 28, 36, 56, 12);
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.strokeStyle = isGold ? '#d97706' : '#0d9488';
      ctx.lineWidth = 2.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tabX + 4, tabY - 9);
      ctx.lineTo(tabX - 6, tabY);
      ctx.lineTo(tabX + 4, tabY + 9);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawSteamClouds(ctx) {
    for (const sc of this.steamClouds) {
      ctx.save();
      const grad = ctx.createRadialGradient(sc.x, sc.y, 4, sc.x, sc.y, sc.r);
      grad.addColorStop(0, `rgba(255, 252, 248, ${sc.alpha})`);
      grad.addColorStop(1, 'rgba(255, 252, 248, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sc.x, sc.y, sc.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  drawFeverBorder(ctx) {
    ctx.save();
    const pulse = 0.45 + Math.sin(this.clock * 10) * 0.28;
    const grad = ctx.createLinearGradient(0, 0, this.width, this.height);
    grad.addColorStop(0, `rgba(245, 158, 11, ${pulse})`);
    grad.addColorStop(0.5, `rgba(45, 212, 191, ${pulse})`);
    grad.addColorStop(1, `rgba(244, 114, 182, ${pulse})`);
    ctx.strokeStyle = grad;
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, this.width - 4, this.height - 4);
    ctx.restore();
  }

  // 电影级柔和投影浮字（彻底干掉 3.5px 廉价白描边！）
  drawFloatingTexts(ctx) {
    for (const ft of this.floatingTexts) {
      const popScale = ft.life < 0.14 ? lerp(0.72, 1.08, ft.life / 0.14) : lerp(1.08, 1.0, Math.min(1, (ft.life - 0.14) / 0.18));
      ctx.save();
      ctx.globalAlpha = clamp(ft.alpha, 0, 1);
      ctx.translate(ft.x, ft.y);
      ctx.scale(popScale, popScale);
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(10, 18, 16, 0.78)';
      ctx.shadowBlur = 7;
      ctx.shadowOffsetY = 2;

      ctx.font = `800 ${Math.round(15.5 * ft.scale)}px -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif`;
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, 0, 0);

      if (ft.sub) {
        ctx.font = '600 11.5px -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif';
        ctx.fillStyle = '#f5efe6';
        ctx.fillText(ft.sub, 0, 16);
      }
      ctx.restore();
    }
  }

  // 非震动屏幕空间顶部胶囊（仅显示当前部位 + 单调递增的水光洁净度，绝不重复 Boss 提示条！）
  drawLensBadge(ctx, derived) {
    const cleanPct = this.getCleanPercentage();
    const badge = `${derived.zone.shortName} · 水光洁净 ${cleanPct}%`;
    ctx.save();
    ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif';
    const bw = ctx.measureText(badge).width + 32;
    ctx.fillStyle = 'rgba(15, 25, 23, 0.78)';
    ctx.beginPath();
    ctx.roundRect(14, 12, bw, 26, 13);
    ctx.fill();
    ctx.strokeStyle = cleanPct >= 100 ? 'rgba(94, 234, 212, 0.8)' : 'rgba(212, 163, 89, 0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 迷你洁净度状态指示灯点
    ctx.fillStyle = cleanPct >= 80 ? '#2dd4bf' : cleanPct >= 40 ? '#f5d08a' : '#fb7185';
    ctx.beginPath();
    ctx.arc(25, 25, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8f5ef';
    ctx.textAlign = 'left';
    ctx.fillText(badge, 34, 29);
    ctx.restore();
  }

  // 真实透明玻璃药瓶标本收集罐（黄铜瓶盖 + 薄荷浸泡液波面 + 上升气泡 + 底部真实堆叠弯曲角栓！）
  renderSpecimenBottle(force = false) {
    if (!this.bottleCanvas || !this.bCtx) return;
    if (this.bottleNeedsInit) this.seedBottleFromState();

    const w = this.bottleW;
    const h = this.bottleH;
    if (w < 10 || h < 10) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (force) {
      const rect = this.bottleCanvas.getBoundingClientRect();
      if (rect.width >= 10 && rect.height >= 10) {
        this.bottleW = rect.width;
        this.bottleH = rect.height;
        this.bottleCanvas.width = Math.round(rect.width * dpr);
        this.bottleCanvas.height = Math.round(rect.height * dpr);
      }
    }

    const ctx = this.bCtx;
    const visualMode = this.getVisualMode();

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // 1. 诊所暖木背板微暗底
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#13201d');
    bg.addColorStop(1, '#0c1513');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 2. 玻璃药瓶轮廓路径
    const bx = 12;
    const bw = w - 24;
    const neckW = bw * 0.44;
    const neckL = (w - neckW) * 0.5;
    const neckR = neckL + neckW;

    const traceBottle = () => {
      ctx.beginPath();
      ctx.moveTo(neckL, 12);
      ctx.lineTo(neckR, 12);
      ctx.lineTo(neckR, 20);
      ctx.quadraticCurveTo(bx + bw, 24, bx + bw, 36);
      ctx.lineTo(bx + bw, h - 14);
      ctx.quadraticCurveTo(bx + bw, h - 4, bx + bw - 12, h - 4);
      ctx.lineTo(bx + 12, h - 4);
      ctx.quadraticCurveTo(bx, h - 4, bx, h - 14);
      ctx.lineTo(bx, 36);
      ctx.quadraticCurveTo(bx, 24, neckL, 20);
      ctx.closePath();
    };

    // 玻璃瓶腔内部渲染（裁剪在瓶身内）
    ctx.save();
    traceBottle();
    ctx.clip();

    // 瓶内微青玻璃冷光
    const glassBg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    glassBg.addColorStop(0, 'rgba(30, 56, 52, 0.72)');
    glassBg.addColorStop(0.5, 'rgba(19, 36, 33, 0.55)');
    glassBg.addColorStop(1, 'rgba(30, 56, 52, 0.76)');
    ctx.fillStyle = glassBg;
    ctx.fillRect(bx, 12, bw, h);

    // 薄荷标本防腐液 + 柔和液面弯月波
    const liquidTop = 34;
    const liqGrad = ctx.createLinearGradient(0, liquidTop, 0, h);
    liqGrad.addColorStop(0, 'rgba(45, 212, 191, 0.22)');
    liqGrad.addColorStop(1, 'rgba(13, 148, 136, 0.34)');
    ctx.fillStyle = liqGrad;
    ctx.beginPath();
    ctx.moveTo(bx, liquidTop);
    for (let x = bx; x <= bx + bw; x += 8) {
      const wy = liquidTop + Math.sin(x * 0.055 + this.bottleWavePhase) * 1.8;
      ctx.lineTo(x, wy);
    }
    ctx.lineTo(bx + bw, h);
    ctx.lineTo(bx, h);
    ctx.closePath();
    ctx.fill();

    // 物理堆叠在瓶底的真实角栓！
    for (const bp of this.bottlePlugs) {
      const half = bp.len * 0.5;
      const cos = Math.cos(bp.rot);
      const sin = Math.sin(bp.rot);
      drawCurvedSebumPlug(ctx, {
        baseX: bp.x - cos * half,
        baseY: bp.y - sin * half,
        tipX: bp.x + cos * half,
        tipY: bp.y + sin * half,
        radius: bp.radius,
        curveSign: bp.curveSign,
        curveStrength: bp.curveStrength,
        kind: bp.kind,
        alpha: 0.94,
        visualMode,
      });
    }

    // 上升的薄荷液微气泡
    for (const bb of this.bottleBubbles) {
      ctx.fillStyle = `rgba(204, 251, 241, ${bb.alpha})`;
      ctx.beginPath();
      ctx.arc(bb.x, bb.y, bb.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 瓶内玻璃竖向高光折射带
    const hlL = ctx.createLinearGradient(bx + 4, 0, bx + 16, 0);
    hlL.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
    hlL.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = hlL;
    ctx.fillRect(bx + 4, 26, 12, h - 34);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(bx + bw - 9, 28, 4, h - 38);

    // 玻璃瓶右侧黄铜毫米刻度线
    ctx.strokeStyle = 'rgba(245, 208, 138, 0.28)';
    ctx.lineWidth = 1;
    for (let y = 42; y < h - 12; y += 12) {
      const longTick = (y - 42) % 24 === 0;
      ctx.beginPath();
      ctx.moveTo(bx + bw - (longTick ? 11 : 6), y);
      ctx.lineTo(bx + bw - 2, y);
      ctx.stroke();
    }

    if (this.bottlePlugs.length === 0) {
      ctx.fillStyle = 'rgba(215, 232, 226, 0.48)';
      ctx.font = '600 11px -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('拔出角栓将落入此瓶', w * 0.5, h * 0.62);
    }
    ctx.restore();

    // 3. 玻璃瓶外描边轮廓
    traceBottle();
    ctx.strokeStyle = 'rgba(186, 230, 224, 0.42)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // 4. 顶部拉丝黄铜旋盖
    const capG = ctx.createLinearGradient(neckL - 3, 2, neckR + 3, 2);
    capG.addColorStop(0, '#8c5c20');
    capG.addColorStop(0.35, '#f5d08a');
    capG.addColorStop(0.65, '#d4a359');
    capG.addColorStop(1, '#6f4616');
    ctx.fillStyle = capG;
    ctx.beginPath();
    ctx.roundRect(neckL - 3, 2, neckW + 6, 11, [4, 4, 2, 2]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 248, 220, 0.45)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    ctx.restore();
  }
}
