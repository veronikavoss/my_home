import { useEffect, useRef } from 'react';

const ROW_COUNT = 12;
const MAX_IMPULSES = 20;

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
  precision highp float;
  varying vec2 vUv;

  uniform vec2 uRes;
  uniform float uTime;
  uniform vec2 uMouse;
  uniform float uMouseActive;
  uniform float uRowOpen[12];
  uniform float uIntensity;
  uniform vec4 uImpulses[20];
  uniform vec2 uImpulseDirs[20];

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

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.02;
      a *= 0.5;
    }
    return v;
  }

  float curtainHeight(vec2 clothUv, vec2 screenUv, float anchor, float pleatBoost) {
    float x = clothUv.x;

    // Heavy vertical drapery pleats mapped in cloth space
    float p1 = sin(x * 26.0 + fbm(vec2(x * 3.4, clothUv.y * 1.4)) * 2.1);
    float p2 = sin(x * 52.0 - 1.1 + fbm(vec2(x * 6.5, clothUv.y * 2.8)) * 1.7) * 0.46;
    float p3 = sin(x * 11.0 + 0.6) * 0.52;
    float macroPleats = (p1 + p2 + p3) * 0.52 * pleatBoost;

    // Calm, heavy theatrical idle air movement
    float breeze = sin(screenUv.y * 3.6 - uTime * 0.45 + x * 5.2) * 0.032
                 + sin(x * 11.0 + uTime * 0.35) * 0.018;

    // Crushed velvet micro-nap (vertically stretched)
    vec2 napCoord = vec2(x * 14.0, clothUv.y * 4.5);
    float warp = fbm(napCoord + vec2(0.0, uTime * 0.01));
    float crushedNap = fbm(napCoord * 2.4 + vec2(warp * 1.9, warp * 0.9)) - 0.5;

    // Interactive mouse cloth ripples in screen space
    float ripples = 0.0;
    for (int i = 0; i < 20; i++) {
      vec4 imp = uImpulses[i];
      float age = uTime - imp.z;
      if (age > 0.0 && age < 3.6 && imp.w > 0.001) {
        vec2 d = screenUv - imp.xy;
        d.y *= 0.68;
        float dist = length(d);
        float wave = sin(dist * 26.0 - age * 7.8) * exp(-dist * 4.2) * exp(-age * 1.45);
        float drag = dot(d, uImpulseDirs[i]) * exp(-dist * 7.5) * exp(-age * 2.2) * 2.4;
        ripples += (wave * 0.42 + drag) * imp.w;
      }
    }

    // Subtle cursor push indentation
    vec2 md = screenUv - uMouse;
    md.y *= 0.72;
    float mDist = length(md);
    float cursorPush = -exp(-mDist * mDist * 38.0) * 0.22 * uMouseActive * uIntensity;

    return macroPleats + anchor * (breeze + ripples + cursorPush) + crushedNap * 0.58;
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
    vec2 clothUv = vec2(clothU, uv.y);

    float pleatBoost = 1.0 + rowOpenVal * 0.35;
    float clothSpan = mix(max(leftEdge, 0.045), max(1.0 - rightEdge, 0.045), isRight);
    float eps = 0.004;
    float clothEpsX = eps * (0.5 / clothSpan);

    float h0 = curtainHeight(clothUv, uv, anchor, pleatBoost);
    float hx = curtainHeight(clothUv + vec2(clothEpsX, 0.0), uv, anchor, pleatBoost);
    float hy = curtainHeight(clothUv + vec2(0.0, eps), uv, anchor, pleatBoost);

    vec3 normal = normalize(vec3((h0 - hx) * 4.2, (h0 - hy) * 2.6, 1.0));

    // Theatrical key light + subtle cursor spotlight
    vec3 lightDir = normalize(vec3(-0.35 + (uMouse.x - 0.5) * 0.45 * uMouseActive, -0.45, 0.82));
    vec3 viewDir = normalize(vec3(0.0, 0.0, 1.0));
    vec3 halfVec = normalize(lightDir + viewDir);

    float ndl = max(0.0, dot(normal, lightDir));
    float fresnel = pow(max(1.0 - max(0.0, dot(normal, viewDir)), 0.0001), 2.4);
    float spec = pow(max(0.0, dot(normal, halfVec)), 14.0);

    // Crushed Blue Velvet palette
    vec3 abyssNavy = vec3(0.008, 0.020, 0.075);
    vec3 royalIndigo = vec3(0.043, 0.135, 0.440);
    vec3 cobaltPile = vec3(0.118, 0.290, 0.840);
    vec3 sapphireSheen = vec3(0.43, 0.61, 1.0);

    float velvetTerm = clamp(ndl * 0.62 + fresnel * 0.78 + h0 * 0.18, 0.0, 1.0);
    vec3 col = mix(abyssNavy, royalIndigo, smoothstep(0.08, 0.52, velvetTerm));
    col = mix(col, cobaltPile, smoothstep(0.45, 0.84, velvetTerm));
    col += sapphireSheen * (spec * 0.42 + fresnel * 0.26);

    // Cursor spotlight sheen
    vec2 spotVec = vec2((uv.x - uMouse.x) * aspect, uv.y - uMouse.y);
    float spot = exp(-dot(spotVec, spotVec) * 4.5) * uMouseActive;
    col += sapphireSheen * spot * 0.16 * (0.4 + velvetTerm);

    // Inner parted fold darkening & center seam shadow when closed
    float innerDist = mix(max(0.0, leftEdge - uv.x), max(0.0, uv.x - rightEdge), isRight);
    float innerFoldShadow = smoothstep(0.0, 0.032, innerDist);
    col *= mix(0.48, 1.0, innerFoldShadow);

    float centerSeam = 1.0 - (1.0 - smoothstep(0.0, 0.025, abs(uv.x - 0.5))) * 0.42 * (1.0 - smoothstep(0.0, 0.08, rowOpenVal));
    col *= centerSeam;

    // Top rod valance shadow
    col *= mix(0.55, 1.0, smoothstep(0.0, 0.07, uv.y));

    // Vignette & subtle 35mm film grain
    vec2 vigUv = uv - 0.5;
    float vignette = 1.0 - dot(vigUv, vigUv) * 0.68;
    col *= clamp(vignette, 0.35, 1.0);

    float grain = (hash(uv * uRes + fract(uTime * 17.0) * 100.0) - 0.5) * 0.03;
    col = clamp(col + grain, 0.0, 1.0);

    float outAlpha = clamp(curtainMask + gapShadow, 0.0, 1.0);
    gl_FragColor = vec4(col * curtainMask, outAlpha);
  }
