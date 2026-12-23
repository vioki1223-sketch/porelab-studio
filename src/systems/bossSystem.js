// PoreLab Steam Edition · 世界观化 5 大差异化首领 + 真实平滑 S 形样条偏轨力学 + 镜筒底缘零遮挡血条

import { soundEngine } from '../audio/audioEngine.js';
import { FINAL_EXAM_BOSS, formatNum } from '../core/config.js';
import { drawCurvedSebumPlug, drawOrganicCap } from '../render/poreRenderer.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function dist(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

// 计算平滑三次贝塞尔 S 轨上的采样点
function evalCubicBezier(p0, p1, p2, p3, t) {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
}

export class BossSystem {
  constructor(engine) {
    this.engine = engine;
    this.boss = null;
    this.crater = null;
    this.lastClickAt = 0;
  }

  hasActiveBoss() {
    return Boolean(this.boss);
  }

  getProgressPct() {
    if (!this.boss) return 0;
    return Math.min(100, Math.round((this.boss.progress / this.boss.maxHp) * 100));
  }

  getActiveHint() {
    if (!this.boss) return '';
    const b = this.boss;
    const m = this.getCurrentMechanic();
    if (m === 'breathing') {
      return b.breathOpen ? '舒张金环已开：按住稳稳破壳（3x 推进）' : '皮肤绷紧回弹期：先松手 1 秒防弹退';
    }
    if (m === 'spath') {
      return b.sTension > 65 ? '偏离流光轨！放慢稳回金色弧线' : '按住沿金色贝塞尔流光轨匀速牵引长龙';
    }
    if (m === 'volcano') {
      return b.pressure > 62 ? '高压红警！点击周边冰蓝晶簇泄压降温' : '安全冰镇绿窗！趁机全力拔出白玉巨栓';
    }
    if (m === 'twin_alt') {
      return b.activeSide === -1 ? '双极交替：先牵引亮起的左侧巨头' : '双极交替：切至亮起的右侧巨头';
    }
    if (m === 'seal_break') {
      const left = b.seals.filter((s) => !s.broken).length;
      return left > 0 ? `先点碎周边 ${left} 处琥珀晶裂封膜节点` : '封膜掀开！一口气拽出史诗巨无霸';
    }
    return b.mechanicHint;
  }

  getCurrentMechanic() {
    if (!this.boss) return '';
    if (this.boss.mechanic !== 'final_exam') return this.boss.mechanic;
    const ratio = this.boss.progress / this.boss.maxHp;
    if (ratio < 0.20) return 'breathing';
    if (ratio < 0.40) return 'volcano';
    if (ratio < 0.60) return 'seal_break';
    if (ratio < 0.80) return 'twin_alt';
    return 'spath';
  }

  getPullPower(derived) {
    return Math.pow(Math.max(0.6, derived.squeezeSpeed), 0.48) * derived.bossPowerMult;
  }

  buildSPathCurve(cx, cy, vs) {
    return {
      p0: { x: cx, y: cy },
      p1: { x: cx + 98 * vs, y: cy - 34 * vs },
      p2: { x: cx - 96 * vs, y: cy - 92 * vs },
      p3: { x: cx + 32 * vs, y: cy - 148 * vs },
    };
  }

  buildVolcanoValves(vs) {
    const rad = 84 * vs;
    return [0, 1, 2].map((i) => {
      const a = -Math.PI * 0.85 + i * Math.PI * 0.85;
      return { dx: Math.cos(a) * rad, dy: Math.sin(a) * rad, cd: 0 };
    });
  }

  buildSealAnchors(vs) {
    const rad = 64 * vs;
    return [0, 1, 2, 3].map((i) => {
      const a = Math.PI * 0.25 + i * (Math.PI / 2);
      return { dx: Math.cos(a) * rad, dy: Math.sin(a) * rad, broken: false };
    });
  }

