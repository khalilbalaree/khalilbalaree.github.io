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
    // Only on the first page of a visit: switching to another page shows its content
    // straight away, with nothing fading in again
    var seen = false;
    try {
      seen = sessionStorage.getItem("seen-site") === "1";
      sessionStorage.setItem("seen-site", "1");
    } catch (e) {}
    if (seen) return;
    var els = document.querySelectorAll(".about-page .about-section, .publications ol.bibliography > li, .blog-page .blog-card");
    if (!els.length) return;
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
      // Anything already on screen is simply there (no fade-in when a page opens); only
      // what's further down rises in as you scroll to it
      var r = el.getBoundingClientRect();
      if (r.top < window.innerHeight) el.classList.add("is-visible");
      else io.observe(el);
    });
    // Switched on only now, in the same moment, so on-screen content never animates
    document.documentElement.classList.add("js-reveal");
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
    var lost = wrap.getAttribute("data-mode") === "lost";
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
      // The second layer is a softer shade of the same colour, so the ribbon stays one hue
      var toward = dark ? 0 : 255;
      colB = colA.map(function (v) {
        return Math.round(v + (toward - v) * 0.35);
      });
    }
    readColours();
    new MutationObserver(readColours).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-accent"],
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
      // On the 404 page the points keep trying to find their shape, and keep failing
      if (lost) m = reduce ? 0.2 : 0.5 * Math.pow(Math.max(0, Math.sin(time * 0.55 - 0.6)), 3);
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

  // ---------------------------------------------------------------------------
  // UA the cat: eyes follow the pointer, a poke makes him hop
  // ---------------------------------------------------------------------------
  function setupCat() {
    var cat = document.querySelector(".ua-cat");
    if (!cat) return;
    var pupils = cat.querySelector(".ua-pupils");
    var lines = ["mrrp!", "mew?", "prrr…", "snack?", "mrow."];
    var n = 0;
    if (!reduce) {
      document.addEventListener(
        "pointermove",
        function (e) {
          var r = cat.getBoundingClientRect();
          var dx = e.clientX - (r.left + r.width / 2);
          var dy = e.clientY - (r.top + r.height * 0.55);
          var d = Math.sqrt(dx * dx + dy * dy) || 1;
          var k = Math.min(1, d / 260);
          pupils.style.transform = "translate(" + ((dx / d) * 2.4 * k).toFixed(2) + "px," + ((dy / d) * 1.8 * k).toFixed(2) + "px)";
        },
        { passive: true }
      );
    }
    cat.addEventListener("click", function () {
      var bubble = cat.querySelector(".ua-bubble");
      bubble.textContent = lines[n++ % lines.length];
      cat.classList.remove("hop");
      void cat.offsetWidth; // restart the animation
      cat.classList.add("hop");
      secretPoke();
    });
    cat.addEventListener("animationend", function (e) {
      if (e.animationName === "ua-hop") cat.classList.remove("hop");
    });
  }

  // Five quick pokes on UA open the hidden visitor stats page
  var pokeTimes = [];
  function secretPoke() {
    var now = Date.now();
    pokeTimes.push(now);
    pokeTimes = pokeTimes.filter(function (t) {
      return now - t < 2500;
    });
    if (pokeTimes.length >= 5) {
      pokeTimes = [];
      window.location.href = "/stats/";
    }
  }

  // ---------------------------------------------------------------------------
  // UA out for a walk: wanders along the bottom of the screen on every page,
  // stops to sit, sometimes naps, turns at the edges. A poke makes him hop.
  // ---------------------------------------------------------------------------
  function setupWalker() {
    var el = document.createElement("button");
    el.type = "button";
    el.className = "ua-walker";
    el.setAttribute("aria-label", "UA the cat, out for a walk. Give him a poke.");
    el.innerHTML =
      '<span class="ua-bubble" aria-hidden="true"></span>' +
      '<svg viewBox="0 0 100 66" aria-hidden="true">' +
      // Walking: side view, four legs
      '<g class="pose p-walk">' +
      '<ellipse class="w-shadow" cx="50" cy="63" rx="34" ry="3"/>' +
      '<path class="w-tail" d="M22 36 C10 34 4 24 8 12"/>' +
      '<g class="w-leg far lb"><rect x="27" y="42" width="8" height="20" rx="4"/><ellipse class="w-paw far" cx="31" cy="60.8" rx="4.6" ry="2.2"/></g>' +
      '<g class="w-leg far lf"><rect x="63" y="42" width="8" height="20" rx="4"/><ellipse class="w-paw far" cx="67" cy="60.8" rx="4.6" ry="2.2"/></g>' +
      '<ellipse class="w-body" cx="47" cy="40" rx="29" ry="15"/>' +
      '<g class="w-leg near rb"><rect x="21" y="43" width="9" height="20" rx="4.5"/><ellipse class="w-paw" cx="25.5" cy="61.8" rx="5.1" ry="2.2"/></g>' +
      '<g class="w-leg near rf"><rect x="58" y="43" width="9" height="20" rx="4.5"/><ellipse class="w-paw" cx="62.5" cy="61.8" rx="5.1" ry="2.2"/></g>' +
      '<path class="w-ear" d="M65 19 L67.6 10 Q68.7 7.8 71 9.7 L77 14 Z"/>' +
      '<path class="w-ear-in" d="M67.7 16.6 L69 12.2 Q69.6 11 70.7 12 L73.7 14.1 Z"/>' +
      '<path class="w-ear" d="M79 13 L84.4 8.2 Q86.3 7 86.9 9.3 L89.5 17 Z"/>' +
      '<path class="w-ear-in" d="M81.9 13 L84.6 10.6 Q85.5 10 85.8 11.1 L87.1 15 Z"/>' +
      '<circle class="w-head" cx="78" cy="25" r="15.5"/>' +
      '<ellipse class="w-muzzle" cx="85" cy="31" rx="9" ry="6.5"/>' +
      '<circle class="w-eye" cx="84" cy="23" r="3.3"/>' +
      '<ellipse class="w-pupil" cx="85" cy="23" rx="1.1" ry="2.5"/>' +
      '<rect class="w-lid" x="80.5" y="19.5" width="7" height="7" rx="3.5"/>' +
      '<path class="w-nose" d="M91.5 28 l2.6 0 l-1.3 1.8 Z"/>' +
      '<path class="w-whisker" d="M88 31 l11 -1.5 M88 33 l10 1.5"/>' +
      "</g>" +
      // Sitting: haunches down, front legs straight, tail wrapped round the paws
      '<g class="pose p-sit">' +
      '<ellipse class="w-shadow" cx="50" cy="63" rx="26" ry="3"/>' +
      // Tail behind, the haunch and chest, then the two front legs side by side coming down
      // from the chest (the far one a shade darker), each ending in a small light paw
      '<path class="s-tail" d="M24 55 C22 65 40 66 54 62"/>' +
      '<ellipse class="w-body" cx="39" cy="49" rx="19" ry="13.5"/>' +
      '<ellipse class="w-body" cx="54" cy="39" rx="13.5" ry="19" transform="rotate(-14 54 39)"/>' +
      '<rect class="w-leg far" x="56.5" y="44" width="6.5" height="17.5" rx="3.25"/>' +
      '<rect class="w-leg near" x="63.5" y="42" width="7" height="19.5" rx="3.5"/>' +
      '<ellipse class="w-paw far" cx="59.6" cy="61.4" rx="4" ry="2.2"/>' +
      '<ellipse class="w-paw" cx="67.4" cy="61.4" rx="4.5" ry="2.4"/>' +
      '<path class="w-ear" d="M50 13 L52.6 4 Q53.7 1.8 56 3.7 L62 8 Z"/>' +
      '<path class="w-ear-in" d="M52.7 10.6 L54 6.2 Q54.6 5 55.7 6 L58.7 8.1 Z"/>' +
      '<path class="w-ear" d="M64 7 L69.4 2.2 Q71.3 1 71.9 3.3 L74.5 11 Z"/>' +
      '<path class="w-ear-in" d="M66.9 7 L69.6 4.6 Q70.5 4 70.8 5.1 L72.1 9 Z"/>' +
      '<circle class="w-head" cx="63" cy="19" r="15.5"/>' +
      '<ellipse class="w-muzzle" cx="70" cy="25" rx="9" ry="6.5"/>' +
      '<circle class="w-eye" cx="69" cy="17" r="3.3"/>' +
      '<ellipse class="w-pupil" cx="70" cy="17" rx="1.1" ry="2.5"/>' +
      '<rect class="w-lid" x="65.5" y="13.5" width="7" height="7" rx="3.5"/>' +
      '<path class="w-nose" d="M76.5 22 l2.6 0 l-1.3 1.8 Z"/>' +
      '<path class="w-whisker" d="M73 25 l11 -1.5 M73 27 l10 1.5"/>' +
      "</g>" +
      // Napping: curled low, head down on the paws, eyes shut, tail tucked round
      '<g class="pose p-sleep">' +
      '<ellipse class="w-shadow" cx="50" cy="63" rx="36" ry="3"/>' +
      '<g class="s-breathe">' +
      '<ellipse class="w-body" cx="47" cy="51" rx="31" ry="12"/>' +
      '<ellipse class="w-body" cx="32" cy="48" rx="18" ry="13"/>' +
      "</g>" +
      '<path class="s-tail s-tail-sleep" d="M18 55 C18 66 56 66 70 61"/>' +
      '<ellipse class="w-muzzle" cx="84" cy="59.5" rx="6.5" ry="3.2"/>' +
      '<path class="w-ear" d="M60 42 L62.3 34.2 Q63.5 32.3 65.4 33.8 L70 37 Z"/>' +
      '<path class="w-ear-in" d="M62.3 39.8 L63.5 35.9 Q64 35 65 35.7 L67.3 37.3 Z"/>' +
      '<path class="w-ear" d="M71.5 36 L76 32.2 Q77.5 31.5 78.1 33.4 L80.5 39.5 Z"/>' +
      '<path class="w-ear-in" d="M73.9 36.1 L76.2 34.2 Q76.9 33.8 77.2 34.8 L78.4 37.8 Z"/>' +
      '<circle class="w-head" cx="72" cy="48" r="13"/>' +
      '<ellipse class="w-muzzle" cx="78" cy="53" rx="8" ry="5.5"/>' +
      '<path class="s-shut" d="M73 46.5 q2.8 2.2 5.6 0"/>' +
      '<path class="w-nose" d="M84.2 51 l2.2 0 l-1.1 1.6 Z"/>' +
      "</g>" +
      "</svg>" +
      '<span class="w-zzz" aria-hidden="true">z<span>z</span><span>z</span></span>';
    document.body.appendChild(el);

    var W = 88, // drawn size in px
      H = 58;
    var x, y, a, turn, dir, speed, state, until, last, raf;
    var entering = true;
    var lines = ["mrrp!", "mew?", "prrr…", "snack?", "mrow.", "hm?"];
    var n = 0;

    function rand(lo, hi) {
      return lo + Math.random() * (hi - lo);
    }
    function size() {
      var r = el.getBoundingClientRect();
      if (r.width) {
        W = r.width;
        H = r.height;
      }
    }
    function minY() {
      return 72; // stay clear of the header pill
    }
    function maxX() {
      return Math.max(0, window.innerWidth - W - 4);
    }
    function maxY() {
      return Math.max(minY(), window.innerHeight - H - 4);
    }
    function setState(s, now) {
      state = s;
      el.classList.toggle("walking", s === "walk");
      el.classList.toggle("sitting", s === "sit");
      el.classList.toggle("sleeping", s === "sleep");
      if (s === "walk") {
        speed = rand(38, 72);
        until = now + rand(2500, 7000);
        if (!entering && Math.random() < 0.5) a = rand(0, Math.PI * 2); // new idea of where to go
      } else if (s === "sit") {
        until = now + rand(1800, 4500);
      } else {
        until = now + rand(8000, 14000);
      }
    }
    function next(now) {
      if (held) {
        until = now + 1000;
        return;
      }
      if (entering) {
        until = now + 1000;
        return;
      }
      var r = Math.random();
      if (state === "walk") setState(r < 0.16 ? "sleep" : "sit", now);
      else setState("walk", now);
    }
    function place() {
      el.style.transform = "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px)";
      el.classList.toggle("facing-left", dir < 0);
    }
    function tick(now) {
      raf = 0;
      if (document.hidden) return;
      var dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      if (now > until) next(now);
      if (state === "walk") {
        // A smooth random walk: the turning rate itself wanders
        turn += rand(-1, 1) * 4 * dt;
        turn = Math.max(-1.1, Math.min(1.1, turn * 0.985));
        if (!entering) a += turn * dt;
        x += Math.cos(a) * speed * dt;
        y += Math.sin(a) * speed * dt * 0.75;
        if (entering) {
          if (x >= 0 && x <= maxX()) entering = false;
        } else {
          if (x < 0) {
            x = 0;
            a = Math.PI - a;
          } else if (x > maxX()) {
            x = maxX();
            a = Math.PI - a;
          }
        }
        if (y < minY()) {
          y = minY();
          a = -a;
        } else if (y > maxY()) {
          y = maxY();
          a = -a;
        }
        // Turn to face where he's going (with a little slack so he doesn't flicker)
        var c = Math.cos(a);
        if (c > 0.15) dir = 1;
        else if (c < -0.15) dir = -1;
        place();
      }
      raf = requestAnimationFrame(tick);
    }

    size();
    // Less motion: he just sits in the corner
    if (reduce) {
      entering = false;
      dir = -1;
      x = maxX() - 12;
      y = maxY();
      setState("sit", performance.now());
      place();
      el.classList.add("out");
      el.addEventListener("click", function () {
        var b = el.querySelector(".ua-bubble");
        b.textContent = lines[n++ % lines.length];
        el.classList.toggle("said");
      });
      return;
    }

    // Picking up where he left off on the previous page (this tab only)
    var KEY = "ua-walker";
    function save() {
      try {
        sessionStorage.setItem(
          KEY,
          JSON.stringify({
            x: x,
            y: y,
            a: a,
            dir: dir,
            state: state === "held" ? "sit" : state,
            left: Math.max(0, until - performance.now()),
            entering: entering,
            at: Date.now(),
          })
        );
      } catch (e) {}
    }
    var saved = null;
    try {
      saved = JSON.parse(sessionStorage.getItem(KEY) || "null");
    } catch (e) {}
    // An old note (tab left for ages) counts as a fresh visit
    if (saved && (typeof saved.x !== "number" || Date.now() - saved.at > 30 * 60 * 1000)) saved = null;

    turn = 0;
    if (saved) {
      entering = !!saved.entering;
      dir = saved.dir < 0 ? -1 : 1;
      a = typeof saved.a === "number" ? saved.a : dir > 0 ? 0 : Math.PI;
      x = entering ? saved.x : Math.min(Math.max(saved.x, 0), maxX());
      y = Math.min(Math.max(saved.y, minY()), maxY());
      var keep = { walk: 1, sit: 1, sleep: 1 }[saved.state] ? saved.state : "walk";
      var now0 = performance.now();
      state = keep;
      el.classList.toggle("walking", keep === "walk");
      el.classList.toggle("sitting", keep === "sit");
      el.classList.toggle("sleeping", keep === "sleep");
      speed = rand(38, 72);
      until = now0 + Math.max(400, saved.left || 0);
    } else {
      // First page of the visit: he walks in from one side
      dir = Math.random() < 0.5 ? -1 : 1;
      x = dir > 0 ? -W : window.innerWidth;
      y = rand(0.35, 0.85) * (maxY() - minY()) + minY();
      a = dir > 0 ? rand(-0.35, 0.35) : Math.PI + rand(-0.35, 0.35);
      setState("walk", performance.now());
    }
    place();
    // No fade-in when he was already here a moment ago
    if (saved) el.classList.add("no-fade");
    window.addEventListener("pagehide", save);
    window.addEventListener("beforeunload", save);
    el.classList.add("out");
    raf = requestAnimationFrame(tick);

    el.addEventListener("click", function () {
      if (justDropped) {
        // The click that ends a drag isn't a poke
        justDropped = false;
        return;
      }
      var b = el.querySelector(".ua-bubble");
      b.textContent = lines[n++ % lines.length];
      el.classList.remove("hop");
      void el.offsetWidth;
      el.classList.add("hop");
      secretPoke();
      // Interrupted (or woken): he looks at you, then carries on
      if (!entering) {
        setState("sit", performance.now());
        until = performance.now() + 1400;
      }
    });
    el.addEventListener("animationend", function (e) {
      if (e.animationName === "w-hop") el.classList.remove("hop", "landing");
    });

    // Pick him up and carry him somewhere else
    var held = false,
      justDropped = false,
      press = null;
    el.addEventListener("pointerdown", function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      press = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: e.clientX - x, oy: e.clientY - y, lx: e.clientX };
    });
    el.addEventListener("pointermove", function (e) {
      if (!press || e.pointerId !== press.id) return;
      if (!held) {
        var dx = e.clientX - press.sx,
          dy = e.clientY - press.sy;
        if (dx * dx + dy * dy < 36) return; // a tap, not a drag (yet)
        held = true;
        entering = false;
        try {
          el.setPointerCapture(e.pointerId);
        } catch (err) {}
        state = "held";
        el.classList.remove("walking", "sitting", "sleeping", "hop");
        el.classList.add("held");
      }
      // Face the way he's being carried
      if (e.clientX - press.lx > 2) dir = 1;
      else if (e.clientX - press.lx < -2) dir = -1;
      press.lx = e.clientX;
      x = Math.min(Math.max(e.clientX - press.ox, 0), maxX());
      y = Math.min(Math.max(e.clientY - press.oy, 0), maxY());
      place();
      e.preventDefault();
    });
    function drop(e) {
      if (!press || (e && e.pointerId !== press.id)) return;
      press = null;
      if (!held) return;
      held = false;
      justDropped = true;
      setTimeout(function () {
        justDropped = false;
      }, 0);
      el.classList.remove("held");
      y = Math.min(Math.max(y, minY()), maxY());
      place();
      // A little landing hop, then a moment to collect himself
      el.classList.remove("hop");
      void el.offsetWidth;
      el.classList.add("hop", "landing");
      setState("sit", performance.now());
      until = performance.now() + 1800;
      a = rand(0, Math.PI * 2);
    }
    el.addEventListener("pointerup", drop);
    el.addEventListener("pointercancel", drop);

    window.addEventListener("resize", function () {
      size();
      if (!entering) x = Math.min(x, maxX());
      y = Math.min(Math.max(y, minY()), maxY());
      place();
    });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) save();
      else if (!raf) {
        last = 0;
        raf = requestAnimationFrame(tick);
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Reading progress on blog posts: a thin aurora line along the top edge
  // ---------------------------------------------------------------------------
  function setupReadingBar() {
    var article = document.querySelector("article.post-content");
    if (!article) return;
    var bar = document.createElement("div");
    bar.className = "read-bar";
    bar.setAttribute("aria-hidden", "true");
    document.body.appendChild(bar);
    var ticking = false;
    function update() {
      ticking = false;
      var r = article.getBoundingClientRect();
      var total = r.height - window.innerHeight * 0.6;
      var p = total > 0 ? Math.min(1, Math.max(0, -r.top / total)) : 1;
      bar.style.transform = "scaleX(" + p.toFixed(4) + ")";
    }
    window.addEventListener(
      "scroll",
      function () {
        if (!ticking) {
          ticking = true;
          requestAnimationFrame(update);
        }
      },
      { passive: true }
    );
    window.addEventListener("resize", update);
    update();
  }

  // ---------------------------------------------------------------------------
  // A secret: type "aurora" anywhere
  // ---------------------------------------------------------------------------
  function setupSecret() {
    var word = "aurora",
      typed = "";
    var toast;
    document.addEventListener("keydown", function (e) {
      var tag = (e.target && e.target.tagName) || "";
      if (/INPUT|TEXTAREA|SELECT/.test(tag) || e.target.isContentEditable) return;
      if (!e.key || e.key.length !== 1) return;
      typed = (typed + e.key.toLowerCase()).slice(-word.length);
      if (typed !== word) return;
      typed = "";
      var root = document.documentElement;
      root.classList.add("aurora-storm");
      if (!toast) {
        toast = document.createElement("div");
        toast.className = "aurora-toast";
        toast.setAttribute("role", "status");
        document.body.appendChild(toast);
      }
      toast.textContent = "You found the northern lights.";
      toast.classList.add("show");
      clearTimeout(setupSecret.t);
      setupSecret.t = setTimeout(function () {
        root.classList.remove("aurora-storm");
        toast.classList.remove("show");
      }, 9000);
    });
    if (window.console && console.log) {
      console.log('%cpsst: type "aurora" anywhere on the page.', "color:#0f6e6a;font:italic 13px Georgia,serif");
    }
  }

  // ---------------------------------------------------------------------------
  // Appearance: one control for light/dark mode and the theme colour. Mode goes
  // through theme.js; the colour is kept in this browser (applied before paint
  // by the script in accent_style.liquid)
  // ---------------------------------------------------------------------------
  function setupAppearance() {
    var btn = document.getElementById("appearance-toggle");
    var tray = document.getElementById("appearance-tray");
    if (!btn || !tray) return;
    var root = document.documentElement;
    var swatches = Array.prototype.slice.call(tray.querySelectorAll(".accent-swatch"));
    var modes = Array.prototype.slice.call(tray.querySelectorAll(".mode-btn"));
    function currentAccent() {
      return root.getAttribute("data-accent") || "teal";
    }
    function currentMode() {
      return root.getAttribute("data-theme-setting") || "system";
    }
    function mark() {
      swatches.forEach(function (s) {
        s.setAttribute("aria-pressed", s.getAttribute("data-accent") === currentAccent() ? "true" : "false");
      });
      modes.forEach(function (m) {
        m.setAttribute("aria-pressed", m.getAttribute("data-mode") === currentMode() ? "true" : "false");
      });
    }
    function open(show) {
      tray.hidden = !show;
      btn.setAttribute("aria-expanded", show ? "true" : "false");
      if (show) {
        mark();
        var on = tray.querySelector('.mode-btn[aria-pressed="true"]') || modes[0];
        if (on) on.focus();
      }
    }
    btn.addEventListener("click", function () {
      open(tray.hidden);
    });
    modes.forEach(function (m) {
      m.addEventListener("click", function () {
        var mode = m.getAttribute("data-mode");
        if (typeof setThemeSetting === "function") {
          if (typeof transTheme === "function") transTheme();
          setThemeSetting(mode); // eslint-disable-line no-undef
        }
        mark();
      });
    });
    swatches.forEach(function (s) {
      s.addEventListener("click", function () {
        var a = s.getAttribute("data-accent");
        if (a === "teal") root.removeAttribute("data-accent");
        else root.setAttribute("data-accent", a);
        try {
          localStorage.setItem("accent", a);
        } catch (e) {}
        mark();
      });
    });
    document.addEventListener(
      "pointerdown",
      function (e) {
        if (!tray.hidden && !tray.contains(e.target) && !btn.contains(e.target)) open(false);
      },
      true
    );
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !tray.hidden) {
        open(false);
        btn.focus();
      }
    });
    mark();
  }

  // Research focus cards: the description opens only when a card is clicked
  function setupFocusCards() {
    const wrap = document.querySelector(".focus-cards");
    if (!wrap) return;
    wrap.classList.add("is-collapsible");
    wrap.querySelectorAll(".focus-card").forEach(function (card) {
      const label = card.querySelector(".focus-label");
      const more = card.querySelector("p");
      if (!more) return;
      card.setAttribute("role", "button");
      card.setAttribute("tabindex", "0");
      card.setAttribute("aria-expanded", "false");
      if (label) card.setAttribute("aria-label", label.textContent.trim());
      // Wrap the text so it can open to its exact height
      const wrapMore = document.createElement("div");
      wrapMore.className = "focus-more";
      const inner = document.createElement("div");
      more.parentNode.insertBefore(wrapMore, more);
      wrapMore.appendChild(inner);
      inner.appendChild(more);
      function toggle() {
        const on = !card.classList.contains("is-open");
        // Side by side (wider screens) the three open and close together
        const together = window.matchMedia("(min-width: 701px)").matches;
        const targets = together ? wrap.querySelectorAll(".focus-card") : [card];
        targets.forEach(function (c) {
          c.classList.toggle("is-open", on);
          c.setAttribute("aria-expanded", on ? "true" : "false");
        });
      }
      card.addEventListener("click", function (e) {
        if (e.target.closest("a")) return;
        toggle();
      });
      card.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggle();
        }
      });
    });
  }

  // Phones: the search field stays in the open menu; tapping it folds the menu away and
  // leaves the search ready to type in. Opening the menu while typing closes the keyboard.
  function setupMenuSearch() {
    var t = document.querySelector(".navbar-toggler");
    var menu = document.querySelector(".navbar-collapse");
    var input = document.getElementById("navbar-search-input");
    if (!t || !menu || !input) return;
    t.addEventListener("click", function () {
      if (document.activeElement === input) input.blur();
    });
    function fold() {
      if (!menu.classList.contains("show") || menu.classList.contains("collapsing")) return;
      t.click();
      setTimeout(function () {
        input.focus();
      }, 0);
    }
    input.addEventListener("pointerdown", fold);
    input.addEventListener("focus", fold);
  }

  function init() {
    setupMenuSearch();
    setupAppearance();
    setupFocusCards();
    setupReveals();
    setupManifold();
    setupWalker();
    setupCat();
    setupReadingBar();
    setupSecret();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