`;

function easeInOutCubic(t) {
  return t < 0.5 ? 4.0 * t * t * t : 1.0 - Math.pow(-2.0 * t + 2.0, 3) * 0.5;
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
    startTime: performance.now(),
    addImpulse: null,
  });

  // Sync intensity prop
  useEffect(() => {
    stateRef.current.intensity = intensity;
  }, [intensity]);

  // Trigger top-first, bottom-last opening/closing when isOpen changes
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
  }, [isOpen, onHeroReady]);

  // Trigger gentle breeze sweep on demand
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
    // Initialize immediately if mounted directly on an open route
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
    let rafId = 0;

    function getNowSec() {
      return (performance.now() - st.startTime) * 0.001;
    }

    function addImpulse(nx, ny, vx, vy, strength) {
      const idx4 = st.impulseHead * 4;
      const idx2 = st.impulseHead * 2;
      st.impulses[idx4] = nx;
      st.impulses[idx4 + 1] = ny;
      st.impulses[idx4 + 2] = getNowSec();
      st.impulses[idx4 + 3] = strength;
      st.impulseDirs[idx2] = vx;
      st.impulseDirs[idx2 + 1] = vy;
      st.impulseHead = (st.impulseHead + 1) % MAX_IMPULSES;
    }
    st.addImpulse = addImpulse;

    function onPointerMove(e) {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      const nx = Math.min(1, Math.max(0, e.clientX / w));
      const ny = Math.min(1, Math.max(0, e.clientY / h));
      mouse.x = nx;
      mouse.y = ny;
      mouse.targetActive = 1.0;

      const now = performance.now();
      if (lastPointer) {
        const dx = nx - lastPointer.x;
        const dy = ny - lastPointer.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.01 && now - lastEmitAt > 24) {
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
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('mouseleave', onPointerLeave);

    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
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

          uniforms = {
            uRes: gl.getUniformLocation(program, 'uRes'),
            uTime: gl.getUniformLocation(program, 'uTime'),
            uMouse: gl.getUniformLocation(program, 'uMouse'),
            uMouseActive: gl.getUniformLocation(program, 'uMouseActive'),
            uRowOpen: gl.getUniformLocation(program, 'uRowOpen[0]'),
            uIntensity: gl.getUniformLocation(program, 'uIntensity'),
            uImpulses: gl.getUniformLocation(program, 'uImpulses[0]'),
            uImpulseDirs: gl.getUniformLocation(program, 'uImpulseDirs[0]'),
          };
        } else {
          program = null;
        }
      }
    }

    // Safe 2D Canvas fallback if WebGL is unavailable
    let ctx2d = null;
    if (!program) {
      const freshCanvas = canvas.cloneNode(false);
      container.replaceChild(freshCanvas, canvas);
      canvas = freshCanvas;
      ctx2d = canvas.getContext('2d');
    }

    function syncSize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(container.clientWidth * dpr));
      const h = Math.max(1, Math.floor(container.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        if (gl && program) gl.viewport(0, 0, w, h);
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
      const folds = 24;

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
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameTime) * 0.001));
      lastFrameTime = nowMs;
      const nowSec = (nowMs - st.startTime) * 0.001;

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

      if (program && gl && uniforms) {
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform2f(uniforms.uRes, canvas.width, canvas.height);
        gl.uniform1f(uniforms.uTime, nowSec);
        gl.uniform2f(uniforms.uMouse, mouse.x, mouse.y);
        gl.uniform1f(uniforms.uMouseActive, mouse.active);
        gl.uniform1fv(uniforms.uRowOpen, st.rowOpen);
        gl.uniform1f(uniforms.uIntensity, st.intensity);
        gl.uniform4fv(uniforms.uImpulses, st.impulses);
        gl.uniform2fv(uniforms.uImpulseDirs, st.impulseDirs);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else {
        renderFallback(nowSec);
      }

      rafId = requestAnimationFrame(animate);
    }

    const introTimer = setTimeout(() => {
      addImpulse(0.5, 0.45, 0.7, 0.15, 0.85);
    }, 180);

    rafId = requestAnimationFrame(animate);

    return () => {
      clearTimeout(introTimer);
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('mouseleave', onPointerLeave);
      if (ro) ro.disconnect();
      else window.removeEventListener('resize', syncSize);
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
