// PoreLab Steam Edition · 全屏可拖拽缩放「战争迷雾研发星图科技树」+ Buy x1/x10/Max + 流派连携抽屉

import { soundEngine } from '../audio/audioEngine.js';
import {
  CORE_OVERCLOCK,
  SERUM_BUILDS,
  SERUM_SYNERGIES,
  STAR_NODES,
  formatNum,
  getCoreOverclockCost,
  getStarNodeCost,
} from '../core/config.js';
import {
  calcStarNodeBuyPlan,
  getDerivedStats,
  isStarNodeUnlockedForBuy,
  isStarNodeVisible,
} from '../core/economy.js';
import { buyCoreOverclock, buyStarNode, unlockOrToggleSerum } from '../core/state.js';
import { ICONS, getStarNodeSvg } from './icons.js';

const BRANCH_COLORS = {
  core: '#f5d08a',
  craft: '#2dd4bf',
  mech: '#38bdf8',
  burst: '#fb7185',
  clinic: '#a78bfa',
  stardust: '#fbbf24',
};

const BRANCH_NAMES = {
  core: '起源核心',
  craft: '北 · 精密手法枝',
  mech: '东 · 实体机械军团',
  burst: '南 · 核爆鼻贴流派',
  clinic: '西 · 陈列与基因培育',
  stardust: '外环 · 星尘升维树',
};

export class StarMapUI {
  constructor(overlayEl, callbacks) {
    this.overlay = overlayEl;
    this.callbacks = callbacks;
    this.viewport = overlayEl.querySelector('#starmap-viewport');
    this.world = overlayEl.querySelector('#starmap-world');
    this.svg = overlayEl.querySelector('#starmap-links');
    this.nodesLayer = overlayEl.querySelector('#starmap-nodes');
    this.inspector = overlayEl.querySelector('#starmap-inspector');
    this.drawerSerums = overlayEl.querySelector('#starmap-serums-drawer');

    this.panX = 0;
    this.panY = -12;
    this.scale = 0.90;
    this.dragging = false;
    this.dragStart = { x: 0, y: 0, px: 0, py: 0 };
    this.selectedNodeId = 'n_origin';
    this.isOpen = false;
    this.activeSubView = 'tree'; // 'tree' | 'serums'

    this.bindControls();
  }

