import { DualRepairViewer } from './viewer3d.js';

const $ = (id) => document.getElementById(id);

async function bootstrap() {
  const manifest = await fetch('data/manifest.json').then((r) => r.json());
  const allVideoItems = [...manifest.cases, ...(manifest.bonus_videos || [])];
  const interactiveIds = new Set(manifest.cases.map((c) => c.id));

  let activeCase = manifest.cases[0];
  let activeVideoId = allVideoItems[0].id;
  let modality = 'mesh';
  let meshSubMode = 'error';
  let xrayOverlay = false;
  let layout = 'split';
  let singleTarget = 'before';
  let wipePct = 50;
  let scrubbing = false;

  const showLoading = (text, frac = 0) => {
    $('stageLoading').classList.remove('hidden');
    $('loadText').textContent = text;
    $('loadBar').value = frac;
  };
  const hideLoading = () => $('stageLoading').classList.add('hidden');

  const viewer = new DualRepairViewer({
    leftEl: $('paneLeft'),
    rightEl: $('paneRight'),
    onProgress: ({ loaded, total, labelKey }) => {
      const label = labelKey === 'splat' ? '載入 3D Gaussian Splatting 點雲' : '載入雙視窗幾何與物理軌跡';
      const mbL = (loaded / 1e6).toFixed(1);
      const mbT = total ? (total / 1e6).toFixed(1) : '…';
      showLoading(`${label}… ${mbL} / ${mbT} MB`, total ? loaded / total : 0);
    },
  });

  // Mobile nav drawer
  $('navToggle').addEventListener('click', () => {
    const open = $('navMenu').classList.toggle('open');
    $('navToggle').setAttribute('aria-expanded', String(open));
  });
  $('navMenu').querySelectorAll('a').forEach((a) =>
    a.addEventListener('click', () => $('navMenu').classList.remove('open'))
  );

  // Render compact 6-case selector cards with PSNR badges
  const caseStrip = $('caseStrip');
  caseStrip.innerHTML = manifest.cases
    .map(
      (c, i) => `
      <button type="button" class="case-card ${i === 0 ? 'active' : ''}" data-case="${c.id}">
        <div class="case-top">
          <span class="case-title">${c.scene_zh}</span>
          <span class="err-chip">${c.error_tag}</span>
        </div>
        <div class="case-method">${c.method} → ${c.repair_name}</div>
        <div class="case-foot">
          <span class="case-sr">${c.metrics.before.success} → <span class="sr-after">${c.metrics.after.success}/40</span></span>
          ${c.psnr_db ? `<span class="psnr-badge">${c.psnr_db.toFixed(1)} dB</span>` : ''}
        </div>
      </button>`
    )
    .join('');

  function renderCaseDetails(c) {
    const m = c.metrics;
    const b = m.before;
    const a = m.after;
    $('diagMetrics').innerHTML = [
      { k: '成功路線數 (滿分 40)', v: `<span class="val-bad">${b.success}</span> → <span class="delta-good">${a.success}</span>` },
      { k: '路線斷開比例 ↓', v: `${(b.geodesic_disconnected_rate * 100).toFixed(1)}% → <span class="delta-good">${(a.geodesic_disconnected_rate * 100).toFixed(1)}%</span>` },
      { k: '誤判障礙比例 ↓', v: `${(b.false_occupied_ratio * 100).toFixed(1)}% → <span class="delta-good">${(a.false_occupied_ratio * 100).toFixed(1)}%</span>` },
      { k: '地板破洞面積 ↓', v: `${b.floor_hole_area_m2.toFixed(2)} → <span class="delta-good">${a.floor_hole_area_m2.toFixed(2)} m²</span>` },
      { k: '地板高度 P95 誤差 ↓', v: `${b.floor_height_err_p95_cm.toFixed(1)} → <span class="delta-good">${a.floor_height_err_p95_cm.toFixed(1)} cm</span>` },
    ]
      .map(
        (item) => `
        <div class="diag-pill">
          <div class="diag-pill-k">${item.k}</div>
          <div class="diag-pill-v">${item.v}</div>
        </div>`
      )
      .join('');
    $('splatSourceNote').textContent = c.splat_note;
  }

  function updatePaneLabels() {
    $('badgeLeft').innerHTML = `<span class="dot-fail"></span>修復前 · 原始 ${activeCase.method}（${activeCase.error_tag}）`;
    if (layout === 'single' && singleTarget === 'gt') {
      $('badgeRight').innerHTML = `<span class="dot-gt"></span>真值網格 GT（${activeCase.metrics.gt_success}/40）`;
    } else {
      $('badgeRight').innerHTML = `<span class="dot-good"></span>修復後 · ${activeCase.repair_name}`;
    }
  }

  function updateTimelineAndStatuses(tNow) {
    if (!viewer.leftPane?.episode || !viewer.rightPane?.episode) return;
    const eb = viewer.leftPane.episode;
    const ea = viewer.rightPane.episode;

    if (!scrubbing) {
      $('scrubSlider').value = String(tNow);
    }
    $('timeReadout').textContent = `${tNow.toFixed(1)} / ${viewer.maxDuration.toFixed(1)} s`;

    const leftSt = $('statusLeft');
    if (tNow >= eb.duration - 0.05) {
      const lbl = eb.outcome === 'fall' ? '跌倒失敗' : '受阻逾時';
      leftSt.textContent = `× ${lbl} (${eb.duration.toFixed(1)}s)`;
      leftSt.className = 'pane-status is-fail';
    } else {
      leftSt.textContent = `● 行走中 (${tNow.toFixed(1)}s)`;
      leftSt.className = 'pane-status';
    }

    const rightSt = $('statusRight');
    if (layout === 'single' && singleTarget === 'gt') {
      rightSt.textContent = `雷射掃描參考網格`;
      rightSt.className = 'pane-status';
    } else if (tNow >= ea.duration - 0.05) {
      rightSt.textContent = `✓ 成功抵達終點 (${ea.time_to_goal.toFixed(1)}s)`;
      rightSt.className = 'pane-status is-good';
    } else {
      rightSt.textContent = `● 導航中 (${tNow.toFixed(1)}s)`;
      rightSt.className = 'pane-status';
    }
  }

  function refreshEpisodeUI() {
    const rb = viewer.leftPane?.rolloutMeta;
    const ra = viewer.rightPane?.rolloutMeta;
    if (!rb || !ra) return;
    $('episodeSelect').innerHTML = rb.episodes
      .map((eb, i) => {
        const ea = ra.episodes[i];
        const bLbl = eb.outcome === 'fall' ? '跌倒' : '逾時';
        return `<option value="${i}">路線 #${eb.pair_index}（${eb.route_length.toFixed(1)} m）· 前:${bLbl} ${eb.duration.toFixed(1)}s → 後:成功 ${ea.time_to_goal.toFixed(1)}s</option>`;
      })
      .join('');
    $('episodeSelect').value = String(viewer.episodeIndex);
    $('scrubSlider').max = viewer.maxDuration.toFixed(2);
    const eb = viewer.leftPane.episode;
    const ea = viewer.rightPane.episode;
    $('pinFail').style.left = `${(eb.duration / viewer.maxDuration) * 100}%`;
    $('pinGood').style.left = `${(ea.duration / viewer.maxDuration) * 100}%`;
    updateTimelineAndStatuses(viewer.t);
  }

  async function selectCase(caseId, episodeIdx = 0) {
    const found = manifest.cases.find((c) => c.id === caseId);
    if (!found) return;
    activeCase = found;
    caseStrip.querySelectorAll('.case-card').forEach((el) => el.classList.toggle('active', el.dataset.case === caseId));
    renderCaseDetails(activeCase);
    updatePaneLabels();
    showLoading(`載入 ${activeCase.scene_zh}（${activeCase.method}）場景中…`, 0.05);
    await viewer.loadCase(activeCase, episodeIdx);
    await viewer.setModality(modality, meshSubMode, xrayOverlay);
    await viewer.setLayout(layout, singleTarget);
    refreshEpisodeUI();
    hideLoading();
  }

  function syncToolbarVisibility() {
    $('meshSubGroup').style.display = modality === 'mesh' ? 'flex' : 'none';
    $('splatSubGroup').style.display = modality === '3dgs' ? 'flex' : 'none';
    $('singleTargetGroup').style.display = layout === 'single' ? 'flex' : 'none';
    $('stageLegend').style.display =
      (modality === 'mesh' && meshSubMode === 'error') || (modality === '3dgs' && xrayOverlay) ? 'flex' : 'none';
  }

  function applyStageLayoutClass() {
    const sc = $('stageContainer');
    sc.classList.remove('layout-split', 'layout-wipe', 'layout-single-left', 'layout-single-right');
    if (layout === 'split') sc.classList.add('layout-split');
    else if (layout === 'wipe') sc.classList.add('layout-wipe');
    else sc.classList.add(singleTarget === 'before' ? 'layout-single-left' : 'layout-single-right');
  }

  // Modality switcher
  $('modalitySeg').addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-modality]');
    if (!btn) return;
    modality = btn.dataset.modality;
    $('modalitySeg').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
    syncToolbarVisibility();
    if (modality === '3dgs') showLoading('準備高解析 3D Gaussian Splatting 場景…', 0.1);
    await viewer.setModality(modality, meshSubMode, xrayOverlay);
    hideLoading();
  });

  $('meshSubSeg').addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-sub]');
    if (!btn) return;
    meshSubMode = btn.dataset.sub;
    $('meshSubSeg').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
    syncToolbarVisibility();
    await viewer.setModality(modality, meshSubMode, xrayOverlay);
  });

  $('xrayToggle').addEventListener('change', async (e) => {
    xrayOverlay = e.target.checked;
    syncToolbarVisibility();
    await viewer.setModality(modality, meshSubMode, xrayOverlay);
  });

  // Layout switcher
  $('layoutSeg').addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-layout]');
    if (!btn) return;
    layout = btn.dataset.layout;
    $('layoutSeg').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
    syncToolbarVisibility();
    applyStageLayoutClass();
    updatePaneLabels();
    await viewer.setLayout(layout, singleTarget);
    updateTimelineAndStatuses(viewer.t);
  });

  $('singleTargetSeg').addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-target]');
    if (!btn) return;
    singleTarget = btn.dataset.target;
    $('singleTargetSeg').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
    applyStageLayoutClass();
    updatePaneLabels();
    await viewer.setLayout(layout, singleTarget);
    updateTimelineAndStatuses(viewer.t);
  });

  // Wipe handle dragging
  const wipeHandle = $('wipeHandle');
  const stageContainer = $('stageContainer');
  let draggingWipe = false;
  const setWipeFromClientX = (clientX) => {
    const rect = stageContainer.getBoundingClientRect();
    wipePct = Math.max(4, Math.min(96, ((clientX - rect.left) / rect.width) * 100));
    stageContainer.style.setProperty('--wipe', `${wipePct.toFixed(2)}%`);
  };
  wipeHandle.addEventListener('pointerdown', (e) => {
    draggingWipe = true;
    wipeHandle.setPointerCapture(e.pointerId);
    setWipeFromClientX(e.clientX);
    e.stopPropagation();
  });
  wipeHandle.addEventListener('pointermove', (e) => {
    if (draggingWipe) setWipeFromClientX(e.clientX);
  });
  wipeHandle.addEventListener('pointerup', (e) => {
    draggingWipe = false;
    try { wipeHandle.releasePointerCapture(e.pointerId); } catch {}
  });

  // Camera controls
  $('camSeg').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-cam]');
    if (!btn) return;
    $('camSeg').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
    viewer.setCameraPreset(btn.dataset.cam);
  });

  $('resetCamBtn').addEventListener('click', () => {
    $('camSeg').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.cam === 'orbit'));
    viewer.resetCamera();
  });

  $('fullscreenBtn').addEventListener('click', () => {
    const shell = $('studioShell');
    if (document.fullscreenElement) document.exitFullscreen();
    else shell.requestFullscreen?.();
  });

  $('clipSlider').addEventListener('input', (e) => {
    const v = parseFloat(e.target.value);
    $('clipValue').textContent = `${v.toFixed(2)}m`;
    viewer.setClipHeight(v);
  });

  // Playback controls
  $('caseStrip').addEventListener('click', (e) => {
    const card = e.target.closest('.case-card[data-case]');
    if (card && card.dataset.case !== activeCase.id) selectCase(card.dataset.case, 0);
  });

  $('episodeSelect').addEventListener('change', (e) => {
    viewer.setEpisode(Number(e.target.value));
    refreshEpisodeUI();
  });

  const togglePlay = () => {
    viewer.playing = !viewer.playing;
    $('playBtn').textContent = viewer.playing ? '暫停' : '播放';
  };
  $('playBtn').addEventListener('click', togglePlay);
  $('replayBtn').addEventListener('click', () => {
    viewer.seek(0);
    viewer.playing = true;
    $('playBtn').textContent = '暫停';
    updateTimelineAndStatuses(0);
  });

  $('scrubSlider').addEventListener('pointerdown', () => { scrubbing = true; });
  $('scrubSlider').addEventListener('pointerup', () => { scrubbing = false; });
  $('scrubSlider').addEventListener('input', (e) => {
    const t = parseFloat(e.target.value);
    viewer.seek(t);
    updateTimelineAndStatuses(t);
  });

  $('speedSelect').addEventListener('change', (e) => {
    viewer.speed = parseFloat(e.target.value);
  });

  const syncVis = () =>
    viewer.setVisibility({ robot: $('showRobotCheck').checked, markers: $('showMarkersCheck').checked });
  $('showRobotCheck').addEventListener('change', syncVis);
  $('showMarkersCheck').addEventListener('change', syncVis);

  viewer.onTick((tNow) => updateTimelineAndStatuses(tNow));

  // Recorded Video Showcase
  const videoTabs = $('videoTabs');
  videoTabs.innerHTML = allVideoItems
    .map(
      (item, i) => `
      <button type="button" class="pill-tab ${i === 0 ? 'active' : ''}" data-vid="${item.id}">
        ${item.scene_zh} · ${item.method}（${item.error_tag}）
      </button>`
    )
    .join('');

  function selectVideo(id) {
    const item = allVideoItems.find((x) => x.id === id);
    if (!item) return;
    activeVideoId = id;
    videoTabs.querySelectorAll('.pill-tab').forEach((b) => b.classList.toggle('active', b.dataset.vid === id));
    const vid = $('rolloutVideo');
    const srcEl = vid.querySelector('source');
    const targetSrc = `assets/videos/${item.id}.mp4`;
    if (srcEl.getAttribute('src') !== targetSrc) {
      vid.setAttribute('poster', `assets/posters/${item.id}.jpg`);
      srcEl.setAttribute('src', targetSrc);
      vid.load();
      vid.play().catch(() => {});
    }
    const m = item.metrics;
    const psnrTxt = item.psnr_db ? ` ｜ OMeGa PSNR ${item.psnr_db.toFixed(2)} dB` : '';
    $('videoCaption').innerHTML = `<strong>${item.scene_zh}（${item.method} → ${item.repair_name}，路線 #${item.hero_pair}）</strong>：成功路線 ${m.before.success}/40 → ${m.after.success}/40${psnrTxt}`;
    $('jumpTo3DBtn').style.display = interactiveIds.has(item.id) ? 'inline-flex' : 'none';
  }

  videoTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('.pill-tab[data-vid]');
    if (btn) selectVideo(btn.dataset.vid);
  });

  $('jumpTo3DBtn').addEventListener('click', async () => {
    if (!interactiveIds.has(activeVideoId)) return;
    $('inspector').scrollIntoView({ behavior: 'smooth' });
    if (activeCase.id !== activeVideoId) {
      await selectCase(activeVideoId, 0);
    } else {
      viewer.setEpisode(0);
      refreshEpisodeUI();
    }
    viewer.setCameraPreset('interior');
    $('camSeg').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.cam === 'interior'));
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.code === 'Space') {
      e.preventDefault();
      togglePlay();
    } else if (e.key === '1') $('modalitySeg').querySelector('[data-modality="3dgs"]').click();
    else if (e.key === '2') $('modalitySeg').querySelector('[data-modality="normal"]').click();
    else if (e.key === '3') $('modalitySeg').querySelector('[data-modality="mesh"]').click();
    else if (e.key === 'r' || e.key === 'R') $('resetCamBtn').click();
  });

  syncToolbarVisibility();
  applyStageLayoutClass();
  selectVideo(allVideoItems[0].id);
  showLoading('初始化 Unitree G1 機器人模型…', 0.1);
  await viewer.init();
  await selectCase(manifest.cases[0].id, 0);
}

bootstrap().catch((err) => {
  console.error(err);
  const lt = document.getElementById('loadText');
  if (lt) lt.textContent = `載入失敗：${err.message}（請確認透過 HTTP 伺服器開啟此網頁）`;
});
