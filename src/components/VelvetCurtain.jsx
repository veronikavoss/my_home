import { useEffect, useRef } from 'react';

const ROW_COUNT = 12;
const MAX_IMPULSES = 8;
const TEX_SIZE = 512;

const VS_SOURCE = `
  attribute vec2 aPos;
  varying vec2 vUv;
  void main() {
    vUv = aPos * 0.5 + 0.5;
    vUv.y = 1.0 - vUv.y;
    gl_Position = vec4(aPos, 0.0, 1.0);
  }
`;

const FS_SOURCE = `
  precision mediump float;
  varying vec2 vUv;

  uniform vec2 uRes;
  uniform float uTime;
  uniform vec2 uMouse;
  uniform vec2 uMouseVel;
  uniform float uMouseActive;
  uniform float uRowOpen[12];
  uniform float uFolds;
  uniform float uTextureDepth;
  uniform float uFlutter;
  uniform float uTrail;
  uniform float uHasImpulses;
  uniform vec4 uImpulses[8];
  uniform vec2 uImpulseDirs[8];
  uniform sampler2D uVelvetTex;

  float sampleRowOpen(float y) {
    float pos = clamp(y, 0.0, 1.0) * 11.0;
    float res = 0.0;
    for (int i = 0; i < 12; i++) {
      float w = max(0.0, 1.0 - abs(pos - float(i)));
      res += uRowOpen[i] * w;
    }
    return res;
  }

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  void main() {
    vec2 uv = vUv;
    float aspect = uRes.x / max(1.0, uRes.y);
    float anchor = smoothstep(0.0, 0.24, uv.y);

    // Top-first, bottom-last staggered opening & closing
    float rowOpenVal = sampleRowOpen(uv.y);
    float baseOpen = rowOpenVal * 0.448;
    float microSway = sin(uTime * 0.65) * 0.0012 * uv.y * rowOpenVal;

    float leftEdge = clamp(0.502 - baseOpen + microSway, 0.048, 0.504);
    float rightEdge = clamp(0.498 + baseOpen - microSway, 0.496, 0.952);

    float edgeSoft = 0.003;
    float onLeft = 1.0 - smoothstep(leftEdge - edgeSoft, leftEdge + edgeSoft, uv.x);
    float onRight = smoothstep(rightEdge - edgeSoft, rightEdge + edgeSoft, uv.x);
    float curtainMask = clamp(onLeft + onRight, 0.0, 1.0);

    // Soft cast shadow onto interior stage along parted edges
    float distToLeft = max(0.0, uv.x - leftEdge);
    float distToRight = max(0.0, rightEdge - uv.x);
    float distToGapEdge = min(distToLeft, distToRight);
    float gapShadow = exp(-distToGapEdge * 58.0) * 0.55 * smoothstep(0.01, 0.15, rowOpenVal) * (1.0 - curtainMask);

    if (curtainMask < 0.005) {
      gl_FragColor = vec4(0.0, 0.0, 0.0, gapShadow);
      return;
    }

    // 1) Instant live cursor sway (zero afterimage when mouse stops)
    float swayShift = 0.0;
    float liveRip = 0.0;
    float liveDx = 0.0;
    float liveDy = 0.0;
    if (uFlutter > 0.005 && uMouseActive > 0.005) {
      vec2 md = uv - uMouse;
      md.y *= 0.72;
      float mDist2 = dot(md, md);
      float bell = exp(-mDist2 * 18.0) * uMouseActive * uFlutter;
      float velWave = dot(md, uMouseVel) * bell;
      liveRip += velWave * 1.4 - bell * 0.12;
      liveDx += (uMouseVel.x * bell - 36.0 * md.x * velWave) * 0.45 + 36.0 * md.x * bell * 0.10;
      liveDy += (uMouseVel.y * bell - 36.0 * md.y * velWave) * 0.35 + 36.0 * md.y * bell * 0.08;
      swayShift += uMouseVel.x * bell * 0.028 * anchor;
    }

    // 2) Short controllable trailing ripple driven by uTrail
    float trailRip = 0.0;
    float trailDx = 0.0;
    float trailDy = 0.0;
    if (uTrail > 0.01 && uFlutter > 0.005 && uHasImpulses > 0.5) {
      float maxAge = 0.18 + uTrail * 1.02;
      float decayRate = mix(9.0, 2.2, uTrail);
      for (int i = 0; i < 8; i++) {
        vec4 imp = uImpulses[i];
        float age = uTime - imp.z;
        if (age > 0.0 && age < maxAge && imp.w > 0.001) {
          vec2 d = uv - imp.xy;
          d.y *= 0.72;
          float dist = length(d) + 0.0001;
          float env = exp(-dist * 5.8) * exp(-age * decayRate);
          float phase = dist * 16.0 - age * 7.8;
          float wave = sin(phase) * env;
          float dWaveDr = (cos(phase) * 16.0 - sin(phase) * 5.8) * env;

          float wStr = imp.w * uFlutter * uTrail;
          trailRip += wave * 0.30 * wStr;
          vec2 radial = d / dist;
          trailDx += dWaveDr * 0.24 * radial.x * wStr;
          trailDy += dWaveDr * 0.24 * radial.y * 0.72 * wStr;

          float dirSign = d.x >= 0.0 ? 1.0 : -1.0;
          swayShift += wave * 0.012 * dirSign * wStr * anchor;
        }
      }
    }
    swayShift = clamp(swayShift, -0.038, 0.038);

    // Remap screen UV into left/right gathered cloth space
    float leftClothU = (uv.x / max(leftEdge, 0.001)) * 0.5;
    float rightClothU = 0.5 + ((uv.x - rightEdge) / max(1.0 - rightEdge, 0.001)) * 0.5;
    float isRight = step(0.5 * (leftEdge + rightEdge), uv.x);
    float clothU = clamp(mix(leftClothU, rightClothU, isRight) - swayShift, 0.0, 1.0);

    // Pre-baked 512x512 brushed silk-velvet texture
    vec4 tex = texture2D(uVelvetTex, vec2(clothU * 1.5, uv.y * 0.85));
    float napHeight = tex.r - 0.5;
    float dNapDx = (tex.g - 0.5) * 2.0;
    float dNapDy = (tex.b - 0.5) * 2.0;
    float foldWarp = (tex.a - 0.5) * 1.35 * (0.35 + 0.65 * uTextureDepth);

    // Parametric drapery folds
    float pleatBoost = 1.0 + rowOpenVal * 0.32;
    float freq = uFolds * 1.15;
    float a1 = clothU * freq + foldWarp;
    float a2 = clothU * (freq * 1.95) - 0.8 + foldWarp * 0.7;
    float a3 = clothU * (freq * 0.45) + 0.6;
    float macroPleats = (sin(a1) * 0.68 + sin(a2) * 0.22 + sin(a3) * 0.34) * 0.66 * pleatBoost;
    float dPleatsDx = (cos(a1) * 0.72 + cos(a2) * 0.42 + cos(a3) * 0.16) * (0.65 + 0.03 * uFolds) * pleatBoost;

    // Subtle ambient breath
    float bPhase = uv.y * 3.0 - uTime * 0.42 + clothU * 4.0;
    float breeze = sin(bPhase) * 0.02;
    float dBreezeDx = cos(bPhase) * 0.08;
    float dBreezeDy = cos(bPhase) * 0.06;

    // Balanced medium velvet pile depth
    float napWeight = mix(0.06, 0.86, uTextureDepth);
    float napSlopeX = mix(0.08, 1.48, uTextureDepth);
    float napSlopeY = mix(0.05, 0.96, uTextureDepth);

    float h0 = macroPleats + anchor * (breeze + liveRip + trailRip) + napHeight * napWeight;
    float dhdx = dPleatsDx + dNapDx * napSlopeX + anchor * (dBreezeDx * 0.10 + liveDx + trailDx);
    float dhdy = dNapDy * napSlopeY + anchor * (dBreezeDy * 0.12 + liveDy + trailDy);
    vec3 normal = normalize(vec3(-dhdx, -dhdy, 1.0));

    vec3 lightDir = normalize(vec3(-0.34 + (uMouse.x - 0.5) * 0.40 * uMouseActive, -0.44, 0.82));
    vec3 viewDir = normalize(vec3(0.0, 0.0, 1.0));
    vec3 halfVec = normalize(lightDir + viewDir);

    float ndl = max(0.0, dot(normal, lightDir));
    float fresnel = pow(max(1.0 - max(0.0, normal.z), 0.0001), 2.15);
    float spec = pow(max(0.0, dot(normal, halfVec)), 9.0);

    vec3 abyssNavy = vec3(0.004, 0.014, 0.058);
    vec3 royalIndigo = vec3(0.038, 0.126, 0.425);
    vec3 cobaltPile = vec3(0.105, 0.278, 0.815);
    vec3 sapphireSheen = vec3(0.41, 0.60, 0.99);

    float velvetTerm = clamp(ndl * 0.63 + fresnel * 0.72 + h0 * 0.16, 0.0, 1.0);
    vec3 col = mix(abyssNavy, royalIndigo, smoothstep(0.08, 0.52, velvetTerm));
    col = mix(col, cobaltPile, smoothstep(0.45, 0.85, velvetTerm));
    col += sapphireSheen * (spec * 0.30 + fresnel * 0.30);

    if (uMouseActive > 0.005) {
      vec2 spotVec = vec2((uv.x - uMouse.x) * aspect, uv.y - uMouse.y);
      float spot = exp(-dot(spotVec, spotVec) * 4.6) * uMouseActive;
      col += sapphireSheen * spot * 0.14 * (0.4 + velvetTerm);
    }

    float innerDist = mix(max(0.0, leftEdge - uv.x), max(0.0, uv.x - rightEdge), isRight);
    col *= mix(0.48, 1.0, smoothstep(0.0, 0.032, innerDist));

    float centerSeam = 1.0 - (1.0 - smoothstep(0.0, 0.024, abs(uv.x - 0.5))) * 0.42 * (1.0 - smoothstep(0.0, 0.08, rowOpenVal));
    col *= centerSeam;

    col *= mix(0.55, 1.0, smoothstep(0.0, 0.07, uv.y));

    vec2 vigUv = uv - 0.5;
    col *= clamp(1.0 - dot(vigUv, vigUv) * 0.68, 0.35, 1.0);

    float grain = (hash(uv * uRes) - 0.5) * 0.016;
    col = clamp(col + grain, 0.0, 1.0);

    float outAlpha = clamp(curtainMask + gapShadow, 0.0, 1.0);
    gl_FragColor = vec4(col * curtainMask, outAlpha);
  }
`;

