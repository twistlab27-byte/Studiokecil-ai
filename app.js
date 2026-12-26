(() => {
  const { useState, useEffect, useRef, useMemo } = React;
  const {
    FREE_STATEMENT, DEFAULT_AGENT_PROMPT, DEFAULT_SETTINGS,
    createDemoProject, createEmptyProject,
    saveFileBlob, getFileBlob, deleteFileBlob,
    KEYS, load, save, buildScripts,
  } = window.SK_DATA;
  const { Viewport3D, recordVideo } = window.SK_VIEWPORT;

  function Icon({ name, className = 'w-4 h-4' }) {
    const ref = useRef(null);
    useEffect(() => {
      if (ref.current && window.lucide?.icons?.[name]) {
        ref.current.innerHTML = window.lucide.icons[name].toSvg({ class: className, 'stroke-width': 2 });
      }
    }, [name, className]);
    return <span ref={ref} className="inline-flex items-center justify-center shrink-0" aria-hidden="true" />;
  }

  async function callBYOK(settings, prompt, currentStoryboard) {
    const provider = settings.apiProvider || 'gemini';
    const key = settings.apiKeys?.[provider]?.trim();
    if (!key) return null;

    const sys = `Kamu adalah AI Sutradara StudioKecil AI. Kembalikan HANYA JSON array storyboard (tanpa markdown) berisi 3-5 shot dengan field: id, timestamp, sudutKamera, poseAksi, cahayaMood, teksKinetik, subtitle, penandaSfx. Gunakan Bahasa Indonesia.`;
    const userMsg = `Instruksi: ${prompt}\nStoryboard saat ini: ${JSON.stringify(currentStoryboard)}`;

    if (provider === 'gemini') {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(key)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: `${sys}\n\n${userMsg}` }] }],
            generationConfig: { responseMimeType: 'application/json' },
          }),
        }
      );
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
      const data = await res.json();
      const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
      return JSON.parse(raw.replace(/```json|```/g, '').trim());
    }

    const url =
      provider === 'groq'
        ? 'https://api.groq.com/openai/v1/chat/completions'
        : 'https://openrouter.ai/api/v1/chat/completions';
    const model =
      provider === 'groq'
        ? 'llama-3.3-70b-versatile'
        : 'meta-llama/llama-3.3-70b-instruct:free';

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        messages: [{ role: 'system', content: sys }, { role: 'user', content: userMsg }],
      }),
    });
    if (!res.ok) throw new Error(`${provider.toUpperCase()} HTTP ${res.status}`);
    const data = await res.json();
    const raw = data?.choices?.[0]?.message?.content || '[]';
    return JSON.parse(raw.replace(/```json|```/g, '').trim());
  }

  function App() {
    const [tab, setTab] = useState('agent');
    const [settings, setSettings] = useState(() => ({ ...DEFAULT_SETTINGS, ...load(KEYS.SET, {}) }));
    const [projects, setProjects] = useState(() => {
      const p = load(KEYS.PROJ, null);
      return Array.isArray(p) && p.length ? p : [createDemoProject()];
    });
    const [activeId, setActiveId] = useState(() => load(KEYS.ACTIVE, null) || projects[0]?.id);
    const [showSettings, setShowSettings] = useState(false);

    const [prompt, setPrompt] = useState(DEFAULT_AGENT_PROMPT);
    const [agentBusy, setAgentBusy] = useState(false);
    const [jsonText, setJsonText] = useState('');
    const [stage, setStage] = useState('final');
    const [shotIdx, setShotIdx] = useState(0);
    const [playing, setPlaying] = useState(false);
    const [resetSignal, setResetSignal] = useState(0);
    const [customModelId, setCustomModelId] = useState(null);

    const [rendering, setRendering] = useState(false);
    const [progress, setProgress] = useState(0);
    const [renderStatus, setRenderStatus] = useState('Siap merender');
    const [logs, setLogs] = useState([]);
    const [scriptTab, setScriptTab] = useState('ffmpeg');
    const [copied, setCopied] = useState('');
    const canvasRef = useRef(null);

    const proj = projects.find((p) => p.id === activeId) || projects[0];
    const scripts = useMemo(() => buildScripts(proj), [proj]);

    useEffect(() => save(KEYS.SET, settings), [settings]);
    useEffect(() => save(KEYS.PROJ, projects), [projects]);
    useEffect(() => save(KEYS.ACTIVE, proj.id), [proj.id]);
    useEffect(() => setJsonText(JSON.stringify(proj.storyboard, null, 2)), [proj.id, proj.storyboard]);

    useEffect(() => {
      if (!playing || !proj.storyboard.length) return;
      const t = setInterval(() => setShotIdx((i) => (i + 1) % proj.storyboard.length), 2400);
      return () => clearInterval(t);
    }, [playing, proj.storyboard.length]);

    const updateProj = (fn) =>
      setProjects((ps) => ps.map((p) => (p.id === proj.id ? { ...fn(p), updatedAt: new Date().toISOString() } : p)));

    const addLog = (msg) => setLogs((l) => [...l, `[${new Date().toLocaleTimeString()}] ${msg}`]);

    const handleCopy = (label, text) => {
      navigator.clipboard?.writeText(text).catch(() => {});
      setCopied(label);
      setTimeout(() => setCopied(''), 1500);
    };

    const handleUpload = async (fileList) => {
      const files = Array.from(fileList || []);
      if (!files.length) return;
      const added = [];
      for (const f of files) {
        const id = `asset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const ext = (f.name.split('.').pop() || '').toLowerCase();
        const category = ['glb', 'vrm', 'gltf'].includes(ext)
          ? 'model_3d'
          : ['mp3', 'wav', 'm4a'].includes(ext)
          ? 'audio_vo'
          : ['png', 'jpg', 'jpeg', 'webp', 'svg'].includes(ext)
          ? 'gambar_latar'
          : 'naskah';
        let previewUrl = null;
        try {
          await saveFileBlob(id, f, { name: f.name, type: f.type });
          if (category === 'gambar_latar' || category === 'audio_vo') previewUrl = URL.createObjectURL(f);
        } catch {}
        added.push({
          id,
          name: f.name,
          category,
          sizeLabel: `${Math.max(1, Math.round(f.size / 1024))} KB`,
          previewUrl,
          hasBlob: true,
        });
      }
      updateProj((p) => ({ ...p, assets: [...added, ...p.assets] }));
    };

    const runAgent = async (action = 'Buat Storyboard') => {
      setAgentBusy(true);
      const userText = `${action}: ${prompt}`;
      let nextSb = proj.storyboard;
      let reply = '';
      try {
        const aiSb = await callBYOK(settings, userText, proj.storyboard);
        if (Array.isArray(aiSb) && aiSb.length) {
          nextSb = aiSb;
          reply = `Storyboard diperbarui oleh ${settings.apiProvider.toUpperCase()} (${aiSb.length} shot).`;
        } else {
          throw new Error('NO_KEY');
        }
      } catch (err) {
        nextSb = proj.storyboard.map((s, i) => ({
          ...s,
          sudutKamera: action === 'Revisi Kamera' && i === 0 ? 'Extreme Close-Up (Tangan Mengepal)' : s.sudutKamera,
          cahayaMood: action === 'Ubah Cahaya/Mood' ? 'Golden Hour 2800K Dramatis' : s.cahayaMood,
          teksKinetik: action === 'Edit Teks Kinetik' ? `${s.teksKinetik}`.toUpperCase() + '!' : s.teksKinetik,
        }));
        reply =
          err?.message === 'NO_KEY'
            ? `Mode lokal gratis aktif (${action}). Isi API Key BYOK di Pengaturan untuk generasi AI penuh.`
            : `Fallback lokal dipakai (${err.message}).`;
      }
      updateProj((p) => ({
        ...p,
        storyboard: nextSb,
        agentMessages: [
          ...p.agentMessages,
          { role: 'user', text: userText },
          { role: 'ai', text: reply },
        ],
      }));
      setAgentBusy(false);
    };

    const startRender = async () => {
      if (rendering) return;
      setRendering(true);
      setProgress(5);
      setLogs([]);
      setRenderStatus('Menyiapkan scene & storyboard...');
      addLog('Pipeline 3-Tahap dimulai...');

      try {
        if (settings.renderMode === 'worker' && settings.workerUrl?.trim()) {
          addLog(`Mengirim job ke Worker: ${settings.workerUrl}`);
          const res = await fetch(settings.workerUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ project: proj, stage }),
          });
          if (!res.ok) throw new Error(`Worker HTTP ${res.status}`);
          addLog('Job diterima server Worker!');
          setProgress(100);
          setRenderStatus('Terkirim ke Worker');
          setRendering(false);
          return;
        }

        setRenderStatus('Render frame + compositing teks kinetik...');
        const { blob, ext } = await recordVideo({
          canvasEl: canvasRef.current,
          storyboard: proj.storyboard,
          stage,
          ratio: proj.aspectRatio,
          onProgress: (p) => setProgress(p),
          onLog: addLog,
        });
        const url = URL.createObjectURL(blob);
        const item = {
          id: `ren-${Date.now()}`,
          date: new Date().toLocaleString('id-ID'),
          stage,
          ratio: proj.aspectRatio,
          sizeLabel: `${Math.max(1, Math.round(blob.size / 1024))} KB`,
          url,
          ext,
        };
        updateProj((p) => ({ ...p, renderHistory: [item, ...p.renderHistory] }));
        addLog(`Selesai! Video ${item.sizeLabel} siap diunduh di Tab Hasil.`);
        setProgress(100);
        setRenderStatus('Render selesai');
        setTab('hasil');
      } catch (err) {
        addLog(`Error: ${err.message}`);
        setRenderStatus('Gagal merender');
      } finally {
        setRendering(false);
      }
    };

    const hasKey = Object.values(settings.apiKeys || {}).some((k) => k?.trim());

    return (
      <div className="min-h-screen max-w-md mx-auto flex flex-col pb-24">
        <header className="sticky top-0 z-20 flex items-center justify-between px-4 py-3 pt-safe bg-zinc-950/95 border-b border-zinc-800 backdrop-blur">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-black text-base tracking-tight">StudioKecil AI</h1>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                100% Gratis
              </span>
            </div>
            <p className="text-[10px] text-zinc-400 truncate">{proj.title}</p>
          </div>
          <button
            onClick={() => setShowSettings(true)}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center"
            aria-label="Pengaturan"
          >
            <Icon name="settings" className="w-5 h-5 text-zinc-200" />
          </button>
        </header>

        <main className="flex-1 p-4 space-y-4">
          {tab === 'agent' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-[11px] text-zinc-400">
                <span>AI Mode: <strong className="text-emerald-300">{hasKey ? `${settings.apiProvider.toUpperCase()} BYOK` : 'Lokal Gratis'}</strong></span>
                <button onClick={() => setShowSettings(true)} className="underline text-zinc-300">Atur Key</button>
              </div>
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={3}
                className="w-full rounded-xl bg-zinc-900 border border-zinc-800 p-3 text-sm focus:border-emerald-500 outline-none"
                placeholder="Ketik instruksi cerita atau adegan..."
              />
              <div className="flex flex-wrap gap-2">
                {['Buat Storyboard', 'Revisi Kamera', 'Ubah Cahaya/Mood', 'Edit Teks Kinetik'].map((act) => (
                  <button
                    key={act}
                    disabled={agentBusy}
                    onClick={() => runAgent(act)}
                    className="min-h-[42px] px-3 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-semibold disabled:opacity-50"
                  >
                    {act}
                  </button>
                ))}
                <button onClick={() => setTab('render')} className="min-h-[42px] px-3 rounded-xl bg-emerald-600 text-xs font-bold">
                  Mulai Render
                </button>
              </div>

              <label className="flex items-center justify-center gap-2 min-h-[44px] rounded-xl border border-dashed border-zinc-700 bg-zinc-900/60 text-xs text-zinc-300 cursor-pointer">
                <Icon name="paperclip" className="w-4 h-4" />
                <span>Lampirkan VO (.mp3/.wav), Naskah, Gambar, atau .glb/.vrm</span>
                <input type="file" multiple className="hidden" onChange={(e) => handleUpload(e.target.files)} />
              </label>

              {proj.agentMessages.length > 0 && (
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {proj.agentMessages.slice(-6).map((m, i) => (
                    <div key={i} className={`p-2.5 rounded-xl text-xs ${m.role === 'user' ? 'bg-emerald-950/50 border border-emerald-900/70' : 'bg-zinc-900 border border-zinc-800'}`}>
                      {m.text}
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-bold">Storyboard Terstruktur (JSON)</span>
                  <button
                    onClick={() => {
                      try {
                        updateProj((p) => ({ ...p, storyboard: JSON.parse(jsonText) }));
                        setCopied('JSON Tersimpan');
                        setTimeout(() => setCopied(''), 1500);
                      } catch {
                        alert('Format JSON belum valid.');
                      }
                    }}
                    className="text-xs font-bold text-emerald-400"
                  >
                    {copied === 'JSON Tersimpan' ? 'Tersimpan!' : 'Simpan JSON'}
                  </button>
                </div>
                <textarea
                  value={jsonText}
                  onChange={(e) => setJsonText(e.target.value)}
                  rows={8}
                  className="w-full rounded-xl bg-zinc-900 border border-zinc-800 p-2.5 text-[11px] font-mono"
                />
              </div>
            </div>
          )}

          {tab === 'aset' && (
            <div className="space-y-3">
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    const np = createEmptyProject(`Proyek Baru ${projects.length + 1}`, settings.aspectRatio);
                    setProjects([np, ...projects]);
                    setActiveId(np.id);
                  }}
                  className="flex-1 min-h-[44px] rounded-xl bg-emerald-600 text-xs font-bold"
                >
                  + Proyek Baru
                </button>
                <button
                  onClick={() => {
                    const cp = { ...proj, id: `proj-${Date.now()}`, title: `${proj.title} (Salinan)` };
                    setProjects([cp, ...projects]);
                    setActiveId(cp.id);
                  }}
                  className="min-h-[44px] px-3 rounded-xl bg-zinc-800 text-xs font-semibold"
                >
                  Duplikat
                </button>
                {projects.length > 1 && (
                  <button
                    onClick={() => {
                      const next = projects.filter((p) => p.id !== proj.id);
                      setProjects(next);
                      setActiveId(next[0].id);
                    }}
                    className="min-h-[44px] px-3 rounded-xl bg-red-900/70 text-xs font-semibold"
                  >
                    Hapus
                  </button>
                )}
              </div>

              <select
                value={proj.id}
                onChange={(e) => setActiveId(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-zinc-900 border border-zinc-800 px-3 text-xs"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.title}</option>
                ))}
              </select>

              <label className="flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-semibold cursor-pointer">
                <Icon name="upload" className="w-4 h-4 text-emerald-400" />
                <span>Unggah File Aset (.glb, .vrm, .mp3, .wav, gambar)</span>
                <input type="file" multiple className="hidden" onChange={(e) => handleUpload(e.target.files)} />
              </label>

              <h2 className="text-xs font-bold text-zinc-300">Starter Scene Bawaan</h2>
              <div className="grid grid-cols-2 gap-2">
                {proj.starterScene.map((s) => (
                  <div key={s.id} className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800">
                    <p className="text-[11px] font-bold">{s.name}</p>
                    <p className="text-[10px] text-zinc-400">{s.variant}</p>
                  </div>
                ))}
              </div>

              <h2 className="text-xs font-bold text-zinc-300">Pustaka File ({proj.assets.length})</h2>
              <div className="space-y-2">
                {proj.assets.map((a) => (
                  <div key={a.id} className="p-3 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2 text-xs">
                    <div className="flex justify-between items-center gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold truncate">{a.name}</p>
                        <p className="text-[10px] text-zinc-400">{a.category} · {a.sizeLabel}</p>
                      </div>
                      <div className="flex gap-1.5">
                        {a.category === 'model_3d' && a.hasBlob && (
                          <button
                            onClick={() => { setCustomModelId(a.id); setTab('preview'); }}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600/20 text-emerald-300 text-[10px] font-bold"
                          >
                            Pakai 3D
                          </button>
                        )}
                        <button
                          onClick={() => {
                            deleteFileBlob(a.id);
                            updateProj((p) => ({ ...p, assets: p.assets.filter((x) => x.id !== a.id) }));
                          }}
                          className="p-1.5 rounded-lg bg-zinc-800 text-zinc-400"
                        >
                          <Icon name="trash" className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {a.previewUrl && a.category === 'gambar_latar' && (
                      <img src={a.previewUrl} alt={a.name} className="w-full max-h-32 object-cover rounded-lg border border-zinc-800" />
                    )}
                    {a.previewUrl && a.category === 'audio_vo' && (
                      <audio src={a.previewUrl} controls className="w-full h-8" />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'preview' && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-1.5">
                {[['viewport', '1. Viewport'], ['raw', '2. Raw Render'], ['final', '3. Final']].map(([k, l]) => (
                  <button
                    key={k}
                    onClick={() => setStage(k)}
                    className={`min-h-[42px] rounded-xl text-[11px] font-bold border ${stage === k ? 'bg-emerald-600 border-emerald-500' : 'bg-zinc-900 border-zinc-800'}`}
                  >
                    {l}
                  </button>
                ))}
              </div>

              <Viewport3D
                ratio={proj.aspectRatio}
                stage={stage}
                shot={proj.storyboard[shotIdx]}
                customModelAssetId={customModelId}
                canvasRef={canvasRef}
                resetSignal={resetSignal}
              />

              <div className="flex gap-2">
                <button onClick={() => setPlaying(!playing)} className="flex-1 min-h-[44px] rounded-xl bg-emerald-600 text-xs font-bold">
                  {playing ? 'Jeda Timeline' : 'Putar Timeline'}
                </button>
                <button
                  onClick={() => updateProj((p) => ({ ...p, aspectRatio: p.aspectRatio === '9:16' ? '16:9' : '9:16' }))}
                  className="min-h-[44px] px-3 rounded-xl bg-zinc-800 text-xs font-semibold"
                >
                  {proj.aspectRatio}
                </button>
                <button
                  onClick={() => setResetSignal((n) => n + 1)}
                  className="min-h-[44px] px-3 rounded-xl bg-zinc-800 text-xs"
                >
                  Reset
                </button>
              </div>
            </div>
          )}

          {tab === 'render' && (
            <div className="space-y-3">
              <Viewport3D
                ratio={proj.aspectRatio}
                stage={stage}
                shot={proj.storyboard[shotIdx]}
                customModelAssetId={customModelId}
                canvasRef={canvasRef}
                resetSignal={resetSignal}
              />

              <button
                disabled={rendering}
                onClick={startRender}
                className="w-full min-h-[48px] rounded-xl bg-emerald-600 disabled:opacity-50 font-bold text-sm"
              >
                {rendering ? `Merender ${progress}%...` : settings.renderMode === 'worker' ? 'Kirim ke Worker Server' : 'Mulai Render Lokal (Burn-in Teks)'}
              </button>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-zinc-400">
                  <span>{renderStatus}</span><span>{progress}%</span>
                </div>
                <div className="h-2 rounded-full bg-zinc-800 overflow-hidden">
                  <div className="h-full bg-emerald-500 transition-all" style={{ width: `${progress}%` }} />
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-black border border-zinc-800 font-mono text-[10px] h-28 overflow-y-auto space-y-1 text-emerald-300">
                {logs.length ? logs.map((l, i) => <div key={i}>{l}</div>) : <div className="text-zinc-500">Siap render di browser HP (0 biaya server).</div>}
              </div>

              <div className="space-y-2">
                <div className="flex gap-2">
                  {['ffmpeg', 'bpy', 'remotion'].map((k) => (
                    <button key={k} onClick={() => setScriptTab(k)} className={`px-3 py-1.5 rounded-lg text-xs uppercase ${scriptTab === k ? 'bg-emerald-600 font-bold' : 'bg-zinc-900'}`}>
                      {k}
                    </button>
                  ))}
                </div>
                <pre className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-[10px] overflow-x-auto max-h-44">{scripts[scriptTab]}</pre>
                <button
                  onClick={() => handleCopy('script', scripts[scriptTab])}
                  className="w-full min-h-[42px] rounded-xl bg-zinc-800 text-xs font-semibold"
                >
                  {copied === 'script' ? 'Skrip Disalin!' : `Salin Skrip ${scriptTab.toUpperCase()}`}
                </button>
              </div>
            </div>
          )}

          {tab === 'hasil' && (
            <div className="space-y-3">
              {proj.renderHistory.length === 0 ? (
                <div className="p-6 rounded-xl bg-zinc-900 border border-zinc-800 text-center text-xs text-zinc-400">
                  Belum ada hasil render. Jalankan dari Tab Render.
                </div>
              ) : (
                proj.renderHistory.map((r) => (
                  <div key={r.id} className="p-3 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2">
                    <div className="flex justify-between text-[11px]">
                      <span className="font-bold uppercase text-emerald-400">{r.stage} · {r.ratio}</span>
                      <span className="text-zinc-400">{r.sizeLabel}</span>
                    </div>
                    <p className="text-[10px] text-zinc-500">{r.date}</p>
                    {r.url && <video src={r.url} controls playsInline className="w-full rounded-lg bg-black max-h-72" />}
                    <div className="flex gap-2">
                      {r.url && (
                        <a href={r.url} download={`studiokecil-${r.id}.${r.ext || 'webm'}`} className="flex-1 text-center min-h-[42px] leading-[42px] rounded-xl bg-emerald-600 text-xs font-bold">
                          Download
                        </a>
                      )}
                      <button onClick={() => handleCopy('json', JSON.stringify(proj, null, 2))} className="px-3 min-h-[42px] rounded-xl bg-zinc-800 text-xs">
                        {copied === 'json' ? 'Disalin!' : 'Salin JSON'}
                      </button>
                      <button onClick={() => { setPrompt(`Revisi dari render ${r.stage} (${r.ratio}): `); setTab('agent'); }} className="px-3 min-h-[42px] rounded-xl bg-zinc-800 text-xs">
                        Revisi
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          <footer className="pt-2 text-center text-[10px] text-zinc-500">{FREE_STATEMENT}</footer>
        </main>

        <nav className="fixed bottom-0 inset-x-0 max-w-md mx-auto bg-zinc-950/95 border-t border-zinc-800 grid grid-cols-5 pb-safe">
          {[
            ['agent', 'bot', 'Agent'],
            ['aset', 'boxes', 'Aset'],
            ['preview', 'eye', 'Preview'],
            ['render', 'clapperboard', 'Render'],
            ['hasil', 'film', 'Hasil'],
          ].map(([id, ic, lb]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`min-h-[56px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${tab === id ? 'text-emerald-400' : 'text-zinc-400'}`}
            >
              <Icon name={ic} className="w-5 h-5" />
              <span>{lb}</span>
            </button>
          ))}
        </nav>

        {showSettings && (
          <div className="fixed inset-0 z-30 bg-black/75 flex items-end justify-center">
            <div className="w-full max-w-md bg-zinc-900 rounded-t-2xl p-4 space-y-3 border-t border-zinc-700 max-h-[85vh] overflow-y-auto">
              <div className="flex justify-between items-center">
                <h2 className="font-bold text-sm">Pengaturan (BYOK Lokal)</h2>
                <button onClick={() => setShowSettings(false)} className="min-w-[40px] min-h-[40px] rounded-lg bg-zinc-800">✕</button>
              </div>
              <p className="text-[11px] text-emerald-300">{FREE_STATEMENT}</p>

              <select value={settings.aspectRatio} onChange={(e) => setSettings({ ...settings, aspectRatio: e.target.value })} className="w-full min-h-[44px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 text-xs">
                <option value="9:16">Rasio Default 9:16 (Vertikal)</option>
                <option value="16:9">Rasio Default 16:9 (Horizontal)</option>
              </select>

              <select value={settings.renderMode} onChange={(e) => setSettings({ ...settings, renderMode: e.target.value })} className="w-full min-h-[44px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 text-xs">
                <option value="local">Mode Render: Lokal di Browser HP (Gratis)</option>
                <option value="worker">Mode Render: Worker Server Opsional</option>
              </select>

              {settings.renderMode === 'worker' && (
                <input
                  type="url"
                  placeholder="URL Endpoint Worker (opsional)"
                  value={settings.workerUrl || ''}
                  onChange={(e) => setSettings({ ...settings, workerUrl: e.target.value })}
                  className="w-full min-h-[44px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 text-xs"
                />
              )}

              <select value={settings.apiProvider} onChange={(e) => setSettings({ ...settings, apiProvider: e.target.value })} className="w-full min-h-[44px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 text-xs">
                <option value="gemini">Provider AI: Gemini Free Tier</option>
                <option value="openrouter">Provider AI: OpenRouter (Free Models)</option>
                <option value="groq">Provider AI: Groq</option>
              </select>

              {['gemini', 'openrouter', 'groq'].map((k) => (
                <input
                  key={k}
                  type="password"
                  placeholder={`API Key ${k.toUpperCase()} (hanya tersimpan di localStorage HP)`}
                  value={settings.apiKeys?.[k] || ''}
                  onChange={(e) => setSettings({ ...settings, apiKeys: { ...settings.apiKeys, [k]: e.target.value } })}
                  className="w-full min-h-[44px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 text-xs"
                />
              ))}

              <button onClick={() => setShowSettings(false)} className="w-full min-h-[44px] rounded-xl bg-emerald-600 font-bold text-xs">
                Simpan & Tutup
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  ReactDOM.createRoot(document.getElementById('root')).render(<App />);
})();
