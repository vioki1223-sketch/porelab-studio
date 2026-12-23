// PoreLab Steam Edition · 顶级微距质感渲染库
// 彻底消灭「白边塑料贴纸」「截断火腿肠双指」「Flash 豆芽硬木棍」：
// 1. 嵌入式软陶凹窝毛孔（multiply 柔和陷落阴影 + 同源左上光照，绝无刺眼白框！）
// 2. 6 节点 Verlet 软体蜡质半透明角栓 + 泊松张力颈缩 + 重力弧度粘液拉丝 + 真实孔口半圆深度裁剪
// 3. 长臂渐隐入画外的有机软陶双指（动态绕 pullAngle 旋转夹紧！）+ 咬合在角栓尖端的真锁细胞夹 + 离地动态阴影

// 嵌入式温润颗粒帽（绝无外圈白边贴纸感！）
export function drawOrganicCap(ctx, x, y, r, kind, seed, snapped = false, visualMode = 'clay', depthAlpha = 1) {
  const soft = visualMode === 'soft';
  const candy = visualMode === 'candy';

  ctx.save();
  ctx.globalAlpha = depthAlpha;

  if (snapped) {
    const stubGrad = ctx.createRadialGradient(x - r * 0.2, y - r * 0.2, r * 0.08, x, y, r * 0.88);
    stubGrad.addColorStop(0, candy ? '#fff1f2' : '#fbf1d4');
    stubGrad.addColorStop(0.7, candy ? '#f9a8d4' : '#e4c58a');
    stubGrad.addColorStop(1, candy ? '#db2777' : '#b2874c');
    ctx.fillStyle = stubGrad;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.78, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.translate(x, y);
  ctx.rotate(seed);

  // 柔和有机略椭圆轮廓
  ctx.beginPath();
  const lobes = 10;
  for (let i = 0; i <= lobes; i++) {
    const a = (i / lobes) * Math.PI * 2;
    const wobble = 1 + Math.sin(a * 3 + seed) * 0.042 + Math.cos(a * 2 - seed) * 0.032;
    const rad = r * (kind === 'deep' || kind === 'rainbow' ? 0.84 : 0.78) * wobble;
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad * 0.92;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();

  // 与左上主灯 L1(-0.5, -0.58) 严格同向的高级次表面球面着色
  const grad = ctx.createRadialGradient(-r * 0.26, -r * 0.28, r * 0.08, 0, 0, r * 0.92);
  if (kind === 'rainbow') {
    grad.addColorStop(0, '#fdf4ff');
    grad.addColorStop(0.35, '#f472b6');
    grad.addColorStop(0.72, '#38bdf8');
    grad.addColorStop(1, '#7e22ce');
  } else if (kind === 'golden') {
    grad.addColorStop(0, '#fefce8');
    grad.addColorStop(0.42, '#f59e0b');
    grad.addColorStop(1, '#92400e');
  } else if (candy) {
    // 无硬白框的半透明软糖珠（草莓粉/薄荷果冻/焦糖可可/淡紫蓝莓）
    const pIdx = Math.floor(Math.abs(seed * 7)) % 4;
    if (kind === 'whitehead') {
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.65, '#fef3c7');
      grad.addColorStop(1, '#e5b869');
    } else if (pIdx === 0) {
      grad.addColorStop(0, '#fce7f3');
      grad.addColorStop(0.55, '#f472b6');
      grad.addColorStop(1, '#be185d');
    } else if (pIdx === 1) {
      grad.addColorStop(0, '#ccfbf1');
      grad.addColorStop(0.55, '#2dd4bf');
      grad.addColorStop(1, '#0f766e');
    } else if (pIdx === 2) {
      grad.addColorStop(0, '#f3e8ff');
      grad.addColorStop(0.55, '#a78bfa');
      grad.addColorStop(1, '#6d28d9');
    } else {
      grad.addColorStop(0, '#ffedd5');
      grad.addColorStop(0.55, '#b47449');
      grad.addColorStop(1, '#6b3b1e');
    }
  } else if (kind === 'whitehead') {
    grad.addColorStop(0, '#fffdf9');
    grad.addColorStop(0.58, '#f7e6c4');
    grad.addColorStop(1, '#cfa972');
  } else if (kind === 'deep') {
    grad.addColorStop(0, soft ? '#9e7a66' : '#7b5a49');
    grad.addColorStop(0.56, soft ? '#6d4f40' : '#4a3328');
    grad.addColorStop(1, soft ? '#4c362c' : '#2d1e17');
  } else {
    grad.addColorStop(0, soft ? '#ab8873' : '#8a6855');
    grad.addColorStop(0.58, soft ? '#7c5d4c' : '#594033');
    grad.addColorStop(1, soft ? '#5a4134' : '#38271f');
  }
  ctx.fillStyle = grad;
  ctx.fill();

  // 克制柔和的陶瓷釉面微反光（而非刺眼纯白圆点）
  ctx.fillStyle = kind === 'whitehead' || candy ? 'rgba(255, 255, 255, 0.72)' : 'rgba(255, 246, 236, 0.36)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.24, -r * 0.25, Math.max(1.1, r * 0.22), Math.max(0.8, r * 0.14), -0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// 6 节点 Verlet 软体蜡质角栓渲染（带体积守恒泊松变细 + 根部滴状球囊 + 重力弧度拉丝粘液！）
export function drawVerletSebumPlug(
  ctx,
  {
    points, // [{x, y}, ...] 从孔底(0)到尖端(n-1)
    radius,
    kind = 'plug',
    snapped = false,
    tension = 0, // 0..1 实时张力（越高则中段泊松变细并微泛紧张光泽！）
    alpha = 1,
    visualMode = 'clay',
    filamentFrom = null, // {x, y} 若非空，画真实下垂重力弧度粘液拉丝！
  }
) {
  if (!points || points.length < 2) return;
  const n = points.length;
  const candy = visualMode === 'candy';

  ctx.save();
  ctx.globalAlpha = alpha;

  // 1. 真实重力弧度拉丝粘液（弹性透明微丝，临破封/刚离孔时极度解压！）
  if (filamentFrom) {
    const tail = points[0];
    const dFil = Math.hypot(tail.x - filamentFrom.x, tail.y - filamentFrom.y);
    if (dFil > 2 && dFil < 75) {
      const sag = Math.min(14, dFil * 0.22);
      const mx = (filamentFrom.x + tail.x) * 0.5;
      const my = (filamentFrom.y + tail.y) * 0.5 + sag;
      const thickness = Math.max(0.65, (1 - dFil / 75) * 2.8);
      ctx.strokeStyle = `rgba(255, 250, 236, ${Math.max(0.18, (1 - dFil / 75) * 0.75)})`;
      ctx.lineWidth = thickness;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(filamentFrom.x, filamentFrom.y);
      ctx.quadraticCurveTo(mx, my, tail.x, tail.y);
      ctx.stroke();
    }
  }

  // 2. 沿 Verlet 链计算左右双轮廓（加入根部饱满球囊轮廓 + 张力泊松颈缩！）
  const upper = [];
  const lower = [];
  const neckThin = 1 - Math.min(0.42, tension * 0.42); // 张力越大中段越细！

  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(n - 1, i + 1)];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const tl = Math.hypot(tx, ty) || 1;
    const nx = -ty / tl;
    const ny = tx / tl;

    // 真实角栓轮廓：根部球囊略丰满(t~0.2) -> 中段腰身(受张力颈缩) -> 氧化顶帽收束(t=1)
    const bulb = Math.exp(-Math.pow((t - 0.22) / 0.24, 2)) * 0.26;
    const midPinch = 1 - Math.sin(t * Math.PI) * (1 - neckThin);
    const baseProfile = (0.52 + Math.sin(t * Math.PI) * 0.34 + bulb) * midPinch;
    const w = radius * (i === 0 ? 0.58 : i === n - 1 ? 0.72 : baseProfile);
    upper.push([points[i].x + nx * w, points[i].y + ny * w]);
    lower.push([points[i].x - nx * w, points[i].y - ny * w]);
  }

  // 柔软皮肤接触投射影
  ctx.fillStyle = 'rgba(105, 58, 42, 0.16)';
  ctx.beginPath();
  ctx.moveTo(upper[0][0] + 2, upper[0][1] + 4);
  for (let i = 1; i < n; i++) ctx.lineTo(upper[i][0] + 2, upper[i][1] + 4);
  for (let i = n - 1; i >= 0; i--) ctx.lineTo(lower[i][0] + 2, lower[i][1] + 4);
  ctx.closePath();
  ctx.fill();

  // 半透明蜡质次表面体积填充
  const p0 = points[0];
  const pEnd = points[n - 1];
  const bodyGrad = ctx.createLinearGradient(p0.x, p0.y, pEnd.x, pEnd.y);
  if (kind === 'rainbow') {
    bodyGrad.addColorStop(0, '#fdf4ff');
    bodyGrad.addColorStop(0.35, '#f9a8d4');
    bodyGrad.addColorStop(0.7, '#7dd3fc');
    bodyGrad.addColorStop(1, '#c084fc');
  } else if (kind === 'golden' || kind === 'boss') {
    bodyGrad.addColorStop(0, '#fefce8');
    bodyGrad.addColorStop(0.48, '#fcd34d');
    bodyGrad.addColorStop(1, '#d97706');
  } else if (candy) {
    bodyGrad.addColorStop(0, '#fff5f7');
    bodyGrad.addColorStop(0.5, '#fbcfe8');
    bodyGrad.addColorStop(1, '#f472b6');
  } else if (kind === 'whitehead') {
    bodyGrad.addColorStop(0, '#ffffff');
    bodyGrad.addColorStop(0.55, '#fff5dc');
    bodyGrad.addColorStop(1, '#e8cf9b');
  } else {
    bodyGrad.addColorStop(0, '#fffef7');
    bodyGrad.addColorStop(0.38, '#faebb9');
    bodyGrad.addColorStop(0.78, '#e3c078');
    bodyGrad.addColorStop(1, '#b68a4d');
  }

  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(upper[0][0], upper[0][1]);
  for (let i = 1; i < n; i++) ctx.lineTo(upper[i][0], upper[i][1]);
  for (let i = n - 1; i >= 0; i--) ctx.lineTo(lower[i][0], lower[i][1]);
  ctx.closePath();
  ctx.fill();

  // 张力过高泛红/泛白预警光泽
  if (tension > 0.62) {
    ctx.strokeStyle = `rgba(244, 63, 94, ${(tension - 0.62) * 1.4})`;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  // 柔和蜡质中心高光（顺着链条内侧，而非生硬白线）
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
  ctx.lineWidth = Math.max(1.2, radius * 0.24);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 1; i < n - 1; i++) {
    const hx = points[i].x * 0.65 + upper[i][0] * 0.35;
    const hy = points[i].y * 0.65 + upper[i][1] * 0.35;
    if (i === 1) ctx.moveTo(hx, hy);
    else ctx.lineTo(hx, hy);
  }
  ctx.stroke();

  // 顶帽
  drawOrganicCap(ctx, pEnd.x, pEnd.y, radius * 0.88, kind, (pEnd.x + pEnd.y) * 0.05, snapped, visualMode);
  ctx.restore();
}

