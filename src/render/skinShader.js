// PoreLab Steam Edition · 顶级微距 GPU 弹性皮肤引擎（2K 软陶底图 + 1.38x 微距拉近 + 绑定 warpedUV 微肌理法线 + 二阶欠阻尼果冻回弹 + 同步震屏/缩放 + 水煮蛋瓷釉扫光）

const MAX_DEFORMS = 24;

const VERT_SRC = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  vUv.y = 1.0 - vUv.y;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAG_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uSkinTex;
uniform float uHasTex;
uniform vec4 uTexTransform; // xy: scale, zw: offset (cover + 1.38x macro zoom!)
uniform vec2 uResolution;
uniform vec2 uCameraOffset; // 同步震屏偏移（归一化 UV 空间，彻底根治贴纸漂移穿帮！）
uniform float uCameraZoom;  // 拔脱高潮微缩放 (1.0 -> 1.03 -> 1.0)
uniform float uTime;
uniform float uCleanFactor;
uniform float uCleanSweep;  // 100% 清台瞬间水煮蛋斜向流光扫频 (0 -> 1)
uniform float uSteamFactor;
uniform float uFeverFactor;
uniform int uVisualMode;    // 0=clay, 1=soft, 2=candy

uniform int uDeformCount;
uniform vec4 uDeformPosRad[${MAX_DEFORMS}]; // xy: center uv, z: radius uv, w: type (0=pinch, 1=recoil, 2=wave/vortex, 3=boss)
uniform vec4 uDeformParams[${MAX_DEFORMS}]; // x: pressDepth, y: bulgeOut, z: recoilPhase, w: blush
uniform vec4 uDeformDir[${MAX_DEFORMS}];    // xy: pullDir, zw: pinchAxis

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

// 绑定在 warpedUV 上的超细腻丝绒软陶微肌理（未按压时丝滑如瓷，受挤压形变区才透出真实肉感褶皱！）
float evalMicroGrain(vec2 wuv, float aspect) {
  vec2 p = wuv * vec2(aspect * 110.0, 110.0);
  float n1 = vnoise(p);
  float n2 = vnoise(p * 2.13 + 17.3);
  return (n1 * 0.65 + n2 * 0.35 - 0.5);
}

