---
layout: page
title: Visitors
permalink: /stats/
nav: false
sitemap: false
noindex: true
---

<!--
  Hidden stats page: not linked from anywhere on the site, not in the sitemap, and asks search
  engines not to index it. Numbers come from GoatCounter's public visitor counter
  (needs "Allow adding visitor counts on your website" turned on in the GoatCounter settings).
-->

{% if site.goatcounter %}

<div class="stats-totals">
  <div class="stats-total"><span class="stats-num" data-range="">–</span><span class="stats-label">All time</span></div>
  <div class="stats-total"><span class="stats-num" data-range="year">–</span><span class="stats-label">Past year</span></div>
  <div class="stats-total"><span class="stats-num" data-range="month">–</span><span class="stats-label">Past month</span></div>
  <div class="stats-total"><span class="stats-num" data-range="week">–</span><span class="stats-label">Past week</span></div>
</div>

<h2 class="stats-heading">Pages</h2>
<ol class="stats-pages">
  {% assign stat_pages = site.pages | where_exp: "p", "p.permalink" | where_exp: "p", "p.permalink != '/stats/'" | where_exp: "p", "p.permalink != '/404.html'" %}
  {% for p in stat_pages %}
    {% assign u = p.url | replace: 'index.html', '' %}
    {% if u contains '.' %}{% continue %}{% endif %}
    <li class="stats-row" data-path="{{ u | relative_url }}"><span class="stats-name">{{ u | relative_url }}</span><span class="stats-bar"><span></span></span><span class="stats-count">–</span></li>
  {% endfor %}
  {% for post in site.posts %}
    <li class="stats-row" data-path="{{ post.url | relative_url }}"><span class="stats-name">{{ post.url | relative_url }}</span><span class="stats-bar"><span></span></span><span class="stats-count">–</span></li>
  {% endfor %}
</ol>

<section class="stats-locations" hidden>
<h2 class="stats-heading">Locations</h2>
<ol class="stats-pages"></ol>
</section>

<p class="stats-note">Counts update every few hours.</p>

<style>
  .stats-totals {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0.75rem;
    margin: 1rem 0 2.5rem;
  }
  @media (max-width: 576px) {
    .stats-totals {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
  .stats-total {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    padding: 1rem 1.1rem;
    border: 1px solid var(--glass-edge);
    border-radius: 24px;
    background: var(--glass-card-bg);
  }
  .stats-num {
    color: var(--global-theme-color);
    font-family: 'Fraunces', Georgia, serif;
    font-size: 2rem;
    line-height: 1.1;
    font-variant-numeric: tabular-nums;
  }
  .stats-label {
    color: var(--global-text-color-light);
    font-size: 0.85rem;
  }
  .stats-heading {
    font-size: 1.3rem;
    margin-bottom: 0.8rem;
  }
  .stats-pages {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .stats-row {
    display: grid;
    grid-template-columns: minmax(0, 14rem) 1fr 4rem;
    align-items: center;
    gap: 0.9rem;
    padding: 0.45rem 0;
    font-size: 0.92rem;
  }
  @media (max-width: 576px) {
    .stats-row {
      grid-template-columns: minmax(0, 1fr) 30% 3rem;
    }
  }
  .stats-name {
    overflow: hidden;
    color: var(--global-text-color);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .stats-bar {
    height: 0.55rem;
    border-radius: 1rem;
    background: rgba(var(--global-theme-color-rgb), 0.08);
    overflow: hidden;
  }
  .stats-bar > span {
    display: block;
    width: 0;
    height: 100%;
    border-radius: inherit;
    background: var(--global-theme-color);
    transition: width 0.6s cubic-bezier(0.2, 0.7, 0.2, 1);
  }
  .stats-count {
    color: var(--global-text-color-light);
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .stats-locations {
    margin-top: 2.5rem;
  }
  .stats-note {
    margin-top: 1.5rem;
    color: var(--global-text-color-light);
    font-size: 0.82rem;
  }
</style>

<script>
  (() => {
    const base = 'https://{{ site.goatcounter }}.goatcounter.com/counter/';
    const get = (path, range) =>
      fetch(base + encodeURIComponent(path) + '.json' + (range ? '?start=' + range : ''))
        .then((r) => (r.ok ? r.json() : { count: '0' }))
        .then((d) => Number(String(d.count).replace(/[^0-9]/g, '')) || 0)
        .catch(() => null);
    const fmt = (n) => (n === null ? '–' : n.toLocaleString());

    document.querySelectorAll('.stats-num').forEach((el) => {
      get('TOTAL', el.dataset.range).then((n) => (el.textContent = fmt(n)));
    });

    const rows = [...document.querySelectorAll('.stats-row')];
    Promise.all(rows.map((row) => get(row.dataset.path).then((n) => [row, n]))).then((pairs) => {
      const max = Math.max(1, ...pairs.map(([, n]) => n || 0));
      pairs
        .sort((a, b) => (b[1] || 0) - (a[1] || 0))
        .forEach(([row, n]) => {
          row.querySelector('.stats-count').textContent = fmt(n);
          row.querySelector('.stats-bar > span').style.width = ((n || 0) / max) * 100 + '%';
          row.parentNode.appendChild(row);
        });
    });

    const loc = document.querySelector('.stats-locations');
    fetch('{{ "/stats/locations.json" | relative_url }}', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const list = ((d && d.stats) || []).filter((s) => s.count > 0);
        if (!list.length) return;
        const max = Math.max(...list.map((s) => s.count));
        const ol = loc.querySelector('ol');
        list.forEach((s) => {
          const li = document.createElement('li');
          li.className = 'stats-row';
          li.innerHTML = '<span class="stats-name"></span><span class="stats-bar"><span></span></span><span class="stats-count"></span>';
          li.querySelector('.stats-name').textContent = s.name || s.id || '?';
          li.querySelector('.stats-count').textContent = fmt(s.count);
          ol.appendChild(li);
          requestAnimationFrame(() => (li.querySelector('.stats-bar > span').style.width = (s.count / max) * 100 + '%'));
        });
        loc.hidden = false;
      })
      .catch(() => {});
  })();
</script>

{% else %}

GoatCounter isn't set up yet: add your code to `goatcounter:` in `_config.yml`.

{% endif %}