// 兼容静态/简化绘制（供陈列馆展台、玻璃瓶、鼻贴背面使用）
export function drawCurvedSebumPlug(
  ctx,
  { baseX, baseY, tipX, tipY, radius, curveSign = 1, curveStrength = 0.4, kind = 'plug', snapped = false, alpha = 1, visualMode = 'clay' }
) {
  const dx = tipX - baseX;
  const dy = tipY - baseY;
  const len = Math.hypot(dx, dy);
  if (len < 2) return;
  const nx = -dy / len;
  const ny = dx / len;
  const bend = len * 0.22 * curveSign * curveStrength;
  const pts = [];
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    const arc = Math.sin(t * Math.PI) * bend;
    pts.push({ x: baseX + dx * t + nx * arc, y: baseY + dy * t + ny * arc });
  }
  drawVerletSebumPlug(ctx, { points: pts, radius, kind, snapped, tension: 0, alpha, visualMode });
}

// 精绘物理器械与长臂渐隐有机软陶双指（绝不空中平切！细胞夹真正咬住角栓头部 tipPos！）
export function drawPhysicalTool(
  ctx,
  {
    pointer,
    derived,
    boss,
    activePore,
    activeTipPos, // 角栓尖端世界坐标（供细胞夹精准咬合！）
    toolSpringState, // { pressT: 0..1, spreadT: 0..1, angle } 平滑弹簧过渡，绝无 0 帧跳变！
    clock,
    vs,
    vacuumTubePlugs = [],
  }
) {
  const r = derived.actionRadius * vs;

  // 滑擦/水涡/光子柔和光轨
  if (pointer.trail.length > 1 && (derived.tool.swipeMode || derived.tool.vacuumMode)) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 1; i < pointer.trail.length; i++) {
      const a = pointer.trail[i - 1];
      const b = pointer.trail[i];
      ctx.strokeStyle =
        derived.tool.id === 'laser'
          ? `rgba(56, 189, 248, ${b.alpha * 0.28})`
          : `rgba(45, 212, 191, ${b.alpha * 0.28})`;
      ctx.lineWidth = r * 0.44 * b.alpha;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (!pointer.inside) return;
  const { x, y, down } = pointer;
  const type = derived.tool.cursorType;
  const pressT = toolSpringState?.pressT ?? (down ? 1 : 0);

  ctx.save();
  if (type === 'finger') {
    // 符合人体工学的自然下侧八字软陶双指（左指从左下方斜入，右指从右下方斜入，腕角仅做 ±20° 柔和随动，绝不横切叠压！）
    const cx = pointer.pullingBoss && boss ? boss.x : activePore ? activePore.displayX * 0.62 + x * 0.38 : x;
    const cy = pointer.pullingBoss && boss ? boss.y : activePore ? activePore.displayY * 0.62 + y * 0.38 : y;
    const tension = activePore ? activePore.tension : 0;
    const wristTilt = activePore
      ? Math.max(-0.34, Math.min(0.34, Math.cos(activePore.pullAngle) * 0.28))
      : 0;
    const pinchDist = (31 - pressT * 13 - tension * 2.5) * vs;
    const jitter = pressT > 0.4 && tension > 0.38 ? Math.sin(clock * 46) * tension * 1.2 * vs : 0;
    const shadowOff = (1 - pressT) * 11 + 3;

    for (const side of [-1, 1]) {
      const fx = cx + side * pinchDist + jitter * 0.25;
      const fy = cy + 6 * vs + Math.abs(wristTilt) * 2 + jitter * 0.2;
      // 左指自然朝右上倾斜 (+0.42 rad)，右指自然朝左上倾斜 (-0.42 rad)，捏紧时微微内扣！
      const fingerRot = wristTilt + side * (-0.42 - pressT * 0.14);

      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(fingerRot);
      ctx.scale(vs, vs);

      // 柔软动态离地接触影
      ctx.fillStyle = `rgba(74, 38, 28, ${0.11 + pressT * 0.15})`;
      ctx.beginPath();
      ctx.ellipse(shadowOff * 0.35, shadowOff + 18, 15, 36, 0, 0, Math.PI * 2);
      ctx.fill();

      // 长臂柔雾渐隐软陶指体（自然延展向镜框下缘并羽化融入，零平切断端！）
      const fingerGrad = ctx.createLinearGradient(0, -18, 0, 148);
      fingerGrad.addColorStop(0, '#fde9de');
      fingerGrad.addColorStop(0.26, '#f2ccb8');
      fingerGrad.addColorStop(0.65, 'rgba(226, 179, 156, 0.74)');
      fingerGrad.addColorStop(1, 'rgba(226, 179, 156, 0)');

      ctx.fillStyle = fingerGrad;
      ctx.beginPath();
      ctx.moveTo(-15.5, 146);
      ctx.bezierCurveTo(-17, 56, -15.5, 8, -11.5, -9);
      ctx.quadraticCurveTo(0, -23, 11.5, -9);
      ctx.bezierCurveTo(15.5, 8, 17, 56, 15.5, 146);
      ctx.closePath();
      ctx.fill();

      // 与左上无影灯同向的柔和软陶侧受光高光
      ctx.strokeStyle = 'rgba(255, 248, 244, 0.48)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-11.5, 62);
      ctx.quadraticCurveTo(-13.5, 8, -9.5, -9);
      ctx.stroke();

      // 温润珠光圆润短甲片 + 细腻甲缘反光
      const nailGrad = ctx.createLinearGradient(-7, -15, 7, 0);
      nailGrad.addColorStop(0, 'rgba(255, 252, 250, 0.90)');
      nailGrad.addColorStop(1, 'rgba(244, 206, 198, 0.62)');
      ctx.fillStyle = nailGrad;
      ctx.beginPath();
      ctx.roundRect(-7.5, -15, 15, 13, [7.5, 7.5, 4, 4]);
      ctx.fill();

      // 指腹向内挤压受压泛白细节
      if (pressT > 0.2) {
        ctx.fillStyle = `rgba(255, 249, 244, ${pressT * 0.36})`;
        ctx.beginPath();
        ctx.arc(-side * 4.5, -7, 5.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  } else if (type === 'ring') {
    // 精雕拉丝黄铜粉刺压环（带平滑按压深度与动态投影）
    const tx = activePore ? activePore.displayX * 0.4 + x * 0.6 : x;
    const ty = activePore ? activePore.displayY * 0.4 + y * 0.6 : y;
    const hoverLift = (1 - pressT) * 7;

    ctx.translate(tx, ty);
    ctx.scale(vs, vs);

    // 真实离地软影
    ctx.strokeStyle = `rgba(54, 34, 22, ${0.14 + pressT * 0.2})`;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.arc(hoverLift * 0.5 + 2, hoverLift + 3, 14.5, 0, Math.PI * 2);
    ctx.stroke();

    // 金属滚花长柄（向右上自然渐隐）
    const handle = ctx.createLinearGradient(10, -10, 128, -128);
    handle.addColorStop(0, '#fff7d6');
    handle.addColorStop(0.32, '#d4a359');
    handle.addColorStop(0.7, '#9e6e2c');
    handle.addColorStop(1, 'rgba(158, 110, 44, 0)');
    ctx.strokeStyle = handle;
    ctx.lineWidth = 6.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(10, -10 + pressT * 2);
    ctx.lineTo(128, -128 + pressT * 2);
    ctx.stroke();

    // 黄铜椭圆环头
    const ringG = ctx.createLinearGradient(-15, -15, 15, 15);
    ringG.addColorStop(0, '#fffbeb');
    ringG.addColorStop(0.45, '#d4a359');
    ringG.addColorStop(0.85, '#fef08a');
    ringG.addColorStop(1, '#8c5c20');
    ctx.strokeStyle = ringG;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.arc(0, pressT * 2, 14.5, 0, Math.PI * 2);
    ctx.stroke();
  } else if (type === 'tweezers') {
    // 精密弯头镀铬细胞夹：夹尖真正咬合在角栓头部 activeTipPos 上！
    const gripX = activeTipPos ? activeTipPos.x : x;
    const gripY = activeTipPos ? activeTipPos.y : y;
    const spread = (1 - pressT) * 9.5 + 1.0;
    const hoverLift = (1 - pressT) * 9;

    ctx.translate(gripX, gripY);
    ctx.scale(vs, vs);

    // 柔和离地阴影
    ctx.strokeStyle = `rgba(28, 34, 34, ${0.12 + pressT * 0.16})`;
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hoverLift * 0.4 + 2, hoverLift + 3);
    ctx.quadraticCurveTo(38, -18 + hoverLift, 118, -90 + hoverLift);
    ctx.stroke();

    const steel = ctx.createLinearGradient(0, 0, 122, -96);
    steel.addColorStop(0, '#ffffff');
    steel.addColorStop(0.35, '#94a3b8');
    steel.addColorStop(0.68, '#e2e8f0');
    steel.addColorStop(1, 'rgba(71, 85, 105, 0)');

    ctx.strokeStyle = steel;
    ctx.lineWidth = 3.5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(1, -spread * 0.45);
    ctx.quadraticCurveTo(22, -16 - spread, 122, -96);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(1, spread * 0.45);
    ctx.quadraticCurveTo(28, -4 + spread * 0.7, 122, -96);
    ctx.stroke();

    // 精密咬合光点
    ctx.fillStyle = pressT > 0.6 ? '#2dd4bf' : 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.arc(1, 0, 2.4 + pressT * 0.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'blade') {
    ctx.translate(x, y);
    const vib = pressT > 0.2 ? Math.sin(clock * 88) * 1.4 * pressT : 0;
    ctx.rotate(-0.52);

    const bladeGrad = ctx.createLinearGradient(-26 * vs, 0, 26 * vs, 0);
    bladeGrad.addColorStop(0, '#94a3b8');
    bladeGrad.addColorStop(0.45, '#ffffff');
    bladeGrad.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = bladeGrad;
    ctx.shadowColor = 'rgba(45, 212, 191, 0.45)';
    ctx.shadowBlur = pressT > 0.2 ? 16 : 6;
    ctx.beginPath();
    ctx.roundRect(-25 * vs, -6 * vs + vib, 50 * vs, 20 * vs, [3, 3, 8, 8]);
    ctx.fill();
    ctx.shadowBlur = 0;

    const bodyG = ctx.createLinearGradient(0, 12 * vs, 0, 74 * vs);
    bodyG.addColorStop(0, '#f8fafc');
    bodyG.addColorStop(0.75, '#e2e8f0');
    bodyG.addColorStop(1, 'rgba(226, 232, 240, 0)');
    ctx.fillStyle = bodyG;
    ctx.beginPath();
    ctx.roundRect(-16 * vs, 12 * vs + vib, 32 * vs, 62 * vs, 10);
    ctx.fill();

    ctx.strokeStyle = `rgba(45, 212, 191, ${0.4 + pressT * 0.55})`;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(0, -6 * vs, r * 0.78, Math.PI, Math.PI * 2);
    ctx.stroke();
  } else if (type === 'vacuum') {
    const aura = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
    aura.addColorStop(0, 'rgba(45, 212, 191, 0.28)');
    aura.addColorStop(0.7, 'rgba(45, 212, 191, 0.08)');
    aura.addColorStop(1, 'rgba(45, 212, 191, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    // 透明斜向抽吸玻璃导管 + 顶层玻璃反光罩
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.72);
    const tubeGrad = ctx.createLinearGradient(0, -14 * vs, 0, 14 * vs);
    tubeGrad.addColorStop(0, 'rgba(255, 255, 255, 0.56)');
    tubeGrad.addColorStop(0.45, 'rgba(153, 246, 228, 0.20)');
    tubeGrad.addColorStop(1, 'rgba(255, 255, 255, 0.45)');
    ctx.fillStyle = tubeGrad;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(r * 0.3, -13 * vs, 128 * vs, 26 * vs, 10);
    ctx.fill();
    ctx.stroke();

    for (const tp of vacuumTubePlugs) {
      const tx = r * 0.34 + tp.t * 120 * vs;
      const ty = Math.sin(tp.t * 14 + tp.phase) * 5 * vs;
      ctx.fillStyle = tp.kind === 'golden' ? '#fbbf24' : tp.kind === 'rainbow' ? '#f472b6' : '#f6df9e';
      ctx.beginPath();
      ctx.ellipse(tx, ty, 6.8 * vs, 2.8 * vs, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#533b2f';
      ctx.beginPath();
      ctx.arc(tx + 5 * vs, ty, 2.3 * vs, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(clock * (4 + pressT * 4.5));
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.86)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 3; i++) {
      ctx.rotate((Math.PI * 2) / 3);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.44, 0, 1.38);
      ctx.stroke();
    }
    ctx.restore();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.62, 0, Math.PI * 2);
    ctx.stroke();
  } else if (type === 'laser') {
    const aura = ctx.createRadialGradient(x, y, r * 0.08, x, y, r);
    aura.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
    aura.addColorStop(0.6, 'rgba(14, 165, 233, 0.12)');
    aura.addColorStop(1, 'rgba(14, 165, 233, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-clock * 2.2);
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 7]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.rotate(clock * 4.4);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.95)';
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(r * 0.25, 0);
      ctx.lineTo(r * 0.56, 0);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}