  spawnZoneBoss(spentCharge = 15, isFinalExam = false) {
    if (this.boss || this.engine.strip.active) return { spawned: false, bossName: '' };
    const state = this.engine.callbacks.getState();
    const derived = this.engine.callbacks.getDerived();
    const zone = derived.zone;
    const cfg = isFinalExam ? FINAL_EXAM_BOSS : zone.boss;
    const tier = isFinalExam ? 0 : state.bossTierByZone?.[zone.id] || 0;

    const u = cfg.u;
    const v = cfg.v;
    const pos = this.engine.uvToCanvas(u, v);
    const vs = this.engine.getPoreVisualScale();

    for (const p of this.engine.pores) {
      if (dist(p.x, p.y, pos.x, pos.y) <= 46 * vs) p.hiddenByBoss = true;
    }

    const prestigeScale = 1 + Math.min(2.2, (state.prestigeCount || 0) * 0.22);
    const maxHp = Math.round(cfg.hp * Math.pow(1.32, tier) * (isFinalExam ? 1 : prestigeScale));
    const lengthMm = Number((cfg.lengthMm * (1 + tier * 0.14) * derived.lengthMult).toFixed(1));

    this.crater = null;
    this.boss = {
      isFinalExam,
      id: cfg.id,
      name: !isFinalExam && tier > 0 ? `${cfg.name} Lv.${tier + 1}` : cfg.name,
      mechanic: cfg.mechanic,
      mechanicTitle: cfg.mechanicTitle,
      mechanicHint: cfg.mechanicHint,
      zoneId: isFinalExam ? 'final_exam' : zone.id,
      tier,
      spentCharge,
      u,
      v,
      x: pos.x,
      y: pos.y,
      radius: isFinalExam ? 23 : 20,
      maxHp,
      progress: 0,
      stage: 0,
      lengthMm,
      pullAngle: -Math.PI / 2,
      wobble: 0,
      entryT: 0,
      redness: 0.35,
      beingPulled: false,
      flashT: 0,

      breathPhase: 0,
      breathOpen: true,

      sCurve: this.buildSPathCurve(pos.x, pos.y, vs),
      sCursorT: 0.18,
      sTension: 0,

      pressure: 24,
      coolWindowTimer: 0,
      valves: this.buildVolcanoValves(vs),

      activeSide: -1,
      sideSubProgress: 0,

      seals: this.buildSealAnchors(vs),
      finalExamPhaseIdx: 0,
    };

    soundEngine.setBgmMode('boss');
    soundEngine.playBossStage(1);
    this.engine.addDirectionalKick(0, -1, 5.5);
    this.engine.ripples.push({
      x: pos.x,
      y: pos.y,
      r: 14 * vs,
      maxR: 96 * vs,
      alpha: 0.88,
      color: isFinalExam ? '#f59e0b' : '#fb7185',
    });

    return { spawned: true, bossName: this.boss.name, mechanicTitle: cfg.mechanicTitle };
  }

  remapFromUV() {
    const vs = this.engine.getPoreVisualScale();
    if (this.boss) {
      const p = this.engine.uvToCanvas(this.boss.u, this.boss.v);
      this.boss.x = p.x;
      this.boss.y = p.y;
      this.boss.sCurve = this.buildSPathCurve(p.x, p.y, vs);
      this.boss.valves = this.boss.valves.map((v, i) => ({ ...this.buildVolcanoValves(vs)[i], cd: v.cd }));
      this.boss.seals = this.boss.seals.map((s, i) => ({ ...this.buildSealAnchors(vs)[i], broken: s.broken }));
    }
    if (this.crater) {
      const cp = this.engine.uvToCanvas(this.crater.u, this.crater.v);
      this.crater.x = cp.x;
      this.crater.y = cp.y;
    }
  }

  clearSilent() {
    this.boss = null;
    this.crater = null;
    soundEngine.setBgmMode('calm');
  }

  isPointInteracting(x, y) {
    if (!this.boss) return false;
    const b = this.boss;
    const vs = this.engine.getPoreVisualScale();
    const m = this.getCurrentMechanic();

    if (m === 'volcano') {
      for (const v of b.valves) {
        if (dist(x, y, b.x + v.dx, b.y + v.dy) <= 32 * vs) return true;
      }
    }
    if (m === 'seal_break') {
      for (const s of b.seals) {
        if (!s.broken && dist(x, y, b.x + s.dx, b.y + s.dy) <= 34 * vs) return true;
      }
    }
    if (m === 'spath') {
      const pt = evalCubicBezier(b.sCurve.p0, b.sCurve.p1, b.sCurve.p2, b.sCurve.p3, b.sCursorT);
      if (dist(x, y, pt.x, pt.y) <= 44 * vs) return true;
    }
    return dist(x, y, b.x, b.y) <= Math.max(46, 62 * vs);
  }

