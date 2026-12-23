// PoreLab Steam Edition · 微距标本陈列馆（第二循环核心：6->18 发光玻璃展台 + 12 羁绊套装 + 基因培育室）

import { soundEngine } from '../audio/audioEngine.js';
import { MUSEUM_SYNERGIES, SPECIMEN_SPECIES, ZONES } from '../core/config.js';
import { getDerivedStats } from '../core/economy.js';
import { drawCurvedSebumPlug } from '../render/poreRenderer.js';
import { ICONS } from './icons.js';

export class MuseumUI {
  constructor(overlayEl, callbacks) {
    this.overlay = overlayEl;
    this.callbacks = callbacks;
    this.isOpen = false;
    this.bindControls();
  }

  bindControls() {
    this.overlay.querySelector('#btn-museum-close')?.addEventListener('click', () => this.close());
    this.overlay.querySelector('#btn-museum-auto')?.addEventListener('click', () => this.autoCurateBest());
  }

  open() {
    this.isOpen = true;
    this.overlay.classList.remove('hidden');
    this.render();
  }

  close() {
    this.isOpen = false;
    this.overlay.classList.add('hidden');
  }

  // 一键智能策展：优先凑齐 5 位不同镇区首领 + 虹彩/黄金/双生/超长极品标本
  autoCurateBest() {
    const state = this.callbacks.getState();
    const derived = getDerivedStats(state);
    if (!derived.unlockMuseum || derived.museumSlots <= 0) return;

    const picks = [];
    const seenBoss = new Set();
    for (const sp of state.specimenVault) {
      if (sp.bossZoneId && !seenBoss.has(sp.bossZoneId) && picks.length < derived.museumSlots) {
        seenBoss.add(sp.bossZoneId);
        picks.push(sp.uid);
      }
    }

    const score = (sp) =>
      (sp.kind === 'boss' ? 9000 : sp.kind === 'rainbow' ? 7500 : sp.kind === 'golden' ? 4500 : sp.kind === 'twin' ? 2800 : 800) +
      (sp.lengthMm || 0) * 65 +
      (sp.perfect ? 300 : 0);

    const rest = state.specimenVault
      .filter((sp) => !picks.includes(sp.uid))
      .sort((a, b) => score(b) - score(a));

    for (const sp of rest) {
      if (picks.length >= derived.museumSlots) break;
      picks.push(sp.uid);
    }

    state.museumDisplay = picks;
    soundEngine.playCelebration();
    this.callbacks.onMutate?.();
    this.render();
  }

  toggleSpecimenOnDisplay(uid) {
    const state = this.callbacks.getState();
    const derived = getDerivedStats(state);
    const idx = state.museumDisplay.indexOf(uid);
    if (idx >= 0) {
      state.museumDisplay.splice(idx, 1);
      soundEngine.playGlassDrop(0.5);
    } else {
      if (state.museumDisplay.length >= derived.museumSlots) {
        this.callbacks.onToast?.(`当前展台已满（${derived.museumSlots} 格），请先点击撤下某件藏品或去星图西枝扩建！`);
        return;
      }
      state.museumDisplay.push(uid);
      soundEngine.playGlassDrop(0.75);
    }
    this.callbacks.onMutate?.();
    this.render();
  }

