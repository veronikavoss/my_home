import { useEffect, useRef } from 'react';

const ROW_COUNT = 12;
const MAX_IMPULSES = 10;
const TEX_SIZE = 512;

const VARIANT_MAP = {
  criterion: 0,
  silk: 1,
  noir: 2,
  velour: 3,
};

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
  uniform float uMouseActive;
  uniform float uRowOpen[12];
  uniform float uIntensity;
  uniform float uHasImpulses;
  uniform float uVariant;
  uniform vec4 uImpulses[10];
  uniform vec2 uImpulseDirs[10];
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

    // Silky mouse flutter displacement + surface ripples (clean 1.4s decay, no lingering afterimage)
    float ripples = 0.0;
    float dRipDx = 0.0;
    float dRipDy = 0.0;
    float swayShift = 0.0;
    if (uHasImpulses > 0.5) {
      for (int i = 0; i < 10; i++) {
        vec4 imp = uImpulses[i];
        float age = uTime - imp.z;
        if (age > 0.0 && age < 1.4 && imp.w > 0.001) {
          vec2 d = uv - imp.xy;
          d.y *= 0.72;
          float dist = length(d) + 0.0001;
          float env = exp(-dist * 5.2) * exp(-age * 2.5);
          float phase = dist * 16.5 - age * 7.6;
          float wave = sin(phase) * env;
          float dWaveDr = (cos(phase) * 16.5 - sin(phase) * 5.2) * env;

          float dragEnv = exp(-dist * 8.0) * exp(-age * 3.4) * 1.8;
          vec2 dir = uImpulseDirs[i];
          float drag = dot(d, dir) * dragEnv;

          float wStr = imp.w;
          ripples += (wave * 0.34 + drag) * wStr;
          vec2 radial = d / dist;
          dRipDx += (dWaveDr * 0.34 * radial.x + (dir.x - 8.0 * dot(d, dir) * radial.x) * dragEnv) * wStr;
          dRipDy += (dWaveDr * 0.34 * radial.y + (dir.y - 8.0 * dot(d, dir) * radial.y) * dragEnv) * 0.72 * wStr;

          float dirSign = d.x >= 0.0 ? 1.0 : -1.0;
          swayShift += (dir.x * dragEnv * 0.022 + wave * 0.011 * dirSign) * wStr * anchor;
        }
      }
      swayShift = clamp(swayShift, -0.035, 0.035);
    }

    // Remap screen UV into left/right gathered cloth space + physical sway displacement
    float leftClothU = (uv.x / max(leftEdge, 0.001)) * 0.5;
    float rightClothU = 0.5 + ((uv.x - rightEdge) / max(1.0 - rightEdge, 0.001)) * 0.5;
    float isRight = step(0.5 * (leftEdge + rightEdge), uv.x);
    float clothU = clamp(mix(leftClothU, rightClothU, isRight) - swayShift, 0.0, 1.0);

    // Crisp 512x512 seamless crushed-velvet lookup
    vec2 texScale = uVariant < 0.5
      ? vec2(1.45, 0.88)
      : (uVariant < 1.5 ? vec2(1.1, 0.68) : (uVariant < 2.5 ? vec2(1.8, 0.95) : vec2(1.3, 0.8)));
    vec4 tex = texture2D(uVelvetTex, vec2(clothU * texScale.x, uv.y * texScale.y));
    float napHeight = tex.r - 0.5;
    float dNapDx = (tex.g - 0.5) * 2.0;
    float dNapDy = (tex.b - 0.5) * 2.0;
    float foldWarp = (tex.a - 0.5) * 2.2;

    float pleatBoost = 1.0 + rowOpenVal * 0.34;
    float macroPleats = 0.0;
    float dPleatsDx = 0.0;
    float napWeight = 0.72;
    float napSlopeX = 1.45;
    float napSlopeY = 0.95;

    if (uVariant < 0.5) {
      float a1 = clothU * 14.0 + foldWarp * 1.15;
      float a2 = clothU * 27.0 - 0.9 + foldWarp * 0.85;
      float a3 = clothU * 6.2 + 0.5;
      macroPleats = (sin(a1) * 0.52 + sin(a2) * 0.24 + sin(a3) * 0.38) * 0.62 * pleatBoost;
      dPleatsDx = (cos(a1) * 0.72 + cos(a2) * 0.55 + cos(a3) * 0.18) * pleatBoost;
      napWeight = 0.88;
      napSlopeX = 1.85;
      napSlopeY = 1.15;
    } else if (uVariant < 1.5) {
      float a1 = clothU * 11.5 + foldWarp * 0.75;
      float a2 = clothU * 21.0 - 0.7 + foldWarp * 0.5;
      float a3 = clothU * 5.2 + 0.7;
      macroPleats = (sin(a1) * 0.72 + sin(a2) * 0.20 + sin(a3) * 0.34) * 0.74 * pleatBoost;
      dPleatsDx = (cos(a1) * 0.68 + cos(a2) * 0.34 + cos(a3) * 0.14) * pleatBoost;
      napWeight = 0.38;
      napSlopeX = 0.72;
      napSlopeY = 0.45;
    } else if (uVariant < 2.5) {
      // Variant 2: Midnight Noir (style 03)
      float a1 = clothU * 19.0 + foldWarp * 1.0;
      float a2 = clothU * 38.0 - 1.1 + foldWarp * 0.8;
      float a3 = clothU * 8.5 + 0.4;
      macroPleats = (sin(a1) * 0.58 + sin(a2) * 0.34 + sin(a3) * 0.36) * 0.65 * pleatBoost;
      dPleatsDx = (cos(a1) * 0.92 + cos(a2) * 0.76 + cos(a3) * 0.20) * pleatBoost;
      napWeight = 0.78;
      napSlopeX = 1.65;
      napSlopeY = 1.05;
    } else {
      float a1 = clothU * 12.5 + uv.y * 0.6 + foldWarp * 0.6;
      float a2 = clothU * 24.0 - 0.5;
      float a3 = clothU * 5.8 + 0.9;
      macroPleats = (sin(a1) * 0.66 + sin(a2) * 0.18 + sin(a3) * 0.34) * 0.66 * pleatBoost;
      dPleatsDx = (cos(a1) * 0.62 + cos(a2) * 0.28 + cos(a3) * 0.14) * pleatBoost;
      napWeight = 0.48;
      napSlopeX = 0.95;
      napSlopeY = 0.65;
    }

    // Calm ambient idle movement
    float bPhase1 = uv.y * 3.0 - uTime * 0.42 + clothU * 4.0;
    float bPhase2 = clothU * 7.5 + uTime * 0.30;
    float breeze = sin(bPhase1) * 0.024 + sin(bPhase2) * 0.012;
    float dBreezeDx = cos(bPhase1) * 0.024 * 4.0 + cos(bPhase2) * 0.012 * 7.5;
    float dBreezeDy = cos(bPhase1) * 0.024 * 3.0;

    // Gentle cursor indentation
    float cursorPush = 0.0;
    float dPushDx = 0.0;
    float dPushDy = 0.0;
    if (uMouseActive > 0.005) {
      vec2 md = uv - uMouse;
      md.y *= 0.72;
      float mDist2 = dot(md, md);
      float push = -exp(-mDist2 * 38.0) * 0.22 * uMouseActive * uIntensity;
      cursorPush = push;
      dPushDx = -push * 76.0 * md.x;
      dPushDy = -push * 76.0 * md.y * 0.72;
    }

    float h0 = macroPleats + anchor * (breeze + ripples + cursorPush) + napHeight * napWeight;
    float dhdx = dPleatsDx + dNapDx * napSlopeX + anchor * (dBreezeDx * 0.12 + dRipDx * 0.15 + dPushDx * 0.09);
    float dhdy = dNapDy * napSlopeY + anchor * (dBreezeDy * 0.14 + dRipDy * 0.12 + dPushDy * 0.09);
    vec3 normal = normalize(vec3(-dhdx, -dhdy, 1.0));

    // Theatrical key light + cursor spotlight
    vec3 lightDir = normalize(vec3(-0.34 + (uMouse.x - 0.5) * 0.42 * uMouseActive, -0.44, 0.82));
    vec3 viewDir = normalize(vec3(0.0, 0.0, 1.0));
    vec3 halfVec = normalize(lightDir + viewDir);

    float ndl = max(0.0, dot(normal, lightDir));
    float fresnel = pow(max(1.0 - max(0.0, normal.z), 0.0001), 2.2);
    float specPower = uVariant < 0.5 ? 10.0 : (uVariant < 1.5 ? 7.0 : (uVariant < 2.5 ? 13.0 : 8.5));
    float spec = pow(max(0.0, dot(normal, halfVec)), specPower);

    vec3 abyssNavy = uVariant > 2.5 ? vec3(0.004, 0.010, 0.042) : vec3(0.004, 0.013, 0.055);
    vec3 royalIndigo = uVariant > 2.5 ? vec3(0.026, 0.088, 0.310) : vec3(0.040, 0.132, 0.445);
    vec3 cobaltPile = uVariant < 0.5
      ? vec3(0.118, 0.305, 0.865)
      : (uVariant < 1.5 ? vec3(0.095, 0.258, 0.775) : (uVariant < 2.5 ? vec3(0.128, 0.315, 0.890) : vec3(0.070, 0.195, 0.620)));
    vec3 sapphireSheen = uVariant < 0.5
      ? vec3(0.45, 0.64, 1.0)
      : (uVariant < 1.5 ? vec3(0.38, 0.57, 0.97) : (uVariant < 2.5 ? vec3(0.48, 0.67, 1.0) : vec3(0.34, 0.51, 0.88)));

    float velvetTerm = clamp(ndl * 0.62 + fresnel * 0.74 + h0 * 0.20, 0.0, 1.0);
    vec3 col = mix(abyssNavy, royalIndigo, smoothstep(0.08, 0.52, velvetTerm));
    col = mix(col, cobaltPile, smoothstep(0.44, 0.84, velvetTerm));
    col += sapphireSheen * (spec * 0.34 + fresnel * 0.30);

    // Cursor spotlight sheen
    if (uMouseActive > 0.005) {
      vec2 spotVec = vec2((uv.x - uMouse.x) * aspect, uv.y - uMouse.y);
      float spot = exp(-dot(spotVec, spotVec) * 4.5) * uMouseActive;
      col += sapphireSheen * spot * 0.16 * (0.4 + velvetTerm);
    }

    // Inner parted fold darkening & center seam shadow when closed
    float innerDist = mix(max(0.0, leftEdge - uv.x), max(0.0, uv.x - rightEdge), isRight);
    float innerFoldShadow = smoothstep(0.0, 0.032, innerDist);
    col *= mix(0.48, 1.0, innerFoldShadow);

    float centerSeam = 1.0 - (1.0 - smoothstep(0.0, 0.024, abs(uv.x - 0.5))) * 0.42 * (1.0 - smoothstep(0.0, 0.08, rowOpenVal));
    col *= centerSeam;

    col *= mix(0.55, 1.0, smoothstep(0.0, 0.07, uv.y));

    vec2 vigUv = uv - 0.5;
    float vignette = 1.0 - dot(vigUv, vigUv) * 0.68;
    col *= clamp(vignette, 0.35, 1.0);

    float grain = (hash(uv * uRes) - 0.5) * 0.018;
    col = clamp(col + grain, 0.0, 1.0);

    float outAlpha = clamp(curtainMask + gapShadow, 0.0, 1.0);
    gl_FragColor = vec4(col * curtainMask, outAlpha);
  }