  handlePointerDown(x, y, derived) {
    if (!this.boss) return false;
    const b = this.boss;
    const vs = this.engine.getPoreVisualScale();
    const m = this.getCurrentMechanic();

    if (m === 'volcano') {
      for (const v of b.valves) {
        if (v.cd <= 0 && dist(x, y, b.x + v.dx, b.y + v.dy) <= 32 * vs) {
          v.cd = 4.0;
          b.pressure = Math.max(0, b.pressure - 48);
          b.coolWindowTimer = 4.6;
          soundEngine.playSteam();
          this.engine.spawnMist(b.x + v.dx, b.y + v.dy, '#7dd3fc', 9);
          return true;
        }
      }
    }

    if (m === 'seal_break') {
      for (const s of b.seals) {
        if (!s.broken && dist(x, y, b.x + s.dx, b.y + s.dy) <= 34 * vs) {
          this.breakSealAnchor(s);
          return true;
        }
      }
      if (b.seals.some((s) => !s.broken) && dist(x, y, b.x, b.y) <= 56 * vs) {
        soundEngine.playSnapBreak(b.u);
        this.engine.addDirectionalKick(0, 1, 3.0);
        return true;
      }
    }

    if (!this.isPointInteracting(x, y)) return false;

    this.engine.pointer.pullingBoss = true;
    const now = performance.now();
    if (now - this.lastClickAt >= 65) {
      this.lastClickAt = now;
      const angle = dist(b.x, b.y, x, y) > 4 ? Math.atan2(y - b.y, x - b.x) : -Math.PI / 2;
      this.applyMechanicInteraction(x, y, 12 * this.getPullPower(derived), angle, 'click', derived);
    } else {
      // 绝不静默吞输入：给极轻微触觉震颤与闷压声
      soundEngine.playDetentLoosen(b.u, derived.tool.cursorType);
    }
    return true;
  }

  handlePointerMove(x, y, moveD, derived) {
    if (!this.boss) return false;
    const b = this.boss;
    const vs = this.engine.getPoreVisualScale();
    const m = this.getCurrentMechanic();

    if (m === 'seal_break' && this.engine.pointer.down) {
      for (const s of b.seals) {
        if (!s.broken && dist(x, y, b.x + s.dx, b.y + s.dy) <= 30 * vs) this.breakSealAnchor(s);
      }
    }
    if (m === 'volcano' && this.engine.pointer.down) {
      for (const v of b.valves) {
        if (v.cd <= 0 && dist(x, y, b.x + v.dx, b.y + v.dy) <= 28 * vs) {
          v.cd = 4.0;
          b.pressure = Math.max(0, b.pressure - 48);
          b.coolWindowTimer = 4.6;
          soundEngine.playSteam();
          this.engine.spawnMist(b.x + v.dx, b.y + v.dy, '#7dd3fc', 7);
        }
      }
    }

    if (!this.engine.pointer.down || !this.engine.pointer.pullingBoss) return false;

    const power = this.getPullPower(derived);
    const angle = dist(b.x, b.y, x, y) > 6 ? Math.atan2(y - b.y, x - b.x) : b.pullAngle;

    if (m === 'spath') {
      // 真实平滑三次样条偏轨力学（废除隐藏 dragBudget 与死折线！）
      const targetPt = evalCubicBezier(b.sCurve.p0, b.sCurve.p1, b.sCurve.p2, b.sCurve.p3, b.sCursorT);
      const offTrack = dist(x, y, targetPt.x, targetPt.y);
      const maxCorridor = 42 * vs;

      if (offTrack <= maxCorridor) {
        // 精准贴合流光轨！张力回落，平滑推进长龙
        b.sTension = Math.max(0, b.sTension - 14 * (moveD / 30 + 0.08));
        b.sCursorT += 0.042;
        if (b.sCursorT > 0.96) b.sCursorT = 0.16;
        const stepGain = Math.min(10, moveD * 0.24) * power;
        this.advanceProgress(stepGain, Math.atan2(targetPt.y - b.y, targetPt.x - b.x));
      } else {
        // 偏离轨道或猛甩：实时拉高张力红条 + 产生阻力卡滞！
        b.sTension = Math.min(100, b.sTension + Math.min(16, (offTrack - maxCorridor) * 0.14 + moveD * 0.12));
        if (b.sTension >= 98) {
          b.sTension = 35;
          b.progress = Math.max(this.getStageFloor(), b.progress - b.maxHp * 0.1);
          soundEngine.playSnapBreak(b.u);
          this.engine.addDirectionalKick(0, 1, 5.0);
        }
      }
      return true;
    }

    if (moveD > 1.2) {
      // 物理阻尼软限速而非隐藏预算吞输入
      const dampedStep = Math.min(8.5, Math.sqrt(moveD) * 1.45) * power;
      this.applyMechanicInteraction(x, y, dampedStep, angle, 'drag', derived);
    }
    return true;
  }