  drawMiniSpecimen(canvas, sp, visualMode) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const len = Math.min(h * 0.66, 20 + (sp.lengthMm || 2) * 1.15);
    drawCurvedSebumPlug(ctx, {
      baseX: w * 0.5,
      baseY: h * 0.84,
      tipX: w * 0.5 + (sp.curveSign || 1) * 6,
      tipY: h * 0.84 - len,
      radius: Math.min(11, Math.max(4.5, (sp.radius || 6) * 0.85)),
      curveSign: sp.curveSign || 1,
      curveStrength: sp.curveStrength || 0.45,
      kind: sp.kind === 'boss' ? 'golden' : sp.kind,
      visualMode,
    });
  }

  render() {
    if (!this.isOpen) return;
    const state = this.callbacks.getState();
    const derived = getDerivedStats(state);
    const lockedBanner = this.overlay.querySelector('#museum-locked');
    const bodyEl = this.overlay.querySelector('#museum-body');

    if (!derived.unlockMuseum) {
      lockedBanner?.classList.remove('hidden');
      bodyEl?.classList.add('hidden');
      return;
    }
    lockedBanner?.classList.add('hidden');
    bodyEl?.classList.remove('hidden');

    const summaryEl = this.overlay.querySelector('#museum-summary');
    if (summaryEl) {
      summaryEl.textContent = `展台 ${derived.museum.items.length}/${derived.museumSlots} 格 · 激活羁绊 ${derived.museum.activeSynergies.length}/${MUSEUM_SYNERGIES.length} 套 · 陈列馆总乘区 ${derived.museumBucketMult.toFixed(2)}x`;
    }

    // 1. 渲染玻璃展台槽位
    const pedGrid = this.overlay.querySelector('#museum-pedestals');
    if (pedGrid) {
      pedGrid.innerHTML = '';
      for (let i = 0; i < derived.museumSlots; i++) {
        const sp = derived.museum.items[i];
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `pedestal-slot ${sp ? `filled kind-${sp.kind}` : 'empty'}`;
        if (sp) {
          const spInfo = SPECIMEN_SPECIES.find((s) => s.id === sp.kind);
          const bossBadge = sp.bossZoneId
            ? `<span class="ped-boss-tag">${ZONES.find((z) => z.id === sp.bossZoneId)?.shortName || '首领'}</span>`
            : '';
          card.innerHTML = `
            ${bossBadge}
            <canvas class="ped-canvas" width="90" height="72"></canvas>
            <div class="ped-name">${sp.bossName || spInfo?.name || sp.kind}</div>
            <div class="ped-meta">${sp.lengthMm.toFixed(1)} mm ${sp.perfect ? '· 整根' : ''}</div>
          `;
          this.drawMiniSpecimen(card.querySelector('canvas'), sp, state.visualMode);
          card.addEventListener('click', () => this.toggleSpecimenOnDisplay(sp.uid));
        } else {
          card.innerHTML = `<span class="ped-empty-plus">＋</span><span class="ped-meta">展台 #${i + 1}</span>`;
        }
        pedGrid.appendChild(card);
      }
    }

    // 2. 渲染 12 套馆藏羁绊
    const synList = this.overlay.querySelector('#museum-synergies');
    if (synList) {
      const activeIds = new Set(derived.museum.activeSynergies.map((s) => s.id));
      synList.innerHTML = MUSEUM_SYNERGIES.map((syn) => {
        const on = activeIds.has(syn.id);
        return `
          <div class="museum-syn-row ${on ? 'active' : ''}">
            <div class="museum-syn-top">
              <strong>${on ? '✦ ' : ''}${syn.name}</strong>
              <span class="museum-syn-status">${on ? '生效中' : '未达成'}</span>
            </div>
            <div class="museum-syn-req">${syn.reqText}</div>
            <div class="museum-syn-bonus">${syn.bonusText}</div>
          </div>
        `;
      }).join('');
    }

    // 3. 基因诱变定向培育室
    const geneBox = this.overlay.querySelector('#museum-gene-lab');
    if (geneBox) {
      if (!derived.unlockGeneLab) {
        geneBox.innerHTML = `<div class="gene-locked">${ICONS.gene} 在研发星图西枝解锁「角栓基因诱变培育室」后，可定向提升双生 / 黄金 / 虹彩突变概率。</div>`;
      } else {
        const opts = [
          { id: '', label: '自然均衡培育' },
          { id: 'twin', label: '定向：一孔双生 (+6%)' },
          { id: 'golden', label: '定向：黄金琥珀 (+3.5%)' },
          { id: 'rainbow', label: '定向：虹彩奇珍 (+2.5%)' },
        ];
        geneBox.innerHTML = `
          <div class="gene-title">${ICONS.gene} 基因诱变定向培育槽</div>
          <div class="gene-opts">
            ${opts
              .map(
                (o) =>
                  `<button type="button" class="gene-btn ${state.geneTargetSpecies === o.id ? 'active' : ''}" data-gene="${o.id}">${o.label}</button>`
              )
              .join('')}
          </div>
        `;
        geneBox.querySelectorAll('[data-gene]').forEach((btn) => {
          btn.addEventListener('click', () => {
            state.geneTargetSpecies = btn.getAttribute('data-gene') || '';
            soundEngine.playUpgrade();
            this.callbacks.onMutate?.();
            this.render();
          });
        });
      }
    }

    // 4. 渲染标本仓库（点击即上展台/撤下）
    const vaultGrid = this.overlay.querySelector('#museum-vault');
    if (vaultGrid) {
      const displaySet = new Set(state.museumDisplay);
      vaultGrid.innerHTML = '';
      if (state.specimenVault.length === 0) {
        vaultGrid.innerHTML = `<div class="vault-empty">继续拔出较长或稀有角栓，精品标本会自动收入此馆库！</div>`;
      } else {
        for (const sp of state.specimenVault) {
          const onStage = displaySet.has(sp.uid);
          const spInfo = SPECIMEN_SPECIES.find((s) => s.id === sp.kind);
          const item = document.createElement('button');
          item.type = 'button';
          item.className = `vault-item ${onStage ? 'on-stage' : ''} kind-${sp.kind}`;
          item.innerHTML = `
            <canvas width="56" height="46"></canvas>
            <div class="vault-info">
              <strong>${sp.bossName || spInfo?.name || sp.kind}</strong>
              <span>${sp.lengthMm.toFixed(1)} mm ${onStage ? '· 已布展' : '· 点击上台'}</span>
            </div>
          `;
          this.drawMiniSpecimen(item.querySelector('canvas'), sp, state.visualMode);
          item.addEventListener('click', () => this.toggleSpecimenOnDisplay(sp.uid));
          vaultGrid.appendChild(item);
        }
      }
    }
  }
}
