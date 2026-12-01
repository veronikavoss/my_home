import { useEffect, useRef } from 'react';

const ROW_COUNT = 12;
const MAX_IMPULSES = 10;
const TEX_SIZE = 256;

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
    float baseOpen = rowOpenVal * 0.448; // Slim ~5.2% frame on each side when open
    float microSway = sin(uTime * 0.65) * 0.0012 * uv.y * rowOpenVal;

    float leftEdge = clamp(0.502 - baseOpen + microSway, 0.048, 0.504);
    float rightEdge = clamp(0.498 + baseOpen - microSway, 0.496, 0.952);

    float edgeSoft = 0.0035;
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

    // Remap screen UV into left/right gathered cloth space
    float leftClothU = (uv.x / max(leftEdge, 0.001)) * 0.5;
    float rightClothU = 0.5 + ((uv.x - rightEdge) / max(1.0 - rightEdge, 0.001)) * 0.5;
    float isRight = step(0.5 * (leftEdge + rightEdge), uv.x);
    float clothU = mix(leftClothU, rightClothU, isRight);

    // Single lookup from pre-baked seamless luxury silk-velvet texture
    vec4 tex = texture2D(uVelvetTex, vec2(clothU * 1.25, uv.y * 0.65));
    float napHeight = tex.r - 0.5;
    float dNapDx = (tex.g - 0.5) * 2.0;
    float dNapDy = (tex.b - 0.5) * 2.0;
    float foldWarp = (tex.a - 0.5) * 1.4;

    // Monumental, wide sculptural theater drapery folds (fewer, grander waves)
    float pleatBoost = 1.0 + rowOpenVal * 0.32;
    float a1 = clothU * 11.5 + foldWarp * 1.05;
    float a2 = clothU * 21.0 - 0.8 + foldWarp * 0.75;
    float a3 = clothU * 5.2 + 0.7;
    float macroPleats = (sin(a1) * 0.72 + sin(a2) * 0.22 + sin(a3) * 0.34) * 0.72 * pleatBoost;
    float dPleatsDx = (cos(a1) * 0.64 + cos(a2) * 0.36 + cos(a3) * 0.14) * pleatBoost;

    // Calm, heavy theatrical idle air movement + analytical derivatives
    float bPhase1 = uv.y * 3.2 - uTime * 0.42 + clothU * 4.0;
    float bPhase2 = clothU * 8.0 + uTime * 0.32;
    float breeze = sin(bPhase1) * 0.028 + sin(bPhase2) * 0.015;
    float dBreezeDx = cos(bPhase1) * 0.028 * 4.0 + cos(bPhase2) * 0.015 * 8.0;
    float dBreezeDy = cos(bPhase1) * 0.028 * 3.2;

    // Interactive mouse cloth ripples + analytical derivatives (skipped when idle)
    float ripples = 0.0;
    float dRipDx = 0.0;
    float dRipDy = 0.0;
    if (uHasImpulses > 0.5) {
      for (int i = 0; i < 10; i++) {
        vec4 imp = uImpulses[i];
        float age = uTime - imp.z;
        if (age > 0.0 && age < 3.6 && imp.w > 0.001) {
          vec2 d = uv - imp.xy;
          d.y *= 0.68;
          float dist = length(d) + 0.0001;
          float env = exp(-dist * 4.2) * exp(-age * 1.45);
          float phase = dist * 26.0 - age * 7.8;
          float wave = sin(phase) * env;
          float dWaveDr = (cos(phase) * 26.0 - sin(phase) * 4.2) * env;

          float dragEnv = exp(-dist * 7.5) * exp(-age * 2.2) * 2.4;
          vec2 dir = uImpulseDirs[i];
          float drag = dot(d, dir) * dragEnv;

          float wStr = imp.w;
          ripples += (wave * 0.42 + drag) * wStr;
          vec2 radial = d / dist;
          dRipDx += (dWaveDr * 0.42 * radial.x + (dir.x - 7.5 * dot(d, dir) * radial.x) * dragEnv) * wStr;
          dRipDy += (dWaveDr * 0.42 * radial.y + (dir.y - 7.5 * dot(d, dir) * radial.y) * dragEnv) * 0.68 * wStr;
        }
      }
    }

    // Subtle cursor push indentation + analytical derivatives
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

    float h0 = macroPleats + anchor * (breeze + ripples + cursorPush) + napHeight * 0.36;
    float dhdx = dPleatsDx + dNapDx * 0.52 + anchor * (dBreezeDx * 0.12 + dRipDx * 0.075 + dPushDx * 0.08);
    float dhdy = dNapDy * 0.38 + anchor * (dBreezeDy * 0.14 + dRipDy * 0.065 + dPushDy * 0.08);
    vec3 normal = normalize(vec3(-dhdx, -dhdy, 1.0));

    // Theatrical key light + subtle cursor spotlight
    vec3 lightDir = normalize(vec3(-0.35 + (uMouse.x - 0.5) * 0.45 * uMouseActive, -0.45, 0.82));
    vec3 viewDir = vec3(0.0, 0.0, 1.0);
    vec3 halfVec = normalize(lightDir + viewDir);

    float ndl = max(0.0, dot(normal, lightDir));
    float fresnel = pow(max(1.0 - max(0.0, normal.z), 0.0001), 2.1);
    float spec = pow(max(0.0, dot(normal, halfVec)), 6.0);

    // Plush Luxury Blue Velvet palette
    vec3 abyssNavy = vec3(0.004, 0.016, 0.059);
    vec3 royalIndigo = vec3(0.035, 0.118, 0.392);
    vec3 cobaltPile = vec3(0.094, 0.255, 0.761);
    vec3 sapphireSheen = vec3(0.365, 0.557, 0.961);

    float velvetTerm = clamp(ndl * 0.64 + fresnel * 0.72 + h0 * 0.14, 0.0, 1.0);
    vec3 col = mix(abyssNavy, royalIndigo, smoothstep(0.08, 0.54, velvetTerm));
    col = mix(col, cobaltPile, smoothstep(0.46, 0.86, velvetTerm));
    col += sapphireSheen * (spec * 0.30 + fresnel * 0.34);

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

    float centerSeam = 1.0 - (1.0 - smoothstep(0.0, 0.025, abs(uv.x - 0.5))) * 0.42 * (1.0 - smoothstep(0.0, 0.08, rowOpenVal));
    col *= centerSeam;

    // Top rod valance shadow
    col *= mix(0.55, 1.0, smoothstep(0.0, 0.07, uv.y));

    // Vignette & subtle static 35mm film grain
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