  breakSealAnchor(seal) {
    const b = this.boss;
    if (!b || seal.broken) return;
    seal.broken = true;
    const vs = this.engine.getPoreVisualScale();
    const sx = b.x + seal.dx;
    const sy = b.y + seal.dy;
    soundEngine.playBossStage(1);
    this.engine.addDirectionalKick(Math.cos(Math.atan2(sy - b.y, sx - b.x)), Math.sin(Math.atan2(sy - b.y, sx - b.x)), 4.5);
    this.engine.spawnMist(sx, sy, '#fbbf24', 10);
    this.engine.ripples.push({ x: sx, y: sy, r: 8 * vs, maxR: 52 * vs, alpha: 0.9, color: '#f59e0b' });
    this.advanceProgress(b.maxHp * 0.08, Math.atan2(sy - b.y, sx - b.x));
  }

  applyMechanicInteraction(x, y, rawAmount, angle, mode, derived) {
    const b = this.boss;
    if (!b || rawAmount <= 0) return;
    const m = this.getCurrentMechanic();

    if (m === 'breathing') {
      if (b.breathOpen) {
        this.advanceProgress(rawAmount * 1.9, angle);
      } else {
        b.progress = Math.max(this.getStageFloor(), b.progress - rawAmount * 0.3);
        if (mode === 'click') {
          soundEngine.playSnapBreak(b.u);
          this.engine.addDirectionalKick(0, 1, 2.8);
        }
      }
      return;
    }

    if (m === 'volcano') {
      const inSafe = b.coolWindowTimer > 0 || b.pressure < 65;
      b.pressure = clamp(b.pressure + (b.coolWindowTimer > 0 ? 4.0 : 10.5), 0, 100);
      if (b.pressure >= 100) {
        b.pressure = 30;
        b.progress = Math.max(this.getStageFloor(), b.progress - b.maxHp * 0.12);
        soundEngine.playSnapBreak(b.u);
        this.engine.addDirectionalKick(0, 1, 6.0);
        this.engine.spawnMist(b.x, b.y, '#fb7185', 12);
        return;
      }
      this.advanceProgress(rawAmount * (inSafe ? 1.55 : 0.45), angle);
      return;
    }

    if (m === 'twin_alt') {
      const clickSide = x < b.x ? -1 : 1;
      if (clickSide === b.activeSide) {
        const gain = rawAmount * 1.45;
        b.sideSubProgress += gain;
        this.advanceProgress(gain, angle);
        if (b.sideSubProgress >= b.maxHp * 0.17) {
          b.sideSubProgress = 0;
          b.activeSide *= -1;
          soundEngine.playChainZap(3, b.u);
        }
      } else if (mode === 'click') {
        soundEngine.playSnapBreak(b.u);
      }
      return;
    }

    if (m === 'seal_break') {
      if (b.seals.some((s) => !s.broken)) return;
      this.advanceProgress(rawAmount * 1.55, angle);
      return;
    }

    this.advanceProgress(rawAmount * 1.15, angle);
  }

  getStageFloor() {
    if (!this.boss) return 0;
    const b = this.boss;
    if (b.isFinalExam) return Math.floor(b.progress / b.maxHp / 0.2) * 0.2 * b.maxHp;
    return b.stage === 2 ? b.maxHp * 0.66 : b.stage === 1 ? b.maxHp * 0.33 : 0;
  }

  applyExternalDamage(amount, angle = -Math.PI / 2) {
    if (!this.boss || amount <= 0) return;
    this.advanceProgress(amount, angle);
  }