`;

function easeInOutCubic(t) {
  return t < 0.5 ? 4.0 * t * t * t : 1.0 - Math.pow(-2.0 * t + 2.0, 3) * 0.5;
}

function periodicHash(ix, iy, period) {
  const px = ((ix % period) + period) % period;
  const py = ((iy % period) + period) % period;
  const s = Math.sin(px * 127.1 + py * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function periodicNoise(u, v, period) {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3.0 - 2.0 * fx);
  const uy = fy * fy * (3.0 - 2.0 * fy);
  const a = periodicHash(ix, iy, period);
  const b = periodicHash(ix + 1, iy, period);
  const c = periodicHash(ix, iy + 1, period);
  const d = periodicHash(ix + 1, iy + 1, period);
  return (a + (b - a) * ux) * (1.0 - uy) + (c + (d - c) * ux) * uy;
}

function periodicFbm(u, v, basePeriod, octaves = 3) {
  let val = 0.0;
  let amp = 0.52;
  let p = basePeriod;
  for (let i = 0; i < octaves; i++) {
    val += amp * periodicNoise(u, v, p);
    p *= 2;
    amp *= 0.48;
  }
  return val;
}

function ridgedCrushedFbm(u, v, basePeriod) {
  let val = 0.0;
  let amp = 0.52;
  let p = basePeriod;
  for (let i = 0; i < 4; i++) {
    const n = periodicNoise(u, v, p);
    const ridge = 1.0 - Math.abs(2.0 * n - 1.0);
    val += amp * ridge * ridge;
    p *= 2;
    amp *= 0.5;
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
      const f = periodicFbm(u, v, 3, 3);
      const warp = periodicFbm(u * 2.0, v * 1.0, 6, 3);
      const crushed = ridgedCrushedFbm(u * 2.5 + warp * 0.24, v * 1.0 + warp * 0.12, 10);
      fold[idx] = f;
      nap[idx] = crushed;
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
      const dx = Math.max(-1, Math.min(1, (nap[y * n + xp] - nap[y * n + xm]) * 4.8));
      const dy = Math.max(-1, Math.min(1, (nap[yp * n + x] - nap[ym * n + x]) * 4.8));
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
  intensity = 1.0,
  variant = 'noir',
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
    intensity,
    variantId: VARIANT_MAP[variant] ?? 2,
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
    stateRef.current.intensity = intensity;
  }, [intensity]);

  useEffect(() => {
    stateRef.current.variantId = VARIANT_MAP[variant] ?? 2;
    stateRef.current.wakeLoop?.();
  }, [variant]);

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
      if (st.addImpulse) {
        st.addImpulse(0.46, 0.35, -0.7, 0.1, 0.75 * st.intensity);
        st.addImpulse(0.54, 0.35, 0.7, 0.1, 0.75 * st.intensity);
      }
    } else if (st.addImpulse) {
      st.addImpulse(0.14, 0.35, 0.7, 0.1, 0.7 * st.intensity);
      st.addImpulse(0.86, 0.35, -0.7, 0.1, 0.7 * st.intensity);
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
          st.addImpulse(x, y, 0.9, 0.2, 1.05 * st.intensity);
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

    const mouse = { x: 0.5, y: 0.5, active: 0.0, targetActive: 0.0 };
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
        const dist = Math.hypot(dx, dy);
        if (dist > 0.010 && now - lastEmitAt > 28) {
          const dt = Math.max(0.008, (now - lastPointer.t) * 0.001);
          const speed = Math.min(2.0, (dist / dt) * 0.42);
          const vx = dx / Math.max(0.0001, dist);
          const vy = dy / Math.max(0.0001, dist);
          addImpulse(nx, ny, vx, vy, (0.45 + speed * 0.65) * st.intensity);
          lastEmitAt = now;
          lastPointer = { x: nx, y: ny, t: now };
        }
      } else {
        lastPointer = { x: nx, y: ny, t: now };
      }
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
            uMouseActive: gl.getUniformLocation(program, 'uMouseActive'),
            uRowOpen: gl.getUniformLocation(program, 'uRowOpen[0]'),
            uIntensity: gl.getUniformLocation(program, 'uIntensity'),
            uHasImpulses: gl.getUniformLocation(program, 'uHasImpulses'),
            uVariant: gl.getUniformLocation(program, 'uVariant'),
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
      const folds = 12;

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
        for (let i = 0; i < folds; i++) {
          const x = startX + (i / folds) * span;
          const sway = Math.sin(nowSec * 0.6 + i * 0.8 + mouse.x * 2.0) * 2 * st.intensity;
          const shade = 0.5 + 0.5 * Math.sin(i * 1.5 + sway * 0.08);
          const g = ctx2d.createLinearGradient(x, 0, x + span / folds + 6, 0);
          g.addColorStop(0, '#020512');
          g.addColorStop(0.5, shade > 0.55 ? '#1e4ad6' : '#0b2270');
          g.addColorStop(1, '#020512');
          ctx2d.fillStyle = g;
          ctx2d.fillRect(x, 0, span / folds + 2, h);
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
      const hasActiveImpulses = nowSec - st.lastImpulseSec < 1.45;
      const recentlyMovedMouse = nowMs - st.lastMouseMoveMs < 1100;
      const isActive = isAnimatingCurtain || hasActiveImpulses || recentlyMovedMouse || mouse.active > 0.01;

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

      if (program && gl && uniforms) {
        gl.disable(gl.SCISSOR_TEST);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        gl.uniform2f(uniforms.uRes, canvas.width, canvas.height);
        gl.uniform1f(uniforms.uTime, nowSec);
        gl.uniform2f(uniforms.uMouse, mouse.x, mouse.y);
        gl.uniform1f(uniforms.uMouseActive, mouse.active);
        gl.uniform1fv(uniforms.uRowOpen, st.rowOpen);
        gl.uniform1f(uniforms.uIntensity, st.intensity);
        gl.uniform1f(uniforms.uVariant, st.variantId);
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
        mouse.active === 0;

      if (!canSleep) {
        rafId = requestAnimationFrame(animate);
      }
    }

    const introTimer = setTimeout(() => {
      if (!st.isOpen) {
        addImpulse(0.5, 0.45, 0.65, 0.15, 0.85);
      }
    }, 180);

    wakeLoop();

    return () => {
      clearTimeout(introTimer);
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