function easeInOutCubic(t) {
  return t < 0.5 ? 4.0 * t * t * t : 1.0 - Math.pow(-2.0 * t + 2.0, 3) * 0.5;
}

function periodicHash(ix, iy, periodX, periodY) {
  const px = ((ix % periodX) + periodX) % periodX;
  const py = ((iy % periodY) + periodY) % periodY;
  const s = Math.sin(px * 127.1 + py * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function periodicNoise(u, v, periodX, periodY) {
  const x = u * periodX;
  const y = v * periodY;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3.0 - 2.0 * fx);
  const uy = fy * fy * (3.0 - 2.0 * fy);
  const a = periodicHash(ix, iy, periodX, periodY);
  const b = periodicHash(ix + 1, iy, periodX, periodY);
  const c = periodicHash(ix, iy + 1, periodX, periodY);
  const d = periodicHash(ix + 1, iy + 1, periodX, periodY);
  return (a + (b - a) * ux) * (1.0 - uy) + (c + (d - c) * ux) * uy;
}

function periodicFbm(u, v, basePeriodX, basePeriodY, octaves = 3) {
  let val = 0.0;
  let amp = 0.54;
  let px = basePeriodX;
  let py = basePeriodY;
  for (let i = 0; i < octaves; i++) {
    val += amp * periodicNoise(u, v, px, py);
    px *= 2;
    py *= 2;
    amp *= 0.46;
  }
  return val;
}

function createVelvetTexture(gl) {
  const n = TEX_SIZE;
  const nap = new Float32Array(n * n);
  const fold = new Float32Array(n * n);

  for (let y = 0; y < n; y++) {
    const v = y / n;
    for (let x = 0; x < n; x++) {
      const u = x / n;
      const idx = y * n + x;
      const f = periodicFbm(u, v, 3, 3, 3);
      const warp = periodicFbm(u, v, 7, 4, 2);
      const brushed = periodicFbm(u + warp * 0.14, v + warp * 0.08, 24, 11, 3);
      fold[idx] = f;
      nap[idx] = brushed;
    }
  }

  const rgba = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    const ym = (y - 1 + n) % n;
    const yp = (y + 1) % n;
    for (let x = 0; x < n; x++) {
      const xm = (x - 1 + n) % n;
      const xp = (x + 1) % n;
      const idx = y * n + x;
      const dx = Math.max(-1, Math.min(1, (nap[y * n + xp] - nap[y * n + xm]) * 3.0));
      const dy = Math.max(-1, Math.min(1, (nap[yp * n + x] - nap[ym * n + x]) * 3.0));
      const o = idx * 4;
      rgba[o] = Math.round(Math.max(0, Math.min(1, nap[idx])) * 255);
      rgba[o + 1] = Math.round((dx * 0.5 + 0.5) * 255);
      rgba[o + 2] = Math.round((dy * 0.5 + 0.5) * 255);
      rgba[o + 3] = Math.round(Math.max(0, Math.min(1, fold[idx])) * 255);
    }
  }

  const tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
  return tex;
}