  advanceProgress(amount, angle = null) {
    const b = this.boss;
    if (!b || amount <= 0) return;

    b.progress = clamp(b.progress + Math.min(amount, b.maxHp * 0.3), 0, b.maxHp);
    if (angle !== null) b.pullAngle = angle;
    b.beingPulled = true;
    b.redness = clamp(0.4 + (b.progress / b.maxHp) * 0.58, 0, 1);

    const ratio = b.progress / b.maxHp;
    const vs = this.engine.getPoreVisualScale();
    const derived = this.engine.callbacks.getDerived();

    const triggerBreak = (stageNum) => {
      b.flashT = 1;
      soundEngine.playBossStage(stageNum);
      this.engine.triggerLocalHitstop(0.045, 0.1, 1.028);
      this.engine.addDirectionalKick(Math.cos(b.pullAngle), Math.sin(b.pullAngle), 6.2);
      this.engine.ripples.push({ x: b.x, y: b.y, r: 16 * vs, maxR: 88 * vs, alpha: 0.92, color: '#f59e0b' });
      if (derived.synNames.has('越战越勇超频') && this.engine.callbacks.onTriggerBonusFever) {
        this.engine.callbacks.onTriggerBonusFever(6);
      }
    };

    if (b.isFinalExam) {
      const nextPhase = Math.min(4, Math.floor(ratio / 0.2));
      if (nextPhase > b.finalExamPhaseIdx) {
        b.finalExamPhaseIdx = nextPhase;
        if (nextPhase === 2) b.seals.forEach((s) => (s.broken = false));
        triggerBreak(2);
      }
    } else {
      if (b.stage < 1 && ratio >= 0.33) {
        b.stage = 1;
        triggerBreak(1);
      }
      if (b.stage < 2 && ratio >= 0.66) {
        b.stage = 2;
        triggerBreak(2);
      }
    }

    if (b.progress >= b.maxHp) {
      this.defeatBoss();
    }
  }

  defeatBoss() {
    const b = this.boss;
    if (!b) return;
    this.boss = null;
    this.engine.pointer.pullingBoss = false;
    this.engine.pores = this.engine.pores.filter((p) => !p.hiddenByBoss);

    const vs = this.engine.getPoreVisualScale();
    this.engine.triggerLocalHitstop(0.095, 0.06, 1.04);
    this.engine.addDirectionalKick(Math.cos(b.pullAngle), Math.sin(b.pullAngle), 10.5);
    soundEngine.setBgmMode('calm');
    soundEngine.playBossDefeat();

    this.engine.skinRecoils.push({
      u: b.u,
      v: b.v,
      radiusUv: clamp((b.radius * 2.5 * vs) / Math.max(1, this.engine.height), 0.05, 0.16),
      phase: 0,
      speed: 1.0,
      blush: 0.72,
    });

    this.crater = { u: b.u, v: b.v, x: b.x, y: b.y, radius: b.radius * 1.15, timer: 2.2, maxTimer: 2.2 };

    this.engine.ripples.push(
      { x: b.x, y: b.y, r: 18 * vs, maxR: 145 * vs, alpha: 0.96, color: '#f59e0b' },
      { x: b.x, y: b.y, r: 10 * vs, maxR: 104 * vs, alpha: 0.9, color: '#2dd4bf' }
    );
    this.engine.spawnMist(b.x, b.y, '#fbbf24', 18);
    this.engine.spawnSparkle(b.x, b.y, 1.8);

    // 发射巨王角栓飞入右侧玻璃标本瓶！
    this.engine.launchPlugToBottle({
      x: b.x,
      y: b.y,
      radius: 14 * vs,
      len: 120 * vs,
      kind: b.isFinalExam ? 'rainbow' : 'golden',
      curveSign: 1,
      curveStrength: 0.5,
    });

    const res = this.engine.callbacks.onBossDefeated
      ? this.engine.callbacks.onBossDefeated({
          bossName: b.name,
          lengthMm: b.lengthMm,
          zoneId: b.zoneId,
          tier: b.tier,
          isFinalExam: b.isFinalExam,
        })
      : { reward: 0, coresGained: 1 };

    this.engine.pushFloatingText({
      x: b.x,
      y: b.y - 34 * vs,
      text: `+${formatNum(res.reward)}`,
      sub: `${b.lengthMm.toFixed(1)} mm · +${res.coresGained} 角栓核`,
      color: '#fef08a',
      scale: 1.32,
      maxLife: 1.6,
    });
  }