  bindControls() {
    const vp = this.viewport;
    if (!vp) return;

    vp.addEventListener('pointerdown', (e) => {
      // 严禁拦截星图节点、检视面板按钮或缩放工具栏的点击事件！
      if (e.target.closest('.star-node, .starmap-inspector, .starmap-zoom-tools')) return;
      this.dragging = true;
      this.dragStart = { x: e.clientX, y: e.clientY, px: this.panX, py: this.panY };
      vp.setPointerCapture?.(e.pointerId);
    });

    vp.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      this.panX = this.dragStart.px + (e.clientX - this.dragStart.x);
      this.panY = this.dragStart.py + (e.clientY - this.dragStart.y);
      this.applyTransform();
    });

    const stopDrag = () => {
      this.dragging = false;
    };
    vp.addEventListener('pointerup', stopDrag);
    vp.addEventListener('pointercancel', stopDrag);

    vp.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.12 : 0.89;
        this.scale = Math.max(0.42, Math.min(1.55, this.scale * factor));
        this.applyTransform();
      },
      { passive: false }
    );

    this.overlay.querySelector('#btn-starmap-close')?.addEventListener('click', () => this.close());
    this.overlay.querySelector('#btn-starmap-center')?.addEventListener('click', () => {
      this.panX = 0;
      this.panY = -12;
      this.scale = 0.90;
      this.applyTransform();
    });
    this.overlay.querySelector('#btn-starmap-zoom-in')?.addEventListener('click', () => {
      this.scale = Math.min(1.55, this.scale * 1.18);
      this.applyTransform();
    });
    this.overlay.querySelector('#btn-starmap-zoom-out')?.addEventListener('click', () => {
      this.scale = Math.max(0.42, this.scale * 0.85);
      this.applyTransform();
    });

    this.overlay.querySelectorAll('[data-buymode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const state = this.callbacks.getState();
        state.buyMode = btn.getAttribute('data-buymode') || '1';
        soundEngine.playUpgrade();
        this.render();
        this.callbacks.onMutate?.();
      });
    });

    this.overlay.querySelectorAll('[data-starview]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeSubView = btn.getAttribute('data-starview') || 'tree';
        this.render();
      });
    });

    this.overlay.querySelector('#btn-starmap-prestige')?.addEventListener('click', () => {
      this.close();
      this.callbacks.onOpenPrestige?.();
    });
  }

  open(subView = 'tree') {
    this.activeSubView = subView;
    this.isOpen = true;
    this.overlay.classList.remove('hidden');
    this.applyTransform();
    this.render();
  }

  close() {
    this.isOpen = false;
    this.overlay.classList.add('hidden');
  }

  applyTransform() {
    if (!this.world) return;
    this.world.style.transform = `translate(${this.panX}px, ${this.panY}px) scale(${this.scale})`;
  }

  countAffordableNodes(state) {
    let count = 0;
    for (const node of STAR_NODES) {
      const lv = state.starLevels?.[node.id] || 0;
      if (lv >= node.maxLevel) continue;
      if (!isStarNodeUnlockedForBuy(node, state)) continue;
      const budget = node.currency === 'stardust' ? state.stardust : state.essence;
      if (budget >= getStarNodeCost(node, lv)) count++;
    }
    return count;
  }

  // 高频差量更新（每 100ms 安全调用，绝不重建 DOM 破坏按钮点击！）
  updateFastCounters() {
    if (!this.isOpen) return;
    const state = this.callbacks.getState();
    const derived = getDerivedStats(state);

    const essEl = this.overlay.querySelector('#sm-essence');
    const sdEl = this.overlay.querySelector('#sm-stardust');
    const coreEl = this.overlay.querySelector('#sm-cores');
    if (essEl) essEl.textContent = formatNum(state.essence);
    if (sdEl) sdEl.textContent = formatNum(state.stardust);
    if (coreEl) coreEl.textContent = formatNum(state.bossCores);

    const pBtn = this.overlay.querySelector('#btn-starmap-prestige');
    if (pBtn) {
      pBtn.disabled = derived.pendingStardust <= 0;
      pBtn.textContent =
        derived.pendingStardust > 0
          ? `✦ 细胞大焕新 (+${formatNum(derived.pendingStardust)} 星尘)`
          : `大焕新门槛 ${formatNum(derived.nextStardustAt)}`;
    }

    if (this.activeSubView !== 'tree') return;

    this.nodesLayer?.querySelectorAll('.star-node').forEach((btn) => {
      const id = btn.dataset.nodeId;
      const node = STAR_NODES.find((n) => n.id === id);
      if (!node) return;
      const lv = state.starLevels?.[node.id] || 0;
      const maxed = lv >= node.maxLevel;
      const canBuyReq = isStarNodeUnlockedForBuy(node, state);
      const budget = node.currency === 'stardust' ? state.stardust : state.essence;
      const affordable = !maxed && canBuyReq && budget >= getStarNodeCost(node, lv);
      btn.classList.toggle('affordable', affordable);
    });

    const buyBtn = this.inspector?.querySelector('#btn-sm-buy');
    if (buyBtn) {
      const node = STAR_NODES.find((n) => n.id === this.selectedNodeId);
      if (node) {
        const lv = state.starLevels?.[node.id] || 0;
        const budget = node.currency === 'stardust' ? state.stardust : state.essence;
        const plan = calcStarNodeBuyPlan(node, lv, budget, state.buyMode || '1');
        buyBtn.disabled = !plan.affordable;
      }
    }
  }

  render() {
    if (!this.isOpen) return;
    const state = this.callbacks.getState();
    const derived = getDerivedStats(state);

    // 同步顶部货币与 Buy x1/x10/Max 按钮态
    const essEl = this.overlay.querySelector('#sm-essence');
    const sdEl = this.overlay.querySelector('#sm-stardust');
    const coreEl = this.overlay.querySelector('#sm-cores');
    if (essEl) essEl.textContent = formatNum(state.essence);
    if (sdEl) sdEl.textContent = formatNum(state.stardust);
    if (coreEl) coreEl.textContent = formatNum(state.bossCores);

    this.overlay.querySelectorAll('[data-buymode]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-buymode') === (state.buyMode || '1'));
    });

    this.overlay.querySelectorAll('[data-starview]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-starview') === this.activeSubView);
    });

    const pBtn = this.overlay.querySelector('#btn-starmap-prestige');
    if (pBtn) {
      pBtn.disabled = derived.pendingStardust <= 0;
      pBtn.textContent =
        derived.pendingStardust > 0
          ? `✦ 细胞大焕新 (+${formatNum(derived.pendingStardust)} 星尘)`
          : `大焕新门槛 ${formatNum(derived.nextStardustAt)}`;
    }

    const showSerums = this.activeSubView === 'serums';
    this.viewport?.classList.toggle('hidden', showSerums);
    this.inspector?.classList.toggle('hidden', showSerums);
    this.drawerSerums?.classList.toggle('hidden', !showSerums);

    if (showSerums) {
      this.renderSerumsPanel(state, derived);
      return;
    }

    this.renderGraph(state, derived);
    this.renderInspector(state, derived);
  }

  renderGraph(state) {
    const CX = 720;
    const CY = 680;
    const nodeById = new Map(STAR_NODES.map((n) => [n.id, n]));

    // 1. 绘制发光星脉连线（仅绘制至少一端已揭开迷雾的连线）
    let svgHtml = '';
    for (const node of STAR_NODES) {
      const visible = isStarNodeVisible(node, state);
      if (!visible) continue;
      const lv = state.starLevels?.[node.id] || 0;
      for (const reqId of node.requires || []) {
        const parent = nodeById.get(reqId);
        if (!parent) continue;
        const pLv = state.starLevels?.[reqId] || 0;
        const lit = lv > 0 && pLv > 0;
        const ready = pLv > 0 && lv === 0;
        const color = lit ? BRANCH_COLORS[node.branch] || '#2dd4bf' : ready ? 'rgba(245, 208, 138, 0.45)' : 'rgba(148, 163, 184, 0.2)';
        svgHtml += `<line x1="${CX + parent.x}" y1="${CY + parent.y}" x2="${CX + node.x}" y2="${CY + node.y}" stroke="${color}" stroke-width="${lit ? 3.2 : 2}" stroke-dasharray="${lit ? '' : '6 5'}" />`;
      }
    }
    if (this.svg) this.svg.innerHTML = svgHtml;

    // 2. 绘制星图节点（战争迷雾轮廓 + 可购脉动 + 已满星环）
    if (!this.nodesLayer) return;
    this.nodesLayer.innerHTML = '';

    for (const node of STAR_NODES) {
      const visible = isStarNodeVisible(node, state);
      if (!visible) continue;

      const lv = state.starLevels?.[node.id] || 0;
      const maxed = lv >= node.maxLevel;
      const canBuyReq = isStarNodeUnlockedForBuy(node, state);
      const budget = node.currency === 'stardust' ? state.stardust : state.essence;
      const nextCost = getStarNodeCost(node, lv);
      const affordable = !maxed && canBuyReq && budget >= nextCost;
      const isMysteryFog = lv === 0 && !canBuyReq;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = [
        'star-node',
        `branch-${node.branch}`,
        lv > 0 ? 'owned' : '',
        maxed ? 'maxed' : '',
        affordable ? 'affordable' : '',
        isMysteryFog ? 'fog' : '',
        this.selectedNodeId === node.id ? 'selected' : '',
      ]
        .filter(Boolean)
        .join(' ');
      btn.style.left = `${CX + node.x}px`;
      btn.style.top = `${CY + node.y}px`;
      btn.dataset.nodeId = node.id;
      btn.style.setProperty('--branch-color', BRANCH_COLORS[node.branch] || '#2dd4bf');

      const badge = node.maxLevel > 1 ? `${lv}/${node.maxLevel}` : lv > 0 ? '✓' : '';
      btn.innerHTML = `
        <span class="star-node-icon">${isMysteryFog ? '?' : getStarNodeSvg(node)}</span>
        <span class="star-node-name">${isMysteryFog ? '未知星脉' : node.name}</span>
        ${badge ? `<span class="star-node-lv">${badge}</span>` : ''}
      `;

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.selectedNodeId === node.id && affordable) {
          this.handleBuyNode(node.id);
        } else {
          this.selectedNodeId = node.id;
          this.render();
        }
      });

      this.nodesLayer.appendChild(btn);
    }
  }

  handleBuyNode(nodeId) {
    const state = this.callbacks.getState();
    const res = buyStarNode(state, nodeId, state.buyMode || '1');
    if (res.bought > 0) {
      soundEngine.playUpgrade();
      this.callbacks.onStarBought?.(res);
      this.render();
    }
  }

  renderInspector(state) {
    if (!this.inspector) return;
    const node = STAR_NODES.find((n) => n.id === this.selectedNodeId) || STAR_NODES[0];
    const lv = state.starLevels?.[node.id] || 0;
    const maxed = lv >= node.maxLevel;
    const canBuyReq = isStarNodeUnlockedForBuy(node, state);
    const isStardust = node.currency === 'stardust';
    const budget = isStardust ? state.stardust : state.essence;
    const plan = calcStarNodeBuyPlan(node, lv, budget, state.buyMode || '1');
    const unitLabel = isStardust ? '星尘' : '精华';

    const reqNames = (node.requires || [])
      .map((id) => STAR_NODES.find((x) => x.id === id)?.name || id)
      .join(' + ');

    this.inspector.innerHTML = `
      <div class="sm-ins-head">
        <span class="sm-ins-icon">${!canBuyReq && lv === 0 ? '?' : getStarNodeSvg(node)}</span>
        <div>
          <div class="sm-ins-branch" style="color:${BRANCH_COLORS[node.branch]}">${BRANCH_NAMES[node.branch] || ''}</div>
          <h3 class="sm-ins-title">${!canBuyReq && lv === 0 ? '迷雾潜伏节点' : node.name}</h3>
        </div>
        <span class="sm-ins-lv">Lv.${lv} / ${node.maxLevel}</span>
      </div>
      <p class="sm-ins-desc">${!canBuyReq && lv === 0 ? `需先点亮全部前置星脉：${reqNames}` : node.desc}</p>
      <div class="sm-ins-footer">
        ${
          maxed
            ? `<button type="button" class="action-btn secondary full-width" disabled>已达满阶巅峰</button>`
            : !canBuyReq
            ? `<button type="button" class="action-btn secondary full-width" disabled>需前置：${reqNames}</button>`
            : `<button type="button" class="action-btn primary full-width" id="btn-sm-buy" ${plan.affordable ? '' : 'disabled'}>
                ${plan.count > 1 ? `批量点亮 +${plan.count} 级` : '点亮星脉'}（${formatNum(plan.totalCost)} ${unitLabel}）
              </button>`
        }
      </div>
    `;

    this.inspector.querySelector('#btn-sm-buy')?.addEventListener('click', () => this.handleBuyNode(node.id));
  }

  renderSerumsPanel(state, derived) {
    if (!this.drawerSerums) return;
    const eqSet = new Set(state.equippedSerums || []);
    const activeSynSet = new Set(derived.activeSerumSyns.map((s) => s.name));
    const ocLv = state.coreOverclockLevel || 0;
    const ocCost = getCoreOverclockCost(ocLv);

    const cardsHtml = SERUM_BUILDS.map((ser) => {
      const unlocked = Boolean(state.unlockedSerums[ser.id]);
      const equipped = eqSet.has(ser.id);
      const canUnlock = !unlocked && state.bossCores >= ser.costCores;
      const slotsFull = !equipped && state.equippedSerums.length >= derived.maxSerumSlots;
      return `
        <div class="serum-card ${equipped ? 'equipped' : ''}" style="--ser-col:${ser.color}">
          <div class="serum-card-top">
            <strong>${ser.name}</strong>
            <span class="serum-tag">${ser.tag}</span>
          </div>
          <p>${ser.desc}</p>
          <button type="button" class="action-btn ${equipped ? 'secondary' : 'primary'} full-width" data-ser-id="${ser.id}" ${
            !unlocked && !canUnlock ? 'disabled' : unlocked && !equipped && slotsFull ? 'disabled' : ''
          }>
            ${equipped ? '已装配（点击卸下）' : unlocked ? (slotsFull ? '槽位已满' : '免费装配上阵') : `解锁（${ser.costCores} 角栓核）`}
          </button>
        </div>
      `;
    }).join('');

    const synHtml = SERUM_SYNERGIES.map((syn) => {
      const on = activeSynSet.has(syn.name);
      const a = SERUM_BUILDS.find((s) => s.id === syn.pair[0])?.tag || '';
      const b = SERUM_BUILDS.find((s) => s.id === syn.pair[1])?.tag || '';
      return `
        <div class="syn-chip ${on ? 'active' : ''}">
          <div class="syn-chip-head">
            <strong>${on ? ICONS.flask + ' ' : ''}${syn.name}</strong>
            <span>${a} + ${b}</span>
          </div>
          <p>${syn.desc}</p>
        </div>
      `;
    }).join('');

    this.drawerSerums.innerHTML = `
      <div class="serums-layout">
        <div class="serums-col">
          <div class="serums-section-head">
            <h3>6 大流派精华（已装 ${state.equippedSerums.length} / ${derived.maxSerumSlots} 槽 · 可用角栓核 ${formatNum(state.bossCores)}）</h3>
            <button type="button" class="action-btn gold-btn" id="btn-sm-overclock" ${state.bossCores >= ocCost ? '' : 'disabled'}>
              ${CORE_OVERCLOCK.name} Lv.${ocLv}（${ocCost} 核）
            </button>
          </div>
          <div class="serums-grid">${cardsHtml}</div>
        </div>
        <div class="serums-col">
          <div class="serums-section-head">
            <h3>15 种双流派化学连携 ${derived.unlockSynergies ? `（当前激活 ${derived.activeSerumSyns.length} 组）` : '（需在西枝星图解锁「双流派化学连携仪」）'}</h3>
          </div>
          <div class="syn-grid">${synHtml}</div>
        </div>
      </div>
    `;

    this.drawerSerums.querySelectorAll('[data-ser-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ser = SERUM_BUILDS.find((x) => x.id === btn.getAttribute('data-ser-id'));
        if (!ser) return;
        const res = unlockOrToggleSerum(state, ser);
        if (res.action !== 'cant_afford' && res.action !== 'slots_full') {
          soundEngine.playCelebration();
          this.callbacks.onMutate?.();
          this.render();
        }
      });
    });

    this.drawerSerums.querySelector('#btn-sm-overclock')?.addEventListener('click', () => {
      if (buyCoreOverclock(state)) {
        soundEngine.playCelebration();
        this.callbacks.onMutate?.();
        this.render();
      }
    });
  }
}
