// PoreLab Steam Edition · 精密 5 部件 IK 显微机械臂（离地动态投影 + 真实夹头抽出 42px 再甩瓶！）

import { soundEngine } from '../audio/audioEngine.js';

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function dist(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

function solveTwoBoneIK(bx, by, tx, ty, L1, L2, bendSign = 1) {
  const dx = tx - bx;
  const dy = ty - by;
  const d = Math.max(10, Math.min(L1 + L2 - 2, Math.hypot(dx, dy)));
  const a = Math.atan2(dy, dx);
  const cosAlpha = Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)));
  const jointAngle = a + bendSign * Math.acos(cosAlpha);
  return { jx: bx + Math.cos(jointAngle) * L1, jy: by + Math.sin(jointAngle) * L1 };
}

export class AutomationSystem {
  constructor(engine) {
    this.engine = engine;
    this.arms = [];
    this.patches = [];
    this.drone = { active: false, x: 180, y: 120, angle: 0, sweepTimer: 0, beam: null };
    this.steamTimer = 0;
    this.patchTimer = 0;
    this.mechExtractCounter = 0;
  }

  reset() {
    this.arms = [];
    this.patches = [];
    this.drone.beam = null;
    this.steamTimer = 0;
    this.patchTimer = 0;
  }

  syncArmCount(count) {
    const anchors = [
      { rx: 0.99, ry: 0.16, bend: -1 },
      { rx: 0.01, ry: 0.84, bend: 1 },
      { rx: 0.99, ry: 0.84, bend: 1 },
      { rx: 0.01, ry: 0.16, bend: -1 },
    ];
    while (this.arms.length < count && this.arms.length < 4) {
      const idx = this.arms.length;
      const a = anchors[idx];
      const bx = a.rx * this.engine.width;
      const by = a.ry * this.engine.height;
      this.arms.push({
        idx,
        rx: a.rx,
        ry: a.ry,
        bend: a.bend,
        tipX: bx + (a.rx > 0.5 ? -75 : 75),
        tipY: by + (a.ry > 0.5 ? -55 : 55),
        liftZ: 1.0, // 0=紧贴皮肤，1=高悬空中（驱动动态离地阴影清晰度！）
        state: 'idle', // 'idle' | 'seeking' | 'gripping' | 'pulling' | 'returning'
        targetPoreId: null,
        timer: 0,
        pullDirX: 0,
        pullDirY: -1,
        cooldown: 0.35 + idx * 0.25,
        isCoopJob: false,
      });
    }
    if (this.arms.length > count) this.arms.length = Math.max(0, count);
  }

