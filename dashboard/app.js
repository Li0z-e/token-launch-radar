// Token Radar's dashboard. It reads window.RADAR (written beside dashboard/
// by main.ts) and renders the board, a detail view per protocol, filters and
// the live-token view. No network: every byte it shows is in data.js.
(function () {
  'use strict';
  var DATA = window.RADAR;
  var root = document.querySelector('main');
  if (!DATA || !DATA.rows) {
    root.innerHTML = '<p class="panel">No radar data loaded. Run main.ts first so data.js sits beside this page.</p>';
    return;
  }

  var watchlist = {};
  DATA.rows.forEach(function (r) { watchlist[r.slug] = !!r.on_watchlist; });

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(n) {
    if (n == null) return '—';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + Math.round(n);
  }
  function pct(n) {
    if (n == null) return '—';
    var v = (Math.round(n * 10) / 10).toFixed(1);
    return (n > 0 ? '+' : '') + v + '%';
  }
  function age(n) { return n == null ? '—' : n + 'd'; }

  var state = { q: '', cat: '', chain: '', scope: 'all', sort: 'implied_value_usd', dir: -1, detail: null, live: false };
  var rowsEl = document.getElementById('rows');
  var countEl = document.getElementById('count');
  var detailEl = document.getElementById('detail');
  var livePanel = document.getElementById('livePanel');

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    state.detail = null;
    if (!hash) return;
    if (hash.indexOf('/protocol/') === 0) {
      state.detail = decodeURIComponent(hash.slice(10));
      return;
    }
    if (hash.charAt(0) === '/') hash = hash.slice(1);
    if (hash.charAt(0) === '?') hash = hash.slice(1);
    var p = new URLSearchParams(hash);
    state.q = p.get('q') || '';
    state.cat = p.get('cat') || '';
    state.chain = p.get('chain') || '';
    state.scope = p.get('scope') || 'all';
  }
  function writeHash() {
    var p = new URLSearchParams();
    if (state.q) p.set('q', state.q);
    if (state.cat) p.set('cat', state.cat);
    if (state.chain) p.set('chain', state.chain);
    if (state.scope !== 'all') p.set('scope', state.scope);
    var h = p.toString();
    var next = state.detail ? '#/protocol/' + encodeURIComponent(state.detail) : (h ? '#' + h : '');
    if (window.location.hash !== next) history.replaceState(null, '', next || window.location.pathname);
  }

  function filtered() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (q && (r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0)) return false;
      if (state.cat && r.category !== state.cat) return false;
      if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
      if (state.scope === 'watchlist' && !watchlist[r.slug]) return false;
      if (state.scope === 'early' && watchlist[r.slug]) return false;
      return true;
    }).sort(function (a, b) {
      var k = state.sort;
      var av = a[k], bv = b[k];
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === 'string') return state.dir * (av < bv ? -1 : av > bv ? 1 : 0);
      return state.dir * (av - bv);
    });
  }

  function rowHtml(r) {
    var pill = watchlist[r.slug]
      ? '<span class="pill watch">WATCHLIST</span>'
      : '<span class="pill early">EARLY</span>';
    var chg = r.change_7d == null ? '—' : '<span class="' + (r.change_7d >= 0 ? 'pos' : 'neg') + '">' + pct(r.change_7d) + '</span>';
    return '<tr data-slug="' + esc(r.slug) + '"' + (state.detail === r.slug ? ' class="sel"' : '') + '>' +
      '<td>' + r.rank + '</td>' +
      '<td><span class="name">' + esc(r.name) + '</span>' + pill + '<br><span class="sub">' + esc(r.slug) + ' · ' + esc(r.category || 'no category') + ' · ' + esc(r.chains.join(', ') || '—') + '</span></td>' +
      '<td>' + money(r.tvl_usd) + '</td><td>' + chg + '</td><td>' + age(r.age_days) + '</td>' +
      '<td>' + money(r.launch_value_usd) + '</td>' +
      '<td>' + Math.round(r.odds * 100) + '%</td>' +
      '<td><b>' + money(r.implied_value_usd) + '</b></td>' +
      '<td>$' + r.farm_cost_usd + '</td></tr>';
  }

  function detailHtml(r) {
    var steps = r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
    return '<h2>#' + r.rank + ' ' + esc(r.name) + ' <span class="sub">' + esc(r.slug) + '</span></h2>' +
      '<p>' + esc(r.category || 'No category') + ' · ' + esc(r.chains.join(', ') || 'no chain listed') +
      ' · tracked since ' + esc(r.listed_at || 'unknown') + ' · records no token.</p>' +
      '<div class="grid">' +
      '<div class="cell"><b>' + money(r.tvl_usd) + '</b><span>TVL</span></div>' +
      '<div class="cell"><b>' + pct(r.change_7d) + '</b><span>TVL change, 7 days</span></div>' +
      '<div class="cell"><b>' + age(r.age_days) + '</b><span>Age with no token</span></div>' +
      '<div class="cell"><b>' + money(r.launch_value_usd) + '</b><span>Launch value (fitted)</span></div>' +
      '<div class="cell"><b>' + Math.round(r.odds * 100) + '%</b><span>Token rate for its age</span></div>' +
      '<div class="cell"><b>' + money(r.implied_value_usd) + '</b><span>Implied value = launch × growth × maturity × rate</span></div>' +
      '<div class="cell"><b>×' + r.growth_multiplier + '</b><span>Growth multiplier</span></div>' +
      '<div class="cell"><b>×' + r.maturity_multiplier + '</b><span>Maturity multiplier</span></div>' +
      '<div class="cell"><b>$' + r.farm_cost_usd + '</b><span>Farm gas, all in</span></div>' +
      '</div><h3>How to farm it</h3><ol>' + steps + '</ol>' +
      '<p class="count">Implied value is this board\u2019s own claim, not a price forecast. ' +
      'The protocol records no token; that is the snapshot\u2019s record, not proof it has none.</p>';
  }

  function render() {
    document.getElementById('modelVer').textContent = 'model ' + DATA.model_version;
    var c = DATA.coverage;
    document.getElementById('kpis').innerHTML =
      '<div class="kpi"><b>' + DATA.coverage.total + '</b><span>protocols in the snapshot</span></div>' +
      '<div class="kpi"><b>' + DATA.board_size + '</b><span>ranked rows</span></div>' +
      '<div class="kpi"><b>' + DATA.watchlist_size + '</b><span>on the watchlist</span></div>' +
      '<div class="kpi"><b>' + money(DATA.rows[0].implied_value_usd) + '</b><span>top implied value</span></div>' +
      '<div class="kpi"><b>×' + DATA.curve.median_multiple + '</b><span>median mcap / TVL of traded peers</span></div>';
    var curve = DATA.curve;
    document.getElementById('modelPanel').innerHTML =
      '<h2>How the value is worked out — model ' + esc(DATA.model_version) + '</h2>' +
      '<p>Implied value = <b>launch value × growth × maturity × token rate</b>. The launch value comes from a ' +
      'size curve fitted on the <b>' + curve.peers_n + ' traded peers</b> that record both a TVL and a market cap: ' +
      '<code>log10(market cap) = ' + curve.intercept + ' + ' + curve.slope + ' × log10(TVL)</code>, ' +
      'blended with the protocol\u2019s category median multiple (shrunk toward the global ×' + curve.median_multiple + '). ' +
      'Growth is the 7-day TVL change clamped to −60…+120% at half weight; maturity rises from ×0.6 to ×1.0 over the ' +
      'first 1,095 days. The token rate is the share of protocols that old recording a token — ' +
      '26% under 180 days, about 40% at 6–24 months, 64% at 2–4 years, 80% past 4 years — read off the snapshot itself.</p>' +
      '<h3>Held-out tests, run on the same snapshot</h3>' +
      '<p><b>Random 70/30 split</b> (' + curve.random_split.train_n + ' fit, ' + curve.random_split.test_n + ' predicted cold): ' +
      'median error <b>' + Math.round(curve.random_split.test_median_ape * 100) + '%</b>, fit R² ' + curve.random_split.train_r2 + '. ' +
      '<b>Walk-forward</b> (fit on protocols listed before 2024, ' + curve.walk_forward.train_n + ', tested on those listed after, ' +
      curve.walk_forward.test_n + '): median error <b>' + Math.round(curve.walk_forward.test_median_ape * 100) + '%</b>, fit R² ' +
      curve.walk_forward.train_r2 + '. TVL alone explains only about a fifth of log market cap (full-fit R² ' + curve.r2 + '), ' +
      'so the board is a ranking signal with a wide range, not a price forecast — the odds and the fitted value sit beside every row for that reason.</p>';
    document.getElementById('coverPanel').innerHTML =
      '<h2>Coverage — all ' + c.total + ' protocols accounted for</h2>' +
      '<p><b>' + c.ranked + ' ranked</b> (' + c.watchlist + ' watchlist + ' + c.early + ' early below the $50M floor) · ' +
      '<b>' + c.live_total + ' live-token protocols set aside</b> (top ' + c.live_shown + ' shown below as the market\u2019s own values, never mixed into the ranking) · ' +
      '<b>' + c.pre_token_not_ranked + ' pre-token protocols not ranked</b> (' + c.not_ranked_cex + ' exchanges, ' +
      c.not_ranked_versioned + ' versioned names, ' + c.not_ranked_excluded + ' wrapped, staked or bridged products, ' +
      c.not_ranked_above_floor + ' above the floor but left off the watchlist, ' +
      c.not_ranked_below_cut + ' below the early cut by TVL). ' +
      'The watchlist is a floor, never a ceiling.</p>';
    var list = filtered();
    rowsEl.innerHTML = list.map(rowHtml).join('');
    countEl.textContent = 'Showing ' + list.length + ' of ' + DATA.rows.length + ' ranked rows · snapshot as of ' + esc(DATA.as_of) + ' · click a row for its farm plan.';
    if (state.detail) {
      var d = DATA.rows.filter(function (r) { return r.slug === state.detail; })[0];
      if (d) { detailEl.hidden = false; detailEl.innerHTML = detailHtml(d); }
      else { detailEl.hidden = true; detailEl.innerHTML = ''; }
    } else { detailEl.hidden = true; detailEl.innerHTML = ''; }
    var btn = document.getElementById('viewToggle');
    btn.textContent = state.live ? 'Hide live tokens' : 'Show live tokens';
    if (state.live) {
      livePanel.hidden = false;
      livePanel.innerHTML = '<h2>Live tokens — the market\u2019s own values</h2><p>These protocols already trade. Their market caps are the market\u2019s, not the model\u2019s, and they are never ranked against the pre-token board.</p>' +
        '<table><thead><tr><th>Protocol</th><th>TVL</th><th>Market cap</th><th>7d</th></tr></thead><tbody>' +
        DATA.live.map(function (p) {
          return '<tr><td><span class="name">' + esc(p.name) + '</span><br><span class="sub">' + esc(p.slug) + ' · ' + esc(p.category || 'no category') + '</span></td>' +
            '<td>' + money(p.tvl_usd) + '</td><td>' + money(p.mcap_usd) + '</td><td>' + pct(p.change_7d) + '</td></tr>';
        }).join('') + '</tbody></table>';
    } else { livePanel.hidden = true; livePanel.innerHTML = ''; }
    document.getElementById('foot').innerHTML = '<b>Source:</b> ' + esc(DATA.source) +
      ' · Snapshot as of ' + esc(DATA.as_of) + '. Implied values are this board\u2019s own claims, never the exchange\u2019s or the data provider\u2019s. ' +
      '“Records no token” means the snapshot records none — it is not proof a token does not exist.';
    writeHash();
  }

  // Filters.
  var cats = [], chains = [];
  DATA.rows.forEach(function (r) {
    if (r.category && cats.indexOf(r.category) < 0) cats.push(r.category);
    r.chains.forEach(function (ch) { if (chains.indexOf(ch) < 0) chains.push(ch); });
  });
  cats.sort(); chains.sort();
  document.getElementById('cat').innerHTML = '<option value="">All categories</option>' + cats.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');
  document.getElementById('chain').innerHTML = '<option value="">All chains</option>' + chains.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');

  document.getElementById('q').addEventListener('input', function (e) { state.q = e.target.value; state.detail = null; render(); });
  document.getElementById('cat').addEventListener('change', function (e) { state.cat = e.target.value; state.detail = null; render(); });
  document.getElementById('chain').addEventListener('change', function (e) { state.chain = e.target.value; state.detail = null; render(); });
  document.getElementById('scope').addEventListener('change', function (e) { state.scope = e.target.value; state.detail = null; render(); });
  document.getElementById('viewToggle').addEventListener('click', function () { state.live = !state.live; render(); });
  document.querySelectorAll('#board th').forEach(function (th) {
    th.addEventListener('click', function () {
      var k = th.getAttribute('data-sort');
      if (state.sort === k) state.dir = -state.dir; else { state.sort = k; state.dir = k === 'name' ? 1 : -1; }
      render();
    });
  });
  rowsEl.addEventListener('click', function (e) {
    var tr = e.target.closest('tr');
    if (!tr) return;
    var slug = tr.getAttribute('data-slug');
    state.detail = state.detail === slug ? null : slug;
    render();
    if (state.detail) detailEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
  window.addEventListener('hashchange', function () { readHash(); syncControls(); render(); });

  function syncControls() {
    document.getElementById('q').value = state.q;
    document.getElementById('cat').value = state.cat;
    document.getElementById('chain').value = state.chain;
    document.getElementById('scope').value = state.scope;
  }

  readHash();
  syncControls();
  render();
})();
