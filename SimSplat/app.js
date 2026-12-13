/* SimSplat v0.2 Interactive Controls, Responsive Drawer, Lightbox & HD Comparison Data */

(() => {
  const HERO_TABS = {
    hd_good: {
      video: "assets/videos/hd_compare_c5439f4607.mp4",
      poster: "assets/images/hd_compare_c5439f4607.jpg",
      caption:
        "SimSplat-HD v3 on ScanNet++ c5439f4607 (Well-Covered): LPIPS improves 0.165 -> 0.115 (-30%), F@2cm jumps 38.1% -> 60.4%, and floor roughness drops 1.40 -> 0.80 cm."
    },
    hd_fix: {
      video: "assets/videos/hd_compare_09c1414f1b.mp4",
      poster: "assets/images/hd_compare_09c1414f1b.jpg",
      caption:
        "ScanNet++ 09c1414f1b (Root-Cause Pipeline Fix): Clean 3-DOF anchored calibration + semantic OmniGeoNet boosts Normal Consistency 0.849 -> 0.863, F@2cm 49.8% -> 57.1%, and cuts LPIPS 0.224 -> 0.191."
    },
    g1_scannet: {
      video: "assets/videos/demo_g1_5f99900f09.mp4",
      poster: "assets/images/demo_g1_5f99900f09.jpg",
      caption:
        "Unitree G1 29-DoF closed-loop navigation inside ScanNet++ 5f99900f09 with live chest-camera 3DGS PiP (559.31 FPS in NVIDIA Isaac Lab Visual PPO)."
    },
    g1_mushroom: {
      video: "assets/videos/demo_g1_mushroom_honka.mp4",
      poster: "assets/images/demo_g1_mushroom_honka.jpg",
      caption:
        "Zero-tuning cross-dataset generalization on smartphone iPhone LiDAR capture MuSHRoom honka (40/40 P2 navigation, 579.09 FPS live Visual PPO)."
    }
  };

  const HD_SCENES = {
    c5439f4607: {
      group: "Well-Covered",
      video: "assets/videos/hd_compare_c5439f4607.mp4",
      poster: "assets/images/hd_compare_c5439f4607.jpg",
      gallery: "assets/images/hd_gallery_c5439f4607.jpg",
      note: "Dense multi-view coverage (18 views/pt). Bilateral exposure disentanglement eliminates exposure seams while 1.0 cm TSDF recovers sharp shelving and desk legs.",
      galleryNote: "2x Zoomed Close-Up — ScanNet++ c5439f4607: Notice crisp monitor edges, chair legs, and uniform wall shading in HD v3 vs. blurry thin features in Old 2 cm / Old 3DGS.",
      metrics: [
        { k: "Coverage", v: "18 views/pt · 3.4% 0-view", cls: "win" },
        { k: "LPIPS ↓", v: "0.165 -> 0.115", cls: "win" },
        { k: "PSNR ↑", v: "25.77 -> 26.29 dB", cls: "win" },
        { k: "Chamfer L1 ↓", v: "4.38 -> 3.06 cm", cls: "win" },
        { k: "F@2cm ↑", v: "38.1% -> 60.4%", cls: "win" },
        { k: "Normal Consist ↑", v: "0.795 -> 0.817", cls: "win" },
        { k: "Floor Roughness ↓", v: "1.40 -> 0.80 cm", cls: "win" }
      ]
    },
    "5f99900f09": {
      group: "Well-Covered",
      video: "assets/videos/hd_compare_5f99900f09.mp4",
      poster: "assets/images/hd_compare_5f99900f09.jpg",
      gallery: "assets/images/hd_gallery_5f99900f09.jpg",
      note: "High-accuracy indoor room (12 views/pt). Cuts Chamfer L1 4.46 -> 3.27 cm, Normal Consistency 0.885 -> 0.896, and LPIPS 0.225 -> 0.189 at 451 FPS.",
      galleryNote: "2x Zoomed Close-Up — ScanNet++ 5f99900f09: Sharper table surfaces, refined furniture silhouettes, and smooth floor-wall junctions.",
      metrics: [
        { k: "Coverage", v: "12 views/pt · 9.5% 0-view", cls: "win" },
        { k: "LPIPS ↓", v: "0.225 -> 0.189", cls: "win" },
        { k: "PSNR ↑", v: "23.63 -> 23.79 dB", cls: "win" },
        { k: "Chamfer L1 ↓", v: "4.46 -> 3.27 cm", cls: "win" },
        { k: "Normal Consist ↑", v: "0.885 -> 0.896", cls: "win" },
        { k: "Floor Hole ↓", v: "0.23 -> 0.12 m²", cls: "win" },
        { k: "Geodesic Disc ↓", v: "3.3% -> 3.6%", cls: "" }
      ]
    },
    "9071e139d9": {
      group: "Well-Covered",
      video: "assets/videos/hd_compare_9071e139d9.mp4",
      poster: "assets/images/hd_compare_9071e139d9.jpg",
      gallery: "assets/images/hd_gallery_9071e139d9.jpg",
      note: "Complex cluttered study (14 views/pt). Halves Chamfer L1 (7.82 -> 4.07 cm), improves F@2cm 56.7% -> 60.3%, and lowers Floor Hole Area to 0.01 m².",
      galleryNote: "2x Zoomed Close-Up — ScanNet++ 9071e139d9: Fine cables, chair frames, and clean planar surfaces preserved without noisy TSDF pitting.",
      metrics: [
        { k: "Coverage", v: "14 views/pt · 17.0% 0-view", cls: "win" },
        { k: "LPIPS ↓", v: "0.144 -> 0.122", cls: "win" },
        { k: "Chamfer L1 ↓", v: "7.82 -> 4.07 cm", cls: "win" },
        { k: "F@2cm ↑", v: "56.7% -> 60.3%", cls: "win" },
        { k: "Normal Consist ↑", v: "0.849 -> 0.863", cls: "win" },
        { k: "Geodesic Disc ↓", v: "1.7% -> 1.3%", cls: "win" },
        { k: "Floor Hole ↓", v: "0.05 -> 0.01 m²", cls: "win" }
      ]
    },
    "09c1414f1b": {
      group: "Hard / Pipeline Test",
      video: "assets/videos/hd_compare_09c1414f1b.mp4",
      poster: "assets/images/hd_compare_09c1414f1b.jpg",
      gallery: "assets/images/hd_gallery_09c1414f1b.jpg",
      note: "Dense capture (20 views/pt) where HD v1/v2 regressed (NC 0.803, 760 comps). Clean 3-DOF alignment restores NC 0.863, Components 160, and beats pure_sota PSNR (23.12 vs. 23.05 dB).",
      galleryNote: "2x Zoomed Close-Up — ScanNet++ 09c1414f1b: Wall planes stay flat while fine geometry jumps +7.3% F@2cm (49.8% -> 57.1%).",
      metrics: [
        { k: "Coverage", v: "20 views/pt · 7.8% 0-view", cls: "win" },
        { k: "LPIPS ↓", v: "0.224 -> 0.191", cls: "win" },
        { k: "Chamfer L1 ↓", v: "5.14 -> 3.81 cm", cls: "win" },
        { k: "F@2cm ↑", v: "49.8% -> 57.1%", cls: "win" },
        { k: "Normal Consist ↑", v: "0.849 -> 0.863", cls: "win" },
        { k: "Geodesic Disc ↓", v: "7.0% -> 5.6%", cls: "win" },
        { k: "Components ↓", v: "172 -> 160 (v2 was 760)", cls: "win" }
      ]
    },
    "578511c8a9": {
      group: "Hard / Glassy",
      video: "assets/videos/hd_compare_578511c8a9.mp4",
      poster: "assets/images/hd_compare_578511c8a9.jpg",
      gallery: "assets/images/hd_gallery_578511c8a9.jpg",
      note: "Reflective glass & sparse views (5 views/pt, 15.9% 0-view). Glass masking + OmniGeoNet cuts Chamfer L1 nearly in half (7.69 -> 4.17 cm) and Floor Holes 2.43 -> 0.28 m².",
      galleryNote: "2x Zoomed Close-Up — ScanNet++ 578511c8a9: Prevents rays from carving glass partitions into background voids while outperforming pure_sota on LPIPS (0.196 vs. 0.205).",
      metrics: [
        { k: "Coverage", v: "5 views/pt · 15.9% 0-view", cls: "warn" },
        { k: "LPIPS ↓", v: "0.249 -> 0.196 (beats pure_sota)", cls: "win" },
        { k: "PSNR ↑", v: "23.59 -> 23.96 dB", cls: "win" },
        { k: "Chamfer L1 ↓", v: "7.69 -> 4.17 cm", cls: "win" },
        { k: "Normal Consist ↑", v: "0.814 -> 0.859", cls: "win" },
        { k: "Geodesic Disc ↓", v: "11.8% -> 4.0%", cls: "win" },
        { k: "Floor Hole ↓", v: "2.43 -> 0.28 m²", cls: "win" }
      ]
    },
    ac48a9b736: {
      group: "Extreme Blind-Spot",
      video: "assets/videos/hd_compare_ac48a9b736.mp4",
      poster: "assets/images/hd_compare_ac48a9b736.jpg",
      gallery: "assets/images/hd_gallery_ac48a9b736.jpg",
      note: "50.5% of GT vertices have 0 training views (median 0 views/pt). Semantic OmniGeoNet cuts Chamfer L1 23.96 -> 11.15 cm, Disconnected Paths 72.3% -> 29.1%, and boosts Isaac Lab SR 20% -> 80%.",
      galleryNote: "2x Zoomed Close-Up — ScanNet++ ac48a9b736: Observed regions sharpen while un-imaged blind-spot corridors are sealed by OmniGeoNet BEV priors.",
      metrics: [
        { k: "Coverage", v: "0 views/pt med · 50.5% 0-view", cls: "warn" },
        { k: "Chamfer L1 ↓", v: "23.96 -> 11.15 cm", cls: "win" },
        { k: "Geodesic Disc ↓", v: "72.3% -> 29.1%", cls: "win" },
        { k: "Floor Hole ↓", v: "39.76 -> 16.70 m²", cls: "win" },
        { k: "Normal Consist ↑", v: "0.781 -> 0.803", cls: "win" },
        { k: "Isaac p2_run SR ↑", v: "20.0% -> 80.0% (Ref: 85.0%)", cls: "win" },
        { k: "Isaac p2_plan SR ↑", v: "70.0% -> 87.5%", cls: "win" }
      ]
    }
  };

  function setVideo(videoEl, src, poster) {
    if (!videoEl) return;
    const sourceEl = videoEl.querySelector("source");
    const currentSrc = sourceEl ? sourceEl.getAttribute("src") : videoEl.getAttribute("src");
    if (currentSrc === src) return;
    const wasPlaying = !videoEl.paused;
    if (poster) videoEl.setAttribute("poster", poster);
    if (sourceEl) {
      sourceEl.setAttribute("src", src);
    } else {
      videoEl.setAttribute("src", src);
    }
    videoEl.load();
    if (wasPlaying) {
      videoEl.play().catch(() => {});
    }
  }

  /* 1. Mobile Navigation Drawer */
  const navToggle = document.getElementById("navToggle");
  const navMenu = document.getElementById("navMenu");
  if (navToggle && navMenu) {
    const closeNav = () => {
      navMenu.classList.remove("is-open");
      navToggle.setAttribute("aria-expanded", "false");
    };
    navToggle.addEventListener("click", () => {
      const open = navMenu.classList.toggle("is-open");
      navToggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    navMenu.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", closeNav);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeNav();
    });
  }

  /* 2. Hero 4-Tab Switcher */
  const heroTabs = document.getElementById("heroTabs");
  const heroVideo = document.getElementById("heroVideo");
  const heroCaption = document.getElementById("heroCaption");
  if (heroTabs && heroVideo && heroCaption) {
    heroTabs.querySelectorAll("[data-hero-key]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-hero-key");
        const cfg = HERO_TABS[key];
        if (!cfg) return;
        heroTabs.querySelectorAll(".pill-btn").forEach((b) => {
          b.classList.toggle("active", b === btn);
          b.setAttribute("aria-selected", b === btn ? "true" : "false");
        });
        setVideo(heroVideo, cfg.video, cfg.poster);
        heroCaption.textContent = cfg.caption;
      });
    });
  }

  /* 3. HD 6-Scene Side-by-Side Comparison Video Switcher */
  const hdVideoTabs = document.getElementById("hdVideoTabs");
  const hdCompareVideo = document.getElementById("hdCompareVideo");
  const hdVideoCaption = document.getElementById("hdVideoCaption");
  const hdMetricPills = document.getElementById("hdMetricPills");

  function renderMetricPills(sceneKey) {
    const sc = HD_SCENES[sceneKey];
    if (!sc || !hdMetricPills) return;
    hdMetricPills.innerHTML = sc.metrics
      .map(
        (m) =>
          `<span class="metric-pill ${m.cls}"><span>${m.k}:</span> <strong>${m.v}</strong></span>`
      )
      .join("");
  }

  if (hdVideoTabs && hdCompareVideo && hdVideoCaption) {
    renderMetricPills("c5439f4607");
    hdVideoTabs.querySelectorAll("[data-scene]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-scene");
        const sc = HD_SCENES[key];
        if (!sc) return;
        hdVideoTabs.querySelectorAll("[data-scene]").forEach((b) => {
          b.classList.toggle("active", b === btn);
          b.setAttribute("aria-selected", b === btn ? "true" : "false");
        });
        setVideo(hdCompareVideo, sc.video, sc.poster);
        hdVideoCaption.textContent = `[${sc.group}] ${key} — ${sc.note}`;
        renderMetricPills(key);
      });
    });
  }

  /* 4. HD 6-Scene 2x Close-Up Gallery Switcher */
  const hdGalleryTabs = document.getElementById("hdGalleryTabs");
  const hdGalleryFig = document.getElementById("hdGalleryFig");
  const hdGalleryImg = document.getElementById("hdGalleryImg");
  const hdGalleryCap = document.getElementById("hdGalleryCap");
  if (hdGalleryTabs && hdGalleryFig && hdGalleryImg && hdGalleryCap) {
    hdGalleryTabs.querySelectorAll("[data-gallery-scene]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-gallery-scene");
        const sc = HD_SCENES[key];
        if (!sc) return;
        hdGalleryTabs.querySelectorAll("[data-gallery-scene]").forEach((b) => {
          b.classList.toggle("active", b === btn);
          b.setAttribute("aria-selected", b === btn ? "true" : "false");
        });
        hdGalleryImg.setAttribute("src", sc.gallery);
        hdGalleryImg.setAttribute("alt", `SimSplat-HD v3 2x zoomed comparison for ScanNet++ ${key}`);
        hdGalleryFig.setAttribute("data-zoom-src", sc.gallery);
        hdGalleryFig.setAttribute("data-zoom-title", sc.galleryNote);
        hdGalleryCap.textContent = sc.galleryNote;
      });
    });
  }

  /* 5. Benchmark Table Tabs */
  const benchTabs = document.getElementById("benchTableTabs");
  if (benchTabs) {
    const panels = document.querySelectorAll(".table-panel");
    benchTabs.querySelectorAll("[data-table-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tid = btn.getAttribute("data-table-id");
        benchTabs.querySelectorAll("[data-table-id]").forEach((b) => {
          b.classList.toggle("active", b === btn);
          b.setAttribute("aria-selected", b === btn ? "true" : "false");
        });
        panels.forEach((p) => {
          p.classList.toggle("active", p.id === tid);
        });
      });
    });
  }

  /* 6. Accessible Lightbox Modal with 1:1 Native Zoom */
  const modal = document.getElementById("lightbox");
  const modalImg = document.getElementById("lightboxImg");
  const modalTitle = document.getElementById("lightboxTitle");
  const modalClose = document.getElementById("lightboxClose");
  const modalZoomBtn = document.getElementById("lightboxZoomBtn");

  if (modal && modalImg && modalTitle) {
    const closeLightbox = () => {
      modal.classList.remove("is-open", "is-zoomed");
      document.body.classList.remove("modal-open");
      if (modalZoomBtn) modalZoomBtn.textContent = "1:1 Zoom";
    };

    const openLightbox = (src, title) => {
      modalImg.setAttribute("src", src);
      modalTitle.textContent = title || "High-Resolution View";
      modal.classList.remove("is-zoomed");
      modal.classList.add("is-open");
      document.body.classList.add("modal-open");
      if (modalZoomBtn) modalZoomBtn.textContent = "1:1 Zoom";
    };

    document.querySelectorAll(".zoom-fig").forEach((fig) => {
      fig.addEventListener("click", () => {
        const img = fig.querySelector("img");
        const src = fig.getAttribute("data-zoom-src") || (img ? img.getAttribute("src") : "");
        const title =
          fig.getAttribute("data-zoom-title") ||
          (fig.querySelector("figcaption") ? fig.querySelector("figcaption").textContent : "");
        if (src) openLightbox(src, title);
      });
    });

    if (modalZoomBtn) {
      modalZoomBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const z = modal.classList.toggle("is-zoomed");
        modalZoomBtn.textContent = z ? "Fit Screen" : "1:1 Zoom";
      });
    }

    modalImg.addEventListener("click", (e) => {
      e.stopPropagation();
      const z = modal.classList.toggle("is-zoomed");
      if (modalZoomBtn) modalZoomBtn.textContent = z ? "Fit Screen" : "1:1 Zoom";
    });

    if (modalClose) modalClose.addEventListener("click", closeLightbox);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeLightbox();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && modal.classList.contains("is-open")) closeLightbox();
    });
  }

  /* 7. Copy BibTeX Button */
  const copyBibBtn = document.getElementById("copyBibBtn");
  const bibText = document.getElementById("bibText");
  if (copyBibBtn && bibText && navigator.clipboard) {
    copyBibBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(bibText.textContent.trim());
        const orig = copyBibBtn.textContent;
        copyBibBtn.textContent = "Copied!";
        setTimeout(() => {
          copyBibBtn.textContent = orig;
        }, 1800);
      } catch {
        // Fallback: select text if clipboard API unavailable over file/http
        const range = document.createRange();
        range.selectNodeContents(bibText);
        const sel = window.getSelection();
        if (sel) {
          sel.removeAllRanges();
          sel.addRange(range);
        }
      }
    });
  }
})();
