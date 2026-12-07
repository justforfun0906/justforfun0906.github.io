/* SimSplat Project Page Interactivity */
document.addEventListener("DOMContentLoaded", () => {
  // Hero video switcher
  const heroVideo = document.getElementById("hero-video");
  const heroCaption = document.getElementById("hero-caption");
  const heroButtons = document.querySelectorAll("[data-hero-src]");
  heroButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      heroButtons.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const src = btn.getAttribute("data-hero-src");
      const cap = btn.getAttribute("data-hero-cap");
      if (heroVideo && src) {
        heroVideo.src = src;
        heroVideo.load();
        heroVideo.play().catch(() => {});
      }
      if (heroCaption && cap) {
        heroCaption.textContent = cap;
      }
    });
  });

  // Tabbed 3DGS <-> Collision Mesh Wipe Video switcher
  const wipeVideo = document.getElementById("wipe-video");
  const wipeTitle = document.getElementById("wipe-title");
  const wipeDesc = document.getElementById("wipe-desc");
  const wipeButtons = document.querySelectorAll("[data-wipe-src]");
  wipeButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      wipeButtons.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      if (wipeVideo) {
        wipeVideo.src = btn.getAttribute("data-wipe-src");
        wipeVideo.load();
        wipeVideo.play().catch(() => {});
      }
      if (wipeTitle) wipeTitle.textContent = btn.getAttribute("data-wipe-title") || "";
      if (wipeDesc) wipeDesc.textContent = btn.getAttribute("data-wipe-desc") || "";
    });
  });

  // Qualitative panel tabs
  const qualButtons = document.querySelectorAll("[data-qual-tab]");
  const qualPanels = document.querySelectorAll("[data-qual-panel]");
  qualButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.getAttribute("data-qual-tab");
      qualButtons.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      qualPanels.forEach((panel) => {
        panel.classList.toggle("panel-hidden", panel.getAttribute("data-qual-panel") !== target);
      });
    });
  });

  // Copy BibTeX
  const copyBtn = document.getElementById("copy-bibtex-btn");
  const bibText = document.getElementById("bibtex-code");
  if (copyBtn && bibText) {
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(bibText.textContent.trim());
        copyBtn.textContent = "Copied!";
        setTimeout(() => {
          copyBtn.textContent = "Copy BibTeX";
        }, 1800);
      } catch (_) {
        copyBtn.textContent = "Select & Copy";
      }
    });
  }

  // Image click-to-zoom lightbox
  const modal = document.getElementById("img-modal");
  const modalImg = document.getElementById("img-modal-target");
  const modalClose = document.getElementById("img-modal-close");
  document.querySelectorAll("img.zoomable").forEach((img) => {
    img.addEventListener("click", () => {
      if (modal && modalImg) {
        modalImg.src = img.src;
        modalImg.alt = img.alt;
        modal.classList.remove("panel-hidden");
      }
    });
  });
  if (modal && modalClose) {
    modalClose.addEventListener("click", () => modal.classList.add("panel-hidden"));
    modal.addEventListener("click", (e) => {
      if (e.target === modal) modal.classList.add("panel-hidden");
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") modal.classList.add("panel-hidden");
    });
  }
});