void evalDeformations(
  vec2 uv,
  float aspect,
  out vec2 warpedUV,
  out float dh,
  out float blanch,
  out float localBlush,
  out float sheenWave
) {
  warpedUV = uv;
  dh = 0.0;
  blanch = 0.0;
  localBlush = 0.0;
  sheenWave = 0.0;

  for (int i = 0; i < ${MAX_DEFORMS}; i++) {
    if (i >= uDeformCount) break;

    vec4 pr = uDeformPosRad[i];
    vec4 pm = uDeformParams[i];
    vec4 dr = uDeformDir[i];

    vec2 c = pr.xy;
    float rad = max(0.015, pr.z);
    float kind = pr.w;

    vec2 diff = uv - c;
    vec2 diffIso = vec2(diff.x * aspect, diff.y);
    float distIso = length(diffIso);
    float nr = distIso / rad;
    if (nr > 4.2) continue;

    if (kind < 0.5 || kind > 2.5) {
      float press = pm.x;
      float bulge = pm.y;
      float blushAmt = pm.w;
      vec2 pullDir = dr.xy;
      vec2 pinchAxis = dr.zw;

      // 1. 双指/压环动态方向压痕凹陷（pinchAxis 实时跟随垂直于 pullDir 旋转！）
      vec2 padOffset = vec2(pinchAxis.x / aspect, pinchAxis.y) * rad * 1.15;
      vec2 dPadA = (uv - (c + padOffset)) * vec2(aspect, 1.0) / (rad * 0.88);
      vec2 dPadB = (uv - (c - padOffset)) * vec2(aspect, 1.0) / (rad * 0.88);
      float indent = (exp(-dot(dPadA, dPadA)) + exp(-dot(dPadB, dPadB))) * press;

      // 厚实肉感压陷 + 孔口边缘受挤压隆起火山丘！
      dh -= indent * (kind > 2.5 ? 0.30 : 0.22);
      blanch += indent * 0.54;

      // 2. 皮肤表面真实向中心挤压聚拢 + 沿拖拽方向软胶外翻拉扯（与 CPU 完全同式！）
      float bunchEnv = exp(-nr * nr * 0.42);
      vec2 radialDir = distIso > 0.0005 ? (diffIso / distIso) : vec2(0.0);
      vec2 pinchPush = vec2(radialDir.x / aspect, radialDir.y) * rad * 0.34 * press * bunchEnv * smoothstep(0.0, 0.72, nr);
      vec2 dragStretch = vec2(pullDir.x / aspect, pullDir.y) * rad * (kind > 2.5 ? 0.68 : 0.46) * bulge * exp(-nr * nr * 0.48);
      warpedUV -= dragStretch;
      warpedUV += pinchPush;

      // 3. 中心毛孔隆起火山口 + 孔腔深凹
      float crown = exp(-nr * nr * 1.12);
      float orifice = exp(-nr * nr * 4.8);
      dh += crown * (press * 0.14 + bulge * (kind > 2.5 ? 0.34 : 0.26));
      dh -= orifice * (0.10 + bulge * 0.08);

      float rimRing = exp(-pow(nr - 1.05, 2.0) * 1.5);
      localBlush += (rimRing * 0.72 + crown * 0.36) * blushAmt;
    } else if (kind < 1.5) {
      // type 1: 真二阶欠阻尼弹簧向心回弹（取代廉价水面扩散环！）
      float t = pm.z;
      float env = exp(-t * 4.4);
      float spring = -cos(t * 15.5) * env; // 先向心急缩 -> 过冲弹起 -> 温柔平复
      float coreMask = exp(-nr * nr * 0.85);
      vec2 radialDir = distIso > 0.0005 ? (diffIso / distIso) : vec2(0.0);

      warpedUV -= vec2(radialDir.x / aspect, radialDir.y) * rad * 0.28 * spring * coreMask * smoothstep(0.0, 0.5, nr);
      dh += spring * 0.18 * coreMask;

      // 极短水光清透闪环
      float ringWave = exp(-pow(nr - (0.5 + t * 2.6), 2.0) * 3.0) * exp(-t * 3.2);
      sheenWave += ringWave * 1.05;
      localBlush += coreMask * pm.w * max(0.0, 1.0 - t * 1.4);
    } else {
      // type 2: 离子铲波槽 / 小气泡螺旋吸力锥面
      float press = pm.x;
      float mode = pm.y;
      float env = exp(-nr * nr * 0.58);
      vec2 radialDir = distIso > 0.0005 ? (diffIso / distIso) : vec2(0.0);
      if (mode > 0.5) {
        float swirlA = env * press * 0.62;
        vec2 tang = vec2(-radialDir.y, radialDir.x);
        warpedUV -= vec2((radialDir.x * 0.28 + tang.x * swirlA) / aspect, radialDir.y * 0.28 + tang.y * swirlA) * rad * press * env;
        dh += env * press * 0.20;
        sheenWave += env * press * 0.8;
      } else {
        float trough = exp(-nr * nr * 1.3);
        float ridge = exp(-pow(nr - 1.22, 2.0) * 2.0);
        dh += (ridge * 0.12 - trough * 0.16) * press;
        sheenWave += ridge * press * 0.72;
      }
    }
  }
}

float evalTotalField(vec2 uv, float aspect) {
  vec2 wuv;
  float dh, bl, lb, sw;
  evalDeformations(uv, aspect, wuv, dh, bl, lb, sw);
  // 静态皮肤保持极细腻丝滑哑光软陶，仅在受压形变附近微幅显现皮肤受力纹！
  float deformWeight = smoothstep(0.005, 0.08, abs(dh) + bl * 0.25);
  float grain = evalMicroGrain(wuv, aspect) * mix(0.00055, 0.0024, deformWeight);
  return dh + grain;
}

