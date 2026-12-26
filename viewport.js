window.SK_VIEWPORT = (() => {
  const { useState, useEffect, useRef } = React;

  function drawOverlay(ctx, w, h, shot, stage, title) {
    if (!shot) return;
    if (stage === 'final') {
      const grad = ctx.createRadialGradient(w * 0.72, h * 0.25, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.85);
      grad.addColorStop(0, 'rgba(251,191,36,0.12)');
      grad.addColorStop(1, 'rgba(9,9,11,0.34)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.translate(w / 2, h * 0.74);
      ctx.rotate(-0.045);
      ctx.font = `900 italic ${Math.round(w * 0.088)}px system-ui,sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = Math.max(4, Math.round(w * 0.012));
      ctx.strokeStyle = 'rgba(0,0,0,0.92)';
      ctx.strokeText(shot.teksKinetik || '', 0, 0);
      ctx.fillStyle = '#fde047';
      ctx.fillText(shot.teksKinetik || '', 0, 0);
      ctx.restore();
    }

    const sub = shot.subtitle || '';
    if (sub) {
      ctx.font = `600 ${Math.round(w * 0.036)}px system-ui,sans-serif`;
      ctx.textAlign = 'center';
      const maxW = w * 0.86;
      const words = sub.split(' ');
      const lines = [];
      let cur = '';
      for (const word of words) {
        const test = cur ? cur + ' ' + word : word;
        if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = word; }
        else cur = test;
      }
      if (cur) lines.push(cur);
      const lh = Math.round(w * 0.048);
      const boxH = lines.length * lh + 18;
      const y0 = h - boxH - Math.round(h * 0.04);
      ctx.fillStyle = 'rgba(0,0,0,0.68)';
      ctx.fillRect(w * 0.07, y0, w * 0.86, boxH);
      ctx.fillStyle = '#f4f4f5';
      lines.forEach((ln, i) => ctx.fillText(ln, w / 2, y0 + 24 + i * lh));
    }

    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(14, 14, 118, 24);
    ctx.fillStyle = '#6ee7b7';
    ctx.font = '700 11px system-ui,sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${String(stage).toUpperCase()} · ${shot.timestamp || ''}`, 20, 30);
    if (title) {
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.font = '600 10px system-ui,sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('StudioKecil AI', w - 14, 28);
    }
  }

  async function recordVideo({ canvasEl, storyboard, stage, ratio, onProgress, onLog }) {
    if (!canvasEl || !window.MediaRecorder) {
      throw new Error('MediaRecorder tidak didukung di browser ini.');
    }
    const w = ratio === '9:16' ? 720 : 1280;
    const h = ratio === '9:16' ? 1280 : 720;
    const off = document.createElement('canvas');
    off.width = w; off.height = h;
    const ctx = off.getContext('2d');
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';

    const stream = off.captureStream(24);
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2500000 });
    const chunks = [];
    rec.ondataavailable = (e) => e.data && e.data.size > 0 && chunks.push(e.data);
    const done = new Promise((res) => (rec.onstop = res));

    const shots = storyboard && storyboard.length ? storyboard : [{ teksKinetik: 'STUDIOKECIL', subtitle: '' }];
    const perShotMs = 1800;
    const totalMs = shots.length * perShotMs;
    const start = performance.now();

    onLog && onLog(`Mulai merekam ${w}x${h} (${mime}) dengan burn-in teks kinetik...`);
    rec.start();

    await new Promise((resolve) => {
      const tick = () => {
        const elapsed = performance.now() - start;
        const pct = Math.min(1, elapsed / totalMs);
        const idx = Math.min(shots.length - 1, Math.floor(elapsed / perShotMs));
        ctx.fillStyle = '#09090b';
        ctx.fillRect(0, 0, w, h);
        try { ctx.drawImage(canvasEl, 0, 0, w, h); } catch {}
        drawOverlay(ctx, w, h, shots[idx], stage, false);
        onProgress && onProgress(Math.round(20 + pct * 70));
        if (elapsed < totalMs) requestAnimationFrame(tick);
        else resolve();
      };
      tick();
    });

    rec.stop();
    await done;
    onProgress && onProgress(95);
    return { blob: new Blob(chunks, { type: mime }), mime, ext: 'webm' };
  }

  function Viewport3D({ ratio = '9:16', stage = 'final', shot, customModelAssetId, canvasRef, resetSignal }) {
    const mountRef = useRef(null);
    const [ready, setReady] = useState(!!window.__SK_THREE__);
    const [modelStatus, setModelStatus] = useState('');

    useEffect(() => {
      if (ready) return;
      const onReady = () => setReady(true);
      window.addEventListener('sk-three-ready', onReady);
      return () => window.removeEventListener('sk-three-ready', onReady);
    }, [ready]);

    useEffect(() => {
      if (!ready || !mountRef.current) return;
      const { THREE, OrbitControls, GLTFLoader, EffectComposer, RenderPass, UnrealBloomPass, OutputPass } = window.__SK_THREE__;

      const w = mountRef.current.clientWidth || 340;
      const h = ratio === '9:16' ? Math.round(w * 1.32) : Math.round((w * 9) / 16);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(stage === 'viewport' ? 0x18181b : stage === 'raw' ? 0x1c1917 : 0x0f172a);
      if (stage === 'final') scene.fog = new THREE.FogExp2(0x1e293b, 0.08);

      const camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 100);
      const ang = shot?.sudutKamera || '';
      const camPos = ang.includes('Close') ? [0.65, 1.42, 2.05] : ang.includes('High') ? [2.1, 3.25, 2.65] : [2.9, 1.95, 4.15];
      camera.position.set(...camPos);

      const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = stage === 'final' ? 1.15 : 1.0;

      mountRef.current.innerHTML = '';
      mountRef.current.appendChild(renderer.domElement);
      if (canvasRef) canvasRef.current = renderer.domElement;

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.target.set(0, 1.0, 0);

      const makeMat = (color, opts = {}) =>
        stage === 'viewport'
          ? new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0, ...opts })
          : new THREE.MeshToonMaterial({ color, ...opts });

      const addOutlined = (geo, color, pos = [0, 0, 0], rot = [0, 0, 0]) => {
        const mesh = new THREE.Mesh(geo, makeMat(color));
        mesh.position.set(...pos);
        mesh.rotation.set(...rot);
        if (stage !== 'viewport') {
          const outline = new THREE.Mesh(
            geo,
            new THREE.MeshBasicMaterial({ color: 0x09090b, side: THREE.BackSide })
          );
          outline.scale.multiplyScalar(1.035);
          mesh.add(outline);
        }
        scene.add(mesh);
        return mesh;
      };

      // Kamar Kos 3D Starter Scene
      addOutlined(new THREE.BoxGeometry(5.2, 0.12, 5.2), 0x2e2a27, [0, -0.06, 0]); // Lantai
      addOutlined(new THREE.BoxGeometry(5.2, 3.2, 0.15), 0x3b3532, [0, 1.6, -2.5]); // Dinding belakang
      addOutlined(new THREE.BoxGeometry(0.15, 3.2, 5.2), 0x332d2a, [-2.5, 1.6, 0]); // Dinding kiri
      addOutlined(new THREE.BoxGeometry(1.1, 2.0, 0.7), 0x6b4423, [-1.8, 1.0, -1.9]); // Lemari kayu
      addOutlined(new THREE.BoxGeometry(1.6, 0.42, 2.0), 0x1e293b, [-1.45, 0.21, 0.9]); // Kasur
      addOutlined(new THREE.BoxGeometry(1.0, 0.75, 0.65), 0x5c3d2e, [1.5, 0.37, -1.8]); // Meja belajar
      addOutlined(new THREE.BoxGeometry(0.95, 2.1, 0.1), 0x451a03, [-2.42, 1.05, 1.6]); // Pintu
      addOutlined(new THREE.CylinderGeometry(0.08, 0.08, 0.26, 12), 0x10b981, [1.3, 0.88, -1.75]); // Tumbler hijau

      // Jendela Biru
      const winColor = stage === 'final' ? 0x93c5fd : 0x2563eb;
      const winMesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 1.45, 0.18),
        new THREE.MeshBasicMaterial({ color: winColor })
      );
      winMesh.position.set(1.1, 1.78, -2.42);
      scene.add(winMesh);

      // Lampu gantung 2700K
      const lamp = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 14, 14),
        new THREE.MeshBasicMaterial({ color: stage === 'final' ? 0xfde68a : 0xfbbf24 })
      );
      lamp.position.set(0, 2.65, -0.2);
      scene.add(lamp);

      // Karakter Stylized bawaan (akan diganti bila user load .glb/.vrm)
      const defaultChar = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.82, 8, 14), makeMat(0x10b981));
      body.position.set(0, 0.85, 0);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 18, 18), makeMat(0xfde68a));
      head.position.set(0, 1.68, 0);
      const armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.55, 6, 10), makeMat(0x059669));
      armL.position.set(-0.42, 0.95, 0.1);
      armL.rotation.set(ang.includes('Close') ? -0.9 : 0, 0, 0.18);
      const armR = armL.clone();
      armR.position.set(0.42, 0.95, 0.1);
      armR.rotation.set(ang.includes('Close') ? -0.7 : 0, 0, -0.18);
      defaultChar.add(body, head, armL, armR);
      if (stage !== 'viewport') {
        const outH = new THREE.Mesh(new THREE.SphereGeometry(0.295, 18, 18), new THREE.MeshBasicMaterial({ color: 0x09090b, side: THREE.BackSide }));
        outH.position.copy(head.position);
        defaultChar.add(outH);
      }
      scene.add(defaultChar);

      // GLTFLoader untuk model .glb / .vrm dari IndexedDB
      let objUrl = null;
      if (customModelAssetId && window.SK_DATA?.getFileBlob) {
        window.SK_DATA.getFileBlob(customModelAssetId)
          .then((blob) => {
            if (!blob) return;
            objUrl = URL.createObjectURL(blob);
            setModelStatus('Memuat model 3D...');
            new GLTFLoader().load(
              objUrl,
              (gltf) => {
                defaultChar.visible = false;
                gltf.scene.scale.setScalar(1.0);
                scene.add(gltf.scene);
                setModelStatus('Model .glb/.vrm aktif');
              },
              undefined,
              () => setModelStatus('Gagal memuat model kustom')
            );
          })
          .catch(() => setModelStatus(''));
      } else {
        setModelStatus('');
      }

      // Pencahayaan + God Rays
      scene.add(new THREE.AmbientLight(0xffffff, stage === 'viewport' ? 1.1 : stage === 'raw' ? 0.65 : 0.45));
      const key = new THREE.DirectionalLight(stage === 'final' ? 0xfbbf24 : 0xffffff, stage === 'final' ? 2.1 : 1.1);
      key.position.set(2.5, 4.2, 3.0);
      scene.add(key);

      if (stage !== 'viewport') {
        const back = new THREE.DirectionalLight(0x60a5fa, 1.3);
        back.position.set(1.2, 2.2, -3.5);
        scene.add(back);
      }

      let rayMesh = null;
      if (stage === 'final') {
        const warmPt = new THREE.PointLight(0xf59e0b, 3.2, 8);
        warmPt.position.set(0, 2.45, -0.2);
        scene.add(warmPt);

        rayMesh = new THREE.Mesh(
          new THREE.ConeGeometry(1.75, 4.5, 18, 1, true),
          new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false })
        );
        rayMesh.position.set(0.35, 1.25, -0.75);
        rayMesh.rotation.set(0.42, 0, 0.46);
        scene.add(rayMesh);
      }

      // Post-processing UnrealBloomPass di tahap Final
      let composer = null;
      if (stage === 'final') {
        composer = new EffectComposer(renderer);
        composer.addPass(new RenderPass(scene, camera));
        composer.addPass(new UnrealBloomPass(new THREE.Vector2(w, h), 0.35, 0.45, 0.72));
        composer.addPass(new OutputPass());
      }

      let raf;
      const clock = new THREE.Clock();
      const animate = () => {
        raf = requestAnimationFrame(animate);
        const t = clock.getElapsedTime();
        defaultChar.position.y = Math.sin(t * 2.0) * 0.025;
        if (rayMesh) rayMesh.material.opacity = 0.11 + Math.sin(t * 1.4) * 0.025;
        controls.update();
        if (composer) composer.render();
        else renderer.render(scene, camera);
      };
      animate();

      return () => {
        cancelAnimationFrame(raf);
        controls.dispose();
        renderer.dispose();
        if (objUrl) URL.revokeObjectURL(objUrl);
      };
    }, [ready, ratio, stage, shot, customModelAssetId, resetSignal, canvasRef]);

    return (
      <div className="relative rounded-2xl overflow-hidden border border-zinc-800 bg-zinc-900">
        <div ref={mountRef} className="w-full flex justify-center touch-none" />
        {shot && (
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3.5">
            <div className="flex justify-between items-start gap-2">
              <span className="text-[10px] font-bold uppercase px-2 py-1 rounded bg-black/65 text-emerald-300 border border-emerald-500/30">
                {stage === 'viewport' ? '1. Viewport' : stage === 'raw' ? '2. Raw Render' : '3. Final Compositing'}
              </span>
              <span className="text-[10px] px-2 py-1 rounded bg-black/65 text-zinc-200">{shot.timestamp}</span>
            </div>
            <div className="text-center space-y-1.5">
              {stage === 'final' && (
                <div className="text-2xl font-black italic tracking-tight text-amber-300 drop-shadow-[0_3px_8px_rgba(0,0,0,0.95)] -rotate-2">
                  {shot.teksKinetik}
                </div>
              )}
              <p className="text-[11px] leading-snug bg-black/70 px-2.5 py-1.5 rounded-lg inline-block max-w-[92%]">
                {shot.subtitle}
              </p>
            </div>
          </div>
        )}
        {modelStatus && (
          <div className="absolute bottom-2 right-2 text-[9px] px-2 py-0.5 rounded bg-black/70 text-emerald-300">
            {modelStatus}
          </div>
        )}
      </div>
    );
  }

  return { Viewport3D, recordVideo };
})();