  update(dt, state, derived) {
    if (this.engine.isReadonly() || this.engine.strip.active) return;
    const w = this.engine.width;
    const h = this.engine.height;
    const vs = this.engine.getPoreVisualScale();

    if (derived.steamEntity) {
      this.steamTimer += dt;
      if (this.steamTimer >= 4.4) {
        this.steamTimer = 0;
        for (let i = 0; i < 4; i++) {
          this.engine.steamClouds.push({
            x: 34 + Math.random() * 52,
            y: 36 + Math.random() * 32,
            r: 32 + Math.random() * 40,
            vx: 24 + Math.random() * 22,
            vy: 14 + Math.random() * 18,
            alpha: 0.22,
          });
        }
      }
    }

    this.syncArmCount(derived.mechArms);
    const reserved = new Set(this.arms.map((a) => a.targetPoreId).filter(Boolean));
    if (this.engine.pointer.activePoreId) reserved.add(this.engine.pointer.activePoreId);
    const speed = derived.mechSpeedMult;

    for (const arm of this.arms) {
      const bx = arm.rx * w;
      const by = arm.ry * h;
      const homeX = bx + (arm.rx > 0.5 ? -66 * vs : 66 * vs);
      const homeY = by + (arm.ry > 0.5 ? -48 * vs : 48 * vs);

      if (arm.state === 'idle') {
        arm.tipX = lerp(arm.tipX, homeX, dt * 5.2);
        arm.tipY = lerp(arm.tipY, homeY, dt * 5.2);
        arm.liftZ = lerp(arm.liftZ, 1.0, dt * 6);
        arm.cooldown -= dt * speed;

        if (arm.cooldown <= 0) {
          let target = null;
          let coopJob = false;
          if (derived.coopPreLoosen) {
            target = this.engine.pores.find(
              (p) =>
                p.state === 'mature' &&
                !p.hiddenByBoss &&
                !p.coopMarked &&
                !reserved.has(p.id) &&
                (p.kind === 'golden' || p.kind === 'rainbow' || p.kind === 'twin')
            );
            if (target) coopJob = true;
          }
          if (!target) {
            let bestD = Infinity;
            for (const p of this.engine.pores) {
              if (p.state !== 'mature' || p.hiddenByBoss || reserved.has(p.id)) continue;
              if (derived.coopPreLoosen && (p.kind === 'golden' || p.kind === 'rainbow')) continue;
              const d = dist(bx, by, p.x, p.y);
              if (d < bestD) {
                bestD = d;
                target = p;
              }
            }
          }
          if (target) {
            arm.targetPoreId = target.id;
            arm.isCoopJob = coopJob;
            arm.state = 'seeking';
            arm.timer = 0;
            const dBase = Math.max(1, dist(target.x, target.y, bx, by));
            arm.pullDirX = (bx - target.x) / dBase;
            arm.pullDirY = (by - target.y) / dBase - 0.35;
            reserved.add(target.id);
          } else {
            arm.cooldown = 0.35;
          }
        }
      } else if (arm.state === 'seeking') {
        const target = this.engine.pores.find((p) => p.id === arm.targetPoreId && p.state === 'mature' && !p.hiddenByBoss);
        if (!target) {
          arm.state = 'idle';
          arm.targetPoreId = null;
          continue;
        }
        // 临界阻尼平滑逼近（取代生硬匀速直线！）
        const k = Math.min(1, dt * (6.5 + speed * 2.8));
        arm.tipX = lerp(arm.tipX, target.x, k);
        arm.tipY = lerp(arm.tipY, target.y, k);
        const d = dist(arm.tipX, arm.tipY, target.x, target.y);
        arm.liftZ = lerp(arm.liftZ, Math.min(1, d / 90), dt * 10);

        if (d <= 6 * vs) {
          arm.tipX = target.x;
          arm.tipY = target.y;
          arm.liftZ = 0;
          arm.state = 'gripping';
          arm.timer = 0;
          soundEngine.playMechServo(target.u);
        }
      } else if (arm.state === 'gripping') {
        // 下压紧咬毛孔，平滑顶松
        const target = this.engine.pores.find((p) => p.id === arm.targetPoreId && p.state === 'mature' && !p.hiddenByBoss);
        if (!target) {
          arm.state = 'idle';
          arm.targetPoreId = null;
          continue;
        }
        arm.liftZ = 0;
        arm.timer += dt * (2.8 + speed * 1.1);
        target.compress = Math.min(1, arm.timer);
        target.extrude = Math.max(target.extrude, Math.min(0.28, arm.timer * 0.3));
        target.redness = Math.min(0.75, arm.timer * 0.7);

        if (arm.timer >= 1) {
          if (arm.isCoopJob) {
            target.coopMarked = true;
            target.stictionBroken = true;
            target.extrude = 0.72;
            this.engine.ripples.push({ x: target.x, y: target.y, r: 6 * vs, maxR: 38 * vs, alpha: 0.9, color: '#fbbf24' });
            arm.state = 'returning';
            arm.targetPoreId = null;
            arm.cooldown = Math.max(0.22, 0.7 / speed);
          } else {
            arm.state = 'pulling';
            arm.timer = 0;
            target.stictionBroken = true;
          }
        }
      } else if (arm.state === 'pulling') {
        // 真正向后拉动手臂 42px 将软体角栓从孔里缓缓抽离！
        const target = this.engine.pores.find((p) => p.id === arm.targetPoreId && p.state === 'mature' && !p.hiddenByBoss);
        if (!target) {
          arm.state = 'returning';
          arm.targetPoreId = null;
          continue;
        }
        arm.timer += dt * (2.6 + speed * 1.2);
        const pullDist = Math.min(1, arm.timer) * 42 * vs;
        arm.tipX = target.x + arm.pullDirX * pullDist;
        arm.tipY = target.y + arm.pullDirY * pullDist;
        arm.liftZ = Math.min(0.55, arm.timer * 0.55);

        target.pullAngle = Math.atan2(arm.pullDirY, arm.pullDirX);
        target.extrude = Math.min(1, 0.28 + arm.timer * 0.76);
        target.tension = Math.min(0.7, arm.timer * 0.65);

        if (arm.timer >= 1) {
          this.engine.extractPore(target, {
            perfect: false,
            angle: target.pullAngle,
            source: 'auto',
            allowChain: derived.synNames.has('机械超导电网'),
          });
          this.mechExtractCounter++;
          if (derived.synNames.has('机械超导电网') && this.mechExtractCounter % 6 === 0) {
            const cand = this.engine.pores.find((p) => p.state === 'mature' && !p.isChainQueen && !p.hiddenByBoss);
            if (cand) cand.isChainQueen = true;
          }
          arm.state = 'returning';
          arm.targetPoreId = null;
          arm.cooldown = Math.max(0.2, 0.68 / speed);
        }
      } else if (arm.state === 'returning') {
        arm.tipX = lerp(arm.tipX, homeX, dt * (5.5 + speed * 1.6));
        arm.tipY = lerp(arm.tipY, homeY, dt * (5.5 + speed * 1.6));
        arm.liftZ = lerp(arm.liftZ, 1.0, dt * 7);
        if (dist(arm.tipX, arm.tipY, homeX, homeY) < 20 * vs) arm.state = 'idle';
      }
    }

    // 实体薄荷脉冲微吸小贴片
    if (derived.microPatchLv > 0) {
      this.patchTimer += dt * speed;
      const interval = Math.max(1.8, 4.8 - derived.microPatchLv * 0.48);
      if (this.patchTimer >= interval && this.patches.length < 2) {
        this.patchTimer = 0;
        const target = this.engine.pores.find(
          (p) => p.state === 'mature' && !p.hiddenByBoss && p.kind !== 'golden' && p.kind !== 'rainbow'
        );
        if (target) this.patches.push({ x: target.x, y: target.y, r: (34 + derived.microPatchLv * 4) * vs, t: 0, dur: 1.8 });
      }
    }
    for (let i = this.patches.length - 1; i >= 0; i--) {
      const pt = this.patches[i];
      pt.t += dt;
      if (pt.t >= pt.dur) {
        this.patches.splice(i, 1);
        let popped = 0;
        for (const p of this.engine.pores) {
          if (p.state !== 'mature' || p.hiddenByBoss || p.kind === 'golden' || p.kind === 'rainbow') continue;
          if (dist(p.x, p.y, pt.x, pt.y) <= pt.r && popped < 3 + derived.microPatchLv) {
            this.engine.extractPore(p, { perfect: false, angle: -Math.PI / 2, source: 'auto', allowChain: false });
            popped++;
          }
        }
        if (popped > 0) {
          this.engine.ripples.push({ x: pt.x, y: pt.y, r: pt.r * 0.45, maxR: pt.r * 1.35, alpha: 0.72, color: '#5eead4' });
          if (derived.synNames.has('无人微吸共鸣')) state.stripCharge = Math.min(100, (state.stripCharge || 0) + 6);
        }
      }
    }

    // 院线光子扫荡无人机
    this.drone.active = derived.droneLv > 0;
    if (this.drone.active) {
      this.drone.angle += dt * (0.9 + speed * 0.28);
      this.drone.x = w * (0.5 + Math.sin(this.drone.angle) * 0.34);
      this.drone.y = h * (0.45 + Math.sin(this.drone.angle * 2) * 0.22);
      this.drone.sweepTimer += dt * speed;
      if (this.drone.beam) {
        this.drone.beam.alpha -= dt * 2.4;
        if (this.drone.beam.alpha <= 0) this.drone.beam = null;
      }
      if (this.drone.sweepTimer >= Math.max(1.2, 3.3 - derived.droneLv * 0.4)) {
        this.drone.sweepTimer = 0;
        const rad = (62 + derived.droneLv * 12) * vs;
        let hitCount = 0;
        for (const p of this.engine.pores) {
          if (p.state !== 'mature' || p.hiddenByBoss || p.kind === 'rainbow') continue;
          if (dist(p.x, p.y, this.drone.x, this.drone.y) <= rad && hitCount < 5 + derived.droneLv) {
            this.engine.extractPore(p, { perfect: false, angle: -Math.PI / 2, source: 'auto', allowChain: true });
            hitCount++;
          }
        }
        this.drone.beam = { x: this.drone.x, y: this.drone.y, r: rad, alpha: 0.88 };
        if (hitCount > 0) soundEngine.playChainZap(2, this.drone.x / Math.max(1, w));
      }
    }
  }

