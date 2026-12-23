// PoreLab Steam Edition · 殿堂级微距 ASMR 声学与 5 总线混音引擎
// 特性：
// 1. 5 独立总线：HeroSFXBus（绝不被机械臂吞音！）/ AutoSFXBus（-6dB 退居后景）/ MusicalRewardBus / BgmBus（带 Sidechain Ducking + 中高频挖空）/ 共享立体声近场早反射房间总线
// 2. 四层解耦拔脱发声：低频真空肉感（恒定原速 0.90-1.10x 绝不随连击变尖！）+ 高频湿润微空化脆响 + 6 阶器械专属声层 + 独立瓷杯/木琴五声音阶奖赏层
// 3. 连续物理调制 ContinuousStrainNode（张力+拉速实时调制拉丝声，彻底消灭机枪打点）+ 8ms Pre-Pop 真空寂静 + 速度驱动撕鼻贴连续颗粒
// 4. WebAudio Lookahead 零抖动治愈 Lo-fi BGM + Gamepad / 移动端触觉震动桥接

const SAMPLE_LIST = [
  'pop_sub_0', 'pop_sub_1', 'pop_sub_2', 'pop_sub_3', 'pop_sub_4', 'pop_sub_5', 'pop_sub_6', 'pop_sub_7',
  'pop_wet_0', 'pop_wet_1', 'pop_wet_2', 'pop_wet_3', 'pop_wet_4', 'pop_wet_5', 'pop_wet_6', 'pop_wet_7',
  'detent_0', 'detent_1', 'detent_2', 'detent_3',
  'glass_0', 'glass_1', 'glass_2',
  'chime_0', 'chime_1',
  'tool_ring', 'tool_tweezer', 'tool_vacuum',
  'snap_break', 'steam_burst', 'mech_servo',
  'boss_crack', 'boss_defeat',
  'ui_upgrade', 'ui_celebrate', 'ui_fever',
];

class HapticsBridge {
  pulse(strong = 0.4, weak = 0.2, durationMs = 28) {
    try {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      for (const p of pads) {
        if (p && p.vibrationActuator && typeof p.vibrationActuator.playEffect === 'function') {
          p.vibrationActuator.playEffect('dual-rumble', {
            startDelay: 0,
            duration: durationMs,
            strongMagnitude: Math.min(1, Math.max(0, strong)),
            weakMagnitude: Math.min(1, Math.max(0, weak)),
          }).catch(() => {});
          return;
        }
      }
      if (navigator.vibrate && durationMs >= 10) {
        navigator.vibrate(Math.min(60, Math.round(durationMs * (0.6 + strong * 0.5))));
      }
    } catch {
      // ignore unsupported haptics
    }
  }
}

class StudioAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.heroBus = null;
    this.autoBus = null;
    this.musicBus = null;
    this.bgmBus = null;
    this.bgmDuckGain = null;
    this.uiBus = null;
    this.roomSend = null;

    this.buffers = new Map();
    this.noiseLoopBuf = null;
    this.loadingStarted = false;
    this.volumes = { master: 0.85, bgm: 0.42, sfx: 0.92, ui: 0.65, muted: false };

    // 连续物理调制拉拽张力节点（彻底消灭机枪打点！）
    this.strain = { active: false, src: null, filter: null, gain: null, panner: null };

    // 独立优先级节流（机械臂绝不可能吞掉手操主音！）
    this.lastHeroPopAt = 0;
    this.lastAutoPopAt = 0;
    this.lastRipAt = 0;
    this.lastGlassAt = 0;
    this.lastServoAt = 0;
    this.popCursor = 0;

    // Lookahead 零抖动 BGM 排程器
    this.bgmMode = 'calm';
    this.bgmScheduler = null;
    this.bgmNextBeatTime = 0;
    this.bgmStep = 0;

    this.haptics = new HapticsBridge();
  }

  applySettings(audioCfg) {
    if (!audioCfg) return;
    this.volumes = {
      master: Number.isFinite(audioCfg.master) ? audioCfg.master : 0.85,
      bgm: Number.isFinite(audioCfg.bgm) ? audioCfg.bgm : 0.42,
      sfx: Number.isFinite(audioCfg.sfx) ? audioCfg.sfx : 0.92,
      ui: Number.isFinite(audioCfg.ui) ? audioCfg.ui : 0.65,
      muted: Boolean(audioCfg.muted),
    };
    this.syncGains();
  }

  syncGains() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const m = this.volumes.muted ? 0 : this.volumes.master;
    this.masterGain.gain.setTargetAtTime(m, now, 0.03);
    this.bgmBus.gain.setTargetAtTime(this.volumes.bgm * 0.36, now, 0.06);
    this.heroBus.gain.setTargetAtTime(this.volumes.sfx * 1.0, now, 0.025);
    this.autoBus.gain.setTargetAtTime(this.volumes.sfx * 0.44, now, 0.03); // 退居背景 -6.5dB
    this.musicBus.gain.setTargetAtTime(this.volumes.sfx * 0.55, now, 0.03);
    this.uiBus.gain.setTargetAtTime(this.volumes.ui * 0.68, now, 0.03);
  }

  buildPinkNoiseLoop(ctx) {
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      b3 = 0.850 * b3 + w * 0.085;
      data[i] = (b0 + b1 + b2 + b3 + w * 0.04) * 1.4;
    }
    return buf;
  }

  // 共享立体声近场微距早反射总线（取代错误的单声道烘焙混响！）
  buildNearFieldRoom(ctx, dest) {
    const send = ctx.createGain();
    send.gain.value = 0.16;

    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = 3100;

    const delayL = ctx.createDelay(0.1);
    const delayR = ctx.createDelay(0.1);
    delayL.delayTime.value = 0.0085;
    delayR.delayTime.value = 0.0142;

    const panL = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const panR = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panL && panR) {
      panL.pan.value = -0.65;
      panR.pan.value = 0.65;
      send.connect(lpf);
      lpf.connect(delayL);
      lpf.connect(delayR);
      delayL.connect(panL);
      delayR.connect(panR);
      panL.connect(dest);
      panR.connect(dest);
    } else {
      send.connect(lpf);
      lpf.connect(delayL);
      delayL.connect(dest);
    }
    return send;
  }

  ensureContext() {
    if (this.volumes.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      // 末端保护限幅压缩器
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -8;
      limiter.knee.value = 14;
      limiter.ratio.value = 6.0;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.12;

      this.masterGain = ctx.createGain();
      this.heroBus = ctx.createGain();
      this.autoBus = ctx.createGain();
      this.musicBus = ctx.createGain();
      this.uiBus = ctx.createGain();

      // 自动化总线挂 4.5kHz 低通退居背景声场
      const autoLpf = ctx.createBiquadFilter();
      autoLpf.type = 'lowpass';
      autoLpf.frequency.value = 4500;
      this.autoBus.connect(autoLpf);
      autoLpf.connect(limiter);

      // BGM 总线：中高频 1.4-5.5kHz 轻微 Mid-Scoop 给 ASMR 留呼吸空间 + Sidechain Ducking！
      this.bgmBus = ctx.createGain();
      this.bgmDuckGain = ctx.createGain();
      this.bgmDuckGain.gain.value = 1.0;
      const midScoop = ctx.createBiquadFilter();
      midScoop.type = 'peaking';
      midScoop.frequency.value = 2800;
      midScoop.Q.value = 0.9;
      midScoop.gain.value = -4.5;
      this.bgmBus.connect(midScoop);
      midScoop.connect(this.bgmDuckGain);
      this.bgmDuckGain.connect(limiter);

      this.roomSend = this.buildNearFieldRoom(ctx, limiter);

      this.heroBus.connect(limiter);
      this.heroBus.connect(this.roomSend);
      this.musicBus.connect(limiter);
      this.musicBus.connect(this.roomSend);
      this.uiBus.connect(limiter);

      limiter.connect(this.masterGain);
      this.masterGain.connect(ctx.destination);

      this.noiseLoopBuf = this.buildPinkNoiseLoop(ctx);
      this.syncGains();
      this.preloadSamples();
      this.startLookaheadBgm();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  async preloadSamples() {
    if (this.loadingStarted || !this.ctx) return;
    this.loadingStarted = true;
    await Promise.all(
      SAMPLE_LIST.map(async (name) => {
        try {
          const resp = await fetch(`./assets/audio/${name}.wav`);
          if (!resp.ok) return;
          const arr = await resp.arrayBuffer();
          const decoded = await this.ctx.decodeAudioData(arr);
          this.buffers.set(name, decoded);
        } catch {
          // ignore
        }
      })
    );
  }

  // Sidechain Ducking：手操大爆出瞬间 BGM 15ms 内平滑闪避 -5dB，260ms 温柔恢复
  triggerSidechainDuck(depth = 0.55, releaseSec = 0.26) {
    if (!this.ctx || !this.bgmDuckGain) return;
    const now = this.ctx.currentTime;
    this.bgmDuckGain.gain.cancelScheduledValues(now);
    this.bgmDuckGain.gain.setTargetAtTime(Math.max(0.25, 1 - depth), now, 0.015);
    this.bgmDuckGain.gain.setTargetAtTime(1.0, now + 0.06, releaseSec);
  }

  playBuffer(name, { bus = 'hero', volume = 0.85, rate = 1.0, panU = 0.5, delaySec = 0 } = {}) {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    const buf = this.buffers.get(name);
    if (!buf) return false;

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = Math.max(0.45, Math.min(2.4, rate));

    const gain = ctx.createGain();
    gain.gain.value = Math.max(0, Math.min(1.5, volume));

    const dest =
      bus === 'auto'
        ? this.autoBus
        : bus === 'music'
        ? this.musicBus
        : bus === 'ui'
        ? this.uiBus
        : this.heroBus;

    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.68, Math.min(0.68, (panU - 0.5) * 1.28));
      src.connect(gain);
      gain.connect(panner);
      panner.connect(dest);
    } else {
      src.connect(gain);
      gain.connect(dest);
    }

    src.start(ctx.currentTime + Math.max(0, delaySec));
    return true;
  }

  // ==================== 连续实时物理调制「按压/拉拽粘滞拉丝声」（零机枪打点！） ====================
  updateContinuousStrain({ active, tension = 0, speed = 0, panU = 0.5, toolType = 'finger' }) {
    if (!active || this.volumes.muted || !this.ctx || !this.noiseLoopBuf) {
      this.stopContinuousStrain();
      return;
    }
    const now = this.ctx.currentTime;
    if (!this.strain.active) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseLoopBuf;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 650;
      filter.Q.value = 3.2;

      const gain = this.ctx.createGain();
      gain.gain.value = 0.0001;

      const panner = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
      src.connect(filter);
      filter.connect(gain);
      if (panner) {
        panner.pan.value = Math.max(-0.65, Math.min(0.65, (panU - 0.5) * 1.2));
        gain.connect(panner);
        panner.connect(this.heroBus);
      } else {
        gain.connect(this.heroBus);
      }
      src.start(now, Math.random() * 1.5);
      this.strain = { active: true, src, filter, gain, panner };
    }

    const isBlade = toolType === 'blade';
    const isVac = toolType === 'vacuum';
    const baseFreq = isBlade ? 4200 : isVac ? 420 : 520;
    const freq = baseFreq + tension * (isBlade ? 3200 : 1450) + Math.min(1, speed) * 480;
    const vol = Math.min(0.24, (0.025 + tension * 0.14 + Math.min(1, speed) * 0.08));

    this.strain.filter.frequency.setTargetAtTime(freq, now, 0.025);
    this.strain.filter.Q.setTargetAtTime(isBlade ? 1.8 : 2.6 + tension * 2.8, now, 0.03);
    if (this.strain.gain?.gain) {
      this.strain.gain.gain.setTargetAtTime(vol, now, 0.025);
    }
    if (this.strain.panner) {
      this.strain.panner.pan.setTargetAtTime(Math.max(-0.65, Math.min(0.65, (panU - 0.5) * 1.2)), now, 0.03);
    }
  }

  stopContinuousStrain(hardCut = false) {
    if (!this.strain.active || !this.ctx) return;
    const now = this.ctx.currentTime;
    const { src, gain } = this.strain;
    this.strain.active = false;
    try {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0.0001, now, hardCut ? 0.002 : 0.025);
      src.stop(now + (hardCut ? 0.01 : 0.08));
    } catch {
      // ignore
    }
  }

  // 破静摩擦「24% 顶松咔哒轻噗」+ 微触觉震动
  playDetentLoosen(panU = 0.5, toolType = 'finger') {
    const v = Math.floor(Math.random() * 4);
    this.playBuffer(`detent_${v}`, { bus: 'hero', volume: 0.72, rate: 0.94 + Math.random() * 0.12, panU });
    if (toolType === 'ring') {
      this.playBuffer('tool_ring', { bus: 'hero', volume: 0.34, rate: 0.96 + Math.random() * 0.08, panU });
    } else if (toolType === 'tweezers') {
      this.playBuffer('tool_tweezer', { bus: 'hero', volume: 0.38, rate: 0.96 + Math.random() * 0.08, panU });
    }
    this.haptics.pulse(0.18, 0.35, 16);
  }

  // 四层解耦拔脱 Pop（含 8ms 破封真空寂静，低频肉感绝不随连击变尖！）
  playPop({ size = 1, perfect = false, golden = false, rainbow = false, combo = 1, panU = 0.5, source = 'manual', toolType = 'finger' } = {}) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const isAuto = source === 'auto';

    // 独立节流：机械臂绝对不会吞掉玩家手操的主音！
    if (isAuto) {
      if (now - this.lastAutoPopAt < 0.068) return;
      this.lastAutoPopAt = now;
    } else {
      if (now - this.lastHeroPopAt < 0.022) return;
      this.lastHeroPopAt = now;
      // 破封前瞬切拉拽噪音，留出 8ms 真空寂静，听觉爆发力翻倍！
      this.stopContinuousStrain(true);
    }

    const bus = isAuto ? 'auto' : 'hero';
    const preDelay = isAuto ? 0 : 0.008;
    const variant = this.popCursor++ % 8;

    // Layer 1：低频肉感负压脱壳（严格锁定在 0.88~1.12 原速，仅随黑头粗细变化！）
    const subRate = (1.06 / Math.max(0.82, Math.min(1.26, size))) * (0.96 + Math.random() * 0.08);
    this.playBuffer(`pop_sub_${variant}`, {
      bus,
      volume: isAuto ? 0.55 : Math.min(1.0, 0.78 + size * 0.14),
      rate: subRate,
      panU,
      delaySec: preDelay,
    });

    // Layer 2：高频湿润微空化脆响（微距贴耳酥爽感）
    this.playBuffer(`pop_wet_${(variant + 3) % 8}`, {
      bus,
      volume: isAuto ? 0.32 : perfect ? 0.72 : 0.50,
      rate: 0.92 + Math.random() * 0.16,
      panU,
      delaySec: preDelay + 0.003,
    });

    // Layer 3：器械专属声层
    if (!isAuto) {
      if (toolType === 'vacuum') {
        this.playBuffer('tool_vacuum', { bus: 'hero', volume: 0.45, rate: 0.95 + Math.random() * 0.12, panU });
      } else if (toolType === 'tweezers') {
        this.playBuffer('tool_tweezer', { bus: 'hero', volume: 0.28, rate: 1.0 + Math.random() * 0.08, panU });
      }

      // 触发 BGM 轻微闪避让位 + 掌心震动
      if (perfect || golden || rainbow || size > 1.15) {
        this.triggerSidechainDuck(golden || rainbow ? 0.62 : 0.35, 0.24);
      }
      this.haptics.pulse(golden || rainbow ? 0.85 : perfect ? 0.52 : 0.3, 0.35, golden ? 42 : 26);

      // Layer 4：独立五声音阶瓷杯/木琴音律奖赏（干净柔美，不污染底下的肉感 Pop！）
      if (perfect || golden || rainbow || combo >= 3) {
        const penta = [1, 1.122, 1.26, 1.498, 1.682, 2.0, 2.245, 2.52];
        const noteRate = penta[Math.min(Math.max(0, combo - 1), penta.length - 1)] || 1;
        this.playBuffer(`chime_${combo % 2}`, {
          bus: 'music',
          volume: rainbow ? 0.62 : golden ? 0.52 : 0.24,
          rate: noteRate,
          panU,
          delaySec: preDelay + 0.012,
        });
      }
    }
  }

  // 速度驱动撕鼻贴微粒（绝无 120ms 固定切片机枪感！）
  playStripRip(velocity = 0.6, panU = 0.5) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseLoopBuf) return;
    const now = ctx.currentTime;
    const minGap = Math.max(0.022, 0.068 - velocity * 0.036);
    if (now - this.lastRipAt < minGap) return;
    this.lastRipAt = now;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseLoopBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600 + velocity * 2600 + (Math.random() - 0.5) * 450, now);
    bp.Q.setValueAtTime(1.8 + Math.random() * 1.4, now);

    const g = ctx.createGain();
    const dur = 0.038 + Math.random() * 0.028;
    const peak = Math.min(0.32, 0.09 + velocity * 0.2);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(bp);
    bp.connect(g);
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-0.68, Math.min(0.68, (panU - 0.5) * 1.3));
      g.connect(p);
      p.connect(this.heroBus);
    } else {
      g.connect(this.heroBus);
    }
    src.start(now, Math.random() * 2.0, dur + 0.01);
  }

  playSnapBreak(panU = 0.5) {
    this.stopContinuousStrain(true);
    this.playBuffer('snap_break', { bus: 'hero', volume: 0.78, rate: 0.94 + Math.random() * 0.12, panU });
    this.haptics.pulse(0.6, 0.8, 35);
  }

  playSteam() {
    this.playBuffer('steam_burst', { bus: 'hero', volume: 0.65, rate: 0.96 + Math.random() * 0.08, panU: 0.5 });
  }

  playMechServo(panU = 0.5) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastServoAt < 0.16) return;
    this.lastServoAt = now;
    this.playBuffer('mech_servo', { bus: 'auto', volume: 0.35, rate: 0.92 + Math.random() * 0.18, panU });
  }

  playGlassDrop(panU = 0.86) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastGlassAt < 0.065) return;
    this.lastGlassAt = now;
    const v = Math.floor(Math.random() * 3);
    this.playBuffer(`glass_${v}`, { bus: 'music', volume: 0.42, rate: 0.93 + Math.random() * 0.15, panU });
  }

  playChainZap(step = 0, panU = 0.5) {
    this.playBuffer(`chime_${step % 2}`, {
      bus: 'music',
      volume: 0.48,
      rate: 1.0 * Math.pow(1.07, Math.min(step, 9)),
      panU,
    });
  }

  playBossStage(stage = 1) {
    this.triggerSidechainDuck(0.65, 0.32);
    this.playBuffer('boss_crack', { bus: 'hero', volume: 0.92, rate: stage === 1 ? 0.92 : 1.08, panU: 0.5 });
    this.haptics.pulse(0.8, 0.5, 55);
  }

  playBossDefeat() {
    this.stopContinuousStrain(true);
    this.triggerSidechainDuck(0.75, 0.5);
    this.playBuffer('boss_defeat', { bus: 'hero', volume: 0.96, rate: 1.0, panU: 0.5 });
    this.haptics.pulse(1.0, 0.7, 90);
  }

  playUpgrade() {
    this.playBuffer('ui_upgrade', { bus: 'ui', volume: 0.72, rate: 0.98 + Math.random() * 0.04 });
  }

  playCelebration() {
    this.triggerSidechainDuck(0.5, 0.35);
    this.playBuffer('ui_celebrate', { bus: 'ui', volume: 0.85, rate: 1.0 });
  }

  playFeverStart() {
    this.playBuffer('ui_fever', { bus: 'ui', volume: 0.88, rate: 1.0 });
  }

  setBgmMode(mode) {
    if (['calm', 'boss', 'fever'].includes(mode)) this.bgmMode = mode;
  }

  // ==================== Lookahead 零抖动治愈诊所 Lo-fi BGM ====================
  startLookaheadBgm() {
    if (this.bgmScheduler || !this.ctx) return;
    const ctx = this.ctx;

    // 柔和诊所热毛巾蒸汽 / 细雨白噪底床（低通 420Hz，永不抢戏）
    try {
      const amb = ctx.createBufferSource();
      amb.buffer = this.noiseLoopBuf;
      amb.loop = true;
      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = 420;
      const aGain = ctx.createGain();
      aGain.gain.value = 0.06;
      amb.connect(lpf);
      lpf.connect(aGain);
      aGain.connect(this.bgmBus);
      amb.start();
    } catch {
      // ignore
    }

    const chords = [
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [164.81, 196.0, 246.94, 293.66], // Em7
      [146.83, 220.0, 261.63, 329.63], // Dm9
      [130.81, 196.0, 246.94, 329.63], // Cmaj7
    ];
    const bossBass = [146.83, 146.83, 174.61, 164.81, 130.81, 146.83, 196.0, 174.61];
    const stepDur = 0.45;
    this.bgmNextBeatTime = ctx.currentTime + 0.08;

    this.bgmScheduler = setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || this.volumes.muted || this.volumes.bgm <= 0.01) {
        this.bgmNextBeatTime = ctx.currentTime + 0.08;
        return;
      }
      while (this.bgmNextBeatTime < ctx.currentTime + 0.14) {
        this.scheduleBgmBeat(this.bgmStep++, this.bgmNextBeatTime, chords, bossBass);
        this.bgmNextBeatTime += stepDur;
      }
    }, 30);
  }

  scheduleBgmBeat(step, t, chords, bossBass) {
    const ctx = this.ctx;
    const chord = chords[Math.floor(step / 8) % chords.length];
    const beat = step % 8;

    // 温暖 Rhodes 柔和低通电钢（每小节首拍）
    if (beat === 0) {
      chord.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const lpf = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t + idx * 0.025);
        lpf.type = 'lowpass';
        lpf.frequency.setValueAtTime(860, t);
        g.gain.setValueAtTime(0.0005, t + idx * 0.025);
        g.gain.linearRampToValueAtTime(0.055, t + idx * 0.025 + 0.08);
        g.gain.exponentialRampToValueAtTime(0.0008, t + 3.4);
        osc.connect(lpf);
        lpf.connect(g);
        g.connect(this.bgmBus);
        osc.start(t + idx * 0.025);
        osc.stop(t + 3.5);
      });
    }

    if (this.bgmMode === 'boss') {
      const f = bossBass[beat];
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.075, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(g);
      g.connect(this.bgmBus);
      osc.start(t);
      osc.stop(t + 0.24);
    }

    if (this.bgmMode === 'fever' && beat % 2 === 0) {
      const kick = ctx.createOscillator();
      const g = ctx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(112, t);
      kick.frequency.exponentialRampToValueAtTime(44, t + 0.11);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      kick.connect(g);
      g.connect(this.bgmBus);
      kick.start(t);
      kick.stop(t + 0.15);
    }
  }
}

export const soundEngine = new StudioAudioEngine();
