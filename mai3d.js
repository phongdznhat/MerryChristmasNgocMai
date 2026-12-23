(() => {
  "use strict";

  const canvas = document.getElementById("mai-canvas");
  if (!canvas || typeof THREE === "undefined") return;

  let renderer = null;
  let scene = null;
  let camera = null;
  let maiGroup = null;
  let petalsMesh = null;
  let petalData = [];
  let fireflies = null;
  let running = false;
  let rafId = 0;
  let clock = new THREE.Clock();
  let elapsed = 0;
  let isBuilt = false;

  // Interactive 3D drag/orbit
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let rotY = 0;
  let rotX = 0;
  let targetRotY = 0;
  let targetRotX = 0;

  let seed = 20261223;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  }

  function makeGlowTex(inner, mid, outer) {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const g = c.getContext("2d");
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, inner);
    r.addColorStop(0.32, mid);
    r.addColorStop(1, outer);
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  function buildTaperedTube(curve, rStart, rEnd, tubularSegs, radialSegs, mat) {
    const geo = new THREE.TubeGeometry(curve, tubularSegs, 1, radialSegs, false);
    const pos = geo.attributes.position;
    const frames = curve.computeFrenetFrames(tubularSegs, false);
    const v = new THREE.Vector3();

    for (let i = 0; i <= tubularSegs; i++) {
      const t = i / tubularSegs;
      const radius = rStart + (rEnd - rStart) * Math.pow(t, 0.82);
      const center = curve.getPointAt(t);
      const N = frames.normals[i];
      const B = frames.binormals[i];

      for (let j = 0; j <= radialSegs; j++) {
        const theta = (j / radialSegs) * Math.PI * 2;
        const sin = Math.sin(theta);
        const cos = -Math.cos(theta);
        const bump = 1 + 0.09 * Math.sin(t * 22 + j * 1.4);
        v.x = center.x + radius * bump * (cos * N.x + sin * B.x);
        v.y = center.y + radius * bump * (cos * N.y + sin * B.y);
        v.z = center.z + radius * bump * (cos * N.z + sin * B.z);
        const idx = i * (radialSegs + 1) + j;
        pos.setXYZ(idx, v.x, v.y, v.z);
      }
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, mat);
  }

  function createSinglePetalGeo() {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.bezierCurveTo(-0.072, 0.028, -0.102, 0.135, -0.04, 0.182);
    s.quadraticCurveTo(0, 0.20, 0.04, 0.182);
    s.bezierCurveTo(0.102, 0.135, 0.072, 0.028, 0, 0);
    const geo = new THREE.ShapeGeometry(s, 4);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      pos.setZ(i, (x * x) * 1.8 + Math.sin(y * 7) * 0.02);
    }
    geo.computeVertexNormals();
    return geo;
  }

  // Merge 5 cupped 3D petals into ONE lightweight BufferGeometry
  // so 10,000 3D 5-petal flowers render in a SINGLE GPU draw call at 60 FPS!
  function createMerged5PetalGeo() {
    const single = createSinglePetalGeo().toNonIndexed();
    const sPos = single.attributes.position.array;
    const sNorm = single.attributes.normal.array;
    const vertCount = single.attributes.position.count;

    const totalVerts = vertCount * 5;
    const mergedPos = new Float32Array(totalVerts * 3);
    const mergedNorm = new Float32Array(totalVerts * 3);

    const m = new THREE.Matrix4();
    const mRotX = new THREE.Matrix4().makeRotationX(0.18);
    const mRotZ = new THREE.Matrix4();
    const nMat = new THREE.Matrix3();
    const v = new THREE.Vector3();
    const n = new THREE.Vector3();

    for (let p = 0; p < 5; p++) {
      mRotZ.makeRotationZ((p * Math.PI * 2) / 5);
      m.multiplyMatrices(mRotZ, mRotX);
      nMat.getNormalMatrix(m);

      const base = p * vertCount * 3;
      for (let i = 0; i < vertCount; i++) {
        const si = i * 3;
        v.set(sPos[si], sPos[si + 1], sPos[si + 2]).applyMatrix4(m);
        n.set(sNorm[si], sNorm[si + 1], sNorm[si + 2]).applyMatrix3(nMat).normalize();

        mergedPos[base + si] = v.x;
        mergedPos[base + si + 1] = v.y;
        mergedPos[base + si + 2] = v.z;

        mergedNorm[base + si] = n.x;
        mergedNorm[base + si + 1] = n.y;
        mergedNorm[base + si + 2] = n.z;
      }
    }

    const out = new THREE.BufferGeometry();
    out.setAttribute("position", new THREE.BufferAttribute(mergedPos, 3));
    out.setAttribute("normal", new THREE.BufferAttribute(mergedNorm, 3));
    return out;
  }

  function createMaiScene() {
    if (isBuilt) return;
    isBuilt = true;
    seed = 20261223;

    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: "high-performance"
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.5));
    renderer.setSize(window.innerWidth, window.innerHeight);

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.1, 100);
    camera.position.set(0, 0.15, 11.6);

    // Rich golden evening lighting
    scene.add(new THREE.AmbientLight(0xffe8bc, 0.96));

    const sunKey = new THREE.DirectionalLight(0xfff2c8, 2.45);
    sunKey.position.set(4.5, 5.5, 6.5);
    scene.add(sunKey);

    const canopyFill = new THREE.PointLight(0xffb83c, 3.8, 24);
    canopyFill.position.set(-2.0, 1.5, 4.2);
    scene.add(canopyFill);

    const leftRim = new THREE.PointLight(0xffd066, 2.4, 20);
    leftRim.position.set(-4.5, -0.5, 2.5);
    scene.add(leftRim);

    const backAmber = new THREE.DirectionalLight(0xff9628, 1.5);
    backAmber.position.set(-6, -2, -4);
    scene.add(backAmber);

    maiGroup = new THREE.Group();
    scene.add(maiGroup);

    const barkMat = new THREE.MeshStandardMaterial({
      color: 0x3b2315,
      roughness: 0.88,
      metalness: 0.06
    });

    // InstancedMaterial supports per-instance vibrant golden-yellow color variations
    const instPetalMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xcf8406,
      emissiveIntensity: 0.34,
      roughness: 0.36,
      metalness: 0.04,
      side: THREE.DoubleSide
    });

    const centerMat = new THREE.MeshStandardMaterial({
      color: 0xe66e14,
      emissive: 0xb84306,
      emissiveIntensity: 0.48,
      roughness: 0.45
    });

    const budMat = new THREE.MeshStandardMaterial({
      color: 0xf4c82d,
      emissive: 0x996408,
      emissiveIntensity: 0.36,
      roughness: 0.4
    });

    const curves = [];

    // MASSIVE ancient gnarled trunk anchored firmly on the RIGHT side
    const mainTrunk = new THREE.CatmullRomCurve3([
      new THREE.Vector3(4.15, -3.95, 0.25),
      new THREE.Vector3(3.85, -2.15, 0.18),
      new THREE.Vector3(3.15, -0.55, -0.05),
      new THREE.Vector3(1.55, 0.68, 0.18),
      new THREE.Vector3(-0.75, 1.65, 0.1),
      new THREE.Vector3(-3.05, 2.25, -0.1),
      new THREE.Vector3(-4.95, 2.45, -0.22)
    ]);
    maiGroup.add(buildTaperedTube(mainTrunk, 0.46, 0.05, 48, 12, barkMat));
    curves.push({ curve: mainTrunk, tMin: 0.30, tMax: 1.0, weight: 1.4, spread: 0.52 });

    // Exposed gnarled roots gripping bottom-right
    const rootDefs = [
      [new THREE.Vector3(3.95, -3.15, 0.22), new THREE.Vector3(3.25, -3.85, 0.52), new THREE.Vector3(2.45, -4.15, 0.72)],
      [new THREE.Vector3(4.18, -3.25, 0.18), new THREE.Vector3(4.65, -3.95, 0.42), new THREE.Vector3(5.05, -4.18, 0.55)],
      [new THREE.Vector3(4.05, -3.35, 0.08), new THREE.Vector3(3.7, -4.05, -0.35), new THREE.Vector3(3.35, -4.25, -0.58)]
    ];
    rootDefs.forEach((pts) => {
      maiGroup.add(buildTaperedTube(new THREE.CatmullRomCurve3(pts), 0.2, 0.075, 14, 8, barkMat));
    });

    // 7 HUGE layered sweeping canopies arching dramatically toward the LEFT
    const cCrown = new THREE.CatmullRomCurve3([
      mainTrunk.getPointAt(0.48),
      new THREE.Vector3(1.15, 2.15, -0.28),
      new THREE.Vector3(-1.05, 3.05, -0.14),
      new THREE.Vector3(-3.35, 3.42, 0.08),
      new THREE.Vector3(-4.55, 3.32, 0.16)
    ]);
    maiGroup.add(buildTaperedTube(cCrown, 0.22, 0.036, 36, 10, barkMat));
    curves.push({ curve: cCrown, tMin: 0.14, tMax: 1.0, weight: 1.5, spread: 0.56 });

    const cMidHigh = new THREE.CatmullRomCurve3([
      mainTrunk.getPointAt(0.44),
      new THREE.Vector3(0.95, 0.95, 0.48),
      new THREE.Vector3(-1.25, 1.18, 0.36),
      new THREE.Vector3(-3.45, 1.12, 0.12),
      new THREE.Vector3(-5.05, 0.92, -0.08)
    ]);
    maiGroup.add(buildTaperedTube(cMidHigh, 0.23, 0.036, 36, 10, barkMat));
    curves.push({ curve: cMidHigh, tMin: 0.12, tMax: 1.0, weight: 1.6, spread: 0.58 });

    const cMidLow = new THREE.CatmullRomCurve3([
      mainTrunk.getPointAt(0.36),
      new THREE.Vector3(1.35, -0.15, 0.56),
      new THREE.Vector3(-0.75, -0.28, 0.42),
      new THREE.Vector3(-2.95, -0.15, 0.16),
      new THREE.Vector3(-4.55, -0.32, -0.05)
    ]);
    maiGroup.add(buildTaperedTube(cMidLow, 0.21, 0.034, 34, 9, barkMat));
    curves.push({ curve: cMidLow, tMin: 0.14, tMax: 1.0, weight: 1.5, spread: 0.56 });

    const cLowLeft = new THREE.CatmullRomCurve3([
      mainTrunk.getPointAt(0.28),
      new THREE.Vector3(1.65, -1.15, 0.45),
      new THREE.Vector3(-0.35, -1.42, 0.52),
      new THREE.Vector3(-2.25, -1.32, 0.28),
      new THREE.Vector3(-3.85, -1.18, 0.05)
    ]);
    maiGroup.add(buildTaperedTube(cLowLeft, 0.18, 0.032, 32, 9, barkMat));
    curves.push({ curve: cLowLeft, tMin: 0.16, tMax: 1.0, weight: 1.35, spread: 0.52 });

    const cFore = new THREE.CatmullRomCurve3([
      mainTrunk.getPointAt(0.24),
      new THREE.Vector3(1.55, -2.05, 0.85),
      new THREE.Vector3(-0.15, -2.28, 0.72),
      new THREE.Vector3(-1.85, -2.08, 0.48),
      new THREE.Vector3(-2.95, -1.92, 0.25)
    ]);
    maiGroup.add(buildTaperedTube(cFore, 0.135, 0.026, 26, 8, barkMat));
    curves.push({ curve: cFore, tMin: 0.20, tMax: 1.0, weight: 1.15, spread: 0.46 });

    const cBack = new THREE.CatmullRomCurve3([
      mainTrunk.getPointAt(0.54),
      new THREE.Vector3(0.45, 1.55, -0.78),
      new THREE.Vector3(-1.65, 2.05, -0.86),
      new THREE.Vector3(-3.75, 1.98, -0.72)
    ]);
    maiGroup.add(buildTaperedTube(cBack, 0.16, 0.03, 28, 8, barkMat));
    curves.push({ curve: cBack, tMin: 0.16, tMax: 1.0, weight: 1.25, spread: 0.5 });

    const cRight = new THREE.CatmullRomCurve3([
      mainTrunk.getPointAt(0.26),
      new THREE.Vector3(3.65, 0.35, -0.35),
      new THREE.Vector3(4.15, 1.75, -0.18),
      new THREE.Vector3(3.65, 2.85, 0.12)
    ]);
    maiGroup.add(buildTaperedTube(cRight, 0.16, 0.03, 24, 8, barkMat));
    curves.push({ curve: cRight, tMin: 0.20, tMax: 1.0, weight: 1.0, spread: 0.44 });

    // Secondary & tertiary twigs fanning out from every canopy
    const twigSources = [
      { parent: mainTrunk, ts: [0.46, 0.62, 0.76, 0.88, 0.95] },
      { parent: cCrown, ts: [0.28, 0.48, 0.68, 0.85] },
      { parent: cMidHigh, ts: [0.24, 0.44, 0.64, 0.82] },
      { parent: cMidLow, ts: [0.26, 0.46, 0.68, 0.86] },
      { parent: cLowLeft, ts: [0.28, 0.52, 0.76] },
      { parent: cFore, ts: [0.35, 0.65, 0.88] },
      { parent: cBack, ts: [0.32, 0.58, 0.82] },
      { parent: cRight, ts: [0.35, 0.68] }
    ];

    twigSources.forEach(({ parent, ts }) => {
      ts.forEach((t) => {
        const start = parent.getPointAt(t);
        const dir = new THREE.Vector3(
          -0.78 + (rand() - 0.5) * 1.1,
          0.32 + (rand() - 0.5) * 0.95,
          (rand() - 0.5) * 1.05
        ).normalize();
        const len = 0.85 + rand() * 0.95;
        const mid = start.clone().addScaledVector(dir, len * 0.5).add(new THREE.Vector3(0, (rand() - 0.35) * 0.3, (rand() - 0.5) * 0.3));
        const end = start.clone().addScaledVector(dir, len);
        const twig = new THREE.CatmullRomCurve3([start, mid, end]);
        maiGroup.add(buildTaperedTube(twig, 0.052, 0.014, 12, 6, barkMat));
        curves.push({ curve: twig, tMin: 0.22, tMax: 1.0, weight: 0.62, spread: 0.42 });
      });
    });

    // -------------------------------------------------------------------------
    // 10,000 GPU-INSTANCED 3D 5-PETAL GOLDEN MAI FLOWERS + 2,500 BUDS!
    // (Only 3 draw calls total -> silky smooth 60 FPS even on iPhone 11 Pro Max!)
    // -------------------------------------------------------------------------
    const TOTAL_FLOWERS = 10000;
    const TOTAL_BUDS = 2500;

    const mergedFlowerGeo = createMerged5PetalGeo();
    const centerGeo = new THREE.SphereGeometry(0.044, 6, 5);
    const budGeo = new THREE.SphereGeometry(0.05, 6, 5);

    const flowerInst = new THREE.InstancedMesh(mergedFlowerGeo, instPetalMat, TOTAL_FLOWERS);
    const centerInst = new THREE.InstancedMesh(centerGeo, centerMat, TOTAL_FLOWERS);
    const budInst = new THREE.InstancedMesh(budGeo, budMat, TOTAL_BUDS);

    // Build weighted picker across all canopies and twigs
    let totalWeight = 0;
    const cumWeights = curves.map((c) => {
      totalWeight += c.weight;
      return totalWeight;
    });
    function pickCurve() {
      const r = rand() * totalWeight;
      for (let i = 0; i < cumWeights.length; i++) {
        if (r <= cumWeights[i]) return curves[i];
      }
      return curves[curves.length - 1];
    }

    const tmpObj = new THREE.Object3D();
    const tmpCol = new THREE.Color();
    const palette = ["#fff076", "#ffe347", "#ffd230", "#ffbe1f", "#ffe96b", "#ffdb3d"];

    for (let i = 0; i < TOTAL_FLOWERS; i++) {
      const c = pickCurve();
      const t = c.tMin + rand() * (c.tMax - c.tMin);
      const basePos = c.curve.getPointAt(t);

      // Soft Gaussian-like cluster offset around each branch
      const rad = (rand() + rand()) * 0.5 * c.spread * (0.65 + 0.55 * t);
      const theta = rand() * Math.PI * 2;
      const phi = (rand() - 0.5) * Math.PI;
      const ox = Math.cos(theta) * Math.cos(phi) * rad;
      const oy = Math.sin(phi) * rad * 0.86;
      const oz = Math.sin(theta) * Math.cos(phi) * rad;

      const s = 0.42 + rand() * 0.48;
      tmpObj.position.set(basePos.x + ox, basePos.y + oy, basePos.z + oz);
      tmpObj.rotation.set((rand() - 0.5) * 1.4, (rand() - 0.5) * 1.5, rand() * Math.PI * 2);
      tmpObj.scale.setScalar(s);
      tmpObj.updateMatrix();

      flowerInst.setMatrixAt(i, tmpObj.matrix);
      centerInst.setMatrixAt(i, tmpObj.matrix);

      tmpCol.set(palette[Math.floor(rand() * palette.length)]);
      flowerInst.setColorAt(i, tmpCol);
    }

    flowerInst.instanceMatrix.needsUpdate = true;
    centerInst.instanceMatrix.needsUpdate = true;
    if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
    maiGroup.add(flowerInst);
    maiGroup.add(centerInst);

    // 2,500 golden-green buds nestled among the blossoms
    for (let i = 0; i < TOTAL_BUDS; i++) {
      const c = pickCurve();
      const t = c.tMin + rand() * (c.tMax - c.tMin);
      const basePos = c.curve.getPointAt(t);
      const rad = (rand() + rand()) * 0.5 * c.spread * 1.1;
      const theta = rand() * Math.PI * 2;
      const phi = (rand() - 0.5) * Math.PI;

      tmpObj.position.set(
        basePos.x + Math.cos(theta) * Math.cos(phi) * rad,
        basePos.y + Math.sin(phi) * rad * 0.85,
        basePos.z + Math.sin(theta) * Math.cos(phi) * rad
      );
      tmpObj.rotation.set(rand() * 3.14, rand() * 3.14, rand() * 3.14);
      const bs = 0.42 + rand() * 0.45;
      tmpObj.scale.set(bs * 0.72, bs * 1.25, bs * 0.72);
      tmpObj.updateMatrix();
      budInst.setMatrixAt(i, tmpObj.matrix);
    }
    budInst.instanceMatrix.needsUpdate = true;
    maiGroup.add(budInst);

    // Subtle warm golden aura sprites along major canopies
    const glowTex = makeGlowTex("rgba(255,228,110,0.34)", "rgba(255,180,38,0.12)", "rgba(180,90,10,0)");
    const auraMat = new THREE.SpriteMaterial({
      map: glowTex,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    for (let i = 0; i < 42; i++) {
      const c = pickCurve();
      const p = c.curve.getPointAt(c.tMin + rand() * (c.tMax - c.tMin));
      const halo = new THREE.Sprite(auraMat);
      halo.position.copy(p);
      halo.scale.setScalar(1.4 + rand() * 0.9);
      maiGroup.add(halo);
    }

    // 140 Falling 3D golden petals drifting across the night sky
    const petalCount = 140;
    const fallPetalGeo = createSinglePetalGeo();
    const fallPetalMat = new THREE.MeshStandardMaterial({
      color: 0xffe44d,
      emissive: 0xd99208,
      emissiveIntensity: 0.42,
      roughness: 0.34,
      side: THREE.DoubleSide
    });
    petalsMesh = new THREE.InstancedMesh(fallPetalGeo, fallPetalMat, petalCount);
    petalData = [];
    for (let i = 0; i < petalCount; i++) {
      petalData.push({
        x: (Math.random() - 0.42) * 14,
        y: (Math.random() - 0.5) * 9.5,
        z: (Math.random() - 0.5) * 5.8,
        vx: -0.45 - Math.random() * 0.5,
        vy: -0.42 - Math.random() * 0.58,
        rx: Math.random() * Math.PI * 2,
        ry: Math.random() * Math.PI * 2,
        rz: Math.random() * Math.PI * 2,
        vrx: (Math.random() - 0.5) * 1.6,
        vry: (Math.random() - 0.5) * 1.6,
        scale: 0.58 + Math.random() * 0.62
      });
    }
    scene.add(petalsMesh);

    // Floating warm golden bokeh fireflies
    const ffCount = 165;
    const ffPos = new Float32Array(ffCount * 3);
    for (let i = 0; i < ffCount; i++) {
      ffPos[i * 3] = (Math.random() - 0.5) * 14;
      ffPos[i * 3 + 1] = (Math.random() - 0.5) * 8.5;
      ffPos[i * 3 + 2] = (Math.random() - 0.5) * 6.5;
    }
    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute("position", new THREE.BufferAttribute(ffPos, 3));
    fireflies = new THREE.Points(
      ffGeo,
      new THREE.PointsMaterial({
        map: makeGlowTex("rgba(255,244,180,0.95)", "rgba(255,202,68,0.45)", "rgba(255,150,20,0)"),
        size: 0.36,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    scene.add(fireflies);

    // Pointer drag to orbit/tilt the giant 3D mai tree smoothly
    canvas.addEventListener("pointerdown", (e) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.setPointerCapture?.(e.pointerId);
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      targetRotY = THREE.MathUtils.clamp(targetRotY + dx * 0.007, -0.75, 0.75);
      targetRotX = THREE.MathUtils.clamp(targetRotX + dy * 0.005, -0.35, 0.35);
    });
    const endDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      canvas.releasePointerCapture?.(e.pointerId);
    };
    canvas.addEventListener("pointerup", endDrag);
    canvas.addEventListener("pointercancel", endDrag);
  }

  const dummy = new THREE.Object3D();

  function resize() {
    if (!renderer || !camera) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.position.z = w <= 640 ? 12.6 : 11.6;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.5));
    renderer.setSize(w, h);
  }

  function animate() {
    if (!running) return;
    rafId = requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    elapsed += dt;

    if (!dragging) {
      targetRotX *= 0.985;
    }
    rotY += (targetRotY - rotY) * Math.min(1, dt * 5);
    rotX += (targetRotX - rotX) * Math.min(1, dt * 5);

    const isMobile = window.innerWidth <= 640;
    const baseScale = isMobile ? 0.72 : 1.02;
    const bloomEase = 1 - Math.pow(1 - Math.min(1, elapsed / 1.15), 3);
    maiGroup.scale.setScalar(baseScale * (0.7 + bloomEase * 0.3));
    maiGroup.position.x = isMobile ? -0.2 : -0.35;
    maiGroup.position.y = isMobile ? 0.15 : 0.05;
    maiGroup.rotation.y = Math.sin(elapsed * 0.32) * 0.1 + rotY;
    maiGroup.rotation.x = Math.sin(elapsed * 0.25) * 0.035 + rotX;

    for (let i = 0; i < petalData.length; i++) {
      const p = petalData[i];
      p.x += (p.vx + Math.sin(elapsed * 1.1 + i) * 0.2) * dt;
      p.y += p.vy * dt;
      p.rx += p.vrx * dt;
      p.ry += p.vry * dt;
      p.rz += 0.6 * dt;

      if (p.y < -4.8 || p.x < -7.5) {
        p.x = 1.8 + Math.random() * 6.0;
        p.y = 4.4 + Math.random() * 1.8;
        p.z = (Math.random() - 0.5) * 5.2;
      }

      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rx, p.ry, p.rz);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      petalsMesh.setMatrixAt(i, dummy.matrix);
    }
    petalsMesh.instanceMatrix.needsUpdate = true;

    fireflies.rotation.y = elapsed * 0.04;
    fireflies.position.y = Math.sin(elapsed * 0.55) * 0.12;

    renderer.render(scene, camera);
  }

  window.MaiScene = {
    start() {
      createMaiScene();
      resize();
      elapsed = 0;
      targetRotX = 0;
      targetRotY = 0;
      rotX = 0;
      rotY = 0;
      clock = new THREE.Clock();
      running = true;
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(animate);
    },
    stop() {
      running = false;
      cancelAnimationFrame(rafId);
      if (renderer) renderer.clear();
    }
  };

  window.addEventListener("resize", () => {
    if (running) resize();
  });
})();