void main() {
  float aspect = uResolution.x / max(1.0, uResolution.y);

  // 同步相机定向反冲震动 + 拔脱高潮微缩放（与 2D 前景严丝合缝零漂移！）
  vec2 uv = (vUv - 0.5) / max(0.95, uCameraZoom) + 0.5 - uCameraOffset;

  // 极轻微自然呼吸微动（让软陶角色像活在无影灯下安详沉睡）
  uv.y += sin(uTime * 1.45) * 0.0022;

  vec2 wuv;
  float dh, blanch, localBlush, sheenWave;
  evalDeformations(uv, aspect, wuv, dh, blanch, localBlush, sheenWave);

  vec3 baseCol;
  if (uHasTex > 0.5) {
    vec2 texUv = clamp(wuv * uTexTransform.xy + uTexTransform.zw, vec2(0.002), vec2(0.998));
    baseCol = texture(uSkinTex, texUv).rgb;
  } else {
    float r = length((wuv - 0.5) * vec2(1.2, 1.0));
    baseCol = mix(vec3(0.97, 0.84, 0.76), vec3(0.84, 0.64, 0.56), smoothstep(0.1, 0.85, r));
  }

  // 实时形变 + 绑定 warpedUV 的高频微肌理斜率法线（压陷阴影与隆起反光清晰可触！）
  vec2 eps = vec2(2.0 / uResolution.x, 2.0 / uResolution.y);
  float hL = evalTotalField(uv - vec2(eps.x, 0.0), aspect);
  float hR = evalTotalField(uv + vec2(eps.x, 0.0), aspect);
  float hU = evalTotalField(uv - vec2(0.0, eps.y), aspect);
  float hD = evalTotalField(uv + vec2(0.0, eps.y), aspect);

  float dHx = (hR - hL) / (2.0 * eps.x * aspect);
  float dHy = (hD - hU) / (2.0 * eps.y);
  vec3 N = normalize(vec3(-dHx * 0.64, -dHy * 0.64, 1.0));

  vec3 L1 = normalize(vec3(-0.50, -0.58, 0.80));
  vec3 H1 = normalize(L1 + vec3(0.0, 0.0, 1.0));
  float ndl = dot(N, L1);
  float baseNdl = dot(vec3(0.0, 0.0, 1.0), L1);

  // 宽动态范围肉感立体阴影 + 挤压褶皱微高光
  float deformShade = clamp(1.0 + (ndl - baseNdl) * 0.88, 0.72, 1.28);
  float glossPow = mix(12.0, 56.0, uCleanFactor);
  float deformSpec = pow(max(dot(N, H1), 0.0), glossPow) * clamp(abs(dh) * 5.2 + sheenWave * 0.9 + uCleanFactor * 0.14, 0.0, 1.1);

  vec3 col = baseCol;

  // 三模式材质重构
  if (uVisualMode == 1) {
    col = mix(col, vec3(0.96, 0.90, 0.86), 0.14);
  } else if (uVisualMode == 2) {
    // 甜点糖豆模式：真正转为柔和草莓慕斯奶油霜质感！
    float mousseGrain = evalMicroGrain(wuv * 1.4, aspect);
    vec3 mousseTint = vec3(0.99, 0.84, 0.87) + mousseGrain * 0.04;
    col = mix(col, mousseTint, 0.44);
  }

  // 洁净度物理粗糙度演进（暗沉雾面 -> 透亮水煮蛋瓷釉 + 柔和无影灯反光环）
  col *= (1.0 - (1.0 - uCleanFactor) * 0.085);
  float ringDist = abs(length((wuv - vec2(0.49, 0.48)) * vec2(aspect * 0.8, 1.0)) - 0.19);
  float studioRingReflect = exp(-ringDist * ringDist * 190.0) * uCleanFactor * 0.12;
  col += vec3(1.0, 0.98, 0.95) * studioRingReflect;

  // 应用肉感形变光照、压痕发白紧绷、边缘柔粉充血与水光波
  col *= deformShade;
  col = mix(col, vec3(0.995, 0.965, 0.935), clamp(blanch * 0.58, 0.0, 0.60));
  col = mix(col, vec3(0.94, 0.50, 0.52), clamp(localBlush * (uVisualMode == 1 ? 0.26 : 0.46), 0.0, 0.48));
  col += vec3(1.0, 0.99, 0.97) * deformSpec * (0.34 + uCleanFactor * 0.28);
  col += vec3(0.72, 0.98, 0.94) * sheenWave * 0.18;

  // 100% 清台瞬间「水煮蛋肌斜向流光扫屏演出」！
  if (uCleanSweep > 0.001 && uCleanSweep < 0.999) {
    float diag = (uv.x * 0.72 + uv.y * 0.45);
    float band = exp(-pow((diag - (uCleanSweep * 1.5 - 0.2)) * 8.5, 2.0));
    col += vec3(1.0, 0.97, 0.90) * band * 0.42;
  }

  if (uSteamFactor > 0.01) {
    col = mix(col, vec3(1.0, 0.98, 0.95), (0.08 + 0.025 * sin(uTime * 3.4)) * uSteamFactor);
  }
  if (uFeverFactor > 0.01) {
    float edgeGlow = smoothstep(0.36, 0.74, length((uv - 0.5) * vec2(1.1, 1.0)));
    col += vec3(0.24, 0.14, 0.04) * edgeGlow * uFeverFactor * (0.75 + 0.25 * sin(uTime * 8.0));
  }

  // 光学微距无影灯温和暗角 + 1.2% 胶片统一空气感微粒
  float vig = smoothstep(0.50, 0.98, length((vUv - 0.5) * vec2(1.04, 1.08)));
  col *= mix(1.0, 0.78, vig);
  float film = (hash21(vUv * uResolution + fract(uTime)) - 0.5) * 0.014;
  col += film;

  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

const VISUAL_MODE_INT = { clay: 0, soft: 1, candy: 2 };

// 各部位专属微距拉近焦距与对焦中心（彻底砍掉周边 50% 无效模糊肉色空白，镜头真正怼近主角！）
const ZONE_MACRO_FRAMING = {
  nose_tip: { zoom: 1.42, cx: 0.50, cy: 0.54 },
  nose_wing: { zoom: 1.34, cx: 0.40, cy: 0.52 },
  chin: { zoom: 1.36, cx: 0.50, cy: 0.54 },
  t_zone: { zoom: 1.28, cx: 0.50, cy: 0.44 },
  back_zone: { zoom: 1.24, cx: 0.50, cy: 0.52 },
};

export class ElasticSkinRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = null;
    this.ctx2d = null;
    this.isWebGL = false;
    this.program = null;
    this.uniforms = {};
    this.vao = null;

    this.textures = new Map();
    this.posRadData = new Float32Array(MAX_DEFORMS * 4);
    this.paramsData = new Float32Array(MAX_DEFORMS * 4);
    this.dirData = new Float32Array(MAX_DEFORMS * 4);

    this.initContext();
  }

  initContext() {
    if (!this.canvas) return;
    try {
      const gl = this.canvas.getContext('webgl2', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: 'high-performance',
      });
      if (gl && this.compileProgram(gl)) {
        this.gl = gl;
        this.isWebGL = true;
        return;
      }
    } catch {
      // Fallback
    }
    this.ctx2d = this.canvas.getContext('2d');
    this.isWebGL = false;
  }

  compileShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.warn('SkinShader compile warning:', gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  compileProgram(gl) {
    const vs = this.compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) return false;

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn('SkinShader link warning:', gl.getProgramInfoLog(prog));
      gl.deleteProgram(prog);
      return false;
    }

    gl.deleteShader(vs);
    gl.deleteShader(fs);
    this.program = prog;

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.vao = vao;

    this.uniforms = {
      uSkinTex: gl.getUniformLocation(prog, 'uSkinTex'),
      uHasTex: gl.getUniformLocation(prog, 'uHasTex'),
      uTexTransform: gl.getUniformLocation(prog, 'uTexTransform'),
      uResolution: gl.getUniformLocation(prog, 'uResolution'),
      uCameraOffset: gl.getUniformLocation(prog, 'uCameraOffset'),
      uCameraZoom: gl.getUniformLocation(prog, 'uCameraZoom'),
      uTime: gl.getUniformLocation(prog, 'uTime'),
      uCleanFactor: gl.getUniformLocation(prog, 'uCleanFactor'),
      uCleanSweep: gl.getUniformLocation(prog, 'uCleanSweep'),
      uSteamFactor: gl.getUniformLocation(prog, 'uSteamFactor'),
      uFeverFactor: gl.getUniformLocation(prog, 'uFeverFactor'),
      uVisualMode: gl.getUniformLocation(prog, 'uVisualMode'),
      uDeformCount: gl.getUniformLocation(prog, 'uDeformCount'),
      uDeformPosRad: gl.getUniformLocation(prog, 'uDeformPosRad'),
      uDeformParams: gl.getUniformLocation(prog, 'uDeformParams'),
      uDeformDir: gl.getUniformLocation(prog, 'uDeformDir'),
    };
    return true;
  }

  preloadZoneTextures(zones) {
    for (const z of zones) {
      if (!z.image || this.textures.has(z.id)) continue;
      const entry = { glTex: null, img: null, w: 16, h: 9, loaded: false };
      this.textures.set(z.id, entry);
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        entry.img = img;
        entry.w = img.naturalWidth || 16;
        entry.h = img.naturalHeight || 9;
        entry.loaded = true;
        if (this.isWebGL && this.gl) {
          const gl = this.gl;
          const tex = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
          gl.bindTexture(gl.TEXTURE_2D, null);
          entry.glTex = tex;
        }
      };
      img.src = z.image;
    }
  }

  computeMacroCoverTransform(canvasW, canvasH, imgW, imgH, zoneId) {
    const frame = ZONE_MACRO_FRAMING[zoneId] || { zoom: 1.32, cx: 0.5, cy: 0.5 };
    const cAsp = canvasW / Math.max(1, canvasH);
    const iAsp = imgW / Math.max(1, imgH);
    let sx = 1.0;
    let sy = 1.0;
    if (cAsp > iAsp) sy = iAsp / cAsp;
    else sx = cAsp / iAsp;

    sx /= frame.zoom;
    sy /= frame.zoom;
    const ox = Math.max(0, Math.min(1 - sx, frame.cx - sx * 0.5));
    const oy = Math.max(0, Math.min(1 - sy, frame.cy - sy * 0.5));
    return [sx, sy, ox, oy];
  }

  resize(width, height, dpr) {
    if (!this.canvas) return;
    const scale = Math.min(dpr, this.isWebGL ? 1.6 : 2);
    const targetW = Math.max(2, Math.round(width * scale));
    const targetH = Math.max(2, Math.round(height * scale));
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    if (this.isWebGL && this.gl) this.gl.viewport(0, 0, targetW, targetH);
  }

  render({
    zoneId = 'nose_tip',
    time = 0,
    cleanFactor = 0.2,
    cleanSweep = 0,
    steamFactor = 0,
    feverFactor = 0,
    visualMode = 'clay',
    cameraOffsetUvX = 0,
    cameraOffsetUvY = 0,
    cameraZoom = 1.0,
    deforms = [],
  }) {
    const texEntry = this.textures.get(zoneId);
    if (this.isWebGL && this.gl && this.program) {
      const gl = this.gl;
      const count = Math.min(deforms.length, MAX_DEFORMS);
      for (let i = 0; i < count; i++) {
        const d = deforms[i];
        const base = i * 4;
        this.posRadData[base] = d.u;
        this.posRadData[base + 1] = d.v;
        this.posRadData[base + 2] = d.radiusUv;
        this.posRadData[base + 3] = d.type;

        this.paramsData[base] = d.pressDepth || 0;
        this.paramsData[base + 1] = d.bulgeOut || 0;
        this.paramsData[base + 2] = d.recoilPhase || 0;
        this.paramsData[base + 3] = d.blush || 0;

        this.dirData[base] = d.pullDirX || 0;
        this.dirData[base + 1] = d.pullDirY || -1;
        this.dirData[base + 2] = d.pinchAxisX || 1;
        this.dirData[base + 3] = d.pinchAxisY || 0;
      }

      gl.useProgram(this.program);
      gl.bindVertexArray(this.vao);

      const hasTex = Boolean(texEntry?.loaded && texEntry?.glTex);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, hasTex ? texEntry.glTex : null);
      gl.uniform1i(this.uniforms.uSkinTex, 0);
      gl.uniform1f(this.uniforms.uHasTex, hasTex ? 1.0 : 0.0);

      const tf = hasTex
        ? this.computeMacroCoverTransform(this.canvas.width, this.canvas.height, texEntry.w, texEntry.h, zoneId)
        : [1, 1, 0, 0];
      gl.uniform4f(this.uniforms.uTexTransform, tf[0], tf[1], tf[2], tf[3]);
      gl.uniform2f(this.uniforms.uResolution, this.canvas.width, this.canvas.height);
      gl.uniform2f(this.uniforms.uCameraOffset, cameraOffsetUvX, cameraOffsetUvY);
      gl.uniform1f(this.uniforms.uCameraZoom, cameraZoom);
      gl.uniform1f(this.uniforms.uTime, time);
      gl.uniform1f(this.uniforms.uCleanFactor, cleanFactor);
      gl.uniform1f(this.uniforms.uCleanSweep, cleanSweep);
      gl.uniform1f(this.uniforms.uSteamFactor, steamFactor);
      gl.uniform1f(this.uniforms.uFeverFactor, feverFactor);
      gl.uniform1i(this.uniforms.uVisualMode, VISUAL_MODE_INT[visualMode] ?? 0);
      gl.uniform1i(this.uniforms.uDeformCount, count);

      if (count > 0) {
        gl.uniform4fv(this.uniforms.uDeformPosRad, this.posRadData);
        gl.uniform4fv(this.uniforms.uDeformParams, this.paramsData);
        gl.uniform4fv(this.uniforms.uDeformDir, this.dirData);
      }

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindVertexArray(null);
    } else if (this.ctx2d) {
      const ctx = this.ctx2d;
      const w = this.canvas.width;
      const h = this.canvas.height;
      ctx.save();
      ctx.translate(cameraOffsetUvX * w, cameraOffsetUvY * h);
      if (texEntry?.loaded && texEntry?.img) {
        const frame = ZONE_MACRO_FRAMING[zoneId] || { zoom: 1.32, cx: 0.5, cy: 0.5 };
        const scale = Math.max(w / texEntry.w, h / texEntry.h) * frame.zoom;
        const dw = texEntry.w * scale;
        const dh = texEntry.h * scale;
        ctx.drawImage(texEntry.img, w * 0.5 - dw * frame.cx, h * 0.5 - dh * frame.cy, dw, dh);
      } else {
        ctx.fillStyle = '#e7b59e';
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();
    }
  }
}