  update(dt, derived) {
    if (this.crater) {
      this.crater.timer -= dt;
      if (this.crater.timer <= 0) this.crater = null;
    }
    if (!this.boss) return;

    const b = this.boss;
    const m = this.getCurrentMechanic();
    const power = this.getPullPower(derived);

    b.entryT = Math.min(1, b.entryT + dt * 3.5);
    b.wobble += dt * (b.beingPulled ? 32 : 4.5);
    b.flashT = Math.max(0, b.flashT - dt * 3.0);

    b.breathPhase = (b.breathPhase + dt) % 3.4;
    b.breathOpen = b.breathPhase < 2.2;

    if (b.coolWindowTimer > 0) b.coolWindowTimer = Math.max(0, b.coolWindowTimer - dt);
    for (const v of b.valves) if (v.cd > 0) v.cd = Math.max(0, v.cd - dt);
    if (m === 'volcano' && !b.beingPulled) b.pressure = Math.max(15, b.pressure - dt * 10);
    if (m === 'spath' && !b.beingPulled) b.sTension = Math.max(0, b.sTension - dt * 18);

    if (!this.engine.isReadonly() && this.engine.pointer.down && this.engine.pointer.pullingBoss) {
      soundEngine.updateContinuousStrain({
        active: true,
        tension: clamp(b.progress / b.maxHp, 0.2, 0.98),
        speed: 0.7,
        panU: b.u,
        toolType: derived.tool.cursorType,
      });
      if (m === 'breathing' && b.breathOpen) this.advanceProgress(28 * power * dt);
      else if (m === 'volcano') {
        b.pressure = clamp(b.pressure + (b.coolWindowTimer > 0 ? 5.0 : 17) * dt, 0, 100);
        if (b.pressure < 99) this.advanceProgress(24 * power * dt);
      } else if (m === 'seal_break' && !b.seals.some((s) => !s.broken)) {
        this.advanceProgress(32 * power * dt);
      } else if (m === 'twin_alt') {
        const side = this.engine.pointer.x < b.x ? -1 : 1;
        if (side === b.activeSide) {
          this.applyMechanicInteraction(this.engine.pointer.x, this.engine.pointer.y, 24 * power * dt, b.pullAngle, 'hold', derived);
        }
      } else if (m !== 'spath') {
        this.advanceProgress(24 * power * dt);
      }
    } else if (this.boss) {
      b.beingPulled = false;
      if (derived.synNames.has('机械臂协同牵引') && derived.mechArms > 0) {
        this.advanceProgress(5.5 * power * dt);
      } else {
        const floor = this.getStageFloor();
        if (b.progress > floor) b.progress = Math.max(floor, b.progress - 9.5 * (1 + b.tier * 0.1) * dt);
      }
      b.redness = Math.max(0.32, b.redness - dt * 0.45);
    }
  }

