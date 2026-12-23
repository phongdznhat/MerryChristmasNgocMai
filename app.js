(() => {
  "use strict";

  const CFG = window.NOEL_CONFIG || {};
  document.title = CFG.title || "Đêm Giáng sinh";

  const bgCanvas = document.getElementById("bg-canvas");
  const bgCtx = bgCanvas.getContext("2d");
  const sceneCanvas = document.getElementById("scene");
  const soundBtn = document.getElementById("sound-switch");
  const stageHint = document.getElementById("stage-hint");
  const memoryStage = document.getElementById("memory-stage");
  const portraitEl = document.getElementById("memory-portrait");
  const greetingTitle = document.getElementById("greeting-title");
  const greetingBody = document.getElementById("greeting-body");
  const heartOverlay = document.getElementById("heart-overlay");
  const heartLoveBtn = document.getElementById("heart-love-btn");
  const burstFlash = document.getElementById("burst-flash");
  const maiStage = document.getElementById("mai-stage");
  const maiTitle = document.getElementById("mai-title");
  const maiName = document.getElementById("mai-name");
  const toastEl = document.getElementById("toast");

  // Populate content from config
  greetingTitle.textContent = CFG.heading || "Merry Christmas";
  heartLoveBtn.textContent = CFG.heartText || "Anh yêu em";
  maiTitle.textContent = CFG.maiTitle || "Merry Christmas";
  maiName.textContent = CFG.maiName || "Ngọc Mai";

  if (CFG.photoUrl) {
    portraitEl.src = CFG.photoUrl;
    portraitEl.addEventListener("error", () => portraitEl.classList.add("missing"));
  } else {
    portraitEl.classList.add("missing");
  }

  // Stage state:
  // "snowflake" -> "forming" -> "tree" -> "revealing" -> "revealed" -> "heart-forming" -> "heart" -> "blackout" -> "mai"
  let stage = "snowflake";
  let stageTime = 0;
  let formProgress = 0;
  let dockProgress = 0;
  let heartProgress = 0;
  let wantMusic = true;
  let userMuted = false;
  let toastTimer = null;
  let typeTimer = null;
  let blackoutTimer = null;
  let hasStartedTyping = false;
  let letterFinished = false;

  // Pointer drag state
  let isDragging = false;
  let pointerMoved = 0;
  let lastPointerX = 0;
  let lastPointerY = 0;
  let rotOffsetY = 0;
  let rotOffsetX = 0;
  let targetRotOffsetY = 0;
  let targetRotOffsetX = 0;

  function setHint(text) {
    stageHint.textContent = text || "";
  }

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("visible"), 2800);
  }

  function setStage(nextStage) {
    stage = nextStage;
    stageTime = 0;
    document.body.dataset.stage = nextStage;

    if (nextStage === "snowflake") {
      heartOverlay.setAttribute("aria-hidden", "true");
      maiStage.setAttribute("aria-hidden", "true");
      sceneCanvas.setAttribute("aria-label", "Bông tuyết 3D. Kéo để xoay, chạm để tạo cây thông.");
      setHint(CFG.hints?.snowflake || "Chạm vào bông tuyết để tạo cây thông");
    } else if (nextStage === "forming") {
      sceneCanvas.setAttribute("aria-label", "Đang tạo cây thông Giáng sinh.");
      setHint("");
    } else if (nextStage === "tree") {
      sceneCanvas.setAttribute("aria-label", "Cây thông. Kéo nhẹ để nghiêng, chạm vào cây để mở ảnh và thư.");
      setHint(CFG.hints?.tree || "Chạm vào cây thông để mở ảnh và thư");
    } else if (nextStage === "revealing") {
      sceneCanvas.setAttribute("aria-label", "Đang mở ảnh và thư Giáng sinh.");
      setHint("");
    } else if (nextStage === "revealed") {
      heartOverlay.setAttribute("aria-hidden", "true");
      memoryStage.setAttribute("aria-hidden", "false");
      sceneCanvas.setAttribute("aria-label", "Cây thông bên ảnh và thư. Chạm lần nữa để hiện trái tim.");
      setHint(letterFinished ? (CFG.hints?.revealed || "Chạm lần nữa để hiện trái tim") : "");
    } else if (nextStage === "heart-forming") {
      memoryStage.setAttribute("aria-hidden", "true");
      heartOverlay.setAttribute("aria-hidden", "true");
      sceneCanvas.setAttribute("aria-label", "Các hạt ánh sáng đang tích tụ thành trái tim.");
      setHint("");
    } else if (nextStage === "heart") {
      heartOverlay.setAttribute("aria-hidden", "false");
      sceneCanvas.setAttribute("aria-label", "Trái tim ánh sáng 3D. Bấm Anh yêu em để mở bất ngờ.");
      setHint(CFG.hints?.heart || "Kéo để xoay trái tim · Bấm \"Anh yêu em\" nhé");
    } else if (nextStage === "blackout") {
      heartOverlay.setAttribute("aria-hidden", "true");
      setHint("");
    } else if (nextStage === "mai") {
      maiStage.setAttribute("aria-hidden", "false");
      setHint(CFG.hints?.mai || "Chạm để xem lại từ đầu");
    }
  }

  function updateSoundUI(playing) {
    soundBtn.dataset.playing = playing ? "true" : "false";
    soundBtn.setAttribute("aria-pressed", playing ? "true" : "false");
    soundBtn.setAttribute("aria-label", playing ? "Tắt nhạc" : "Bật nhạc");
  }

  function playCurrentStageTrack() {
    if (userMuted || !window.NoelAudio) return;
    const track = stage === "mai" ? "lawrence" : "xmas";
    window.NoelAudio.play(track);
  }

  function tryPlayMusic() {
    playCurrentStageTrack();
  }

  function pauseMusic() {
    window.NoelAudio?.stop();
    updateSoundUI(false);
  }

  window.NoelAudio?.setOnStateChange((playing) => {
    updateSoundUI(playing);
  });

  soundBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (stage === "snowflake") {
      wantMusic = !wantMusic;
      userMuted = !wantMusic;
      updateSoundUI(false);
      if (wantMusic) showToast(CFG.hints?.musicWait || "Nhạc sẽ phát khi cây thông xuất hiện.");
      return;
    }

    if (window.NoelAudio?.isPlaying()) {
      userMuted = true;
      pauseMusic();
    } else {
      userMuted = false;
      wantMusic = true;
      playCurrentStageTrack();
    }
  });

  setStage("snowflake");

  // ---------------------------------------------------------------------------
  // 1. Background Canvas: Twinkling stars + drifting 6-point snowflakes
  // ---------------------------------------------------------------------------
  let bgW = 0;
  let bgH = 0;
  let bgStars = [];
  let bgFlakes = [];

  function initBg() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    bgW = window.innerWidth;
    bgH = window.innerHeight;
    bgCanvas.width = Math.floor(bgW * dpr);
    bgCanvas.height = Math.floor(bgH * dpr);
    bgCanvas.style.width = `${bgW}px`;
    bgCanvas.style.height = `${bgH}px`;
    bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const starCount = Math.min(360, Math.floor((bgW * bgH) / 3400));
    bgStars = Array.from({ length: starCount }, () => ({
      x: Math.random() * bgW,
      y: Math.random() * bgH,
      r: 0.4 + Math.random() * 1.35,
      a: 0.16 + Math.random() * 0.72,
      speed: 0.8 + Math.random() * 2.2,
      phase: Math.random() * Math.PI * 2,
      tint: Math.random() < 0.2 ? "rgba(255,214,234," : "rgba(226,242,255,"
    }));

    const flakeCount = Math.min(50, Math.max(24, Math.floor((bgW * bgH) / 21000)));
    bgFlakes = Array.from({ length: flakeCount }, () => ({
      x: Math.random() * bgW,
      y: Math.random() * bgH,
      size: 6 + Math.random() * 11,
      vy: 12 + Math.random() * 22,
      vx: -7 + Math.random() * 14,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.55,
      alpha: 0.12 + Math.random() * 0.28,
      wobblePhase: Math.random() * Math.PI * 2
    }));
  }

  function drawSnowflakeGlyph(ctx, x, y, radius, rotation, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.strokeStyle = `rgba(182, 204, 232, ${alpha.toFixed(3)})`;
    ctx.lineWidth = Math.max(0.8, radius * 0.1);
    ctx.lineCap = "round";

    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -radius);
      const b1 = radius * 0.56;
      const l1 = radius * 0.28;
      ctx.moveTo(-l1, -b1 - l1 * 0.55);
      ctx.lineTo(0, -b1);
      ctx.lineTo(l1, -b1 - l1 * 0.55);
      const b2 = radius * 0.3;
      const l2 = radius * 0.15;
      ctx.moveTo(-l2, -b2 - l2 * 0.45);
      ctx.lineTo(0, -b2);
      ctx.lineTo(l2, -b2 - l2 * 0.45);
      ctx.stroke();
    }
    ctx.restore();
  }

  function renderBg(t, dt) {
    bgCtx.clearRect(0, 0, bgW, bgH);
    const grad = bgCtx.createRadialGradient(bgW * 0.5, bgH * 0.46, 10, bgW * 0.5, bgH * 0.5, Math.max(bgW, bgH) * 0.68);
    grad.addColorStop(0, "rgba(18, 26, 48, 0.24)");
    grad.addColorStop(0.55, "rgba(6, 8, 18, 0.08)");
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    bgCtx.fillStyle = grad;
    bgCtx.fillRect(0, 0, bgW, bgH);

    for (let i = 0; i < bgStars.length; i++) {
      const s = bgStars[i];
      const twinkle = 0.55 + 0.45 * Math.sin(t * s.speed + s.phase);
      bgCtx.fillStyle = `${s.tint}${(s.a * twinkle).toFixed(3)})`;
      bgCtx.beginPath();
      bgCtx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      bgCtx.fill();
    }

    for (let i = 0; i < bgFlakes.length; i++) {
      const f = bgFlakes[i];
      f.y += f.vy * dt;
      f.x += (f.vx + Math.sin(t * 0.7 + f.wobblePhase) * 6) * dt;
      f.rot += f.vrot * dt;
      if (f.y > bgH + f.size * 2) {
        f.y = -f.size * 2;
        f.x = Math.random() * bgW;
      }
      if (f.x < -f.size * 2) f.x = bgW + f.size * 2;
      if (f.x > bgW + f.size * 2) f.x = -f.size * 2;
      drawSnowflakeGlyph(bgCtx, f.x, f.y, f.size, f.rot, f.alpha);
    }
  }

  // ---------------------------------------------------------------------------
  // 2. Three.js Procedural Textures (crisp high-res)
  // ---------------------------------------------------------------------------
  function createGlowTexture(inner = "rgba(255,255,255,1)", mid = "rgba(255,188,224,0.52)", outer = "rgba(255,140,200,0)") {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, inner);
    g.addColorStop(0.26, mid);
    g.addColorStop(1, outer);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  function createStarFlareTexture() {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d");
    ctx.translate(128, 128);

    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 112);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.14, "rgba(255,240,249,0.92)");
    g.addColorStop(0.36, "rgba(255,182,222,0.34)");
    g.addColorStop(1, "rgba(255,140,200,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 112, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 2);
      const rg = ctx.createLinearGradient(0, 0, 124, 0);
      rg.addColorStop(0, "rgba(255,255,255,0.96)");
      rg.addColorStop(0.32, "rgba(255,234,246,0.52)");
      rg.addColorStop(1, "rgba(255,200,232,0)");
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(124, 0);
      ctx.lineTo(0, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate(Math.PI / 4 + (i * Math.PI) / 2);
      const rg = ctx.createLinearGradient(0, 0, 76, 0);
      rg.addColorStop(0, "rgba(255,255,255,0.72)");
      rg.addColorStop(1, "rgba(255,200,232,0)");
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(0, -2.6);
      ctx.lineTo(76, 0);
      ctx.lineTo(0, 2.6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    return new THREE.CanvasTexture(c);
  }

  function createFourPointSparkleTexture() {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext("2d");
    ctx.translate(32, 32);

    const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 26);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.38, "rgba(255,214,238,0.42)");
    g.addColorStop(1, "rgba(255,200,230,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(0, -28);
    ctx.quadraticCurveTo(2.6, -2.6, 28, 0);
    ctx.quadraticCurveTo(2.6, 2.6, 0, 28);
    ctx.quadraticCurveTo(-2.6, 2.6, -28, 0);
    ctx.quadraticCurveTo(-2.6, -2.6, 0, -28);
    ctx.closePath();
    ctx.fill();

    return new THREE.CanvasTexture(c);
  }

  function createHeartTexture() {
    const c = document.createElement("canvas");
    c.width = 96;
    c.height = 96;
    const ctx = c.getContext("2d");
    ctx.translate(48, 52);
    ctx.strokeStyle = "rgba(255, 240, 248, 0.96)";
    ctx.lineWidth = 4;
    ctx.lineJoin = "round";
    ctx.shadowColor = "rgba(255, 165, 212, 0.95)";
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(0, 24);
    ctx.bezierCurveTo(-32, 2, -32, -28, 0, -10);
    ctx.bezierCurveTo(32, -28, 32, 2, 0, 24);
    ctx.closePath();
    ctx.stroke();
    return new THREE.CanvasTexture(c);
  }

  function createButterflyWingTexture() {
    const c = document.createElement("canvas");
    c.width = 96;
    c.height = 96;
    const ctx = c.getContext("2d");
    ctx.strokeStyle = "rgba(246, 250, 255, 0.94)";
    ctx.lineWidth = 2.4;
    ctx.shadowColor = "rgba(210, 232, 255, 0.9)";
    ctx.shadowBlur = 10;

    const ug = ctx.createRadialGradient(34, 34, 4, 42, 36, 42);
    ug.addColorStop(0, "rgba(255,255,255,0.68)");
    ug.addColorStop(0.65, "rgba(220,235,255,0.22)");
    ug.addColorStop(1, "rgba(220,235,255,0.02)");
    ctx.fillStyle = ug;
    ctx.beginPath();
    ctx.moveTo(6, 46);
    ctx.bezierCurveTo(18, 6, 86, 6, 82, 38);
    ctx.bezierCurveTo(78, 56, 36, 54, 6, 46);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(6, 48);
    ctx.bezierCurveTo(30, 48, 68, 56, 58, 78);
    ctx.bezierCurveTo(46, 92, 16, 78, 6, 48);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    return new THREE.CanvasTexture(c);
  }

  function createSnowmanTexture() {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 300;
    const ctx = c.getContext("2d");

    const sh = ctx.createRadialGradient(128, 266, 8, 128, 266, 68);
    sh.addColorStop(0, "rgba(255, 224, 240, 0.42)");
    sh.addColorStop(1, "rgba(255, 224, 240, 0)");
    ctx.fillStyle = sh;
    ctx.beginPath();
    ctx.ellipse(128, 266, 68, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#6c4838";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(86, 178);
    ctx.lineTo(48, 152);
    ctx.moveTo(58, 160);
    ctx.lineTo(54, 144);
    ctx.moveTo(170, 178);
    ctx.lineTo(206, 148);
    ctx.moveTo(194, 158);
    ctx.lineTo(208, 162);
    ctx.stroke();

    const bodyG = ctx.createRadialGradient(112, 184, 10, 128, 208, 72);
    bodyG.addColorStop(0, "#ffffff");
    bodyG.addColorStop(0.68, "#f1edf4");
    bodyG.addColorStop(1, "#cbc0d4");
    ctx.fillStyle = bodyG;
    ctx.beginPath();
    ctx.ellipse(128, 208, 60, 58, 0, 0, Math.PI * 2);
    ctx.fill();

    const drawButton = (x, y) => {
      const bg = ctx.createRadialGradient(x - 2, y - 2, 1, x, y, 7);
      bg.addColorStop(0, "#ffeaa0");
      bg.addColorStop(0.65, "#d8a136");
      bg.addColorStop(1, "#8e5f18");
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(x, y, 6.5, 0, Math.PI * 2);
      ctx.fill();
    };
    drawButton(128, 194);
    drawButton(128, 222);

    const headG = ctx.createRadialGradient(114, 108, 8, 128, 126, 52);
    headG.addColorStop(0, "#ffffff");
    headG.addColorStop(0.7, "#f4eff6");
    headG.addColorStop(1, "#cfc3d8");
    ctx.fillStyle = headG;
    ctx.beginPath();
    ctx.arc(128, 124, 46, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#1f5a3f";
    ctx.beginPath();
    ctx.roundRect(80, 152, 96, 24, 12);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(142, 166, 22, 42, 8);
    ctx.fill();
    ctx.fillStyle = "#2d7854";
    ctx.beginPath();
    ctx.roundRect(86, 155, 84, 7, 4);
    ctx.fill();
    ctx.fillStyle = "#e8c468";
    ctx.fillRect(144, 194, 18, 4);

    ctx.fillStyle = "rgba(255, 132, 152, 0.55)";
    ctx.beginPath();
    ctx.ellipse(101, 132, 9, 5.5, 0, 0, Math.PI * 2);
    ctx.ellipse(155, 132, 9, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#241d29";
    ctx.beginPath();
    ctx.arc(112, 118, 4.8, 0, Math.PI * 2);
    ctx.arc(144, 118, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(110.5, 116.5, 1.8, 0, Math.PI * 2);
    ctx.arc(142.5, 116.5, 1.8, 0, Math.PI * 2);
    ctx.fill();

    const noseG = ctx.createLinearGradient(128, 122, 154, 132);
    noseG.addColorStop(0, "#ff9944");
    noseG.addColorStop(1, "#e2581d");
    ctx.fillStyle = noseG;
    ctx.beginPath();
    ctx.moveTo(126, 122);
    ctx.lineTo(154, 129);
    ctx.lineTo(126, 134);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#3a2832";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(128, 134, 13, 0.25 * Math.PI, 0.75 * Math.PI);
    ctx.stroke();

    const hatG = ctx.createRadialGradient(112, 58, 8, 128, 76, 56);
    hatG.addColorStop(0, "#c83b4a");
    hatG.addColorStop(0.65, "#8f1e2e");
    hatG.addColorStop(1, "#5c111d");
    ctx.fillStyle = hatG;
    ctx.beginPath();
    ctx.moveTo(82, 92);
    ctx.bezierCurveTo(86, 40, 170, 40, 174, 92);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#f4eff3";
    ctx.beginPath();
    ctx.roundRect(78, 84, 100, 18, 9);
    ctx.fill();

    ctx.fillStyle = "#f4cb66";
    ctx.beginPath();
    ctx.moveTo(128, 60);
    ctx.lineTo(131, 68);
    ctx.lineTo(139, 71);
    ctx.lineTo(131, 74);
    ctx.lineTo(128, 82);
    ctx.lineTo(125, 74);
    ctx.lineTo(117, 71);
    ctx.lineTo(125, 68);
    ctx.closePath();
    ctx.fill();

    const pomG = ctx.createRadialGradient(123, 39, 3, 128, 43, 16);
    pomG.addColorStop(0, "#ffffff");
    pomG.addColorStop(1, "#dcd3e2");
    ctx.fillStyle = pomG;
    ctx.beginPath();
    ctx.arc(128, 42, 14, 0, Math.PI * 2);
    ctx.fill();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // ---------------------------------------------------------------------------
  // 3. Three.js Scene Setup (Retina-sharp DPR up to 2.5)
  // ---------------------------------------------------------------------------
  const renderer = new THREE.WebGLRenderer({
    canvas: sceneCanvas,
    antialias: true,
    alpha: true,
    powerPreference: "high-performance"
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.5));
  renderer.setSize(window.innerWidth, window.innerHeight);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.set(0, 0.12, 9.2);

  scene.add(new THREE.AmbientLight(0xdaf0ff, 1.15));

  const keyLight = new THREE.DirectionalLight(0xffffff, 2.6);
  keyLight.position.set(3.5, 5.5, 7.5);
  scene.add(keyLight);

  const coolRim = new THREE.DirectionalLight(0x66b8ff, 2.1);
  coolRim.position.set(-5.5, -1, 3.5);
  scene.add(coolRim);

  const topHighlight = new THREE.PointLight(0xeef9ff, 2.6, 15);
  topHighlight.position.set(0, 3.8, 4.5);
  scene.add(topHighlight);

  const glowDotTex = createGlowTexture("rgba(255,255,255,1)", "rgba(255,204,230,0.58)", "rgba(255,140,200,0)");
  const iceGlowTex = createGlowTexture("rgba(216,242,255,0.68)", "rgba(104,174,235,0.24)", "rgba(30,85,180,0)");
  const heartGlowTex = createGlowTexture("rgba(255,214,234,0.56)", "rgba(255,90,165,0.22)", "rgba(160,20,85,0)");
  const starFlareTex = createStarFlareTexture();
  const sparkleTex = createFourPointSparkleTexture();
  const heartTex = createHeartTexture();
  const wingTex = createButterflyWingTexture();
  const snowmanTex = createSnowmanTexture();

  // ---------------------------------------------------------------------------
  // 4. Stage 1: Realistic Broad-Plate Hexagonal Ice Snowflake (matching image 1)
  // ---------------------------------------------------------------------------
  const snowflakeGroup = new THREE.Group();
  scene.add(snowflakeGroup);

  function createIcePlateGeo(len, width, tipFlat = 0.42, depth = 0.11) {
    // Broad paddle-shaped hexagonal crystal plate with crisp beveled edges
    const w = width * 0.5;
    const s = new THREE.Shape();
    s.moveTo(-w * 0.42, 0);
    s.lineTo(-w, len * 0.24);
    s.lineTo(-w * 0.96, len * 0.80);
    s.lineTo(-w * tipFlat, len);
    s.lineTo(w * tipFlat, len);
    s.lineTo(w * 0.96, len * 0.80);
    s.lineTo(w, len * 0.24);
    s.lineTo(w * 0.42, 0);
    s.closePath();

    const geo = new THREE.ExtrudeGeometry(s, {
      depth,
      bevelEnabled: true,
      bevelThickness: depth * 0.75,
      bevelSize: width * 0.11,
      bevelSegments: 2
    });
    geo.translate(0, 0, -depth * 0.5);
    return geo;
  }

  function createSpineGeo(len, width, depth = 0.12) {
    const w = width * 0.5;
    const s = new THREE.Shape();
    s.moveTo(-w * 0.52, 0);
    s.lineTo(-w * 0.62, len * 0.82);
    s.lineTo(-w * 1.18, len * 0.90);
    s.lineTo(0, len);
    s.lineTo(w * 1.18, len * 0.90);
    s.lineTo(w * 0.62, len * 0.82);
    s.lineTo(w * 0.52, 0);
    s.closePath();

    const geo = new THREE.ExtrudeGeometry(s, {
      depth,
      bevelEnabled: true,
      bevelThickness: depth * 0.72,
      bevelSize: width * 0.13,
      bevelSegments: 2
    });
    geo.translate(0, 0, -depth * 0.5);
    return geo;
  }

  const plateIceMat = new THREE.MeshPhysicalMaterial({
    color: 0xcbe4f8,
    emissive: 0x3b72a8,
    emissiveIntensity: 0.32,
    roughness: 0.08,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    reflectivity: 1.0,
    transparent: true,
    opacity: 0.86
  });

  const plateEdgeLineMat = new THREE.LineBasicMaterial({
    color: 0x8cc2ec,
    transparent: true,
    opacity: 0.62
  });

  const plateHighlightMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6f4ff,
    emissive: 0x6caae0,
    emissiveIntensity: 0.38,
    roughness: 0.05,
    metalness: 0.25,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.9
  });

  function addFacetedMesh(parent, geo, mat) {
    const mesh = new THREE.Mesh(geo, mat);
    parent.add(mesh);
    // Crisp refractive facet edges like the macro ice photograph
    const edges = new THREE.EdgesGeometry(geo, 22);
    const lines = new THREE.LineSegments(edges, plateEdgeLineMat);
    mesh.add(lines);
    return mesh;
  }

  const spineGeo = createSpineGeo(2.85, 0.28, 0.09);
  const broadPlateLarge = createIcePlateGeo(1.18, 0.42, 0.52, 0.068);
  const broadPlateMed = createIcePlateGeo(0.92, 0.36, 0.48, 0.062);
  const broadPlateSmall = createIcePlateGeo(0.56, 0.26, 0.46, 0.055);
  const centerNodeGeo = createIcePlateGeo(0.42, 0.26, 0.42, 0.06);

  // Soft icy blue halo behind the snowflake
  const snowflakeHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: iceGlowTex,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  snowflakeHalo.scale.set(7.8, 7.8, 1);
  snowflakeHalo.position.set(0, 0, -0.5);
  snowflakeGroup.add(snowflakeHalo);

  // Crisp tiny hollow hexagonal center ring (distinctive feature of image 1)
  const centerHexRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.145, 0.036, 6, 6),
    plateHighlightMat
  );
  snowflakeGroup.add(centerHexRing);

  // Build 6 broad-plate crystal arms closely matching image 1
  for (let i = 0; i < 6; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI) / 3;

    // Central broad arm spine starting just outside the hollow center hole
    const spine = addFacetedMesh(arm, spineGeo, plateIceMat);
    spine.position.y = 0.14;

    // Short inner nub pair near base
    [-1, 1].forEach((side) => {
      const nub = addFacetedMesh(arm, centerNodeGeo, plateHighlightMat);
      nub.position.set(side * 0.1, 0.72, 0.01);
      nub.rotation.z = -side * (Math.PI / 3);
    });

    // Lower broad crystal paddle plates (longest, wide flat hexagonal ends)
    [-1, 1].forEach((side) => {
      const p1 = addFacetedMesh(arm, broadPlateLarge, plateIceMat);
      p1.position.set(side * 0.12, 1.12, 0.02);
      p1.rotation.z = -side * (Math.PI / 3);
    });

    // Upper broad crystal paddle plates
    [-1, 1].forEach((side) => {
      const p2 = addFacetedMesh(arm, broadPlateMed, plateHighlightMat);
      p2.position.set(side * 0.12, 1.78, 0.025);
      p2.rotation.z = -side * (Math.PI / 3);
    });

    // Small shoulder plates just below the broad diamond cap
    [-1, 1].forEach((side) => {
      const p3 = addFacetedMesh(arm, broadPlateSmall, plateIceMat);
      p3.position.set(side * 0.1, 2.28, 0.02);
      p3.rotation.z = -side * (Math.PI / 3);
    });

    snowflakeGroup.add(arm);
  }

  // Subtle twinkling crystal sparkles orbiting the snowflake
  const iceDustCount = 130;
  const iceDustPos = new Float32Array(iceDustCount * 3);
  for (let i = 0; i < iceDustCount; i++) {
    const r = 1.2 + Math.random() * 2.5;
    const ang = Math.random() * Math.PI * 2;
    iceDustPos[i * 3] = Math.cos(ang) * r;
    iceDustPos[i * 3 + 1] = Math.sin(ang) * r;
    iceDustPos[i * 3 + 2] = (Math.random() - 0.5) * 1.4;
  }
  const iceDustGeo = new THREE.BufferGeometry();
  iceDustGeo.setAttribute("position", new THREE.BufferAttribute(iceDustPos, 3));
  const iceDust = new THREE.Points(
    iceDustGeo,
    new THREE.PointsMaterial({
      map: sparkleTex,
      color: 0xe6f6ff,
      size: 0.2,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  snowflakeGroup.add(iceDust);

  // ---------------------------------------------------------------------------
  // 5. Stage 2 & 3: BIGGER, Lusher 7-Tier Pastel-Pink Christmas Tree + Snowman
  // ---------------------------------------------------------------------------
  const treeRoot = new THREE.Group();
  treeRoot.visible = false;
  scene.add(treeRoot);

  const treeTiltGroup = new THREE.Group();
  treeRoot.add(treeTiltGroup);

  const TREE_HEIGHT = 5.4;
  const TREE_BASE_Y = -2.55;
  const TREE_MAX_RADIUS = 2.3;

  // Trunk
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.26, 0.72, 10),
    new THREE.MeshBasicMaterial({ color: 0x3b2247 })
  );
  trunk.position.set(0, TREE_BASE_Y - 0.26, 0);
  treeTiltGroup.add(trunk);

  // Soft interior rose-violet volumetric glow
  const treeInnerGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createGlowTexture("rgba(255,214,238,0.3)", "rgba(218,128,186,0.14)", "rgba(65,30,85,0)"),
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  treeInnerGlow.position.set(0, TREE_BASE_Y + TREE_HEIGHT * 0.44, -0.35);
  treeInnerGlow.scale.set(5.9, 6.8, 1);
  treeTiltGroup.add(treeInnerGlow);

  const treeParticleCount = 5800;
  const tpPositions = new Float32Array(treeParticleCount * 3);
  const tpColors = new Float32Array(treeParticleCount * 3);
  const tpTargets = new Float32Array(treeParticleCount * 3);
  const tpNormH = new Float32Array(treeParticleCount);
  const tpSeeds = new Float32Array(treeParticleCount);

  const cSnowTip = new THREE.Color("#fff5fa");
  const cBabyPink = new THREE.Color("#f0a8cc");
  const cRose = new THREE.Color("#cc73a0");
  const cPeach = new THREE.Color("#f2c4bc");
  const cLavender = new THREE.Color("#9e7ec2");
  const cShadowPlum = new THREE.Color("#3a244c");
  const tmpColor = new THREE.Color();

  const NUM_TIERS = 7;
  for (let i = 0; i < treeParticleCount; i++) {
    const h = Math.pow(Math.random(), 0.78);
    const tierFloat = h * NUM_TIERS;
    const tierFrac = tierFloat - Math.floor(tierFloat);
    const tierFlare = 0.76 + 0.34 * Math.pow(1 - tierFrac, 1.35);
    const maxR = (1 - h * 0.96) * TREE_MAX_RADIUS * tierFlare;

    const radialMix = Math.pow(Math.random(), 0.32);
    const r = maxR * radialMix;
    const droop = -0.16 * radialMix * (1 - h * 0.75);
    const y = TREE_BASE_Y + h * TREE_HEIGHT + droop;

    const angle = Math.random() * Math.PI * 2;
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;

    tpTargets[i * 3] = x;
    tpTargets[i * 3 + 1] = y;
    tpTargets[i * 3 + 2] = z;

    tpPositions[i * 3] = 0;
    tpPositions[i * 3 + 1] = TREE_BASE_Y;
    tpPositions[i * 3 + 2] = 0;

    tpNormH[i] = h;
    tpSeeds[i] = Math.random();

    if (radialMix > 0.84) {
      tmpColor.copy(Math.random() < 0.58 ? cSnowTip : cBabyPink);
    } else if (radialMix > 0.56) {
      const pick = Math.random();
      if (pick < 0.48) tmpColor.copy(cBabyPink);
      else if (pick < 0.76) tmpColor.copy(cPeach);
      else tmpColor.copy(cRose);
    } else {
      tmpColor.copy(Math.random() < 0.55 ? cLavender : cShadowPlum);
    }

    if (x < -0.25 && h < 0.7) {
      const shade = Math.min(0.65, ((-x) / TREE_MAX_RADIUS) * (0.8 - h));
      tmpColor.lerp(cShadowPlum, shade);
    }

    tpColors[i * 3] = tmpColor.r;
    tpColors[i * 3 + 1] = tmpColor.g;
    tpColors[i * 3 + 2] = tmpColor.b;
  }

  const treePointsGeo = new THREE.BufferGeometry();
  treePointsGeo.setAttribute("position", new THREE.BufferAttribute(tpPositions, 3));
  treePointsGeo.setAttribute("color", new THREE.BufferAttribute(tpColors, 3));
  const treePoints = new THREE.Points(
    treePointsGeo,
    new THREE.PointsMaterial({
      size: 0.145,
      map: glowDotTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.7,
      blending: THREE.NormalBlending,
      depthWrite: false
    })
  );
  treeTiltGroup.add(treePoints);

  // Silky luminous double-strand pearl-white wavy garland ribbon
  const ribbonCount = 1240;
  const ribPositions = new Float32Array(ribbonCount * 3);
  const ribTargets = new Float32Array(ribbonCount * 3);
  const ribColors = new Float32Array(ribbonCount * 3);

  for (let i = 0; i < ribbonCount; i++) {
    const strand = i % 2;
    const t = Math.floor(i / 2) / (ribbonCount / 2 - 1);
    const h = 0.04 + t * 0.92;
    const turns = 4.6;
    const baseAngle = t * Math.PI * 2 * turns;
    const waveOffset = Math.sin(t * Math.PI * 2 * turns * 5.2 + strand * Math.PI) * 0.028;
    const y = TREE_BASE_Y + (h + waveOffset) * TREE_HEIGHT;
    const r = (1 - h * 0.96) * TREE_MAX_RADIUS * 1.03 + 0.1;
    ribTargets[i * 3] = Math.cos(baseAngle) * r;
    ribTargets[i * 3 + 1] = y;
    ribTargets[i * 3 + 2] = Math.sin(baseAngle) * r;

    ribPositions[i * 3] = 0;
    ribPositions[i * 3 + 1] = TREE_BASE_Y;
    ribPositions[i * 3 + 2] = 0;

    ribColors[i * 3] = 1.0;
    ribColors[i * 3 + 1] = strand === 0 ? 0.96 : 0.85;
    ribColors[i * 3 + 2] = strand === 0 ? 0.99 : 0.94;
  }

  const ribbonGeo = new THREE.BufferGeometry();
  ribbonGeo.setAttribute("position", new THREE.BufferAttribute(ribPositions, 3));
  ribbonGeo.setAttribute("color", new THREE.BufferAttribute(ribColors, 3));
  const ribbonPoints = new THREE.Points(
    ribbonGeo,
    new THREE.PointsMaterial({
      size: 0.155,
      map: glowDotTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.64,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  treeTiltGroup.add(ribbonPoints);

  // Sparkling snow mound
  const snowCount = 720;
  const snowPos = new Float32Array(snowCount * 3);
  const snowCol = new Float32Array(snowCount * 3);
  for (let i = 0; i < snowCount; i++) {
    const r = Math.pow(Math.random(), 0.56) * 3.05;
    const ang = Math.random() * Math.PI * 2;
    const mound = Math.cos((r / 3.05) * (Math.PI / 2)) * 0.25;
    snowPos[i * 3] = Math.cos(ang) * r;
    snowPos[i * 3 + 1] = TREE_BASE_Y - 0.36 + mound + (Math.random() - 0.5) * 0.06;
    snowPos[i * 3 + 2] = Math.sin(ang) * r * 0.72;
    const c = Math.random() < 0.56 ? cSnowTip : cBabyPink;
    snowCol[i * 3] = c.r;
    snowCol[i * 3 + 1] = c.g;
    snowCol[i * 3 + 2] = c.b;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPos, 3));
  snowGeo.setAttribute("color", new THREE.BufferAttribute(snowCol, 3));
  const snowMound = new THREE.Points(
    snowGeo,
    new THREE.PointsMaterial({
      size: 0.19,
      map: glowDotTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.66,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  treeTiltGroup.add(snowMound);

  // Star topper
  const starTopper = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: starFlareTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  starTopper.position.set(0, TREE_BASE_Y + TREE_HEIGHT + 0.18, 0.05);
  starTopper.scale.set(1.85, 1.85, 1);
  treeTiltGroup.add(starTopper);

  // Spiral spark climber during formation
  const formSpark = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: starFlareTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  formSpark.scale.set(1.35, 1.35, 1);
  treeTiltGroup.add(formSpark);

  // Heart outlines
  const hearts = [];
  for (let i = 0; i < 20; i++) {
    const h = 0.08 + Math.random() * 0.78;
    const y = TREE_BASE_Y + h * TREE_HEIGHT;
    const r = (1 - h * 0.94) * TREE_MAX_RADIUS * 0.98 + 0.14;
    const ang = (i / 20) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: heartTex,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    sp.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
    const s = 0.22 + Math.random() * 0.14;
    sp.scale.set(s, s, 1);
    treeTiltGroup.add(sp);
    hearts.push({ sprite: sp, baseY: y, phase: Math.random() * Math.PI * 2, h });
  }

  // Sparkles / fairy lights
  const sparkles = [];
  for (let i = 0; i < 32; i++) {
    const h = 0.04 + Math.random() * 0.92;
    const y = TREE_BASE_Y + h * TREE_HEIGHT;
    const r = (1 - h * 0.95) * TREE_MAX_RADIUS * (0.85 + Math.random() * 0.32) + 0.14;
    const ang = Math.random() * Math.PI * 2;
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: sparkleTex,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    sp.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
    const baseScale = 0.22 + Math.random() * 0.22;
    sp.scale.set(baseScale, baseScale, 1);
    treeTiltGroup.add(sp);
    sparkles.push({ sprite: sp, baseScale, phase: Math.random() * Math.PI * 2, speed: 2.2 + Math.random() * 2.8 });
  }

  // Butterflies
  const butterflies = [];
  const wingGeo = new THREE.PlaneGeometry(0.3, 0.3);
  for (let i = 0; i < 10; i++) {
    const group = new THREE.Group();
    const wMat = new THREE.MeshBasicMaterial({
      map: wingTex,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const leftWing = new THREE.Mesh(wingGeo, wMat);
    leftWing.position.x = -0.12;
    leftWing.scale.x = -1;
    const rightWing = new THREE.Mesh(wingGeo, wMat);
    rightWing.position.x = 0.12;
    group.add(leftWing, rightWing);

    const h = 0.12 + (i / 10) * 0.74;
    const radius = (1 - h * 0.92) * TREE_MAX_RADIUS * 1.12 + 0.3;
    const angle = (i / 10) * Math.PI * 2;
    const s = 0.78 + Math.random() * 0.45;
    group.scale.set(s, s, s);
    treeTiltGroup.add(group);
    butterflies.push({
      group,
      leftWing,
      rightWing,
      mat: wMat,
      h,
      radius,
      angle,
      speed: 0.26 + Math.random() * 0.22,
      flapSpeed: 8 + Math.random() * 5,
      phase: Math.random() * Math.PI * 2
    });
  }

  // Snowman
  const snowmanMat = new THREE.SpriteMaterial({
    map: snowmanTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    depthTest: false
  });
  const snowman = new THREE.Sprite(snowmanMat);
  snowman.position.set(1.9, TREE_BASE_Y + 0.26, 1.15);
  snowman.scale.set(1.36, 1.58, 1);
  snowman.renderOrder = 10;
  treeTiltGroup.add(snowman);

  // ---------------------------------------------------------------------------
  // 6. Stage 2 -> 3 Burst Particles
  // ---------------------------------------------------------------------------
  const burstCount = 240;
  const burstPos = new Float32Array(burstCount * 3);
  const burstCol = new Float32Array(burstCount * 3);
  const burstSeeds = Array.from({ length: burstCount }, () => ({
    angle: Math.random() * Math.PI * 2,
    radius: 0.35 + Math.random() * 2.15,
    y: -0.2 + Math.random() * 2.6,
    speed: 1.4 + Math.random() * 2.2
  }));
  for (let i = 0; i < burstCount; i++) {
    const c = Math.random() < 0.5 ? cSnowTip : cBabyPink;
    burstCol[i * 3] = c.r;
    burstCol[i * 3 + 1] = c.g;
    burstCol[i * 3 + 2] = c.b;
  }
  const burstGeo = new THREE.BufferGeometry();
  burstGeo.setAttribute("position", new THREE.BufferAttribute(burstPos, 3));
  burstGeo.setAttribute("color", new THREE.BufferAttribute(burstCol, 3));
  const burstMat = new THREE.PointsMaterial({
    size: 0.2,
    map: glowDotTex,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const burstParticles = new THREE.Points(burstGeo, burstMat);
  burstParticles.visible = false;
  scene.add(burstParticles);

  // ---------------------------------------------------------------------------
  // 7. Stage 4: Accumulating 3D Heart + Clickable "Anh yêu em"
  // ---------------------------------------------------------------------------
  const heartGroup = new THREE.Group();
  heartGroup.visible = false;
  scene.add(heartGroup);

  const heartHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: heartGlowTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  heartHalo.scale.set(7.2, 6.5, 1);
  heartHalo.position.set(0, 0.12, -0.6);
  heartGroup.add(heartHalo);

  const bigHeartCount = 3600;
  const bhPos = new Float32Array(bigHeartCount * 3);
  const bhStart = new Float32Array(bigHeartCount * 3);
  const bhTarget = new Float32Array(bigHeartCount * 3);
  const bhCol = new Float32Array(bigHeartCount * 3);
  const bhDelay = new Float32Array(bigHeartCount);

  const hcWhite = new THREE.Color("#fff0f7");
  const hcPink = new THREE.Color("#ff8ec4");
  const hcHotPink = new THREE.Color("#ff4d9b");
  const hcRose = new THREE.Color("#ff6b8f");
  const hcPeach = new THREE.Color("#ffc4cc");

  for (let i = 0; i < bigHeartCount; i++) {
    const u = Math.random() * Math.PI * 2;
    const shell = 0.62 + Math.pow(Math.random(), 0.42) * 0.38;
    const s = 0.148 * shell;
    const hx = 16 * Math.pow(Math.sin(u), 3) * s;
    const hy = (13 * Math.cos(u) - 5 * Math.cos(2 * u) - 2 * Math.cos(3 * u) - Math.cos(4 * u)) * s + 0.18;
    const zFinal = (Math.random() - 0.5) * 1.4 * (0.38 + 0.62 * Math.pow(Math.sin(u * 0.5), 0.7)) * (1 - Math.abs(shell - 0.8) * 0.85);
    const useZ = Number.isFinite(zFinal) ? zFinal : 0;

    bhTarget[i * 3] = hx;
    bhTarget[i * 3 + 1] = hy;
    bhTarget[i * 3 + 2] = useZ;

    const sr = 4.8 + Math.random() * 5.2;
    const sa = Math.random() * Math.PI * 2;
    bhStart[i * 3] = Math.cos(sa) * sr;
    bhStart[i * 3 + 1] = Math.sin(sa) * sr * 0.78 + (Math.random() - 0.5) * 2.0;
    bhStart[i * 3 + 2] = (Math.random() - 0.5) * 6.0;

    bhPos[i * 3] = bhStart[i * 3];
    bhPos[i * 3 + 1] = bhStart[i * 3 + 1];
    bhPos[i * 3 + 2] = bhStart[i * 3 + 2];
    bhDelay[i] = Math.random() * 0.4;

    const r = Math.random();
    if (shell > 0.9 && r < 0.32) tmpColor.copy(hcWhite);
    else if (r < 0.35) tmpColor.copy(hcPink);
    else if (r < 0.65) tmpColor.copy(hcHotPink);
    else if (r < 0.85) tmpColor.copy(hcRose);
    else tmpColor.copy(hcPeach);

    bhCol[i * 3] = tmpColor.r;
    bhCol[i * 3 + 1] = tmpColor.g;
    bhCol[i * 3 + 2] = tmpColor.b;
  }

  const bigHeartGeo = new THREE.BufferGeometry();
  bigHeartGeo.setAttribute("position", new THREE.BufferAttribute(bhPos, 3));
  bigHeartGeo.setAttribute("color", new THREE.BufferAttribute(bhCol, 3));
  const bigHeartMat = new THREE.PointsMaterial({
    size: 0.16,
    map: glowDotTex,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  heartGroup.add(new THREE.Points(bigHeartGeo, bigHeartMat));

  const heartSparkCount = 72;
  const hsPos = new Float32Array(heartSparkCount * 3);
  for (let i = 0; i < heartSparkCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 2.45 + Math.random() * 1.6;
    hsPos[i * 3] = Math.cos(a) * r;
    hsPos[i * 3 + 1] = (Math.random() - 0.5) * 3.8;
    hsPos[i * 3 + 2] = Math.sin(a) * r * 0.65;
  }
  const hsGeo = new THREE.BufferGeometry();
  hsGeo.setAttribute("position", new THREE.BufferAttribute(hsPos, 3));
  const heartSparkles = new THREE.Points(
    hsGeo,
    new THREE.PointsMaterial({
      map: sparkleTex,
      color: 0xffd6ec,
      size: 0.24,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  heartGroup.add(heartSparkles);

  // ---------------------------------------------------------------------------
  // 8. Stage 4 -> 3s Blackout -> Golden Burst -> Stage 5 (Mai Vàng!)
  // ---------------------------------------------------------------------------
  function triggerMaiTransition() {
    if (stage !== "heart") return;
    setStage("blackout");
    // Only stop music if the two stages use DIFFERENT music files
    const sameTrack = CFG.musicUrl && CFG.maiMusicUrl && CFG.musicUrl === CFG.maiMusicUrl;
    if (!sameTrack) {
      window.NoelAudio?.stop();
    }
    clearTimeout(blackoutTimer);
    blackoutTimer = setTimeout(() => {
      heartGroup.visible = false;
      treeRoot.visible = false;
      if (window.MaiScene) window.MaiScene.start();
      if (!userMuted && window.NoelAudio) {
        window.NoelAudio.play("lawrence");
      }
      burstFlash.classList.remove("flash");
      void burstFlash.offsetWidth;
      burstFlash.classList.add("flash");
      setStage("mai");
    }, 3000);
  }

  heartLoveBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    triggerMaiTransition();
  });

  // Double-tap / double-click on 3D Mai screen to replay from Stage 1
  maiStage.addEventListener("dblclick", () => {
    if (stage !== "mai") return;
    if (window.MaiScene) window.MaiScene.stop();
    window.NoelAudio?.stop();
    burstFlash.classList.remove("flash");
    resetToStart();
  });

  function resetToStart() {
    clearTimeout(typeTimer);
    clearTimeout(blackoutTimer);
    hasStartedTyping = false;
    letterFinished = false;
    formProgress = 0;
    dockProgress = 0;
    heartProgress = 0;
    targetRotOffsetX = 0;
    targetRotOffsetY = 0;
    greetingTitle.classList.remove("shown");
    greetingBody.textContent = "";
    snowflakeGroup.scale.setScalar(1);
    snowflakeHalo.material.opacity = 0.82;
    snowflakeGroup.visible = true;
    treeRoot.visible = false;
    heartGroup.visible = false;
    burstParticles.visible = false;
    setStage("snowflake");
  }

  // ---------------------------------------------------------------------------
  // 9. Typewriter Letter Reveal
  // ---------------------------------------------------------------------------
  function startLetterReveal() {
    if (hasStartedTyping) return;
    hasStartedTyping = true;

    greetingTitle.classList.add("shown");
    const fullText = CFG.message || "";
    let idx = 0;
    greetingBody.textContent = "";

    const cursor = document.createElement("span");
    cursor.className = "typing-cursor";
    cursor.textContent = "|";

    typeTimer = setTimeout(() => {
      function tick() {
        idx++;
        greetingBody.textContent = fullText.slice(0, idx);
        if (idx < fullText.length) {
          greetingBody.appendChild(cursor);
          const ch = fullText[idx - 1];
          const delay = ch === "\n" ? 240 : ch === "," || ch === "." || ch === "!" ? 110 : 30;
          typeTimer = setTimeout(tick, delay);
        } else {
          letterFinished = true;
          if (stage === "revealed") {
            setHint(CFG.hints?.revealed || "Chạm lần nữa để hiện trái tim");
          }
          setTimeout(() => cursor.remove(), 1200);
        }
      }
      tick();
    }, 480);
  }

  // ---------------------------------------------------------------------------
  // 10. Responsive Transforms (Desktop & iPhone 11 Pro Max 414x896)
  // ---------------------------------------------------------------------------
  function getDockTransform() {
    const vFovRad = THREE.MathUtils.degToRad(camera.fov);
    const visH = 2 * Math.tan(vFovRad / 2) * camera.position.z;
    const visW = visH * camera.aspect;
    const isMobile = window.innerWidth <= 640;
    const scale = isMobile ? 0.25 : Math.min(0.40, Math.max(0.32, camera.aspect * 0.27));
    const marginX = isMobile ? visW * 0.24 : Math.max(1.65, visW * 0.14);
    const x = -visW / 2 + marginX;
    const y = -visH / 2 + (isMobile ? visH * 0.165 : visH * 0.28);
    return { x, y, scale };
  }

  // ---------------------------------------------------------------------------
  // 11. Interaction Handlers
  // ---------------------------------------------------------------------------
  function triggerPrimaryAction() {
    if (stage === "snowflake") {
      treeRoot.visible = true;
      setStage("forming");
      if (wantMusic && !userMuted) tryPlayMusic();
    } else if (stage === "tree") {
      setStage("revealing");
      burstParticles.visible = true;
    } else if (stage === "revealed") {
      heartProgress = 0;
      heartGroup.visible = true;
      targetRotOffsetX = 0;
      targetRotOffsetY = 0;
      setStage("heart-forming");
    } else if (stage === "heart") {
      // Pressing outside "Anh yêu em" toggles back gently to letter
      heartGroup.visible = false;
      treeRoot.visible = true;
      setStage("revealed");
    }
  }

  sceneCanvas.addEventListener("pointerdown", (e) => {
    isDragging = true;
    pointerMoved = 0;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    sceneCanvas.setPointerCapture?.(e.pointerId);
  });

  sceneCanvas.addEventListener("pointermove", (e) => {
    if (!isDragging) return;
    const dx = e.clientX - lastPointerX;
    const dy = e.clientY - lastPointerY;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    pointerMoved += Math.abs(dx) + Math.abs(dy);

    targetRotOffsetY = THREE.MathUtils.clamp(targetRotOffsetY + dx * 0.0085, -1.65, 1.65);
    targetRotOffsetX = THREE.MathUtils.clamp(targetRotOffsetX + dy * 0.0055, -0.5, 0.5);
  });

  function endPointer(e) {
    if (!isDragging) return;
    isDragging = false;
    sceneCanvas.releasePointerCapture?.(e.pointerId);
    if (pointerMoved < 10) triggerPrimaryAction();
  }

  sceneCanvas.addEventListener("pointerup", endPointer);
  sceneCanvas.addEventListener("pointercancel", endPointer);

  window.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      if (document.activeElement === soundBtn || document.activeElement === heartLoveBtn) return;
      e.preventDefault();
      if (stage === "heart") triggerMaiTransition();
      else if (stage === "mai") {
        if (window.MaiScene) window.MaiScene.stop();
        resetToStart();
      } else triggerPrimaryAction();
    }
  });

  function handleResize() {
    initBg();
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.5));
    renderer.setSize(w, h);
  }
  window.addEventListener("resize", handleResize);
  initBg();

  // ---------------------------------------------------------------------------
  // 12. Main Animation Loop
  // ---------------------------------------------------------------------------
  const clock = new THREE.Clock();
  let totalTime = 0;

  function easeOutCubic(x) {
    return 1 - Math.pow(1 - x, 3);
  }

  function easeInOutCubic(x) {
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    totalTime += dt;
    stageTime += dt;

    if (!isDragging && stage !== "snowflake" && stage !== "heart") {
      targetRotOffsetX *= 0.96;
      targetRotOffsetY *= 0.985;
    }
    rotOffsetX += (targetRotOffsetX - rotOffsetX) * Math.min(1, dt * 6);
    rotOffsetY += (targetRotOffsetY - rotOffsetY) * Math.min(1, dt * 6);

    if (stage !== "mai") {
      renderBg(totalTime, dt);
    }

    // --- Stage 1: Broad-Plate Crystal Snowflake ---
    if (stage === "snowflake") {
      const isMobile = window.innerWidth <= 640;
      snowflakeGroup.visible = true;
      snowflakeGroup.scale.setScalar(isMobile ? 0.68 : 0.98);
      snowflakeGroup.rotation.y = totalTime * 0.22 + rotOffsetY;
      snowflakeGroup.rotation.x = Math.sin(totalTime * 0.48) * 0.14 + rotOffsetX;
      snowflakeGroup.rotation.z = Math.sin(totalTime * 0.3) * 0.04;
      snowflakeGroup.position.y = Math.sin(totalTime * 1.05) * 0.1;
      const haloScale = 7.4 + Math.sin(totalTime * 1.4) * 0.38;
      snowflakeHalo.scale.set(haloScale, haloScale, 1);
      iceDust.rotation.z = -totalTime * 0.1;
    } else if (stage === "forming") {
      const fade = Math.max(0, 1 - stageTime * 1.45);
      const isMobile = window.innerWidth <= 640;
      snowflakeGroup.scale.setScalar((isMobile ? 0.68 : 0.98) * (0.5 + fade * 0.5));
      snowflakeHalo.material.opacity = fade * 0.82;
      snowflakeGroup.visible = fade > 0.01;
    } else {
      snowflakeGroup.visible = false;
    }

    // --- Stage 2 & 3: Bigger Christmas Tree ---
    if (stage === "forming") {
      formProgress = Math.min(1, stageTime / 4.0);
      if (formProgress >= 1) setStage("tree");
    }

    if (treeRoot.visible) {
      const easedForm = easeOutCubic(formProgress);
      const tpArr = treePointsGeo.attributes.position.array;
      for (let i = 0; i < treeParticleCount; i++) {
        const nh = tpNormH[i];
        const localT = THREE.MathUtils.clamp((formProgress - nh * 0.72) / 0.28, 0, 1);
        const e = easeOutCubic(localT);
        const tx = tpTargets[i * 3];
        const ty = tpTargets[i * 3 + 1];
        const tz = tpTargets[i * 3 + 2];
        const swirlAng = (1 - e) * 2.2 * (tpSeeds[i] < 0.5 ? 1 : -1);
        const cosA = Math.cos(swirlAng);
        const sinA = Math.sin(swirlAng);
        tpArr[i * 3] = (tx * cosA - tz * sinA) * e;
        tpArr[i * 3 + 1] = TREE_BASE_Y + (ty - TREE_BASE_Y) * e + Math.sin(totalTime * 1.5 + tpSeeds[i] * 6.28) * 0.012 * e;
        tpArr[i * 3 + 2] = (tx * sinA + tz * cosA) * e;
      }
      treePointsGeo.attributes.position.needsUpdate = true;

      const ribArr = ribbonGeo.attributes.position.array;
      for (let i = 0; i < ribbonCount; i++) {
        const nt = (i % (ribbonCount / 2)) / (ribbonCount / 2 - 1);
        const localT = THREE.MathUtils.clamp((formProgress - nt * 0.8) / 0.2, 0, 1);
        const e = easeOutCubic(localT);
        ribArr[i * 3] = ribTargets[i * 3] * e;
        ribArr[i * 3 + 1] = TREE_BASE_Y + (ribTargets[i * 3 + 1] - TREE_BASE_Y) * e;
        ribArr[i * 3 + 2] = ribTargets[i * 3 + 2] * e;
      }
      ribbonGeo.attributes.position.needsUpdate = true;

      if (stage === "forming" && formProgress < 0.96) {
        const ang = formProgress * Math.PI * 2 * 5.2;
        const rad = (1 - formProgress) * TREE_MAX_RADIUS * 1.05;
        formSpark.position.set(Math.cos(ang) * rad, TREE_BASE_Y + formProgress * TREE_HEIGHT, Math.sin(ang) * rad);
        formSpark.material.opacity = 0.95;
      } else {
        formSpark.material.opacity *= 0.85;
      }

      const starReveal = THREE.MathUtils.clamp((formProgress - 0.78) / 0.22, 0, 1);
      starTopper.material.opacity = starReveal * (0.88 + 0.12 * Math.sin(totalTime * 3.2));
      const starScale = 1.75 + 0.22 * Math.sin(totalTime * 2.6);
      starTopper.scale.set(starScale, starScale, 1);

      snowmanMat.opacity = THREE.MathUtils.clamp((formProgress - 0.52) / 0.42, 0, 1);
      snowman.position.y = TREE_BASE_Y + 0.26 + Math.sin(totalTime * 1.4) * 0.015;

      for (let i = 0; i < hearts.length; i++) {
        const hObj = hearts[i];
        const hr = THREE.MathUtils.clamp((formProgress - hObj.h * 0.75) / 0.25, 0, 1);
        hObj.sprite.material.opacity = hr * (0.55 + 0.35 * Math.sin(totalTime * 2.2 + hObj.phase));
        hObj.sprite.position.y = hObj.baseY + Math.sin(totalTime * 1.6 + hObj.phase) * 0.04;
      }

      for (let i = 0; i < sparkles.length; i++) {
        const sk = sparkles[i];
        const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(totalTime * sk.speed + sk.phase));
        sk.sprite.material.opacity = easedForm * twinkle;
        const s = sk.baseScale * (0.7 + 0.5 * twinkle);
        sk.sprite.scale.set(s, s, 1);
      }

      for (let i = 0; i < butterflies.length; i++) {
        const bf = butterflies[i];
        bf.mat.opacity = THREE.MathUtils.clamp((formProgress - 0.6) / 0.35, 0, 1) * 0.88;
        const a = bf.angle + totalTime * bf.speed;
        bf.group.position.set(
          Math.cos(a) * bf.radius,
          TREE_BASE_Y + bf.h * TREE_HEIGHT + Math.sin(totalTime * 1.9 + bf.phase) * 0.12,
          Math.sin(a) * bf.radius
        );
        bf.group.rotation.y = -a + Math.PI / 2;
        const flap = 0.28 + Math.abs(Math.sin(totalTime * bf.flapSpeed + bf.phase)) * 0.92;
        bf.leftWing.rotation.y = -flap;
        bf.rightWing.rotation.y = flap;
      }

      snowMound.material.opacity = easedForm * 0.66;
      treeTiltGroup.rotation.y = totalTime * 0.16 + rotOffsetY;
      treeTiltGroup.rotation.x = rotOffsetX;

      if (stage === "revealing") {
        dockProgress = Math.min(1, stageTime / 1.3);
        if (dockProgress >= 1) {
          setStage("revealed");
          startLetterReveal();
        }
      }

      const d = easeInOutCubic(dockProgress);
      const dock = getDockTransform();
      const isMobile = window.innerWidth <= 640;
      const baseScale = isMobile ? 0.72 : 1.08;
      treeRoot.position.x = THREE.MathUtils.lerp(0, dock.x, d);
      treeRoot.position.y = THREE.MathUtils.lerp(isMobile ? 0.2 : 0.14, dock.y, d);
      treeRoot.scale.setScalar(THREE.MathUtils.lerp(baseScale, dock.scale, d));
    }

    // --- Stage 2 -> 3 Burst ---
    if (burstParticles.visible) {
      const bArr = burstGeo.attributes.position.array;
      const bFade = stage === "revealing" ? Math.sin(Math.min(1, stageTime / 1.3) * Math.PI) : Math.max(0, 1 - stageTime * 0.7);
      burstMat.opacity = bFade * 0.85;
      for (let i = 0; i < burstCount; i++) {
        const s = burstSeeds[i];
        const a = s.angle + totalTime * s.speed;
        const shrink = stage === "revealing" ? 1 - Math.min(1, stageTime / 1.3) * 0.5 : 0.65;
        const r = s.radius * shrink;
        bArr[i * 3] = Math.cos(a) * r;
        bArr[i * 3 + 1] = 0.75 + Math.sin(totalTime * 1.4 + i) * 0.2 + (s.y - 1.1) * shrink;
        bArr[i * 3 + 2] = Math.sin(a) * r * 0.55;
      }
      burstGeo.attributes.position.needsUpdate = true;
      if (stage === "revealed" && bFade <= 0.01) burstParticles.visible = false;
    }

    // --- Stage 4: Accumulating 3D Heart ---
    if (heartGroup.visible) {
      if (stage === "heart-forming") {
        heartProgress = Math.min(1, stageTime / 2.65);
        if (heartProgress >= 1) setStage("heart");
      }

      const isMobile = window.innerWidth <= 640;
      const bhArr = bigHeartGeo.attributes.position.array;
      for (let i = 0; i < bigHeartCount; i++) {
        const localT = THREE.MathUtils.clamp((heartProgress - bhDelay[i]) / (1 - bhDelay[i]), 0, 1);
        const e = easeOutCubic(localT);
        const swirl = (1 - e) * 1.85;
        const ca = Math.cos(swirl);
        const sa = Math.sin(swirl);
        const ix = THREE.MathUtils.lerp(bhStart[i * 3], bhTarget[i * 3], e);
        const iy = THREE.MathUtils.lerp(bhStart[i * 3 + 1], bhTarget[i * 3 + 1], e);
        const iz = THREE.MathUtils.lerp(bhStart[i * 3 + 2], bhTarget[i * 3 + 2], e);

        bhArr[i * 3] = ix * ca - iz * sa;
        bhArr[i * 3 + 1] = iy + Math.sin(totalTime * 1.8 + i * 0.01) * 0.012 * e;
        bhArr[i * 3 + 2] = ix * sa + iz * ca;
      }
      bigHeartGeo.attributes.position.needsUpdate = true;

      bigHeartMat.opacity = Math.min(0.92, heartProgress * 1.25);
      heartHalo.material.opacity = easeOutCubic(heartProgress) * (0.74 + 0.14 * Math.sin(totalTime * 3.1));
      heartSparkles.material.opacity = easeOutCubic(heartProgress) * 0.85;
      heartSparkles.rotation.y = totalTime * 0.25;

      const beatPhase = totalTime * 2.6;
      const baseHScale = isMobile ? 0.62 : 1.0;
      const beat = baseHScale * (1 + (stage === "heart" ? 0.042 * Math.pow(Math.max(0, Math.sin(beatPhase)), 3) + 0.022 * Math.pow(Math.max(0, Math.sin(beatPhase + 0.45)), 4) : 0));
      heartGroup.scale.setScalar(beat);
      heartGroup.rotation.y = Math.sin(totalTime * 0.48) * 0.2 + rotOffsetY;
      heartGroup.rotation.x = Math.sin(totalTime * 0.36) * 0.08 + rotOffsetX;
    }

    if (stage !== "mai") {
      renderer.render(scene, camera);
    } else {
      renderer.clear();
    }
  }

  animate();
})();
