/*
 * Low-dimensional manifold hero + scroll reveals.
 *
 * Points start scattered through a 3D volume, then collapse onto a slowly turning
 * one-dimensional ribbon: most of the space turns out not to matter. The pointer
 * pushes points away; a click scatters them and lets them settle again.
 * Everything holds still when the visitor prefers reduced motion.
 */
(function () {
  "use strict";

  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------------------------------------------------------------------------
  // Scroll reveals
  // ---------------------------------------------------------------------------
  function setupReveals() {
    if (reduce || !("IntersectionObserver" in window)) return;
    var els = document.querySelectorAll(".about-page .about-section, .publications ol.bibliography > li, .blog-page .blog-card");
    if (!els.length) return;
    document.documentElement.classList.add("js-reveal");
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (e) {
          if (e.isIntersecting) {
            e.target.classList.add("is-visible");
            io.unobserve(e.target);
          }
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.05 }
    );
    els.forEach(function (el) {
      // Anything already on screen shows at once, without waiting for a scroll
      var r = el.getBoundingClientRect();
      if (r.top < window.innerHeight * 0.92) el.classList.add("is-visible");
      else io.observe(el);
    });
    // Safety net: never leave content hidden
    setTimeout(function () {
      els.forEach(function (el) {
        el.classList.add("is-visible");
      });
    }, 4000);
  }

  // ---------------------------------------------------------------------------
  // Manifold
  // ---------------------------------------------------------------------------
  function setupManifold() {
    var wrap = document.querySelector(".manifold");
    if (!wrap) return;
    var canvas = wrap.querySelector("canvas");
    var ctx = canvas.getContext("2d");
    if (!ctx) return;

    var N = wrap.clientWidth < 640 ? 800 : 1500;
    var pts = [];
    function rand() {
      return Math.random() * 2 - 1;
    }
    function scatterAll() {
      for (var i = 0; i < N; i++) {
        var p = pts[i] || {};
        p.t = i / (N - 1); // position along the ribbon
        p.sx = rand() * 1.25; // scattered position
        p.sy = rand() * 0.9;
        p.sz = rand() * 0.9;
        p.ph = Math.random() * Math.PI * 2; // drift phase
        p.w = rand(); // position across the ribbon's width
        p.r = 0.55 + Math.random() * 0.9; // dot size
        p.px = 0; // pointer push
        p.py = 0;
        pts[i] = p;
      }
    }
    scatterAll();

    var W = 0,
      H = 0,
      dpr = 1;
    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = wrap.clientWidth;
      H = wrap.clientHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      canvas.style.width = W + "px";
      canvas.style.height = H + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    // Colours from the theme: accent at one end of the ribbon, violet at the other
    var colA = [15, 110, 106],
      colB = [120, 100, 230],
      dark = false;
    function readColours() {
      dark = document.documentElement.getAttribute("data-theme") === "dark";
      var rgb = getComputedStyle(document.documentElement).getPropertyValue("--global-theme-color-rgb");
      var parts = rgb.split(",").map(function (s) {
        return parseFloat(s);
      });
      if (parts.length === 3 && !parts.some(isNaN)) colA = parts;
      colB = dark ? [170, 150, 255] : [110, 90, 220];
    }
    readColours();
    new MutationObserver(readColours).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    var pointer = { x: -9999, y: -9999 };
    wrap.addEventListener("pointermove", function (e) {
      var r = canvas.getBoundingClientRect();
      pointer.x = e.clientX - r.left;
      pointer.y = e.clientY - r.top;
    });
    wrap.addEventListener("pointerleave", function () {
      pointer.x = pointer.y = -9999;
    });

    var start = performance.now();
    wrap.addEventListener("click", function () {
      if (reduce) return;
      scatterAll();
      start = performance.now();
      wake();
    });

    function ease(x) {
      x = Math.max(0, Math.min(1, x));
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    }

    var order = [];
    for (var k = 0; k < N; k++) order.push(k);

    function draw(now) {
      var time = (now - start) / 1000;
      var m = reduce ? 1 : ease((time - 0.5) / 3.2); // 0 scattered -> 1 on the manifold
      var spin = reduce ? 0.6 : 0.6 + time * 0.16;
      var cosS = Math.cos(spin * 0.35),
        sinS = Math.sin(spin * 0.35);
      var spreadX = Math.min(W * 0.46, 620);
      var cy = H * 0.5,
        amp = H * 0.62;
      var focal = 2.2;

      ctx.clearRect(0, 0, W, H);

      // Project every point
      for (var i = 0; i < N; i++) {
        var p = pts[i];
        // The manifold: a ribbon that drifts along x on a gentle wave and twists as it goes
        var mx = p.t * 2 - 1;
        var twist = p.t * Math.PI * 1.6 + spin;
        var cyw = Math.sin(mx * Math.PI * 1.1 + spin * 0.8) * 0.32;
        var my = cyw + p.w * Math.cos(twist) * 0.3;
        var mz = p.w * Math.sin(twist) * 0.3;
        // Scattered cloud, gently drifting
        var dx = p.sx + Math.sin(time * 0.4 + p.ph) * 0.04;
        var dy = p.sy + Math.cos(time * 0.35 + p.ph) * 0.04;
        var dz = p.sz;
        var x = dx + (mx - dx) * m;
        var y = dy + (my - dy) * m;
        var z = dz + (mz - dz) * m;
        // Slight turn about the vertical axis
        var rx = x * cosS - z * sinS * 0.25;
        var rz = x * sinS * 0.25 + z * cosS;
        var s = focal / (focal + rz);
        var X = W / 2 + rx * spreadX * s;
        var Y = cy + y * amp * s;

        // Pointer pushes nearby points away, then they ease back
        var ddx = X - pointer.x,
          ddy = Y - pointer.y;
        var d2 = ddx * ddx + ddy * ddy;
        if (d2 < 8100) {
          var d = Math.sqrt(d2) || 1;
          var f = (1 - d / 90) * 14;
          p.px += (ddx / d) * f * 0.25;
          p.py += (ddy / d) * f * 0.25;
        }
        p.px *= 0.9;
        p.py *= 0.9;

        p.X = X + p.px;
        p.Y = Y + p.py;
        p.Z = rz;
        p.S = s;
      }

      // Far points first
      order.sort(function (i, j) {
        return pts[j].Z - pts[i].Z;
      });

      var baseAlpha = dark ? 0.9 : 0.78;
      for (var n = 0; n < N; n++) {
        var q = pts[order[n]];
        var depth = Math.max(0.15, Math.min(1, (1.2 - q.Z) / 1.6));
        var c0 = colA,
          c1 = colB,
          t = q.t;
        var r = Math.round(c0[0] + (c1[0] - c0[0]) * t);
        var g = Math.round(c0[1] + (c1[1] - c0[1]) * t);
        var b = Math.round(c0[2] + (c1[2] - c0[2]) * t);
        ctx.fillStyle = "rgba(" + r + "," + g + "," + b + "," + (baseAlpha * depth * (0.35 + 0.65 * m)).toFixed(3) + ")";
        ctx.beginPath();
        ctx.arc(q.X, q.Y, q.r * q.S, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    var running = false,
      visible = true,
      raf = 0;
    function frame(now) {
      raf = 0;
      if (!running) return;
      draw(now);
      raf = requestAnimationFrame(frame);
    }
    function wake() {
      if (reduce) {
        draw(performance.now());
        return;
      }
      running = visible && !document.hidden;
      if (running && !raf) raf = requestAnimationFrame(frame);
    }

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        wake();
      }).observe(wrap);
    }
    document.addEventListener("visibilitychange", wake);
    var ro = new ResizeObserver(function () {
      resize();
      if (reduce) draw(performance.now());
    });
    ro.observe(wrap);
    resize();
    wake();
  }

  function init() {
    setupReveals();
    setupManifold();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