function periodicFbm(u, v, basePeriod) {
  let val = 0.0;
  let amp = 0.55;
  let p = basePeriod;
  for (let i = 0; i < 3; i++) {
    val += amp * periodicNoise(u, v, p);
    p *= 2;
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
      const f = periodicFbm(u * 1.0, v * 1.0, 2);
      const warp = periodicFbm(u * 1.2, v * 0.8, 4);
      const crushed = periodicFbm(u * 1.6 + warp * 0.22, v * 1.0 + warp * 0.12, 6);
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
  intensity = 1.0,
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
        st.addImpulse(0.46, 0.35, -0.75, 0.1, 0.95 * st.intensity);
        st.addImpulse(0.54, 0.35, 0.75, 0.1, 0.95 * st.intensity);
      }
    } else if (st.addImpulse) {
      st.addImpulse(0.14, 0.35, 0.75, 0.1, 0.85 * st.intensity);
      st.addImpulse(0.86, 0.35, -0.75, 0.1, 0.85 * st.intensity);
    }
    st.wakeLoop?.();
  }, [isOpen, onHeroReady]);

  useEffect(() => {
    if (breezeSignal === 0) return;
    const timers = [];
    for (let i = 0; i < 6; i++) {
      timers.push(
        setTimeout(() => {
          const st = stateRef.current;
          if (!st.addImpulse) return;
          const x = 0.12 + i * 0.15;
          const y = 0.28 + (i % 2) * 0.22;
          st.addImpulse(x, y, 0.9, 0.25, 1.35 * st.intensity);
        }, i * 55)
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

      // When open & settled, ignore center stage mouse movement to keep GPU at 0%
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
        if (dist > 0.012 && now - lastEmitAt > 28) {
          const dt = Math.max(0.008, (now - lastPointer.t) * 0.001);
          const speed = Math.min(2.2, (dist / dt) * 0.45);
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
      const scale = program ? 0.72 : 1.0;
      const w = program
        ? Math.min(1280, Math.max(1, Math.floor(cw * scale)))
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
      const hasActiveImpulses = nowSec - st.lastImpulseSec < 3.65;
      const recentlyMovedMouse = nowMs - st.lastMouseMoveMs < 1200;
      const isActive = isAnimatingCurtain || hasActiveImpulses || recentlyMovedMouse || mouse.active > 0.01;

      // Adaptive FPS pacing: 60fps during motion, 24fps when idle on closed home screen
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

      mouse.active += (mouse.targetActive - mouse.active) * Math.min(1, dt * 6.0);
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
        gl.uniform1f(uniforms.uHasImpulses, hasActiveImpulses ? 1.0 : 0.0);
        if (hasActiveImpulses) {
          gl.uniform4fv(uniforms.uImpulses, st.impulses);
          gl.uniform2fv(uniforms.uImpulseDirs, st.impulseDirs);
        }

        // When open & settled, scissor-cull ~78% of center pixels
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

      // Stop loop completely on open pages when idle (0% GPU)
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
        addImpulse(0.5, 0.45, 0.7, 0.15, 0.85);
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
