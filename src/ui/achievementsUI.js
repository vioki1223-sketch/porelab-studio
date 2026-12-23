// PoreLab Steam Edition · 诊区与首领病历夹 + 35 项 Steam 成就图鉴弹窗

import { soundEngine } from '../audio/audioEngine.js';
import { ACHIEVEMENTS, SPECIMEN_SPECIES, ZONES, formatNum, getZoneUnlockCost } from '../core/config.js';
import { getDerivedStats } from '../core/economy.js';
import { ICONS } from './icons.js';

export class ArchiveModalUI {
  constructor({ zonesOverlay, achievementsOverlay }, callbacks) {
    this.zonesOverlay = zonesOverlay;
    this.achOverlay = achievementsOverlay;
    this.callbacks = callbacks;

    this.zonesOverlay?.querySelector('#btn-zones-close')?.addEventListener('click', () => this.closeAll());
    this.achOverlay?.querySelector('#btn-ach-close')?.addEventListener('click', () => this.closeAll());
  }

  openZones() {
    this.closeAll();
    this.renderZones();
    this.zonesOverlay?.classList.remove('hidden');
  }

  openAchievements() {
    this.closeAll();
    this.renderAchievements();
    this.achOverlay?.classList.remove('hidden');
  }

  closeAll() {
    this.zonesOverlay?.classList.add('hidden');
    this.achOverlay?.classList.add('hidden');
  }

  renderZones() {
    const list = this.zonesOverlay?.querySelector('#zones-dossier-list');
    if (!list) return;
    const state = this.callbacks.getState();
    const derived = getDerivedStats(state);
    const isDemo = Boolean(window.__PORELAB_DEMO_MODE__);

    list.innerHTML = '';
    for (const z of ZONES) {
      const unlocked = Boolean(state.unlockedZones[z.id]);
      const active = state.currentZoneId === z.id;
      const cost = getZoneUnlockCost(z, derived.zoneDiscount);
      const canBuy = !unlocked && state.essence >= cost;
      const bossWins = state.bossTierByZone?.[z.id] || 0;
      const demoLocked = isDemo && z.id !== 'nose_tip';

      const card = document.createElement('div');
      card.className = `zone-dossier-card ${active ? 'active' : ''}`;
      card.innerHTML = `
        <div class="zone-dossier-thumb">
          <img src="${z.image}" alt="${z.name}" />
          <span class="zone-mult-pill">${z.multiplier}x 收益</span>
        </div>
        <div class="zone-dossier-info">
          <div class="zone-dossier-head">
            <h3>${z.name}</h3>
            <span class="zone-trait-pill">${z.zoneTrait}</span>
          </div>
          <p>${z.desc}</p>
          <div class="zone-boss-line">
            <strong>镇区首领：${z.boss.name}</strong>（${z.boss.mechanicTitle} · 已讨伐 ${bossWins} 次）
          </div>
        </div>
        <div class="zone-dossier-act">
          <button type="button" class="action-btn ${active ? 'secondary' : 'primary'}" ${
            active || demoLocked || (!unlocked && !canBuy) ? 'disabled' : ''
          }>
            ${demoLocked ? '正式版解锁' : active ? '护理中' : unlocked ? '切换至此' : `解锁 ${formatNum(cost)}`}
          </button>
        </div>
      `;

      const btn = card.querySelector('button');
      if (!active && !demoLocked) {
        btn.addEventListener('click', () => {
          this.callbacks.onSelectZone?.(z);
          this.closeAll();
        });
      }
      list.appendChild(card);
    }

    // 第五幕终极净颜总决战入口横幅
    const apexCard = document.createElement('div');
    apexCard.className = `zone-dossier-card final-exam-card ${derived.canStartFinalExam ? 'ready' : ''}`;
    apexCard.innerHTML = `
      <div class="zone-dossier-info">
        <div class="zone-dossier-head">
          <h3>第五幕终局 · 千年终焉巨核（五连机制总决战）</h3>
          <span class="zone-trait-pill">${state.graduated ? '已通关毕业' : derived.canStartFinalExam ? '就绪可战！' : '终局锁定'}</span>
        </div>
        <p>集齐陈列馆「五王镇馆圣坛」（${new Set(derived.museum.items.filter((i) => i.bossZoneId).map((i) => i.bossZoneId)).size}/5 王）并在迷雾星图顶部点亮「净颜真谛」即可迎战 128mm 终焉巨核！</p>
      </div>
      <div class="zone-dossier-act">
        <button type="button" class="action-btn gold-btn" id="btn-launch-final-exam" ${derived.canStartFinalExam ? '' : 'disabled'}>
          ${state.graduated ? '再次挑战总决战' : '开启净颜总决战'}
        </button>
      </div>
    `;
    apexCard.querySelector('#btn-launch-final-exam')?.addEventListener('click', () => {
      this.closeAll();
      this.callbacks.onLaunchFinalExam?.();
    });
    list.appendChild(apexCard);
  }

  renderAchievements() {
    const state = this.callbacks.getState();
    const doneCount = Object.keys(state.unlockedAchievements || {}).length;
    const summaryEl = this.achOverlay?.querySelector('#ach-summary');
    if (summaryEl) {
      summaryEl.textContent = `已解锁 ${doneCount} / ${ACHIEVEMENTS.length} 项 Steam 成就（每项永久提供 +4% 全工坊增益）`;
    }

    const grid = this.achOverlay?.querySelector('#ach-grid');
    if (grid) {
      grid.innerHTML = ACHIEVEMENTS.map((a) => {
        const done = Boolean(state.unlockedAchievements?.[a.id]);
        return `
          <div class="ach-card ${done ? 'done' : 'locked'}">
            <span class="ach-badge-icon">${done ? ICONS.trophy : ICONS.sparkle}</span>
            <div class="ach-info">
              <strong>${a.name}</strong>
              <p>${a.desc}</p>
            </div>
            <span class="ach-status">${done ? '已解锁' : '未达成'}</span>
          </div>
        `;
      }).join('');
    }

    const codexGrid = this.achOverlay?.querySelector('#ach-codex-grid');
    if (codexGrid) {
      const tierLabels = ['普通', '巨型', '传说'];
      codexGrid.innerHTML = SPECIMEN_SPECIES.map((sp) => {
        const best = state.codexMaxMm?.[sp.id] || 0;
        const pills = sp.tiers
          .map((t, i) => `<span class="codex-pill ${best >= t ? 'done' : ''}">${tierLabels[i]} ≥${t}mm</span>`)
          .join('');
        return `
          <div class="codex-mini-card">
            <div class="codex-mini-head">
              <span class="codex-dot" style="background:${sp.color}"></span>
              <strong>${sp.name}</strong>
              <span>${best > 0 ? `${best.toFixed(1)} mm` : '未发现'}</span>
            </div>
            <div class="codex-mini-pills">${pills}</div>
          </div>
        `;
      }).join('');
    }

    soundEngine.playUpgrade();
  }
}