  drawCrater(ctx) {
    const c = this.crater;
    if (!c) return;
    const vs = this.engine.getPoreVisualScale();
    const fade = clamp(c.timer / c.maxTimer, 0, 1);
    const r = c.radius * vs * Math.pow(fade, 0.7);
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    const pit = ctx.createRadialGradient(c.x, c.y, r * 0.1, c.x, c.y, r);
    pit.addColorStop(0, `rgba(170, 118, 102, ${0.52 * fade})`);
    pit.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = pit;
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 世界空间中的首领本体与有机机制演出（完全无 PPT 文字圆球！）
  drawWorld(ctx, visualMode) {
    const b = this.boss;
    if (!b) return;
    const vs = this.engine.getPoreVisualScale();
    const ratio = clamp(b.progress / b.maxHp, 0, 1);
    const scale = 0.5 + 0.5 * b.entryT;
    const r = b.radius * vs * scale;
    const m = this.getCurrentMechanic();
    const clock = this.engine.clock;

    ctx.save();

    if (m === 'breathing') {
      const open = b.breathOpen;
      const breathR = r * (open ? 2.15 + Math.sin(clock * 6) * 0.14 : 1.5);
      const glow = ctx.createRadialGradient(b.x, b.y, r * 1.1, b.x, b.y, breathR * 1.18);
      glow.addColorStop(0, open ? 'rgba(245, 208, 138, 0)' : 'rgba(244, 63, 94, 0)');
      glow.addColorStop(0.75, open ? 'rgba(245, 208, 138, 0.32)' : 'rgba(244, 63, 94, 0.28)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(b.x, b.y, breathR * 1.18, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = open ? 'rgba(245, 208, 138, 0.92)' : 'rgba(244, 63, 94, 0.85)';
      ctx.lineWidth = open ? 3.2 : 2.4;
      ctx.beginPath();
      ctx.arc(b.x, b.y, breathR, 0, Math.PI * 2);
      ctx.stroke();
    } else if (m === 'spath') {
      // 平滑金色贝塞尔流光轨 + 流动光粒 + 脉冲聚焦准星（彻底干掉折线和「拉这」黑体圆球！）
      const { p0, p1, p2, p3 } = b.sCurve;
      ctx.strokeStyle = b.sTension > 60 ? 'rgba(244, 63, 94, 0.65)' : 'rgba(245, 208, 138, 0.58)';
      ctx.lineWidth = 6 * vs;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.bezierCurveTo(p1.x, p1.y, p2.x, p2.y, p3.x, p3.y);
      ctx.stroke();

      // 沿贝塞尔轨道流动的微光粒子
      for (let i = 0; i < 6; i++) {
        const ft = (clock * 0.48 + i / 6) % 1;
        const fp = evalCubicBezier(p0, p1, p2, p3, ft);
        ctx.fillStyle = 'rgba(255, 250, 230, 0.82)';
        ctx.beginPath();
        ctx.arc(fp.x, fp.y, 2.6 * vs, 0, Math.PI * 2);
        ctx.fill();
      }

      // 目标聚焦脉冲光环（优雅光学准星，零文字）
      const tgt = evalCubicBezier(p0, p1, p2, p3, b.sCursorT);
      const pulse = 1 + Math.sin(clock * 8) * 0.14;
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(tgt.x, tgt.y, 14 * vs * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(254, 240, 138, 0.45)';
      ctx.beginPath();
      ctx.arc(tgt.x, tgt.y, 6 * vs, 0, Math.PI * 2);
      ctx.fill();
    } else if (m === 'volcano') {
      // 3 处冰蓝棱面冷凝晶簇（取代写着 `❄阀` 的圆球！）
      for (const v of b.valves) {
        const vx = b.x + v.dx;
        const vy = b.y + v.dy;
        const ready = v.cd <= 0;
        ctx.save();
        ctx.translate(vx, vy);
        ctx.rotate(clock * (ready ? 0.6 : 0.1));
        ctx.fillStyle = ready ? 'rgba(125, 211, 252, 0.85)' : 'rgba(148, 163, 184, 0.35)';
        ctx.strokeStyle = ready ? '#e0f2fe' : 'rgba(255, 255, 255, 0.25)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          const rad = (k % 2 === 0 ? 17 : 10) * vs;
          if (k === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
          else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        if (!ready) {
          ctx.strokeStyle = '#7dd3fc';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(0, 0, 20 * vs, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - v.cd / 4.0));
          ctx.stroke();
        }
        ctx.restore();
      }
    } else if (m === 'seal_break') {
      // 半透明琥珀脆壳 + 4 枚发光晶裂棱钻（取代写着 `破` 的黄球！）
      const intact = b.seals.filter((s) => !s.broken);
      if (intact.length > 0) {
        const shellG = ctx.createRadialGradient(b.x - 6, b.y - 6, 4, b.x, b.y, r * 2.3);
        shellG.addColorStop(0, 'rgba(254, 243, 199, 0.32)');
        shellG.addColorStop(0.7, 'rgba(245, 158, 11, 0.18)');
        shellG.addColorStop(1, 'rgba(180, 83, 9, 0.36)');
        ctx.fillStyle = shellG;
        ctx.beginPath();
        ctx.arc(b.x, b.y, r * 2.3, 0, Math.PI * 2);
        ctx.fill();

        for (const s of intact) {
          const sx = b.x + s.dx;
          const sy = b.y + s.dy;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(Math.PI / 4 + Math.sin(clock * 5) * 0.08);
          ctx.fillStyle = '#fbbf24';
          ctx.strokeStyle = '#fffbeb';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(-10 * vs, -10 * vs, 20 * vs, 20 * vs, 4);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // 嵌入式弹性巨孔（multiply 融合）
    const holeR = r * (1.16 + ratio * 0.24);
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = 'rgba(148, 92, 74, 0.72)';
    ctx.beginPath();
    ctx.ellipse(b.x, b.y, holeR, holeR * 0.88, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const shake = b.beingPulled ? Math.sin(b.wobble) * (2.2 + ratio * 3.8) * vs : Math.sin(b.wobble) * 0.9 * vs;
    if (m === 'twin_alt') {
      for (const side of [-1, 1]) {
        const isActive = side === b.activeSide;
        const bx = b.x + side * 14 * vs;
        const exposed = (18 + ratio * 72) * vs;
        const ang = -Math.PI / 2 + side * 0.42;
        drawCurvedSebumPlug(ctx, {
          baseX: bx,
          baseY: b.y,
          tipX: bx + Math.cos(ang) * exposed + (isActive ? shake : 0),
          tipY: b.y + Math.sin(ang) * exposed,
          radius: r * 0.62,
          curveSign: side,
          curveStrength: 0.4,
          kind: isActive ? 'golden' : 'deep',
          visualMode,
        });
        if (isActive) {
          ctx.strokeStyle = '#2dd4bf';
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.arc(bx + Math.cos(ang) * exposed, b.y + Math.sin(ang) * exposed, 16 * vs, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    } else if (ratio > 0.04) {
      const exposedLen = Math.max(16 * vs, ratio * 116 * vs);
      const tipX = b.x + Math.cos(b.pullAngle) * exposedLen + Math.cos(b.pullAngle + Math.PI / 2) * shake;
      const tipY = b.y + Math.sin(b.pullAngle) * exposedLen + Math.sin(b.pullAngle + Math.PI / 2) * shake;
      drawCurvedSebumPlug(ctx, {
        baseX: b.x,
        baseY: b.y,
        tipX,
        tipY,
        radius: r * (0.86 + ratio * 0.14),
        curveSign: 1,
        curveStrength: 0.48,
        kind: b.isFinalExam ? 'rainbow' : ratio >= 0.66 ? 'golden' : 'deep',
        visualMode,
      });
    } else {
      drawOrganicCap(ctx, b.x + shake * 0.3, b.y, r * 0.98, b.isFinalExam ? 'rainbow' : 'deep', 1.2, false, visualMode);
    }

    if (b.flashT > 0.05) {
      ctx.fillStyle = `rgba(254, 240, 138, ${b.flashT * 0.48})`;
      ctx.beginPath();
      ctx.arc(b.x, b.y, r * 1.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 屏幕空间固定底缘 HUD（完全脱离震屏与鼻头区域，零遮挡！）
  drawScreenHud(ctx) {
    const b = this.boss;
    if (!b) return;
    const ratio = clamp(b.progress / b.maxHp, 0, 1);
    const m = this.getCurrentMechanic();
    const w = this.engine.width;
    const h = this.engine.height;

    const barW = Math.min(w - 56, 360);
    const boxW = barW + 28;
    const hasSubBar = m === 'volcano' || m === 'spath';
    const boxH = hasSubBar ? 58 : 44;
    const boxX = (w - boxW) * 0.5;
    const boxY = h - boxH - 12;

    ctx.save();
    ctx.fillStyle = 'rgba(15, 25, 23, 0.88)';
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(212, 163, 89, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#fef3c7';
    ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${b.name} · ${b.mechanicTitle}`, boxX + 14, boxY + 18);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#2dd4bf';
    ctx.fillText(`${Math.round(ratio * 100)}%`, boxX + boxW - 14, boxY + 18);

    const bx = boxX + 14;
    const by = boxY + 26;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.roundRect(bx, by, barW, 8, 4);
    ctx.fill();

    const grad = ctx.createLinearGradient(bx, by, bx + barW, by);
    grad.addColorStop(0, '#f59e0b');
    grad.addColorStop(1, '#fb7185');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(bx, by, Math.max(4, barW * ratio), 8, 4);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    if (b.isFinalExam) {
      for (let k = 1; k <= 4; k++) ctx.fillRect(bx + barW * k * 0.2, by - 1, 1.5, 10);
    } else {
      ctx.fillRect(bx + barW * 0.33, by - 1, 1.5, 10);
      ctx.fillRect(bx + barW * 0.66, by - 1, 1.5, 10);
    }

    if (hasSubBar) {
      const sy = by + 14;
      const val = m === 'volcano' ? b.pressure : b.sTension;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.beginPath();
      ctx.roundRect(bx, sy, barW, 6, 3);
      ctx.fill();
      ctx.fillStyle = m === 'volcano' && b.coolWindowTimer > 0 ? '#38bdf8' : val > 62 ? '#f43f5e' : '#2dd4bf';
      ctx.beginPath();
      ctx.roundRect(bx, sy, Math.max(3, barW * (val / 100)), 6, 3);
      ctx.fill();
    }
    ctx.restore();
  }
}
