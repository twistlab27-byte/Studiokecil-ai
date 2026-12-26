window.SK_DATA = (() => {
  const FREE_STATEMENT =
    '100% Gratis — Tanpa Langganan, Tanpa Paywall, Tanpa Watermark, dan Open-Source';

  const DEFAULT_AGENT_PROMPT =
    "Bikin adegan monolog di kamar kos, awal close-up tangan mengepal, potong ke high-angle dengan teks miring besar 'TAPI, GPP!', lalu wide shot dengan sorot cahaya jendela dan teks 'SUSTAINABLE LIVING!'";

  const DEFAULT_SETTINGS = {
    language: 'id',
    aspectRatio: '9:16',
    renderMode: 'local',
    workerUrl: '',
    apiProvider: 'gemini',
    apiKeys: { gemini: '', openrouter: '', groq: '' },
  };

  const STARTER_SCENE_TEMPLATES = [
    { id: 'scene-room', name: 'Preset Kamar Kos', variant: 'Kamar Kos Minimalis 3x3m', enabled: true },
    { id: 'scene-floor', name: 'Lantai', variant: 'Keramik Teraso Terang', enabled: true },
    { id: 'scene-light', name: 'Lampu Hangat', variant: 'Tungsten 2700K + Jendela Biru', enabled: true },
    { id: 'scene-kinetik', name: 'Teks Kinetik', variant: 'Teks Miring Besar + Subtitle', enabled: true },
  ];

  const DEMO_BG_SVG = encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 1280">
      <defs>
        <linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1f1a17"/><stop offset="100%" stop-color="#12100e"/></linearGradient>
        <linearGradient id="s" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fbbf24" stop-opacity="0.45"/><stop offset="100%" stop-color="#f59e0b" stop-opacity="0.03"/></linearGradient>
      </defs>
      <rect width="720" height="1280" fill="url(#w)"/>
      <rect x="380" y="140" width="260" height="420" rx="12" fill="#1e3a5f" stroke="#3b82f6" stroke-width="8"/>
      <polygon points="380,140 640,560 120,1080 0,720" fill="url(#s)"/>
      <rect x="60" y="760" width="520" height="28" rx="6" fill="#573b26"/>
      <rect x="150" y="675" width="56" height="85" rx="10" fill="#10b981"/>
      <text x="64" y="1180" fill="#fde68a" font-family="sans-serif" font-size="28" font-weight="bold">Sudut Jendela Kos — Pencahayaan Hangat</text>
    </svg>`
  );

  const DEFAULT_STORYBOARD = [
    {
      id: 'shot-1',
      timestamp: '00:00 - 00:04',
      sudutKamera: 'Close-Up (Tangan Mengepal)',
      poseAksi: 'Tangan mengepal pelan di atas meja kos dekat tumbler isi ulang.',
      cahayaMood: 'Hangat redup 2700K',
      teksKinetik: 'MULAI DARI KOS',
      subtitle: 'Kadang kita mikir perubahan besar harus dimulai dari hal mahal...',
      penandaSfx: 'Detik jam dinding pelan',
    },
    {
      id: 'shot-2',
      timestamp: '00:04 - 00:09',
      sudutKamera: 'High-Angle 45°',
      poseAksi: 'Potong cepat ke sudut atas; karakter menatap yakin penuh tekad.',
      cahayaMood: 'Kontras dramatis hangat',
      teksKinetik: 'TAPI, GPP!',
      subtitle: 'Tapi, nggak apa-apa kalau baru sanggup mulai dari kamar kos kecil ini.',
      penandaSfx: 'SFX Whoosh transisi tajam',
    },
    {
      id: 'shot-3',
      timestamp: '00:09 - 00:15',
      sudutKamera: 'Wide Shot (Cahaya Jendela)',
      poseAksi: 'Karakter berdiri santai di kamar kos dengan sorot cahaya jendela biru.',
      cahayaMood: 'Sorot cahaya jendela hangat',
      teksKinetik: 'SUSTAINABLE LIVING!',
      subtitle: 'Langkah kecil tiap hari di kamar kos tetap berdampak nyata untuk bumi.',
      penandaSfx: 'Lo-Fi akustik lembut',
    },
  ];

  const createDemoProject = () => {
    const now = new Date().toISOString();
    return {
      id: 'proj-demo-monolog-kos',
      title: 'Monolog Kamar Kos (Sustainable Living)',
      description: 'Video monolog edukatif tentang kebiasaan ramah lingkungan di kamar kos.',
      aspectRatio: '9:16',
      isDemo: true,
      updatedAt: now,
      starterScene: STARTER_SCENE_TEMPLATES.map((s) => ({ ...s })),
      storyboard: DEFAULT_STORYBOARD.map((s) => ({ ...s })),
      agentMessages: [],
      renderHistory: [],
      assets: [
        { id: 'a-vrm', name: 'Karakter_Raka_AnakKos.vrm', category: 'model_3d', sizeLabel: '2.4 MB (Bawaan)', notes: 'Avatar utama', isDemo: true },
        { id: 'a-prop', name: 'Tumbler_RakKayu.glb', category: 'properti_3d', sizeLabel: '860 KB (Bawaan)', notes: 'Botol isi ulang', isDemo: true },
        { id: 'a-vo', name: 'VO_Monolog_HematDiKos.wav', category: 'audio_vo', sizeLabel: '1.8 MB (Bawaan)', notes: 'Durasi 00:15', isDemo: true },
        { id: 'a-sfx', name: 'Lofi_Hujan_Sore.mp3', category: 'musik_sfx', sizeLabel: '1.1 MB (Bawaan)', notes: 'Ambient hangat', isDemo: true },
        { id: 'a-bg', name: 'Latar_Jendela_Kos.svg', category: 'gambar_latar', sizeLabel: '48 KB (Bawaan)', previewUrl: `data:image/svg+xml;utf8,${DEMO_BG_SVG}`, isDemo: true },
      ],
    };
  };

  const createEmptyProject = (title, aspectRatio = '9:16') => ({
    id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: (title || '').trim() || 'Proyek Tanpa Judul',
    description: 'Proyek baru StudioKecil AI.',
    aspectRatio,
    isDemo: false,
    updatedAt: new Date().toISOString(),
    starterScene: STARTER_SCENE_TEMPLATES.map((s) => ({ ...s })),
    storyboard: DEFAULT_STORYBOARD.map((s) => ({ ...s })),
    agentMessages: [],
    renderHistory: [],
    assets: [],
  });

  const DB_NAME = 'studiokecil_vault_v1';
  const openVault = () =>
    new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error('IndexedDB tidak didukung'));
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore('files', { keyPath: 'id' });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

  const saveFileBlob = async (id, blob, meta = {}) => {
    const db = await openVault();
    return new Promise((res, rej) => {
      const tx = db.transaction('files', 'readwrite');
      tx.objectStore('files').put({ id, blob, meta, savedAt: Date.now() });
      tx.oncomplete = () => res(true);
      tx.onerror = () => rej(tx.error);
    });
  };

  const getFileBlob = async (id) => {
    const db = await openVault();
    return new Promise((res, rej) => {
      const tx = db.transaction('files', 'readonly');
      const req = tx.objectStore('files').get(id);
      req.onsuccess = () => res(req.result?.blob || null);
      req.onerror = () => rej(req.error);
    });
  };

  const deleteFileBlob = async (id) => {
    try {
      const db = await openVault();
      const tx = db.transaction('files', 'readwrite');
      tx.objectStore('files').delete(id);
    } catch {}
  };

  const KEYS = { SET: 'sk_settings_v1', PROJ: 'sk_projects_v1', ACTIVE: 'sk_active_v1' };
  const load = (k, f) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : f; } catch { return f; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

  const buildScripts = (proj) => {
    const sb = proj.storyboard || [];
    const safe = (t) => String(t || '').replace(/'/g, "\\'").replace(/\n/g, ' ');
    const filters = sb
      .map((s, i) => `drawtext=text='${safe(s.teksKinetik)}':fontsize=64:fontcolor=#fde047:borderw=4:bordercolor=black:x=(w-text_w)/2:y=h-300:enable='between(t,${i * 4},${(i + 1) * 4})'`)
      .join(',');

    return {
      ffmpeg: `ffmpeg -i raw_render.webm -vf "${filters || 'null'}" -c:v libx264 -preset fast -crf 20 -pix_fmt yuv420p -c:a aac -b:a 192k output_${proj.aspectRatio.replace(':', 'x')}.mp4`,
      bpy: `import bpy, json\n\nSTORYBOARD = json.loads('''${JSON.stringify(sb, null, 2)}''')\nscene = bpy.context.scene\nscene.render.engine = 'BLENDER_EEVEE_NEXT'\nscene.render.resolution_x = ${proj.aspectRatio === '9:16' ? 1080 : 1920}\nscene.render.resolution_y = ${proj.aspectRatio === '9:16' ? 1920 : 1080}\n\n# Setup Toon Shader & Backlight Hangat\nfor i, shot in enumerate(STORYBOARD):\n    frame = i * 96 + 1\n    scene.frame_set(frame)\n    cam = scene.camera\n    if cam:\n        ang = shot.get("sudutKamera", "")\n        cam.location = (0.6, -2.2, 1.4) if "Close" in ang else (2.2, -2.8, 3.4) if "High" in ang else (3.2, -4.2, 2.0)\n        cam.keyframe_insert(data_path="location", frame=frame)\nprint("Total shot siap render:", len(STORYBOARD))`,
      remotion: `import React from 'react';\nimport { AbsoluteFill, Sequence, interpolate, useCurrentFrame } from 'remotion';\n\nconst STORYBOARD = ${JSON.stringify(sb, null, 2)};\n\nexport const StudioKecilComp: React.FC = () => {\n  const frame = useCurrentFrame();\n  return (\n    <AbsoluteFill style={{ backgroundColor: '#09090b', justifyContent: 'flex-end', padding: 48 }}>\n      {STORYBOARD.map((shot, i) => (\n        <Sequence key={shot.id} from={i * 120} durationInFrames={120}>\n          <div style={{ textAlign: 'center', transform: 'rotate(-2deg)', opacity: interpolate(frame % 120, [0, 12], [0, 1], { extrapolateRight: 'clamp' }) }}>\n            <div style={{ fontSize: 68, fontWeight: 900, fontStyle: 'italic', color: '#fde047', textShadow: '0 4px 18px rgba(0,0,0,0.9)' }}>{shot.teksKinetik}</div>\n            <div style={{ fontSize: 28, color: '#fff', marginTop: 12 }}>{shot.subtitle}</div>\n          </div>\n        </Sequence>\n      ))}\n    </AbsoluteFill>\n  );\n};`,
    };
  };

  return {
    FREE_STATEMENT, DEFAULT_AGENT_PROMPT, DEFAULT_SETTINGS, STARTER_SCENE_TEMPLATES,
    DEFAULT_STORYBOARD, createDemoProject, createEmptyProject,
    saveFileBlob, getFileBlob, deleteFileBlob,
    KEYS, load, save, buildScripts,
  };
})();