  drawSegmentBody(ctx, x1, y1, x2, y2, w1, w2, colorA, colorB) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const ang = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate(x1, y1);
    ctx.rotate(ang);
    const g = ctx.createLinearGradient(0, -w1, 0, w1);
    g.addColorStop(0, colorA);
    g.addColorStop(0.5, colorB);
    g.addColorStop(1, '#475569');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -w1 * 0.5);
    ctx.lineTo(len, -w2 * 0.5);
    ctx.lineTo(len, w2 * 0.5);
    ctx.lineTo(0, w1 * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(4, -w1 * 0.25);
    ctx.lineTo(len - 4, -w2 * 0.25);
    ctx.stroke();
    ctx.restore();
  }

  draw(ctx, derived) {
    const w = this.engine.width;
    const h = this.engine.height;
    const vs = this.engine.getPoreVisualScale();
    const clock = this.engine.clock;

    ctx.save();

    if (derived.steamEntity) {
      ctx.save();
      ctx.translate(16, 16);
      ctx.rotate(0.58);
      const ng = ctx.createLinearGradient(0, -8, 0, 8);
      ng.addColorStop(0, '#fef3c7');
      ng.addColorStop(0.5, '#c69244');
      ng.addColorStop(1, '#784e1c');
      ctx.fillStyle = ng;
      ctx.beginPath();
      ctx.roundRect(-8, -8, 30, 16, 5);
      ctx.fill();
      ctx.restore();
    }

    for (const pt of this.patches) {
      const k = pt.t / pt.dur;
      const pulse = 1 + Math.sin(k * Math.PI * 6) * 0.06;
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = 'rgba(45, 212, 191, 0.2)';
      ctx.strokeStyle = 'rgba(153, 246, 228, 0.85)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, pt.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, pt.r * 0.72, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
      ctx.stroke();
      ctx.restore();
    }

    // 精密 5 部件骨骼机械臂 + 动态离地投影（彻底告别初中生火柴棍！）
    for (const arm of this.arms) {
      const bx = arm.rx * w;
      const by = arm.ry * h;
      const L1 = Math.max(150, w * 0.28);
      const L2 = Math.max(150, w * 0.28);
      const { jx, jy } = solveTwoBoneIK(bx, by, arm.tipX, arm.tipY, L1, L2, arm.bend);

      // 沿主光向的动态离地软投影（下探夹住毛孔时收紧变实！）
      const shOff = 4 + arm.liftZ * 14;
      ctx.strokeStyle = `rgba(48, 28, 22, ${0.24 - arm.liftZ * 0.1})`;
      ctx.lineWidth = (10 + arm.liftZ * 5) * vs;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bx + shOff * 0.6, by + shOff);
      ctx.lineTo(jx + shOff * 0.6, jy + shOff);
      ctx.lineTo(arm.tipX + shOff * 0.4, arm.tipY + shOff * 0.8);
      ctx.stroke();

      // 锥形上臂（磨砂奶油钛合金）+ 锥形前臂（精钢）
      this.drawSegmentBody(ctx, bx, by, jx, jy, 14 * vs, 10 * vs, '#f8fafc', '#cbd5e1');
      this.drawSegmentBody(ctx, jx, jy, arm.tipX, arm.tipY, 8.5 * vs, 4.5 * vs, '#e2e8f0', '#94a3b8');

      // 精细黄铜显微旋钮关节
      for (const [px, py, rad] of [
        [bx, by, 14 * vs],
        [jx, jy, 9.5 * vs],
      ]) {
        const bg = ctx.createRadialGradient(px - 2, py - 2, 1, px, py, rad);
        bg.addColorStop(0, '#fef3c7');
        bg.addColorStop(0.55, '#d4a359');
        bg.addColorStop(1, '#5a3b14');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#182522';
        ctx.beginPath();
        ctx.arc(px, py, rad * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }

      // 双瓣精密镀铬微镊爪
      const tipAng = Math.atan2(arm.tipY - jy, arm.tipX - jx);
      const closed = arm.state === 'gripping' || arm.state === 'pulling';
      const spread = closed ? 0.08 : 0.34;
      ctx.save();
      ctx.translate(arm.tipX, arm.tipY);
      ctx.rotate(tipAng);
      ctx.strokeStyle = arm.isCoopJob ? '#fbbf24' : '#e2e8f0';
      ctx.lineWidth = 2.6 * vs;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-12 * vs, -5.5 * vs);
      ctx.quadraticCurveTo(-2 * vs, -5 * vs, 7 * vs, -spread * 16 * vs);
      ctx.moveTo(-12 * vs, 5.5 * vs);
      ctx.quadraticCurveTo(-2 * vs, 5 * vs, 7 * vs, spread * 16 * vs);
      ctx.stroke();

      ctx.fillStyle = arm.isCoopJob ? '#fef08a' : '#2dd4bf';
      ctx.beginPath();
      ctx.arc(0, 0, 2.8 * vs, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (this.drone.active) {
      if (this.drone.beam) {
        const bm = this.drone.beam;
        const g = ctx.createRadialGradient(bm.x, bm.y, 4, bm.x, bm.y, bm.r);
        g.addColorStop(0, `rgba(56, 189, 248, ${0.38 * bm.alpha})`);
        g.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(bm.x, bm.y, bm.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.save();
      ctx.translate(this.drone.x, this.drone.y);
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#0ea5e9';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, 12 * vs, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.rotate(clock * 8);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 18 * vs, 0, Math.PI * 0.7);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 18 * vs, Math.PI, Math.PI * 1.7);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }
}
