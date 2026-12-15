(function () {
  "use strict";

  const prefersReduced = () =>
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isPaused = () =>
    document.body.classList.contains("motion-paused") || prefersReduced();

  /* ------------------------------------------------------------
     1. Interactive Hero Neural Telemetry Mesh Canvas
     ------------------------------------------------------------ */
  function initHeroNeuralMesh() {
    const hero = document.querySelector("main > section");
    if (!hero) return;

    hero.classList.add("nafter-hero-stage");

    const aurora = document.createElement("div");
    aurora.className = "nafter-hero-aurora";
    aurora.setAttribute("aria-hidden", "true");
    hero.prepend(aurora);

    const canvas = document.createElement("canvas");
    canvas.className = "nafter-neural-canvas";
    canvas.setAttribute("aria-hidden", "true");
    hero.prepend(canvas);

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let nodes = [];
    let packets = [];
    let ripples = [];
    let rafId = null;
    const pointer = { x: -9999, y: -9999, active: false };

    function seedNodes() {
      const count = Math.max(22, Math.min(48, Math.floor((width * height) / 22000)));
      nodes = [];
      for (let i = 0; i < count; i++) {
        nodes.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 0.42,
          vy: (Math.random() - 0.5) * 0.42,
          r: 1.6 + Math.random() * 1.8,
          accent: i % 5 === 0,
        });
      }
    }

    function resize() {
      const rect = hero.getBoundingClientRect();
      width = Math.max(320, rect.width);
      height = Math.max(260, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (nodes.length === 0) seedNodes();
    }

    hero.addEventListener("mousemove", (e) => {
      const rect = hero.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
      pointer.active = true;
    });

    hero.addEventListener("mouseleave", () => {
      pointer.active = false;
    });

    hero.addEventListener("click", (e) => {
      if (isPaused()) return;
      const rect = hero.getBoundingClientRect();
      ripples.push({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        r: 4,
        alpha: 0.5,
      });
    });

    function spawnPacket(a, b) {
      if (packets.length > 22) return;
      packets.push({
        ax: a.x,
        ay: a.y,
        bx: b.x,
        by: b.y,
        t: 0,
        speed: 0.018 + Math.random() * 0.022,
        accent: a.accent || b.accent,
      });
    }

    function drawFrame(stepPhysics) {
      ctx.clearRect(0, 0, width, height);

      // Subtle Vattara-inspired 40px cyan blueprint grid
      ctx.strokeStyle = "rgba(2, 156, 227, 0.055)";
      ctx.lineWidth = 1;
      const gridStep = 40;
      ctx.beginPath();
      for (let gx = 0; gx < width; gx += gridStep) {
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, height);
      }
      for (let gy = 0; gy < height; gy += gridStep) {
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
      }
      ctx.stroke();

      // Update nodes
      if (stepPhysics) {
        for (const n of nodes) {
          if (pointer.active) {
            const dx = pointer.x - n.x;
            const dy = pointer.y - n.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < 28000 && distSq > 16) {
              const force = 0.014;
              n.vx += (dx / Math.sqrt(distSq)) * force;
              n.vy += (dy / Math.sqrt(distSq)) * force;
            }
          }
          n.vx *= 0.992;
          n.vy *= 0.992;
          const maxV = 0.85;
          n.vx = Math.max(-maxV, Math.min(maxV, n.vx));
          n.vy = Math.max(-maxV, Math.min(maxV, n.vy));

          n.x += n.vx;
          n.y += n.vy;

          if (n.x < 0 || n.x > width) n.vx *= -1;
          if (n.y < 0 || n.y > height) n.vy *= -1;
          n.x = Math.max(0, Math.min(width, n.x));
          n.y = Math.max(0, Math.min(height, n.y));
        }
      }

      // Draw edges
      const maxDist = 165;
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const d = Math.hypot(dx, dy);
          if (d < maxDist) {
            const alpha = (1 - d / maxDist) * 0.24;
            ctx.strokeStyle =
              a.accent || b.accent
                ? `rgba(56, 189, 248, ${alpha * 0.9})`
                : `rgba(2, 156, 227, ${alpha})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();

            if (stepPhysics && Math.random() < 0.0022) {
              spawnPacket(a, b);
            }
          }
        }
        if (pointer.active) {
          const dp = Math.hypot(a.x - pointer.x, a.y - pointer.y);
          if (dp < 190) {
            ctx.strokeStyle = `rgba(2, 132, 199, ${(1 - dp / 190) * 0.42})`;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(pointer.x, pointer.y);
            ctx.stroke();
          }
        }
      }

      // Draw data packets
      if (stepPhysics) {
        for (let i = packets.length - 1; i >= 0; i--) {
          const p = packets[i];
          p.t += p.speed;
          if (p.t >= 1) {
            packets.splice(i, 1);
            continue;
          }
          const px = p.ax + (p.bx - p.ax) * p.t;
          const py = p.ay + (p.by - p.ay) * p.t;
          ctx.fillStyle = p.accent ? "rgba(56, 189, 248, 0.9)" : "rgba(2, 156, 227, 0.85)";
          ctx.beginPath();
          ctx.arc(px, py, 2.3, 0, Math.PI * 2);
          ctx.fill();
        }

        // Click ripples
        for (let i = ripples.length - 1; i >= 0; i--) {
          const rp = ripples[i];
          rp.r += 5.5;
          rp.alpha *= 0.94;
          if (rp.alpha < 0.02) {
            ripples.splice(i, 1);
            continue;
          }
          ctx.strokeStyle = `rgba(2, 156, 227, ${rp.alpha})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Draw nodes
      for (const n of nodes) {
        ctx.fillStyle = n.accent ? "rgba(56, 189, 248, 0.65)" : "rgba(2, 156, 227, 0.52)";
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function tick() {
      if (!isPaused() && !document.hidden) {
        drawFrame(true);
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    }

    function startLoop() {
      if (!rafId && !isPaused()) {
        rafId = requestAnimationFrame(tick);
      } else if (isPaused()) {
        drawFrame(false);
      }
    }

    resize();
    if ("ResizeObserver" in window) {
      new ResizeObserver(resize).observe(hero);
    } else {
      window.addEventListener("resize", resize);
    }

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) startLoop();
    });

    const motionBtn = document.getElementById("motion-toggle");
    if (motionBtn) {
      motionBtn.addEventListener("click", () => {
        setTimeout(() => {
          if (isPaused()) {
            if (rafId) {
              cancelAnimationFrame(rafId);
              rafId = null;
            }
            drawFrame(false);
          } else {
            startLoop();
          }
        }, 0);
      });
    }

    startLoop();
  }

  /* ------------------------------------------------------------
     2. 3D Kinetic Card Tilt + Cursor Spotlight Glare
     ------------------------------------------------------------ */
  function attachTilt(el) {
    if (el.dataset.nafterTiltBound) return;
    el.dataset.nafterTiltBound = "1";
    el.classList.add("nafter-tilt-card");

    el.addEventListener("mousemove", (e) => {
      if (isPaused()) return;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const px = x / rect.width;
      const py = y / rect.height;
      const maxTilt = rect.height > 420 ? 2.2 : 4.8;
      const rx = ((0.5 - py) * 2 * maxTilt).toFixed(2) + "deg";
      const ry = ((px - 0.5) * 2 * maxTilt).toFixed(2) + "deg";

      el.style.setProperty("--mx", x.toFixed(1) + "px");
      el.style.setProperty("--my", y.toFixed(1) + "px");
      el.style.setProperty("--glare-op", "1");
      el.style.transform = `perspective(900px) rotateX(${rx}) rotateY(${ry}) translateY(-3px)`;
    });

    el.addEventListener("mouseleave", () => {
      el.style.setProperty("--glare-op", "0");
      el.style.transform = "";
    });
  }

  function initTiltCards() {
    const selector =
      "main article, main blockquote, main .rounded-lg.border.border-outline-variant, main .rounded.border.border-outline-variant.bg-surface-container-lowest";
    const candidates = Array.from(document.querySelectorAll(selector)).filter((el) => !el.closest("form"));
    const toBind = candidates.filter((el) => {
      const rect = el.getBoundingClientRect();
      return rect.width >= 160 && rect.height >= 70;
    });
    toBind.forEach(attachTilt);

    if ("MutationObserver" in window) {
      const main = document.querySelector("main");
      if (main) {
        const mo = new MutationObserver(() => {
          const fresh = Array.from(
            main.querySelectorAll("article, .rounded.border.border-outline-variant.bg-surface-container-lowest")
          ).filter((el) => !el.dataset.nafterTiltBound && !el.closest("form"));
          const matched = fresh.filter((el) => {
            const rect = el.getBoundingClientRect();
            return rect.width >= 160 && rect.height >= 70;
          });
          matched.forEach(attachTilt);
        });
        mo.observe(main, { childList: true, subtree: true });
      }
    }
  }

  /* ------------------------------------------------------------
     3. Magnetic Primary CTAs + Click Shockwave Ripple
     ------------------------------------------------------------ */
  function initMagneticButtons() {
    document.querySelectorAll("a.bg-primary, button.bg-primary").forEach((btn) => {
      if (btn.closest("header")) return;
      btn.classList.add("nafter-magnetic-btn");

      btn.addEventListener("mousemove", (e) => {
        if (isPaused()) return;
        const rect = btn.getBoundingClientRect();
        const dx = (e.clientX - (rect.left + rect.width / 2)) * 0.16;
        const dy = (e.clientY - (rect.top + rect.height / 2)) * 0.22;
        btn.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
      });

      btn.addEventListener("mouseleave", () => {
        btn.style.transform = "";
      });

      btn.addEventListener("click", (e) => {
        if (isPaused()) return;
        const rect = btn.getBoundingClientRect();
        const ripple = document.createElement("span");
        ripple.className = "nafter-ripple";
        ripple.style.left = (e.clientX - rect.left) + "px";
        ripple.style.top = (e.clientY - rect.top) + "px";
        btn.appendChild(ripple);
        setTimeout(() => ripple.remove(), 550);
      });
    });
  }

  /* ------------------------------------------------------------
     4. Telemetry Scramble Decode & Staggered Reveal Choreography
     ------------------------------------------------------------ */
  const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789%+-";

  function scrambleText(el) {
    if (el.dataset.nafterScrambled || isPaused()) return;
    const target = el.textContent;
    if (!target || target.trim().length < 2 || target.trim().length > 48) return;
    el.dataset.nafterScrambled = "1";

    const chars = target.split("");
    let frame = 0;
    const totalFrames = Math.min(24, Math.max(12, chars.length + 6));

    const timer = setInterval(() => {
      if (isPaused()) {
        el.textContent = target;
        clearInterval(timer);
        return;
      }
      frame++;
      const progress = frame / totalFrames;
      const revealCount = Math.floor(progress * chars.length);
      el.textContent = chars
        .map((ch, idx) => {
          if (ch === " " || ch === "·" || ch === "—" || ch === "%" || ch === "+") return ch;
          if (idx < revealCount) return ch;
          return GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        })
        .join("");

      if (frame >= totalFrames) {
        el.textContent = target;
        clearInterval(timer);
      }
    }, 28);
  }

  function initStaggeredRevealsAndScrambles() {
    // Group sibling reveal-items for automatic stagger delays and ensure every page observes them
    const parentGroups = new Map();
    const revealEls = Array.from(document.querySelectorAll(".reveal-item"));
    revealEls.forEach((el) => {
      const p = el.parentElement;
      const idx = parentGroups.get(p) || 0;
      el.style.setProperty("--stagger-delay", Math.min(idx * 65, 325) + "ms");
      parentGroups.set(p, idx + 1);
    });

    function revealInViewport() {
      const vh = window.innerHeight || 900;
      revealEls.forEach((el) => {
        if (el.classList.contains("is-visible")) return;
        const rect = el.getBoundingClientRect();
        if (rect.top <= vh + 100) {
          el.classList.add("is-visible");
        }
      });
    }

    if ("IntersectionObserver" in window && !isPaused()) {
      const revealIO = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
              revealIO.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.02, rootMargin: "0px 0px 100px 0px" }
      );
      revealEls.forEach((el) => revealIO.observe(el));
      revealInViewport();
      window.addEventListener("hashchange", () => setTimeout(revealInViewport, 60));
      window.addEventListener("scroll", revealInViewport, { passive: true });
    } else {
      revealEls.forEach((el) => el.classList.add("is-visible"));
    }

    // Scramble hero & section monospace eyebrow badges on scroll
    const heroEyebrow = document.querySelector("main > section .font-mono.uppercase");
    if (heroEyebrow) scrambleText(heroEyebrow);

    const kpis = document.querySelectorAll("main > section .tabular-nums:not(.count-up), main section .font-mono.uppercase");
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              scrambleText(entry.target);
              io.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.25 }
      );
      kpis.forEach((el) => {
        if (!el.closest(".bg-terminal-surface")) io.observe(el);
      });
    }
  }

  /* ------------------------------------------------------------
     5. Terminal Telemetry Scanlines
     ------------------------------------------------------------ */
  function initTerminalEffects() {
    const matched = Array.from(
      document.querySelectorAll("div.bg-terminal-surface, article.bg-terminal-surface")
    ).filter((el) => {
      if (el.closest("footer")) return false;
      const rect = el.getBoundingClientRect();
      return rect.height >= 140 && rect.height <= 900;
    });
    matched.forEach((el) => el.classList.add("nafter-terminal-fx"));
  }

  /* ------------------------------------------------------------
     6. Smooth Local Page Transitions
     ------------------------------------------------------------ */
  function initPageTransitions() {
    document.addEventListener("click", (e) => {
      if (isPaused()) return;
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      const link = e.target.closest("a[href]");
      if (!link) return;
      const href = link.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:") || href.startsWith("http")) return;
      if (!href.includes(".html")) return;

      const currentFile = window.location.pathname.split("/").pop() || "index.html";
      const targetFile = href.split("#")[0];
      if (targetFile === currentFile) return;

      e.preventDefault();
      document.body.classList.add("nafter-leaving");
      setTimeout(() => {
        window.location.href = href;
      }, 150);
    });
  }

  function boot() {
    initHeroNeuralMesh();
    initTiltCards();
    initMagneticButtons();
    initStaggeredRevealsAndScrambles();
    initTerminalEffects();
    initPageTransitions();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