export default function VelvetCurtain({
  isOpen,
  breezeSignal = 0,
  folds = 12,
  textureDepth = 0.48,
  flutter = 0.38,
  trail = 0.18,
  onProgress,
  onHeroReady,
}) {
  const containerRef = useRef(null);
  const stateRef = useRef({
    rowOpen: new Float32Array(ROW_COUNT),
    rowStart: new Float32Array(ROW_COUNT),
    rowTarget: isOpen ? 1.0 : 0.0,
    isOpen,
    animElapsed: 99.0,
    heroVisible: !isOpen,
    folds,
    textureDepth,
    flutter,
    trail,
    impulses: new Float32Array(MAX_IMPULSES * 4),
    impulseDirs: new Float32Array(MAX_IMPULSES * 2),
    impulseHead: 0,
    lastImpulseSec: -10,
    lastMouseMoveMs: 0,
    startTime: performance.now(),
    addImpulse: null,
    wakeLoop: null,
  });

  useEffect(() => {
    const st = stateRef.current;
    st.folds = folds;
    st.textureDepth = textureDepth;
    st.flutter = flutter;
    st.trail = trail;
    st.wakeLoop?.();
  }, [folds, textureDepth, flutter, trail]);

  useEffect(() => {
    const st = stateRef.current;
    if (st.isOpen === isOpen) return;
    st.isOpen = isOpen;
    for (let i = 0; i < ROW_COUNT; i++) {
      st.rowStart[i] = st.rowOpen[i];
    }
    st.rowTarget = isOpen ? 1.0 : 0.0;
    st.animElapsed = 0.0;

    if (isOpen) {
      st.heroVisible = false;
      onHeroReady?.(false);
    }
    st.wakeLoop?.();
  }, [isOpen, onHeroReady]);

  useEffect(() => {
    if (breezeSignal === 0) return;
    const timers = [];
    for (let i = 0; i < 4; i++) {
      timers.push(
        setTimeout(() => {
          const st = stateRef.current;
          if (!st.addImpulse) return;
          const x = 0.18 + i * 0.21;
          const y = 0.3 + (i % 2) * 0.2;
          st.addImpulse(x, y, 0.9, 0.2, 0.9);
        }, i * 75)
      );
    }
    return () => timers.forEach(clearTimeout);
  }, [breezeSignal]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const st = stateRef.current;
    if (isOpen) {
      st.rowOpen.fill(1.0);
      st.rowStart.fill(1.0);
      st.rowTarget = 1.0;
      st.heroVisible = false;
    }

    let canvas = document.createElement('canvas');
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    container.appendChild(canvas);

    const mouse = { x: 0.5, y: 0.5, vx: 0.0, vy: 0.0, active: 0.0, targetActive: 0.0 };
    let lastPointer = null;
    let lastEmitAt = 0;
    let lastFrameTime = performance.now();
    let lastDrawMs = 0;
    let rafId = 0;

    function getNowSec() {
      return (performance.now() - st.startTime) * 0.001;
    }

    function wakeLoop() {
      if (rafId || document.hidden) return;
      lastFrameTime = performance.now();
      rafId = requestAnimationFrame(animate);
    }
    st.wakeLoop = wakeLoop;

    function addImpulse(nx, ny, vx, vy, strength) {
      const nowSec = getNowSec();
      const idx4 = st.impulseHead * 4;
      const idx2 = st.impulseHead * 2;
      st.impulses[idx4] = nx;
      st.impulses[idx4 + 1] = ny;
      st.impulses[idx4 + 2] = nowSec;
      st.impulses[idx4 + 3] = strength;
      st.impulseDirs[idx2] = vx;
      st.impulseDirs[idx2 + 1] = vy;
      st.impulseHead = (st.impulseHead + 1) % MAX_IMPULSES;
      st.lastImpulseSec = nowSec;
      wakeLoop();
    }
    st.addImpulse = addImpulse;

    function onPointerMove(e) {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      const nx = Math.min(1, Math.max(0, e.clientX / w));
      const ny = Math.min(1, Math.max(0, e.clientY / h));
      const now = performance.now();

      const openAndSettled = st.isOpen && st.animElapsed > 1.45;
      const onSideCurtain = nx < 0.14 || nx > 0.86;

      if (openAndSettled && !onSideCurtain) {
        if (mouse.targetActive !== 0.0) {
          mouse.targetActive = 0.0;
          wakeLoop();
        }
        lastPointer = null;
        return;
      }

      mouse.x = nx;
      mouse.y = ny;
      mouse.targetActive = 1.0;
      st.lastMouseMoveMs = now;
      wakeLoop();

      if (lastPointer) {
        const dx = nx - lastPointer.x;
        const dy = ny - lastPointer.y;
        const dt = Math.max(0.008, (now - lastPointer.t) * 0.001);
        const dist = Math.hypot(dx, dy);

        const instVx = Math.max(-1.6, Math.min(1.6, (dx / dt) * 0.36));
        const instVy = Math.max(-1.6, Math.min(1.6, (dy / dt) * 0.36));
        mouse.vx = mouse.vx * 0.55 + instVx * 0.45;
        mouse.vy = mouse.vy * 0.55 + instVy * 0.45;

        if (st.trail > 0.01 && dist > 0.014 && now - lastEmitAt > 36) {
          const speed = Math.min(1.5, (dist / dt) * 0.32);
          addImpulse(nx, ny, dx / dist, dy / dist, 0.35 + speed * 0.5);
          lastEmitAt = now;
        }
      }
      lastPointer = { x: nx, y: ny, t: now };
    }

    function onPointerLeave() {
      mouse.targetActive = 0.0;
      lastPointer = null;
      wakeLoop();
    }

    function onVisibilityChange() {
      if (document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        wakeLoop();
      }
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('mouseleave', onPointerLeave);
    document.addEventListener('visibilitychange', onVisibilityChange);

    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: true,
      powerPreference: 'low-power',
    });

    function compileShader(type, src) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    }

    let program = null;
    let uniforms = null;
    let velvetTex = null;

    if (gl) {
      const vs = compileShader(gl.VERTEX_SHADER, VS_SOURCE);
      const fs = compileShader(gl.FRAGMENT_SHADER, FS_SOURCE);
      if (vs && fs) {
        program = gl.createProgram();
        gl.attachShader(program, vs);
        gl.attachShader(program, fs);
        gl.linkProgram(program);
        if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
          gl.useProgram(program);
          const buf = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, buf);
          gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
          const loc = gl.getAttribLocation(program, 'aPos');
          gl.enableVertexAttribArray(loc);
          gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

          velvetTex = createVelvetTexture(gl);

          uniforms = {
            uRes: gl.getUniformLocation(program, 'uRes'),
            uTime: gl.getUniformLocation(program, 'uTime'),
            uMouse: gl.getUniformLocation(program, 'uMouse'),
            uMouseVel: gl.getUniformLocation(program, 'uMouseVel'),
            uMouseActive: gl.getUniformLocation(program, 'uMouseActive'),
            uRowOpen: gl.getUniformLocation(program, 'uRowOpen[0]'),
            uFolds: gl.getUniformLocation(program, 'uFolds'),
            uTextureDepth: gl.getUniformLocation(program, 'uTextureDepth'),
            uFlutter: gl.getUniformLocation(program, 'uFlutter'),
            uTrail: gl.getUniformLocation(program, 'uTrail'),
            uHasImpulses: gl.getUniformLocation(program, 'uHasImpulses'),
            uImpulses: gl.getUniformLocation(program, 'uImpulses[0]'),
            uImpulseDirs: gl.getUniformLocation(program, 'uImpulseDirs[0]'),
            uVelvetTex: gl.getUniformLocation(program, 'uVelvetTex'),
          };
          gl.uniform1i(uniforms.uVelvetTex, 0);
        } else {
          program = null;
        }
      }
    }

    let ctx2d = null;
    if (!program) {
      const freshCanvas = canvas.cloneNode(false);
      container.replaceChild(freshCanvas, canvas);
      canvas = freshCanvas;
      ctx2d = canvas.getContext('2d');
    }

    function syncSize() {
      const cw = Math.max(1, container.clientWidth);
      const ch = Math.max(1, container.clientHeight);
      const dpr = program ? Math.min(window.devicePixelRatio || 1, 1.25) : 1.0;
      const w = program
        ? Math.min(1600, Math.max(1, Math.floor(cw * dpr)))
        : Math.max(1, Math.floor(cw));
      const h = Math.max(1, Math.floor((ch / cw) * w));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        if (gl && program) gl.viewport(0, 0, w, h);
        wakeLoop();
      }
    }

    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(syncSize);
      ro.observe(container);
    } else {
      window.addEventListener('resize', syncSize);
    }
    syncSize();

    function sampleRowOpenJS(y) {
      const pos = Math.min(1.0, Math.max(0.0, y)) * (ROW_COUNT - 1);
      const i0 = Math.floor(pos);
      const i1 = Math.min(ROW_COUNT - 1, i0 + 1);
      const f = pos - i0;
      return st.rowOpen[i0] * (1.0 - f) + st.rowOpen[i1] * f;
    }

    function renderFallback(nowSec) {
      if (!ctx2d) return;
      const w = canvas.width;
      const h = canvas.height;
      ctx2d.clearRect(0, 0, w, h);
      const foldCount = Math.max(6, Math.round(st.folds));

      const drawSide = (isRight) => {
        ctx2d.save();
        ctx2d.beginPath();
        if (!isRight) {
          ctx2d.moveTo(0, 0);
          for (let r = 0; r <= 24; r++) {
            const vy = r / 24;
            const roVal = sampleRowOpenJS(vy);
            const edge = Math.max(0.048, Math.min(0.504, 0.502 - roVal * 0.448)) * w;
            ctx2d.lineTo(edge, vy * h);
          }
          ctx2d.lineTo(0, h);
        } else {
          ctx2d.moveTo(w, 0);
          for (let r = 0; r <= 24; r++) {
            const vy = r / 24;
            const roVal = sampleRowOpenJS(vy);
            const edge = Math.max(0.496, Math.min(0.952, 0.498 + roVal * 0.448)) * w;
            ctx2d.lineTo(edge, vy * h);
          }
          ctx2d.lineTo(w, h);
        }
        ctx2d.closePath();
        ctx2d.clip();

        const span = (0.5 - sampleRowOpenJS(0.5) * 0.448 + 0.04) * w;
        const startX = isRight ? w - span : 0;
        for (let i = 0; i < foldCount; i++) {
          const x = startX + (i / foldCount) * span;
          const sway = Math.sin(nowSec * 0.6 + i * 0.8 + mouse.x * 2.0) * 2 * st.flutter;
          const shade = 0.5 + 0.5 * Math.sin(i * 1.5 + sway * 0.08);
          const g = ctx2d.createLinearGradient(x, 0, x + span / foldCount + 6, 0);
          g.addColorStop(0, '#020512');
          g.addColorStop(0.5, shade > 0.55 ? '#1e4ad6' : '#0b2270');
          g.addColorStop(1, '#020512');
          ctx2d.fillStyle = g;
          ctx2d.fillRect(x, 0, span / foldCount + 2, h);
        }
        ctx2d.restore();
      };

      drawSide(false);
      drawSide(true);
    }

    let lastReportedAvg = -1;

    function animate(nowMs) {
      rafId = 0;
      if (document.hidden) return;

      const nowSec = (nowMs - st.startTime) * 0.001;
      const isAnimatingCurtain = st.animElapsed <= 1.45;
      const maxAge = 0.18 + st.trail * 1.02;
      const hasActiveImpulses = st.trail > 0.01 && (nowSec - st.lastImpulseSec < maxAge + 0.05);
      const hasVel = Math.abs(mouse.vx) > 0.004 || Math.abs(mouse.vy) > 0.004;
      const recentlyMovedMouse = nowMs - st.lastMouseMoveMs < 900;
      const isActive = isAnimatingCurtain || hasActiveImpulses || hasVel || recentlyMovedMouse || mouse.active > 0.01;

      const minFrameMs = isActive ? 15 : 41;
      if (nowMs - lastDrawMs < minFrameMs) {
        rafId = requestAnimationFrame(animate);
        return;
      }
      lastDrawMs = nowMs;

      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameTime) * 0.001));
      lastFrameTime = nowMs;

      st.animElapsed += dt;
      const rowDuration = 0.9;
      let openSum = 0.0;
      for (let i = 0; i < ROW_COUNT; i++) {
        const y = i / (ROW_COUNT - 1);
        const delay = Math.pow(y, 1.15) * 0.45;
        const t = Math.min(1.0, Math.max(0.0, (st.animElapsed - delay) / rowDuration));
        st.rowOpen[i] = st.rowStart[i] + (st.rowTarget - st.rowStart[i]) * easeInOutCubic(t);
        openSum += st.rowOpen[i];
      }
      const avgOpen = openSum / ROW_COUNT;

      if (Math.abs(avgOpen - lastReportedAvg) > 0.004) {
        lastReportedAvg = avgOpen;
        onProgress?.(avgOpen);
      }

      if (!st.isOpen && st.rowOpen[ROW_COUNT - 1] < 0.35 && !st.heroVisible) {
        st.heroVisible = true;
        onHeroReady?.(true);
      }

      mouse.active += (mouse.targetActive - mouse.active) * Math.min(1, dt * 8.0);
      if (mouse.targetActive === 0 && mouse.active < 0.005) {
        mouse.active = 0;
      }

      const velDecay = Math.exp(-dt * 12.0);
      mouse.vx *= velDecay;
      mouse.vy *= velDecay;
      if (Math.abs(mouse.vx) < 0.002) mouse.vx = 0;
      if (Math.abs(mouse.vy) < 0.002) mouse.vy = 0;

      if (program && gl && uniforms) {
        gl.disable(gl.SCISSOR_TEST);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        gl.uniform2f(uniforms.uRes, canvas.width, canvas.height);
        gl.uniform1f(uniforms.uTime, nowSec);
        gl.uniform2f(uniforms.uMouse, mouse.x, mouse.y);
        gl.uniform2f(uniforms.uMouseVel, mouse.vx, mouse.vy);
        gl.uniform1f(uniforms.uMouseActive, mouse.active);
        gl.uniform1fv(uniforms.uRowOpen, st.rowOpen);
        gl.uniform1f(uniforms.uFolds, st.folds);
        gl.uniform1f(uniforms.uTextureDepth, st.textureDepth);
        gl.uniform1f(uniforms.uFlutter, st.flutter);
        gl.uniform1f(uniforms.uTrail, st.trail);
        gl.uniform1f(uniforms.uHasImpulses, hasActiveImpulses ? 1.0 : 0.0);
        if (hasActiveImpulses) {
          gl.uniform4fv(uniforms.uImpulses, st.impulses);
          gl.uniform2fv(uniforms.uImpulseDirs, st.impulseDirs);
        }

        if (st.isOpen && st.animElapsed > 1.45) {
          const w = canvas.width;
          const h = canvas.height;
          const leftW = Math.ceil(w * 0.11);
          const rightX = Math.floor(w * 0.89);
          gl.enable(gl.SCISSOR_TEST);
          gl.scissor(0, 0, leftW, h);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          gl.scissor(rightX, 0, w - rightX, h);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          gl.disable(gl.SCISSOR_TEST);
        } else {
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
      } else {
        renderFallback(nowSec);
      }

      const canSleep =
        st.isOpen &&
        st.animElapsed > 1.45 &&
        !hasActiveImpulses &&
        mouse.targetActive === 0 &&
        mouse.active === 0 &&
        mouse.vx === 0 &&
        mouse.vy === 0;

      if (!canSleep) {
        rafId = requestAnimationFrame(animate);
      }
    }

    wakeLoop();

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('mouseleave', onPointerLeave);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (ro) ro.disconnect();
      else window.removeEventListener('resize', syncSize);
      if (gl && velvetTex) {
        gl.deleteTexture(velvetTex);
      }
      if (canvas.parentNode === container) {
        container.removeChild(canvas);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 30,
        pointerEvents: 'none',
      }}
    />
  );
}
