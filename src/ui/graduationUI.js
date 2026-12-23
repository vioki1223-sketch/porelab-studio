// PoreLab Steam Edition · 顾客水光前后蜕变卡 + 第五幕终局毕业演出 + Canvas 一键导出荣誉证书 PNG

import { soundEngine } from '../audio/audioEngine.js';
import { ACHIEVEMENTS, formatDuration, formatLength, formatNum } from '../core/config.js';
import { getDerivedStats } from '../core/economy.js';

export function showClientGlowCard(containerEl, { order, rewardEssence, coreReward }) {
  if (!containerEl || !order) return;
  containerEl.innerHTML = `
    <div class="glow-card-sheet">
      <div class="glow-card-badge">净颜急诊完工 · 暗沉草莓肌 → 水煮蛋瓷肌</div>
      <div class="glow-compare">
        <div class="glow-pane before">
          <div class="glow-frame">
            <img src="${order.portrait}" alt="${order.client}" />
            <svg class="glow-overlay-svg" viewBox="0 0 84 84" aria-hidden="true">
              <radialGradient id="dullHaze" cx="50%" cy="54%" r="48%">
                <stop offset="0%" stop-color="rgba(128,82,66,0.34)" />
                <stop offset="100%" stop-color="rgba(40,28,24,0.18)" />
              </radialGradient>
              <rect width="84" height="84" fill="url(#dullHaze)" />
              <g fill="rgba(74,46,36,0.72)">
                <circle cx="38" cy="48" r="1.4" /><circle cx="43" cy="49" r="1.6" />
                <circle cx="46" cy="46" r="1.3" /><circle cx="41" cy="52" r="1.5" />
                <circle cx="36" cy="51" r="1.2" /><circle cx="45" cy="52" r="1.3" />
                <circle cx="42" cy="45" r="1.2" /><circle cx="39" cy="55" r="1.1" />
              </g>
            </svg>
          </div>
          <span>护理前 · ${order.traitName}</span>
        </div>
        <div class="glow-arrow">→</div>
        <div class="glow-pane after">
          <div class="glow-frame">
            <img src="${order.portrait}" alt="${order.client}" />
            <svg class="glow-overlay-svg" viewBox="0 0 84 84" aria-hidden="true">
              <radialGradient id="porcelainGlow" cx="46%" cy="42%" r="52%">
                <stop offset="0%" stop-color="rgba(255,252,240,0.28)" />
                <stop offset="70%" stop-color="rgba(94,234,212,0.10)" />
                <stop offset="100%" stop-color="rgba(255,255,255,0)" />
              </radialGradient>
              <rect width="84" height="84" fill="url(#porcelainGlow)" />
              <path d="M66 14l1.8 5.2L73 21l-5.2 1.8L66 28l-1.8-5.2L59 21l5.2-1.8z" fill="#fef08a" />
              <path d="M18 58l1.2 3.4L23 62.6l-3.8 1.2L18 67l-1.2-3.2L13 62.6l3.8-1.2z" fill="#99f6e4" />
            </svg>
          </div>
          <span>水煮蛋透亮瓷肌</span>
        </div>
      </div>
      <p class="glow-quote">「${order.happyQuote || '哇！皮肤通透得像剥壳鸡蛋！'}」</p>
      <div class="glow-rewards">
        <span>+${formatNum(rewardEssence)} 清爽精华</span>
        <span class="gold">+${coreReward} 黄金角栓核</span>
      </div>
    </div>
  `;
  containerEl.classList.remove('hidden');
  clearTimeout(containerEl._hideTimer);
  containerEl._hideTimer = setTimeout(() => {
    containerEl.classList.add('hidden');
  }, 3200);
}

export class GraduationUI {
  constructor(overlayEl, callbacks) {
    this.overlay = overlayEl;
    this.callbacks = callbacks;
    this.overlay.querySelector('#btn-grad-close')?.addEventListener('click', () => this.close());
    this.overlay.querySelector('#btn-grad-endless')?.addEventListener('click', () => {
      const state = this.callbacks.getState();
      state.endlessMode = true;
      this.close();
      this.callbacks.onEnterEndless?.();
    });
    this.overlay.querySelector('#btn-grad-export')?.addEventListener('click', () => this.exportCertificatePng());
  }

  open() {
    const state = this.callbacks.getState();
    const derived = getDerivedStats(state);
    soundEngine.playCelebration();

    const achDone = Object.keys(state.unlockedAchievements || {}).length;
    const titleTag =
      derived.activeSerumSyns.length >= 2
        ? `「${derived.activeSerumSyns[0].name} · 大宗师」`
        : '「水煮蛋肌 · 微距净颜大宗师」';

    const body = this.overlay.querySelector('#grad-stats-grid');
    if (body) {
      body.innerHTML = `
        <div class="grad-stat"><span>通关总耗时</span><strong>${formatDuration(state.graduatedAtPlaySec || state.playTimeSec)}</strong></div>
        <div class="grad-stat"><span>累计拔出角栓</span><strong>${formatNum(state.stats.totalPulled)} 颗</strong></div>
        <div class="grad-stat"><span>角栓总长度</span><strong>${formatLength(state.stats.totalLengthMm)}</strong></div>
        <div class="grad-stat"><span>最长单根纪录</span><strong>${state.stats.maxLengthMm.toFixed(1)} mm</strong></div>
        <div class="grad-stat"><span>讨伐镇区首领</span><strong>${state.stats.bossesDefeated} 次</strong></div>
        <div class="grad-stat"><span>Steam 成就进度</span><strong>${achDone} / ${ACHIEVEMENTS.length}</strong></div>
      `;
    }
    const titleEl = this.overlay.querySelector('#grad-master-title');
    if (titleEl) titleEl.textContent = titleTag;

    this.overlay.classList.remove('hidden');
  }

  close() {
    this.overlay.classList.add('hidden');
  }

  exportCertificatePng() {
    const state = this.callbacks.getState();
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 540;
    const ctx = canvas.getContext('2d');

    // 暖松石与香槟金高级毕业荣誉证书排版
    const bg = ctx.createLinearGradient(0, 0, 960, 540);
    bg.addColorStop(0, '#13201d');
    bg.addColorStop(1, '#1d322d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 960, 540);

    ctx.strokeStyle = '#d4a359';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, 912, 492);
    ctx.strokeStyle = 'rgba(212, 163, 89, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(36, 36, 888, 468);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f5d08a';
    ctx.font = '700 18px sans-serif';
    ctx.fillText('PORELAB STUDIO · STEAM MASTER CERTIFICATE', 480, 92);

    ctx.fillStyle = '#fdf8f0';
    ctx.font = '800 40px "Microsoft YaHei", sans-serif';
    ctx.fillText('水煮蛋肌 · 净颜工坊大宗师档案', 480, 152);

    ctx.fillStyle = '#5eead4';
    ctx.font = '700 20px "Microsoft YaHei", sans-serif';
    ctx.fillText('已完美通关第五幕「千年终焉巨核总决战」', 480, 198);

    const rows = [
      ['通关耗时', formatDuration(state.graduatedAtPlaySec || state.playTimeSec)],
      ['累计拔出', `${formatNum(state.stats.totalPulled)} 颗`],
      ['累计总长', formatLength(state.stats.totalLengthMm)],
      ['最长单根', `${state.stats.maxLengthMm.toFixed(1)} mm`],
      ['讨伐首领', `${state.stats.bossesDefeated} 只`],
      ['成就解锁', `${Object.keys(state.unlockedAchievements || {}).length} / ${ACHIEVEMENTS.length}`],
    ];

    rows.forEach(([k, v], i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const x = 180 + col * 300;
      const y = 278 + row * 104;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.beginPath();
      ctx.roundRect(x - 120, y - 34, 240, 76, 12);
      ctx.fill();
      ctx.fillStyle = '#9db5ad';
      ctx.font = '600 15px "Microsoft YaHei", sans-serif';
      ctx.fillText(k, x, y - 8);
      ctx.fillStyle = '#fef3c7';
      ctx.font = '800 26px "Microsoft YaHei", sans-serif';
      ctx.fillText(v, x, y + 26);
    });

    ctx.fillStyle = 'rgba(245, 208, 138, 0.72)';
    ctx.font = '600 14px sans-serif';
    ctx.fillText(`PoreLab Studio · ${new Date().toLocaleDateString('zh-CN')}`, 480, 488);

    const link = document.createElement('a');
    link.download = `PoreLab_Master_Certificate_${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    this.callbacks.onToast?.('大师毕业档案 PNG 已保存，快去社区晒出你的战绩吧！');
  }
}
