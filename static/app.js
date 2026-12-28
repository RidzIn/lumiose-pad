const TYPES = [
  'normal','fire','water','electric','grass','ice','fighting','poison','ground',
  'flying','psychic','bug','rock','ghost','dragon','dark','steel','fairy'
];

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
const TYPE_CHART = {
  normal:   { rock:0.5, ghost:0, steel:0.5 },
  fire:     { fire:0.5, water:0.5, grass:2, ice:2, bug:2, rock:0.5, dragon:0.5, steel:2 },
  water:    { fire:2, water:0.5, grass:0.5, ground:2, rock:2, dragon:0.5 },
  electric: { water:2, electric:0.5, grass:0.5, ground:0, flying:2, dragon:0.5 },
  grass:    { fire:0.5, water:2, grass:0.5, poison:0.5, ground:2, flying:0.5, bug:0.5, rock:2, dragon:0.5, steel:0.5 },
  ice:      { fire:0.5, water:0.5, grass:2, ice:0.5, ground:2, flying:2, dragon:2, steel:0.5 },
  fighting: { normal:2, ice:2, poison:0.5, flying:0.5, psychic:0.5, bug:0.5, rock:2, ghost:0, dark:2, steel:2, fairy:0.5 },
  poison:   { grass:2, poison:0.5, ground:0.5, rock:0.5, ghost:0.5, steel:0, fairy:2 },
  ground:   { fire:2, electric:2, grass:0.5, poison:2, flying:0, bug:0.5, rock:2, steel:2 },
  flying:   { electric:0.5, grass:2, fighting:2, bug:2, rock:0.5, steel:0.5 },
  psychic:  { fighting:2, poison:2, psychic:0.5, dark:0, steel:0.5 },
  bug:      { fire:0.5, grass:2, fighting:0.5, poison:0.5, flying:0.5, psychic:2, ghost:0.5, dark:2, steel:0.5, fairy:0.5 },
  rock:     { fire:2, ice:2, fighting:0.5, ground:0.5, flying:2, bug:2, steel:0.5 },
  ghost:    { normal:0, psychic:2, ghost:2, dark:0.5 },
  dragon:   { dragon:2, steel:0.5, fairy:0 },
  dark:     { fighting:0.5, psychic:2, ghost:2, dark:0.5, fairy:0.5 },
  steel:    { fire:0.5, water:0.5, electric:0.5, ice:2, rock:2, steel:0.5, fairy:2 },
  fairy:    { fire:0.5, fighting:2, poison:0.5, dragon:2, dark:2, steel:0.5 }
};

function calcDefense(defTypes) {
  const res = { 4:[], 2:[], 0.5:[], 0.25:[], 0:[] };
  for (const atk of TYPES) {
    let mult = 1;
    for (const dt of defTypes) {
      const m = TYPE_CHART[atk]?.[dt];
      if (m !== undefined) mult *= m;
    }
    if (mult === 4) res[4].push(atk);
    else if (mult === 2) res[2].push(atk);
    else if (mult === 0.5) res[0.5].push(atk);
    else if (mult === 0.25) res[0.25].push(atk);
    else if (mult === 0) res[0].push(atk);
  }
  return res;
}

const MARKER_ICONS = {
  wild: '/static/assets/marker_wild.jpg',
  mega: '/static/assets/marker_mega.jpg',
  landmark: '/static/assets/marker_landmark.jpg',
};

let POKEDEX = [], POKEDEX_BY_ID = {}, POKEDEX_BY_SLUG = {}, MOVES = {}, ZONES = [], MEGAS = [], SHOPS = [], EVO_STONES = [], GUIDES = [];
let MANUAL_CAUGHT = new Set(JSON.parse(localStorage.getItem('lumiosepad_caught') || '[]'));
let SAVE_CAUGHT = new Set();
let CAUGHT = new Set(MANUAL_CAUGHT);
let SAVE_DATA = null;
let map, mapMarkers = [], playerMarker = null, activeCats = new Set(['wild','landmark','mega','alpha']), activeSector = 'ALL';
let selectedZoneId = null, selectedPokeId = 718;
let calcSelected = ['dragon', 'ground'];

function lumioseNumStr(p) {
  const n = p?.lumiose_id || POKEDEX_BY_ID[p?.id]?.lumiose_id || p?.id || 0;
  return '#' + String(n).padStart(3, '0');
}

function updateMapZoneCrowns() {
  if (!ZONES.length) return;
  for (const z of ZONES) {
    if (!z.id.startsWith('wz-') || !z.spawns || !z.spawns.length) continue;
    const el = document.getElementById('mk-' + z.id);
    if (!el) continue;
    const allCaught = z.spawns.every(sp => {
      const p = POKEDEX_BY_SLUG[sp.slug];
      return p && CAUGHT.has(p.id);
    });
    el.classList.toggle('wz-cleared', allCaught);
    let crown = el.querySelector('.wz-crown');
    if (allCaught && !crown) {
      crown = document.createElement('span');
      crown.className = 'wz-crown';
      crown.title = t('map_zone_crown_title');
      crown.innerHTML = ico('check', 10);
      el.appendChild(crown);
    } else if (!allCaught && crown) {
      crown.remove();
    }
  }
}

function rebuildCaught() {
  CAUGHT = new Set([...MANUAL_CAUGHT, ...SAVE_CAUGHT]);
  const el = document.getElementById('caughtCounter');
  if (el) el.innerHTML = `<span style="color:var(--accent); display:inline-flex;">${ico('pokeball-caught', 14)}</span><span>${t('hud_caught', { n: CAUGHT.size, total: POKEDEX.length })}</span>`;
  updateMapZoneCrowns();
}

function saveCaught() {
  localStorage.setItem('lumiosepad_caught', JSON.stringify([...MANUAL_CAUGHT]));
  rebuildCaught();
}

const IV_KEYS = [['HP','hp'],['ATK','atk'],['DEF','def'],['SPA','spa'],['SPD','spd'],['SPE','spe']];

function ivColor(v) {
  if (v === 31) return '#d9b44a';
  if (v >= 26) return '#4cc38a';
  if (v >= 16) return '#7ca8c9';
  return '#e5484d';
}

function formatNatureHtml(mon) {
  return mon.nature_up
    ? `<span class="mono" style="color:var(--emerald); font-weight:500;">+${mon.nature_up.toUpperCase()}</span> / <span class="mono" style="color:var(--red); font-weight:500;">-${mon.nature_down.toUpperCase()}</span>`
    : `<span style="color:var(--muted);">${t('neutral_nature')}</span>`;
}

function getAllOwnedMons() {
  if (!SAVE_DATA || !SAVE_DATA.ok) return [];
  return [...(SAVE_DATA.party || []), ...(SAVE_DATA.box || [])];
}

function getOwnedMegaStones() {
  return new Set(
    ((SAVE_DATA && SAVE_DATA.bag) || [])
      .filter(it => it.pocket === 7 && it.en)
      .map(it => it.en.toLowerCase())
  );
}

function getMegaBySpecies() {
  const mapBySp = new Map();
  for (const m of MEGAS) {
    if (!mapBySp.has(m.id)) mapBySp.set(m.id, []);
    mapBySp.get(m.id).push(m);
  }
  return mapBySp;
}

function populateTypeSelect(selectId) {
  const sel = document.getElementById(selectId);
  if (!sel || sel.options.length > 1) return;
  for (const t of TYPES) {
    const opt = document.createElement('option');
    opt.value = t;
    opt.textContent = t.toUpperCase();
    sel.appendChild(opt);
  }
}

function renderTeamScoreHtml(sc, titleHtml, count, showIv = false) {
  const col = sc.total >= 80 ? 'var(--emerald)' : (sc.total >= 60 ? 'var(--cyan)' : (sc.total >= 40 ? 'var(--gold)' : 'var(--red)'));
  const uncoveredHtml = sc.uncoveredOff.length
    ? sc.uncoveredOff.map(typeBadge).join(' ')
    : `<span style="color:var(--emerald); font-weight:500;">${t('team_all_covered')}</span>`;
  const vulnHtml = sc.vulnTypes.length
    ? sc.vulnTypes.map(v => `<span class="mono" style="display:inline-flex; align-items:center; gap:4px; background:rgba(229,72,77,0.1); border:1px solid rgba(229,72,77,0.28); border-radius:6px; padding:2px 8px 2px 3px; font-size:11px; color:#f28b8e; font-weight:500;">${typeBadge(v.type)} ×${v.weak}${v.resist === 0 ? t('team_no_res') : ''}</span>`).join(' ')
    : `<span style="color:var(--emerald); font-weight:500;">${t('team_no_vulns')}</span>`;
  return `
    <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px; padding-bottom:12px; border-bottom:1px solid var(--border);">
      <div style="display:flex; align-items:baseline; gap:10px;">
        <div class="mono" style="font-size:28px; font-weight:500; color:${col}; line-height:1;">${sc.total}<span style="font-size:13px; color:var(--muted);">/100</span></div>
        <div style="font-size:13px; color:var(--text-sec);">${titleHtml}</div>
      </div>
      <div class="mono" style="display:flex; flex-wrap:wrap; gap:16px; font-size:12px; color:var(--text-sec);">
        <span>STAB <b style="color:var(--text); font-weight:500;">${sc.coveredOff}/18</b></span>
        <span>${t('team_resists')} <b style="color:var(--text); font-weight:500;">${sc.resistedTypes}/18</b></span>
        <span>${t('team_phys_spec')} <b style="color:var(--text); font-weight:500;">${sc.phys}/${sc.spec}</b></span>
        ${showIv ? `<span>${t('team_avg_iv')} <b style="color:var(--text); font-weight:500;">${sc.avgIvPct}%</b></span>` : ''}
        <span>${t('team_megas_lbl')} <b style="color:var(--text); font-weight:500;">${sc.megaCount}/${count}</b></span>
      </div>
    </div>
    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(280px, 1fr)); gap:16px; margin-top:12px;">
      <div>
        <div style="font-size:12px; font-weight:500; color:var(--text-sec); margin-bottom:8px;">${t('team_stab_gaps', { n: sc.uncoveredOff.length })}</div>
        <div style="display:flex; flex-wrap:wrap; gap:6px;">${uncoveredHtml}</div>
      </div>
      <div>
        <div style="font-size:12px; font-weight:500; color:var(--text-sec); margin-bottom:8px;">${t('team_vulns')}</div>
        <div style="display:flex; flex-wrap:wrap; gap:6px;">${vulnHtml}</div>
      </div>
    </div>`;
}

const FAV_STORAGE_KEY = 'lumiosepad_favs_v1';
const FAV_MONS_KEY = 'lumiosepad_fav_mons_v1';
const FAVS = new Set((() => {
  try { return JSON.parse(localStorage.getItem(FAV_STORAGE_KEY) || '[]'); } catch (e) { return []; }
})());
const FAV_MONS = new Set((() => {
  try { return JSON.parse(localStorage.getItem(FAV_MONS_KEY) || '[]'); } catch (e) { return []; }
})());
function isFav(pid) { return FAVS.has(Number(pid)); }
function isFavMon(mon) { return !!(mon && mon.mon_key && FAV_MONS.has(mon.mon_key)); }
function favRankMon(mon) {
  return isFavMon(mon) ? 0 : 1;
}
function saveFavs() {
  try {
    localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify([...FAVS]));
    localStorage.setItem(FAV_MONS_KEY, JSON.stringify([...FAV_MONS]));
  } catch (e) {}
}
function toggleFav(pid, ev) {
  if (ev) ev.stopPropagation();
  pid = Number(pid);
  if (FAVS.has(pid)) FAVS.delete(pid); else FAVS.add(pid);
  saveFavs();
  renderDexList();
  if (selectedPokeId === pid) selectPokemon(pid);
  renderTeamView();
  renderTeamBuilder();
}
function toggleFavMon(monKey, ev) {
  if (ev) ev.stopPropagation();
  if (!monKey) return;
  if (FAV_MONS.has(monKey)) FAV_MONS.delete(monKey); else FAV_MONS.add(monKey);
  saveFavs();
  renderTeamView();
  if (selectedPokeId) selectPokemon(selectedPokeId);
}
function favStarBtn(pid, size = 15) {
  const on = isFav(pid);
  return `<button onclick="toggleFav(${pid}, event)" title="${on ? (isEn() ? 'Remove from favorites' : 'Убрать из любимых') : (isEn() ? 'Add to favorites' : 'Добавить в любимые')}" style="background:none; border:none; cursor:pointer; padding:2px; display:inline-flex; align-items:center; color:${on ? 'var(--gold)' : 'var(--muted)'}; transition:color 140ms var(--ease);">${ico('star', size)}</button>`;
}
function favMonStarBtn(mon, size = 15) {
  const on = isFavMon(mon);
  const key = mon?.mon_key || '';
  return `<button onclick="toggleFavMon('${key}', event)" title="${on ? (isEn() ? 'Remove from favorites' : 'Убрать из любимых') : (isEn() ? 'Favorite this Pokémon' : 'Добавить в любимые')}" style="background:none; border:none; cursor:pointer; padding:2px; display:inline-flex; align-items:center; color:${on ? 'var(--gold)' : 'var(--muted)'}; transition:color 140ms var(--ease);">${ico('star', size)}</button>`;
}

function renderPartyCard(mon) {
  const natMeta = formatNatureHtml(mon);
  const lvStyle = 'background:var(--panel2); border:1px solid var(--border); color:var(--text);';
  const lvLabel = `Lv.${mon.level}`;
  const ivBars = IV_KEYS.map(([lbl, k]) => {
    const v = mon.ivs[k];
    return `<div style="display:grid; grid-template-columns:36px 28px 1fr; align-items:center; gap:8px; font-size:12px; margin-bottom:4px;">
      <span class="mono" style="color:var(--muted); font-size:11px;">${lbl}</span>
      <span class="mono" style="color:${ivColor(v)}; font-weight:500; text-align:right;">${v}</span>
      <div style="height:6px; background:var(--panel2); border-radius:4px; overflow:hidden;"><div style="height:100%; width:${(v/31)*100}%; background:${ivColor(v)}; border-radius:4px;"></div></div>
    </div>`;
  }).join('');
  const pct = Math.round((mon.iv_sum / 186) * 100);
  const badges = (mon.alpha ? '<span class="pill" style="background:rgba(229,72,77,0.14);color:#f28b8e;border:1px solid rgba(229,72,77,0.32);">Alpha</span> ' : '')
    + (mon.shiny ? '<span class="pill" style="background:rgba(217,180,74,0.14);color:var(--gold);border:1px solid rgba(217,180,74,0.32);">Shiny</span> ' : '');
  const primaryType = (mon.types && mon.types[0]) || 'normal';
  return `<div class="card poke-card" data-type="${primaryType}" style="cursor:pointer;" onclick="${POKEDEX_BY_ID[mon.id] ? `openPokeFromMap(${mon.id})` : ''}">
    <div style="display:flex; gap:12px; align-items:center; margin-bottom:12px;">
      <img src="/static/pokemon/${mon.id}.png" style="width:64px; height:64px; object-fit:contain;" onerror="this.style.opacity=0.2">
      <div style="flex:1; min-width:0;">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
          <div style="font-size:16px; font-weight:500; color:var(--text); display:flex; align-items:center; gap:6px; min-width:0;">${favMonStarBtn(mon, 15)}<span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;"><span class="mono" style="color:var(--muted); font-size:13px; margin-right:4px;">${lumioseNumStr(mon)}</span>${mon.name}</span></div>
          <span class="mono" style="${lvStyle} padding:2px 8px; border-radius:6px; font-size:12px; font-weight:500; white-space:nowrap; flex-shrink:0;">${lvLabel}</span>
        </div>
        <div style="display:flex; gap:4px; margin:6px 0; flex-wrap:wrap;">${badges}${(mon.types || []).map(typeBadge).join('')}</div>
        <div style="font-size:12px; color:var(--text-sec);">${natMeta}</div>
      </div>
    </div>
    ${ivBars}
    <div class="mono" style="margin-top:8px; font-size:12px; color:var(--muted); display:flex; justify-content:space-between;">
      <span>${t('iv_sum_lbl')} <b style="color:var(--text); font-weight:500;">${mon.iv_sum} / 186 (${pct}%)</b></span>
      <span>${mon.iv_sum === 186 ? t('iv_perfect') : (pct >= 75 ? t('iv_great') : t('iv_normal'))}</span>
    </div>
  </div>`;
}

function updatePlayerMarker() {
  if (!SAVE_DATA || !SAVE_DATA.ok || !SAVE_DATA.coords) {
    const areaEl = document.getElementById('playerAreaText');
    const coordEl = document.getElementById('playerCoordText');
    if (areaEl) areaEl.textContent = t('map_no_save');
    if (coordEl) coordEl.textContent = t('map_no_save_sub');
    if (playerMarker && map) {
      map.removeLayer(playerMarker);
      playerMarker = null;
    }
    return;
  }
  if (!map) return;
  const c = SAVE_DATA.coords;
  const lat = (100 - c.map_y) * (IMG_SIZE / 100);
  const lng = c.map_x * (IMG_SIZE / 100);
  const areaTxt = isEn()
    ? (c.area === 'Люмиос-Сити' ? 'Lumiose City' : (c.area === 'Вокзал Люмиос (Пролог)' ? 'Lumiose Station (Prologue)' : c.area))
    : c.area;
  document.getElementById('playerAreaText').innerHTML = `${ico('map-pin', 14)} <span>${escapeHtml(areaTxt)}</span>`;
  document.getElementById('playerCoordText').textContent = `${SAVE_DATA.trainer} • X:${c.x} Y:${c.y} • ${SAVE_DATA.money.toLocaleString()}\u00A0₽`;

  if (!playerMarker) {
    const icon = L.divIcon({
      html: `<div style="width:16px;height:16px;border-radius:50%;background:#34c79c;border:2px solid #ededed;box-shadow:0 0 0 4px rgba(52,199,156,0.28);"></div>`,
      className: '',
      iconSize: [16, 16],
      iconAnchor: [8, 8],
    });
    playerMarker = L.marker([lat, lng], { icon, zIndexOffset: 2000 }).addTo(map);
    playerMarker.bindTooltip(t('map_you_here', { area: areaTxt }), { direction: 'top', offset: [0, -12] });
  } else {
    playerMarker.setLatLng([lat, lng]);
    playerMarker.setTooltipContent(t('map_you_here', { area: areaTxt }));
  }
}

function centerOnPlayer() {
  if (!map || !SAVE_DATA || !SAVE_DATA.coords) return;
  const c = SAVE_DATA.coords;
  const lat = (100 - c.map_y) * (IMG_SIZE / 100);
  const lng = c.map_x * (IMG_SIZE / 100);
  map.setView([lat, lng], 1.25, { animate: true });
}

let MEGA_IDS_SET = new Set();

function isZoneOnMap(zid) {
  return Boolean(zid && ZONES.some(x => x.id === zid));
}

function hasMegaStone(stoneStr, ownedMegaStones) {
  if (!stoneStr || !ownedMegaStones || !ownedMegaStones.size) return false;
  const raw = stoneStr.toLowerCase().trim();
  if (ownedMegaStones.has(raw)) return true;
  // Support combined stones like "Charizardite X / Y" or "Mewtwonite X / Y"
  const m = raw.match(/^(.+?)\s+([xy])\s*\/\s*([xy])$/i);
  if (m) {
    return ownedMegaStones.has(`${m[1]} ${m[2]}`) || ownedMegaStones.has(`${m[1]} ${m[3]}`);
  }
  return false;
}

function getNextEvos(pRef) {
  if (!pRef || !pRef.evo_chain || pRef.evo_chain.length < 2) return [];
  const curName = pRef.name.toLowerCase();
  const nexts = pRef.evo_chain.filter(s => s.from && s.from.toLowerCase() === curName);
  return nexts;
}

const EVO_ITEM_MATCHERS = [
  { re: /water\s+stone/i, en: 'Water Stone' },
  { re: /fire\s+stone/i, en: 'Fire Stone' },
  { re: /thunder\s+stone/i, en: 'Thunder Stone' },
  { re: /leaf\s+stone/i, en: 'Leaf Stone' },
  { re: /sun\s+stone/i, en: 'Sun Stone' },
  { re: /moon\s+stone/i, en: 'Moon Stone' },
  { re: /shiny\s+stone/i, en: 'Shiny Stone' },
  { re: /dusk\s+stone/i, en: 'Dusk Stone' },
  { re: /dawn\s+stone/i, en: 'Dawn Stone' },
  { re: /ice\s+stone/i, en: 'Ice Stone' },
  { re: /metal\s+coat/i, en: 'Metal Coat' },
  { re: /king['’]?s\s+rock/i, en: "King's Rock" },
  { re: /whipped\s+dream/i, en: 'Whipped Dream' },
  { re: /sachet/i, en: 'Sachet' },
  { re: /galarica\s+cuff/i, en: 'Galarica Cuff' },
  { re: /galarica\s+wreath/i, en: 'Galarica Wreath' },
];

function getBagItemByEn(enName) {
  const bag = (SAVE_DATA && SAVE_DATA.bag) || [];
  const low = enName.toLowerCase().replace(/’/g, "'");
  return bag.find(it => (it.en || '').toLowerCase().replace(/’/g, "'") === low) || null;
}

function findEvoBagRequirement(cond) {
  if (!cond) return null;
  for (const m of EVO_ITEM_MATCHERS) {
    if (m.re.test(cond)) {
      return { en: m.en, owned: getBagItemByEn(m.en) };
    }
  }
  return null;
}

let EVO_ONLY_NEW = true;
function syncEvoBtnUi() {
  const btn = document.getElementById('evoOnlyNewBtn');
  if (btn) {
    btn.classList.toggle('active', EVO_ONLY_NEW);
    btn.textContent = EVO_ONLY_NEW ? t('evo_only_new') : t('evo_all');
  }
}
function toggleEvoOnlyNew() {
  EVO_ONLY_NEW = !EVO_ONLY_NEW;
  syncEvoBtnUi();
  renderEvoView();
}

function renderEvoView() {
  const grid = document.getElementById('evoGrid');
  const badge = document.getElementById('evoReadyBadge');
  if (!SAVE_DATA || !SAVE_DATA.ok) {
    if (badge) badge.textContent = '';
    if (grid) {
      grid.innerHTML = `<div class="card" style="color:var(--muted); display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap;"><span>${t('evo_no_save')}</span><button class="chip active" onclick="browseSaveFile()">${t('btn_pick_save')}</button></div>`;
    }
    return;
  }
  const allOwned = [
    ...(SAVE_DATA.party || []).map(m => ({ ...m, loc: t('loc_party') })),
    ...(SAVE_DATA.box || []).map(m => ({ ...m, loc: t('loc_box', { b: m.box_num || '?' }) })),
  ];

  // Deduplicate by species: keep the highest-level (or best IV) copy of each owned species
  const bestBySpecies = new Map();
  for (const m of allOwned) {
    const prev = bestBySpecies.get(m.id);
    if (!prev || m.level > prev.level || (m.level === prev.level && m.iv_sum > prev.iv_sum)) {
      bestBySpecies.set(m.id, m);
    }
  }

  const rows = [];
  for (const mon of bestBySpecies.values()) {
    const pRef = POKEDEX_BY_ID[mon.id];
    const nexts = getNextEvos(pRef);
    for (const nxt of nexts) {
      const alreadyCaught = CAUGHT.has(nxt.id);
      if (EVO_ONLY_NEW && alreadyCaught) continue;
      const cond = nxt.cond || '';
      const mLv = cond.match(/^Lv\.(\d+)/i);
      const reqLv = mLv ? parseInt(mLv[1], 10) : null;
      const itemReq = findEvoBagRequirement(cond);
      const left = reqLv !== null ? Math.max(0, reqLv - mon.level) : 999;
      const itemReady = Boolean(itemReq && itemReq.owned);
      rows.push({ mon, nxt, cond, reqLv, left, alreadyCaught, itemReq, itemReady });
    }
  }

  // Sort: ready now (left===0 or evo item in bag) -> lowest target evolution level (reqLv: 10, 15, 18, 27...) -> stone/friendship/trade
  rows.sort((a, b) => {
    const aReady = (a.left === 0 || a.itemReady) ? 0 : 1;
    const bReady = (b.left === 0 || b.itemReady) ? 0 : 1;
    if (aReady !== bReady) return aReady - bReady;
    const aReq = a.reqLv !== null ? a.reqLv : 999;
    const bReq = b.reqLv !== null ? b.reqLv : 999;
    return aReq - bReq || a.left - b.left || a.mon.id - b.mon.id;
  });

  if (badge) badge.textContent = rows.length ? `(${rows.length})` : '';

  if (!grid) return;
  if (!rows.length) {
    grid.innerHTML = `<div class="card" style="color:var(--muted);">${t('evo_all_done')}</div>`;
    return;
  }

  grid.innerHTML = rows.map(r => {
    const isReady = r.left === 0 || r.itemReady;
    const isLv = r.reqLv !== null;
    const condLoc = locField(r.nxt, 'cond', 'cond_en') || r.cond;
    const statusPill = r.left === 0
      ? `<span class="pill" style="background:rgba(52,199,156,0.14);color:var(--accent);border:1px solid rgba(52,199,156,0.35);">${t('evo_ready_now')}</span>`
      : r.itemReady
        ? `<span class="pill" style="background:rgba(52,199,156,0.14);color:var(--accent);border:1px solid rgba(52,199,156,0.35);">${t('evo_item_ready')}</span>`
        : isLv
          ? `<span class="pill" style="background:rgba(217,180,74,0.12);color:var(--gold);border:1px solid rgba(217,180,74,0.32);">${t('evo_levels_left', { left: r.left, req: r.reqLv })}</span>`
          : `<span class="pill" style="background:rgba(176,143,216,0.14);color:var(--purple);border:1px solid rgba(176,143,216,0.32);">${condLoc || t('evo_special')}</span>`;
    const stoneMeta = r.itemReq ? EVO_STONES.find(s => (s.en || '').toLowerCase().replace(/’/g, "'") === r.itemReq.en.toLowerCase().replace(/’/g, "'")) : null;
    const stoneOnMap = stoneMeta && isZoneOnMap(stoneMeta.zone_id);
    const itemLine = r.itemReq
      ? (r.itemReq.owned
          ? `<div onclick="switchView('bag'); setBagFilter('evo');" style="cursor:pointer; font-size:12px; color:var(--accent); background:rgba(52,199,156,0.08); border:1px solid rgba(52,199,156,0.28); border-radius:8px; padding:6px 10px; font-weight:500;">${t('evo_in_bag', { name: locField(r.itemReq.owned, 'ru', 'en'), cnt: r.itemReq.owned.count })} <span style="color:var(--muted); font-weight:400;">(${condLoc})</span></div>`
          : `<div ${stoneOnMap ? `onclick="jumpToZone('${stoneMeta.zone_id}')" style="cursor:pointer;` : 'style="'} font-size:12px; color:#f28b8e; background:rgba(229,72,77,0.08); border:1px solid rgba(229,72,77,0.26); border-radius:8px; padding:6px 10px; font-weight:500;">${t('evo_missing_item', { name: stoneMeta ? locField(stoneMeta, 'ru', 'en') : r.itemReq.en })}${stoneMeta ? `<div style="color:var(--text-sec); font-size:11px; margin-top:4px; font-weight:400;">${locField(stoneMeta, 'where', 'where_en')} • ${locField(stoneMeta, 'price', 'price_en')}${stoneOnMap ? t('evo_click_map') : ''}</div>` : ''}</div>`)
      : '';
    const borderCol = isReady ? 'border-color:rgba(52,199,156,0.45);' : (r.left <= 5 ? 'border-color:rgba(217,180,74,0.35);' : '');
    const hideTarget = ANTI_SPOILER && !r.alreadyCaught;
    const targetImgStyle = hideTarget
      ? 'width:52px; height:52px; object-fit:contain; filter:brightness(0); opacity:0.5;'
      : 'width:52px; height:52px; object-fit:contain;';
    const targetName = hideTarget ? `<span style="color:var(--gold);">???</span>` : r.nxt.name;
    const targetClick = hideTarget ? '' : (POKEDEX_BY_ID[r.nxt.id] ? `openPokeFromMap(${r.nxt.id})` : '');
    return `<div class="card" style="${borderCol} display:flex; flex-direction:column; gap:12px;">
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
        <span class="mono" style="font-size:12px; color:var(--muted);">${r.mon.loc} • IV ${Math.round(r.mon.iv_sum/186*100)}%</span>
        ${statusPill}
      </div>
      <div style="display:flex; align-items:center; justify-content:space-between; gap:12px;">
        <div style="display:flex; align-items:center; gap:8px; cursor:pointer;" onclick="${POKEDEX_BY_ID[r.mon.id] ? `openPokeFromMap(${r.mon.id})` : ''}">
          <img src="/static/pokemon/${r.mon.id}.png" style="width:52px; height:52px; object-fit:contain;">
          <div>
            <div style="font-size:14px; font-weight:500; color:var(--text);">${r.mon.name}</div>
            <div class="mono" style="font-size:12px; color:var(--text-sec);">Lv.${r.mon.level}</div>
          </div>
        </div>
        <div style="color:var(--muted);">→</div>
        <div style="display:flex; align-items:center; gap:8px; ${hideTarget ? 'cursor:default;' : 'cursor:pointer;'}" onclick="${targetClick}">
          <img src="/static/pokemon/${r.nxt.id}.png" style="${targetImgStyle}">
          <div>
            <div style="font-size:14px; font-weight:500; color:var(--text);">${targetName}</div>
            <div style="font-size:12px; color:${r.alreadyCaught ? 'var(--muted)' : 'var(--accent)'}; font-weight:500;">${r.alreadyCaught ? t('evo_already_dex') : t('evo_new_species')}</div>
          </div>
        </div>
      </div>
      ${itemLine}
    </div>`;
  }).join('');
}

let bagFilter = 'all';
function setBagFilter(f) {
  bagFilter = f;
  const mapIds = {
    all: 'bagFilterAll',
    evo: 'bagFilterEvo',
    all_stones: 'bagFilterStones',
    mega: 'bagFilterMega',
    tms: 'bagFilterTms',
    consumables: 'bagFilterConsumables',
    gear: 'bagFilterGear',
    key: 'bagFilterKey',
  };
  for (const [k, id] of Object.entries(mapIds)) {
    const el = document.getElementById(id);
    if (el) el.classList.toggle('active', k === f);
  }
  renderBagView();
}

function speciesName(sid, fallback) {
  return POKEDEX_BY_ID[sid]?.name || fallback || `#${sid}`;
}

const BAG_CAT_META = {
  evo:      { labelKey: 'cat_evo',      bg: 'rgba(16,185,129,0.2)',  col: '#34d399', brd: 'rgba(52,211,153,0.45)',  order: 0 },
  progress: { labelKey: 'cat_progress', bg: 'rgba(56,189,248,0.18)', col: '#38bdf8', brd: 'rgba(56,189,248,0.45)',  order: 1 },
  battle:   { labelKey: 'cat_battle',   bg: 'rgba(250,204,21,0.16)', col: '#facc15', brd: 'rgba(250,204,21,0.4)',   order: 2 },
  fossil:   { labelKey: 'cat_fossil',   bg: 'rgba(251,146,60,0.18)', col: '#fb923c', brd: 'rgba(251,146,60,0.45)',  order: 3 },
  exp:      { labelKey: 'cat_exp',      bg: 'rgba(52,211,153,0.16)', col: '#6ee7b7', brd: 'rgba(52,211,153,0.38)',  order: 4 },
  mint:     { labelKey: 'cat_mint',     bg: 'rgba(74,222,128,0.16)', col: '#4ade80', brd: 'rgba(74,222,128,0.38)',  order: 5 },
  mega:     { labelKey: 'cat_mega',     bg: 'rgba(192,132,252,0.2)', col: '#c084fc', brd: 'rgba(192,132,252,0.45)', order: 6 },
  ev:       { labelKey: 'cat_ev',       bg: 'rgba(56,189,248,0.16)', col: '#7dd3fc', brd: 'rgba(56,189,248,0.38)',  order: 7 },
  sell:     { labelKey: 'cat_sell',     bg: 'rgba(250,204,21,0.14)', col: '#fde047', brd: 'rgba(250,204,21,0.35)',  order: 8 },
  other:    { labelKey: 'cat_other',    bg: 'rgba(148,163,184,0.14)',col: '#cbd5e1', brd: 'rgba(148,163,184,0.3)',  order: 9 },
};

function renderBagView() {
  const bag = (SAVE_DATA && SAVE_DATA.ok && SAVE_DATA.bag) ? SAVE_DATA.bag : [];
  const consumables = bag.filter(it => it.pocket === 0 || it.pocket === 1 || it.pocket === 5);
  const gearItems = bag.filter(it => (it.pocket === 2 || it.pocket === 3 || ['battle', 'progress', 'exp', 'fossil', 'mint', 'ev', 'sell'].includes(it.cat)) && it.cat !== 'evo');
  const keyItems = bag.filter(it => it.pocket === 4);
  const tmItems = bag.filter(it => it.pocket === 6);
  const megaItems = bag.filter(it => it.pocket === 7);
  const evoItems = bag.filter(it => it.cat === 'evo');

  const setTxt = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
  setTxt('bagFilterAll', t('bag_f_all', { n: bag.length }));
  setTxt('bagFilterEvo', t('bag_f_evo', { n: evoItems.length }));
  setTxt('bagFilterStones', t('bag_f_stones', { n: EVO_STONES.length || 16 }));
  setTxt('bagFilterMega', t('bag_f_mega', { n: megaItems.length }));
  setTxt('bagFilterTms', t('bag_f_tms', { n: tmItems.length }));
  setTxt('bagFilterConsumables', t('bag_f_cons', { n: consumables.length }));
  setTxt('bagFilterGear', t('bag_f_gear', { n: gearItems.length }));
  setTxt('bagFilterKey', t('bag_f_key', { n: keyItems.length }));

  const grid = document.getElementById('bagGrid');
  const summary = document.getElementById('bagSummary');
  if (!grid) return;

  // Owned species map (Party + Box) for instant evo matching
  const ownedBySpecies = new Map();
  for (const m of [...((SAVE_DATA && SAVE_DATA.party) || []), ...((SAVE_DATA && SAVE_DATA.box) || [])]) {
    const prev = ownedBySpecies.get(m.id);
    if (!prev || m.level > prev.level) ownedBySpecies.set(m.id, m);
  }
  const bagById = new Map(bag.map(it => [it.id, it]));

  // Special mode: Full 16 Evolution Stones & Items Guide (even items with count 0!)
  if (bagFilter === 'all_stones') {
    const q = (document.getElementById('bagSearch')?.value || '').trim().toLowerCase();
    let stones = EVO_STONES.filter(st => {
      if (!q) return true;
      const hay = `${st.ru} ${st.en} ${st.where} ${st.where_en || ''} ${st.why} ${st.why_en || ''}`.toLowerCase();
      return hay.includes(q);
    });
    const ownedStonesCnt = EVO_STONES.filter(st => bagById.has(st.id)).length;
    if (summary) {
      summary.innerHTML = t('bag_stones_summary', { t: EVO_STONES.length, o: ownedStonesCnt });
    }
    grid.innerHTML = stones.map(st => {
      const inBag = bagById.get(st.id);
      const ownedTargets = (st.evo_targets || []).filter(sid => ownedBySpecies.has(sid));
      const hasReady = inBag && ownedTargets.length > 0;
      const cardBorder = hasReady
        ? 'border-color:rgba(52,199,156,0.45);'
        : (inBag ? 'border-color:var(--border-bright);' : 'border-color:var(--border); opacity:0.88;');
      const countBadge = inBag
        ? `<span class="mono" style="font-size:12px; font-weight:500; color:var(--accent); background:rgba(52,199,156,0.12); border:1px solid rgba(52,199,156,0.3); padding:2px 8px; border-radius:6px;">${t('bag_in_bag_cnt', { c: inBag.count })}</span>`
        : `<span style="font-size:12px; font-weight:500; color:var(--muted); background:var(--panel2); border:1px solid var(--border); padding:2px 8px; border-radius:6px;">${t('bag_not_in_bag')}</span>`;
      const mapBtn = isZoneOnMap(st.zone_id)
        ? `<button class="chip" onclick="jumpToZone('${st.zone_id}')" style="height:26px; padding:0 8px; font-size:11px;">${ico('map-pin', 12)}<span>${t('bag_on_map')}</span></button>`
        : '';
      const targetsHtml = ownedTargets.length
        ? `<div style="margin-top:4px; padding:8px 10px; background:var(--bg-deep); border:1px solid rgba(52,199,156,0.28); border-radius:8px;">
            <div style="font-size:11px; font-weight:500; color:var(--accent); margin-bottom:6px;">${inBag ? t('bag_can_evo_now') : t('bag_in_party_buy')}</div>
            <div style="display:flex; flex-wrap:wrap; gap:6px;">
              ${ownedTargets.map(sid => {
                const mon = ownedBySpecies.get(sid);
                const canOpen = !!POKEDEX_BY_ID[sid];
                return `<span ${canOpen ? `onclick="openPokeFromMap(${sid})"` : ''} style="cursor:${canOpen ? 'pointer' : 'default'}; display:inline-flex; align-items:center; gap:6px; background:var(--panel2); border:1px solid var(--border); border-radius:6px; padding:2px 8px; font-size:12px; font-weight:500; color:var(--text);">
                  <img src="/static/pokemon/${sid}.png" style="width:18px; height:18px; object-fit:contain;"> ${speciesName(sid, mon.name)} <span class="mono" style="color:var(--muted);">Lv.${mon.level}</span>
                </span>`;
              }).join('')}
            </div>
          </div>`
        : '';
      const mainTitle = locField(st, 'ru', 'en');
      const subTitle = isEn() ? '' : st.en;
      return `<div class="card" style="${cardBorder} display:flex; flex-direction:column; gap:8px;">
        <div style="display:flex; align-items:flex-start; justify-content:space-between; gap:8px;">
          <div>
            <div style="font-size:15px; font-weight:500; color:var(--text);">${mainTitle}</div>
            ${subTitle ? `<div style="font-size:12px; color:var(--muted);">${subTitle}</div>` : ''}
          </div>
          ${countBadge}
        </div>
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; background:var(--bg-deep); border:1px solid var(--border); border-radius:8px; padding:8px 12px;">
          <div style="font-size:12px; color:var(--text-sec);">${locField(st, 'where', 'where_en')} • <span class="mono" style="color:var(--text);">${locField(st, 'price', 'price_en')}</span></div>
          ${mapBtn}
        </div>
        <div style="font-size:12px; color:var(--text-sec);">${t('bag_how_use')} ${locField(st, 'method', 'method_en')}</div>
        <div style="font-size:13px; color:var(--text-sec); line-height:1.5;">${locField(st, 'why', 'why_en')}</div>
        ${targetsHtml}
      </div>`;
    }).join('') || `<div class="card" style="color:var(--muted);">${t('nothing_found_filters')}</div>`;
    return;
  }

  if (!SAVE_DATA || !SAVE_DATA.ok) {
    grid.innerHTML = `<div class="card" style="color:var(--muted);">${t('bag_no_save')}</div>`;
    return;
  }

  let list = bag;
  if (bagFilter === 'evo') list = evoItems;
  else if (bagFilter === 'mega') list = megaItems;
  else if (bagFilter === 'tms') list = tmItems;
  else if (bagFilter === 'consumables') list = consumables;
  else if (bagFilter === 'gear') list = gearItems;
  else if (bagFilter === 'key') list = keyItems;

  const q = (document.getElementById('bagSearch')?.value || '').trim().toLowerCase();
  if (q) {
    list = list.filter(it => {
      const hay = `${it.ru} ${it.en} ${it.why} ${it.why_en || ''} ${it.desc}`.toLowerCase();
      return hay.includes(q);
    });
  }

  // Sort: Evo items with ready owned Pokemon first -> category order -> count desc -> name
  const sorted = [...list].sort((a, b) => {
    const aHasTarget = (a.evo_targets || []).some(sid => ownedBySpecies.has(sid)) ? 0 : 1;
    const bHasTarget = (b.evo_targets || []).some(sid => ownedBySpecies.has(sid)) ? 0 : 1;
    if (aHasTarget !== bHasTarget) return aHasTarget - bHasTarget;
    const ao = (BAG_CAT_META[a.cat] || BAG_CAT_META.other).order;
    const bo = (BAG_CAT_META[b.cat] || BAG_CAT_META.other).order;
    if (ao !== bo) return ao - bo;
    return b.count - a.count || locField(a, 'ru', 'en').localeCompare(locField(b, 'ru', 'en'), LANG);
  });

    if (summary) {
      const readyEvoCnt = evoItems.filter(it => (it.evo_targets || []).some(sid => ownedBySpecies.has(sid))).length;
      summary.innerHTML = t('bag_summary', { s: sorted.length, t: bag.length, e: evoItems.length, r: readyEvoCnt, tm: tmItems.length, m: megaItems.length });
    }

  if (!sorted.length) {
    grid.innerHTML = `<div class="card" style="color:var(--muted);">${t('bag_empty_cat')}</div>`;
    return;
  }

  grid.innerHTML = sorted.map(it => {
    const cm = BAG_CAT_META[it.cat] || BAG_CAT_META.other;
    const targets = it.evo_targets || [];
    const ownedTargets = targets.filter(sid => ownedBySpecies.has(sid));
    const hasReady = ownedTargets.length > 0;
    const cardBorder = hasReady
      ? 'border-color:rgba(52,199,156,0.45);'
      : '';

    let evoHtml = '';
    if (targets.length) {
      if (ownedTargets.length) {
        const pills = ownedTargets.map(sid => {
          const mon = ownedBySpecies.get(sid);
          const canOpen = !!POKEDEX_BY_ID[sid];
          return `<span ${canOpen ? `onclick="openPokeFromMap(${sid})"` : ''} style="cursor:${canOpen ? 'pointer' : 'default'}; display:inline-flex; align-items:center; gap:6px; background:var(--panel2); border:1px solid var(--border); border-radius:6px; padding:3px 8px; font-size:12px; font-weight:500; color:var(--text);">
            <img src="/static/pokemon/${sid}.png" style="width:18px; height:18px; object-fit:contain;">
            ${speciesName(sid, mon.name)} <span class="mono" style="color:var(--muted);">Lv.${mon.level}</span>
          </span>`;
        }).join('');
        evoHtml = `<div style="margin-top:4px; padding:8px 10px; background:var(--bg-deep); border:1px solid rgba(52,199,156,0.28); border-radius:8px;">
          <div style="font-size:11px; font-weight:500; color:var(--accent); margin-bottom:6px;">${t('bag_apply_now')}</div>
          <div style="display:flex; flex-wrap:wrap; gap:6px;">${pills}</div>
        </div>`;
      } else {
        const refNames = ANTI_SPOILER
          ? t('bag_no_targets_spoiler')
          : targets.map(sid => speciesName(sid)).join(', ');
        evoHtml = `<div style="margin-top:4px; font-size:12px; color:var(--muted); background:var(--bg-deep); border:1px solid var(--border); border-radius:8px; padding:6px 10px;">
          ${t('bag_evolves')} <span style="color:var(--text-sec);">${refNames}</span>
        </div>`;
      }
    }

    const itemTitle = locField(it, 'ru', 'en');
    const itemSub = isEn() ? '' : it.en;
    const itemWhy = locField(it, 'why', 'why_en');
    const cleanDesc = isEn() ? '' : (it.desc || '').trim();
    const showDesc = cleanDesc && cleanDesc !== itemWhy;

    return `<div class="card" style="${cardBorder} display:flex; flex-direction:column; gap:8px;">
      <div style="display:flex; align-items:flex-start; justify-content:space-between; gap:10px;">
        <div>
          <div style="font-size:15px; font-weight:500; color:var(--text); line-height:1.3;">${itemTitle}</div>
          ${itemSub ? `<div style="font-size:12px; color:var(--muted); margin-top:2px;">${itemSub}</div>` : ''}
        </div>
        <div style="display:flex; flex-direction:column; align-items:flex-end; gap:4px; flex-shrink:0;">
          <span class="mono" style="font-size:13px; font-weight:500; color:var(--text); background:var(--panel2); border:1px solid var(--border); padding:2px 8px; border-radius:6px;">×${it.count}</span>
          <span class="pill" style="background:var(--bg-deep); color:var(--text-sec); border:1px solid var(--border);">${t(cm.labelKey)}</span>
        </div>
      </div>
      ${itemWhy ? `<div style="font-size:13px; color:var(--text-sec); line-height:1.5; background:var(--bg-deep); border-left:2px solid var(--border-bright); padding:8px 12px; border-radius:6px;">${itemWhy}</div>` : ''}
      ${showDesc ? `<div style="font-size:12px; color:var(--muted); line-height:1.45;">${t('bag_from_game')} ${cleanDesc}</div>` : ''}
      ${evoHtml}
    </div>`;
  }).join('');
}

/* ==================== MY POKEMON & PARTY (LINEAGE BOX) ==================== */
const NT_CHIPS = new Set();
const NT_EXPANDED = new Set();
let NT_SHOW_SCORE = localStorage.getItem('lumiosepad_show_score') !== '0';

function syncScoreBtnUi() {
  const btn = document.getElementById('ntScoreToggleBtn');
  if (btn) {
    btn.classList.toggle('active', NT_SHOW_SCORE);
    btn.textContent = NT_SHOW_SCORE ? t('team_score_on') : t('team_score_off');
  }
}

function ntToggleScore() {
  NT_SHOW_SCORE = !NT_SHOW_SCORE;
  try { localStorage.setItem('lumiosepad_show_score', NT_SHOW_SCORE ? '1' : '0'); } catch (e) {}
  syncScoreBtnUi();
  renderTeamView();
}

function initTeamControls() {
  populateTypeSelect('ntTypeFilter');
}

function toggleNtChip(key, btn) {
  if (NT_CHIPS.has(key)) { NT_CHIPS.delete(key); btn.classList.remove('active'); }
  else { NT_CHIPS.add(key); btn.classList.add('active'); }
  renderTeamView();
}

function toggleNtExpand(pid, ev) {
  if (ev) ev.stopPropagation();
  if (NT_EXPANDED.has(pid)) NT_EXPANDED.delete(pid); else NT_EXPANDED.add(pid);
  renderTeamView();
}

// Collect IDs of this final evolution AND all its ancestors (pre-evolutions) walking up `from`
function getLineageIds(p) {
  const ids = [p.id];
  const chain = p.evo_chain || [];
  if (chain.length <= 1) return ids;
  const byName = new Map(chain.map(s => [s.name, s]));
  let cur = chain.find(s => s.id === p.id);
  let guard = 0;
  while (cur && cur.from && guard++ < 6) {
    const parent = byName.get(cur.from);
    if (!parent || ids.includes(parent.id)) break;
    ids.push(parent.id);
    cur = parent;
  }
  return ids;
}

// Shared helper: group all owned mons (Party + Box) into unique max-owned forms without crossing branch splits
function validNextEvosById(sid) {
  const ref = POKEDEX_BY_ID[sid];
  return ref ? getNextEvos(ref) : [];
}

function buildUniqueOwnedGroups(allMons) {
  const monsBySpecies = new Map();
  for (const m of allMons) {
    if (!monsBySpecies.has(m.id)) monsBySpecies.set(m.id, []);
    monsBySpecies.get(m.id).push(m);
  }
  const leafCount = (sid, depth = 0) => {
    if (depth > 5) return 1;
    const nx = validNextEvosById(sid);
    if (!nx.length) return 1;
    return nx.reduce((sum, e) => sum + leafCount(e.id, depth + 1), 0);
  };
  const resolveHead = (sid) => {
    let best = sid, cur = sid, guard = 0;
    while (guard++ < 5) {
      const nx = validNextEvosById(cur);
      if (nx.length !== 1) break;
      const nextId = nx[0].id;
      if (leafCount(cur) > 1 && leafCount(nextId) === 1) break;
      if (monsBySpecies.has(nextId)) best = nextId;
      cur = nextId;
    }
    return best;
  };
  const groupsMap = new Map();
  for (const [sid, arr] of monsBySpecies.entries()) {
    const headId = resolveHead(sid);
    const headPoke = POKEDEX_BY_ID[headId] || POKEDEX_BY_ID[sid];
    if (!headPoke) continue;
    if (!groupsMap.has(headId)) {
      groupsMap.set(headId, { p: headPoke, stageIds: new Set(), mons: [] });
    }
    const g = groupsMap.get(headId);
    g.stageIds.add(sid);
    g.mons.push(...arr);
  }
  return groupsMap;
}

function renderTeamView() {
  const grid = document.getElementById('ntGrid');
  const summary = document.getElementById('ntSummary');
  const ntPartySub = document.getElementById('ntPartySub');
  const ntPartyGrid = document.getElementById('ntPartyGrid');

  if (ntPartyGrid) {
    if (!SAVE_DATA || !SAVE_DATA.ok) {
      if (ntPartySub) ntPartySub.textContent = t('team_no_save_sub');
      ntPartyGrid.innerHTML = `<div class="card" style="color:var(--muted); display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap;"><span>${t('team_no_save_card')}</span><button class="chip active" onclick="browseSaveFile()">${t('btn_pick_save')}</button></div>`;
    } else {
      if (ntPartySub) {
        ntPartySub.textContent = t('team_sub_stats', { tr: SAVE_DATA.trainer, m: SAVE_DATA.money.toLocaleString(), c: SAVE_DATA.caught.length, p: SAVE_DATA.party.length, b: SAVE_DATA.box.length });
      }
      ntPartyGrid.innerHTML = SAVE_DATA.party.length
        ? SAVE_DATA.party.map(m => renderPartyCard(m)).join('')
        : `<div class="card" style="color:var(--muted);">${t('team_empty_party')}</div>`;
    }
  }

  const ntScoreEl = document.getElementById('ntScorePanel');
  if (ntScoreEl) {
    if (!NT_SHOW_SCORE) {
      ntScoreEl.style.display = 'none';
    } else {
      ntScoreEl.style.display = 'block';
      const partyMons = (SAVE_DATA && SAVE_DATA.ok && SAVE_DATA.party) ? SAVE_DATA.party : [];
      const sc = computeTeamScore(partyMons);
      ntScoreEl.innerHTML = sc
        ? renderTeamScoreHtml(
            sc,
            `${t('team_balance', { n: partyMons.length })}${partyMons.length < 6 ? `<span style="color:var(--gold);">${t('team_incomplete')}</span>` : ''}`,
            partyMons.length,
            true
          )
        : `<div style="font-size:12.5px; color:var(--muted);">${t('team_no_analysis')}</div>`;
    }
  }

  if (!grid || !POKEDEX.length) return;

  const allMons = getAllOwnedMons();
  const ownedMegaStones = getOwnedMegaStones();
  const megaBySpecies = getMegaBySpecies();

  const q = (document.getElementById('ntSearch')?.value || '').trim().toLowerCase();
  const typeF = document.getElementById('ntTypeFilter')?.value || '';
  const sortMode = document.getElementById('ntSort')?.value || 'bst_desc';

  const groupsMap = buildUniqueOwnedGroups(allMons);

  const rows = [];
  for (const g of groupsMap.values()) {
    const p = g.p;
    const lineageMons = g.mons;
    lineageMons.sort((a, b) => {
      const fc = favRankMon(a) - favRankMon(b);
      if (fc !== 0) return fc;
      const ap = a.source === 'party' ? 0 : 1, bp = b.source === 'party' ? 0 : 1;
      if (ap !== bp) return ap - bp;
      const asp = (a.shiny ? 2 : 0) + (a.alpha ? 1 : 0);
      const bsp = (b.shiny ? 2 : 0) + (b.alpha ? 1 : 0);
      if (bsp !== asp) return bsp - asp;
      return b.iv_sum - a.iv_sum || b.level - a.level;
    });

    // Order stage IDs: head first, then ancestors
    const lineageIds = [p.id, ...[...g.stageIds].filter(id => id !== p.id)];
    const nxList = validNextEvosById(p.id);
    const canEvoMore = nxList.length > 0;
    const branchCount = nxList.length > 1 ? nxList.length : 0;

    const megaEntries = megaBySpecies.get(p.id) || [];
    const hasMega = megaEntries.length > 0;
    const hasStone = megaEntries.some(me => hasMegaStone(me.stone, ownedMegaStones));
    if (NT_CHIPS.has('mega') && !hasMega) continue;
    const anyFav = isFav(p.id) || lineageMons.some(isFavMon);
    if (NT_CHIPS.has('fav') && !anyFav) continue;
    if (NT_CHIPS.has('alpha') && !lineageMons.some(m => m.alpha)) continue;
    if (NT_CHIPS.has('shiny') && !lineageMons.some(m => m.shiny)) continue;
    if (NT_CHIPS.has('canevo') && !canEvoMore) continue;
    if (typeF && !(p.types || []).includes(typeF)) continue;
    if (q) {
      const lineageNames = lineageIds.map(id => speciesName(id).toLowerCase()).join(' ');
      if (!p.name.toLowerCase().includes(q) && !lineageNames.includes(q) && !String(p.id).includes(q)) continue;
    }

    const bestIv = lineageMons.length ? Math.max(...lineageMons.map(m => m.iv_sum)) : -1;
    rows.push({ p, lineageIds, lineageMons, hasMega, hasStone, anyFav, bestIv, canEvoMore, branchCount });
  }

  rows.sort((a, b) => {
    const ab = a.p.stats?.bst || 0, bb = b.p.stats?.bst || 0;
    if (sortMode === 'fav_bst') {
      if (a.anyFav !== b.anyFav) return a.anyFav ? -1 : 1;
      return bb - ab || b.bestIv - a.bestIv;
    }
    if (sortMode === 'iv_desc') return b.bestIv - a.bestIv || bb - ab;
    if (sortMode === 'mega_bst') return (bb + (b.hasMega ? 100 : 0)) - (ab + (a.hasMega ? 100 : 0)) || bb - ab;
    return bb - ab || (b.hasMega ? 1 : 0) - (a.hasMega ? 1 : 0) || b.bestIv - a.bestIv;
  });

  if (summary) {
    const totalInstances = rows.reduce((s, r) => s + r.lineageMons.length, 0);
    const nonFinalCnt = rows.filter(r => r.canEvoMore).length;
    summary.innerHTML = t('team_summary', { u: rows.length, t: totalInstances }) + (nonFinalCnt ? t('team_summary_evo', { n: nonFinalCnt }) : '') + '.';
  }

  if (!rows.length) {
    grid.innerHTML = (!SAVE_DATA || !SAVE_DATA.ok)
      ? `<div class="card" style="color:var(--muted);">${t('team_connect_msg')}</div>`
      : `<div class="card" style="color:var(--muted);">${t('nothing_found_filters')}</div>`;
    return;
  }

  grid.innerHTML = rows.map(r => {
    const p = r.p;
    const st = p.stats || {};
    const bst = st.bst || 0;
    const bstColor = bst >= 580 ? 'var(--gold)' : (bst >= 520 ? 'var(--emerald)' : 'var(--text-sec)');
    const megaBadge = r.hasMega
      ? `<span class="pill" style="background:rgba(176,143,216,0.14); color:var(--purple); border:1px solid rgba(176,143,216,0.32);">${t('badge_mega', { bst: bst + 100 })}${r.hasStone ? ' • Stone' : ''}</span>`
      : (r.branchCount
          ? `<span class="pill" style="background:rgba(217,180,74,0.12); color:var(--gold); border:1px solid rgba(217,180,74,0.3);">${t('badge_branches', { n: r.branchCount })}</span>`
          : (r.canEvoMore
              ? `<span class="pill" style="background:var(--panel2); color:var(--text-sec); border:1px solid var(--border);">${t('badge_can_evo')}</span>`
              : `<span class="pill" style="background:var(--bg-deep); color:var(--muted); border:1px solid var(--border);">${t('badge_no_mega')}</span>`));

    const borderCol = r.anyFav
      ? 'border-color:rgba(217,180,74,0.45);'
      : '';

    const isExp = NT_EXPANDED.has(p.id);
    const listToShow = isExp ? r.lineageMons : r.lineageMons.slice(0, 1);
    const hiddenCnt = r.lineageMons.length - listToShow.length;

    const miniCardsHtml = listToShow.map(m => {
      const pct = Math.round((m.iv_sum / 186) * 100);
      const isParty = m.source === 'party';
      const isPre = m.id !== p.id;
      const mFav = isFavMon(m);
      const natMeta = formatNatureHtml(m);
      const locPill = isParty
        ? `<span style="background:rgba(52,199,156,0.12); color:var(--accent); border:1px solid rgba(52,199,156,0.3); border-radius:4px; padding:1px 6px; font-size:11px; font-weight:500;">${t('loc_party_short')}</span>`
        : `<span class="mono" style="background:var(--panel2); color:var(--text-sec); border:1px solid var(--border); border-radius:4px; padding:1px 6px; font-size:11px; font-weight:500;">${t('loc_box_slot', { b: m.box_num || '?', p: m.box_pos || '?' })}</span>`;
      const preTag = `<span style="display:inline-flex; align-items:center; gap:4px; background:var(--panel2); color:${isPre ? 'var(--gold)' : 'var(--text)'}; border:1px solid var(--border); border-radius:4px; padding:1px 6px; font-size:11px; font-weight:500;"><img src="/static/pokemon/${m.id}.png" style="width:14px; height:14px; object-fit:contain;">${m.name}</span>`;
      const spBadges = (m.alpha ? `<span style="color:#f28b8e; font-size:11px; font-weight:500;">Alpha</span>` : '')
        + (m.shiny ? `<span style="color:var(--gold); font-size:11px; font-weight:500;">Shiny</span>` : '');
      const ivPills = IV_KEYS.map(([lbl, k]) => {
        const v = m.ivs?.[k] ?? 0;
        return `<span class="mono" style="background:var(--panel); border:1px solid var(--border); border-radius:4px; padding:1px 5px; font-size:11px; white-space:nowrap;"><span style="color:var(--muted);">${lbl}</span> <b style="color:${ivColor(v)}; font-weight:500;">${v}</b></span>`;
      }).join('');

      return `<div onclick="event.stopPropagation()" style="background:var(--bg-deep); border:1px solid ${mFav ? 'rgba(217,180,74,0.4)' : (isParty ? 'rgba(52,199,156,0.3)' : 'var(--border)')}; border-radius:8px; padding:8px 10px; display:flex; flex-direction:column; gap:6px; cursor:default;">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap;">
          <div style="display:flex; align-items:center; gap:4px; flex-wrap:wrap;">
            ${favMonStarBtn(m, 14)}
            ${locPill}
            ${preTag}
            ${spBadges}
          </div>
          <span class="mono" style="background:var(--panel2); border:1px solid var(--border); color:var(--text); padding:1px 6px; border-radius:4px; font-size:11px; font-weight:500;">Lv.${m.level}</span>
        </div>
        <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; font-size:12px; color:var(--text-sec); flex-wrap:wrap;">
          <span>${natMeta}</span>
          <span class="mono" style="font-weight:500; color:${pct >= 75 ? 'var(--emerald)' : 'var(--text)'};">IV ${m.iv_sum}/186 (${pct}%)</span>
        </div>
        <div style="display:flex; flex-wrap:wrap; gap:4px;">${ivPills}</div>
      </div>`;
    }).join('');

    const stageCounts = [];
    for (const lid of r.lineageIds) {
      const cnt = r.lineageMons.filter(m => m.id === lid).length;
      if (cnt > 0) stageCounts.push(`${POKEDEX_BY_ID[lid]?.name || '#' + lid} ×${cnt}`);
    }
    const lineageHeader = stageCounts.join(', ');

    const lineageSection = r.lineageMons.length
      ? `<div style="border-top:1px solid var(--border); padding-top:8px; display:flex; flex-direction:column; gap:8px; flex:1;">
           <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; font-size:12px; color:var(--muted);">
             <span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${lineageHeader}</span>
             ${r.lineageMons.length > 1 ? `<button onclick="toggleNtExpand(${p.id}, event)" style="background:var(--panel2); border:1px solid var(--border); color:var(--text-sec); border-radius:6px; padding:2px 8px; font-size:11px; font-weight:500; cursor:pointer; flex-shrink:0;">${isExp ? t('btn_collapse') : t('btn_more', { n: hiddenCnt })}</button>` : ''}
           </div>
           <div style="display:flex; flex-direction:column; gap:8px;">${miniCardsHtml}</div>
         </div>`
      : `<div style="border-top:1px solid var(--border); padding-top:8px; font-size:12px; color:var(--muted); flex:1;">${t('no_lineage_mons')}</div>`;

    return `<div class="card poke-card" data-type="${(p.types && p.types[0]) || 'normal'}" onclick="openPokeFromMap(${p.id})" style="cursor:pointer; ${borderCol} display:flex; flex-direction:column; gap:10px; height:100%;">
      <div style="display:flex; align-items:flex-start; gap:12px;">
        <img src="/static/pokemon/${p.id}.png" loading="lazy" style="width:60px; height:60px; object-fit:contain; flex-shrink:0;">
        <div style="flex:1; min-width:0;">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
            <div style="font-size:15px; font-weight:500; color:var(--text); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${p.name}</div>
            ${favStarBtn(p.id, 16)}
          </div>
          <div style="display:flex; gap:4px; flex-wrap:wrap; margin:6px 0;">${(p.types || []).map(typeBadge).join('')}</div>
          <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
            <span class="pill mono" style="background:var(--bg-deep); color:${bstColor}; border:1px solid var(--border);">BST ${bst}</span>
            ${megaBadge}
          </div>
        </div>
      </div>
      <div style="display:grid; grid-template-columns:repeat(6, 1fr); gap:4px; text-align:center; background:#091120; border:1px solid var(--border); border-radius:8px; padding:5px 4px; font-size:10.5px;">
        <div><div style="color:var(--muted);">HP</div><div style="font-weight:800; color:#fff;">${st.hp || 0}</div></div>
        <div><div style="color:var(--muted);">ATK</div><div style="font-weight:800; color:${(st.atk||0)>=100?'#fb923c':'#fff'};">${st.atk || 0}</div></div>
        <div><div style="color:var(--muted);">DEF</div><div style="font-weight:800; color:#fff;">${st.def || 0}</div></div>
        <div><div style="color:var(--muted);">SPA</div><div style="font-weight:800; color:${(st.spa||0)>=100?'#38bdf8':'#fff'};">${st.spa || 0}</div></div>
        <div><div style="color:var(--muted);">SPD</div><div style="font-weight:800; color:#fff;">${st.spd || 0}</div></div>
        <div><div style="color:var(--muted);">SPE</div><div style="font-weight:800; color:${(st.spe||0)>=100?'#34d399':'#fff'};">${st.spe || 0}</div></div>
      </div>
      ${lineageSection}
    </div>`;
  }).join('');
}

/* ==================== ABSTRACT TEAM MAKER (ШАБЛОНЫ ПАЧЕК) ==================== */
const TB_STORAGE_KEY = 'lumiosepad_abstract_teams_v1';
const TB_CHIPS = new Set();
let TB_PRESETS = [];
let TB_ACTIVE_IDX = 0;

function tbLoadPresets() {
  try {
    const raw = localStorage.getItem(TB_STORAGE_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr) && arr.length) return arr;
    }
  } catch (e) {}
  return isEn()
    ? [
        { name: 'Main Squad', ids: [] },
        { name: 'Boss Slayers', ids: [] },
        { name: 'Experiment', ids: [] },
      ]
    : [
        { name: 'Основная', ids: [] },
        { name: 'Против боссов', ids: [] },
        { name: 'Эксперимент', ids: [] },
      ];
}
function tbSavePresets() {
  try { localStorage.setItem(TB_STORAGE_KEY, JSON.stringify(TB_PRESETS)); } catch (e) {}
}

function initTeamBuilderControls() {
  TB_PRESETS = tbLoadPresets();
  populateTypeSelect('tbTypeFilter');
}

let _presetModalMode = null;
let _presetModalIdx = -1;

function openPresetModal(mode, idx, initialVal) {
  _presetModalMode = mode;
  _presetModalIdx = idx;
  const modal = document.getElementById('presetModal');
  const title = document.getElementById('presetModalTitle');
  const input = document.getElementById('presetModalInput');
  if (!modal || !input) return;
  if (title) title.textContent = mode === 'add' ? t('modal_new_preset') : t('modal_rename_preset');
  input.value = initialVal || '';
  modal.style.display = 'flex';
  setTimeout(() => { input.focus(); input.select(); }, 20);
}
function closePresetModal() {
  const modal = document.getElementById('presetModal');
  if (modal) modal.style.display = 'none';
  _presetModalMode = null;
  _presetModalIdx = -1;
}
function submitPresetModal() {
  const input = document.getElementById('presetModalInput');
  const nm = (input?.value || '').trim();
  if (!nm) return;
  if (_presetModalMode === 'add') {
    TB_PRESETS.push({ name: nm, ids: [] });
    TB_ACTIVE_IDX = TB_PRESETS.length - 1;
  } else if (_presetModalMode === 'rename' && TB_PRESETS[_presetModalIdx]) {
    TB_PRESETS[_presetModalIdx].name = nm;
  }
  tbSavePresets();
  closePresetModal();
  renderTeamBuilder();
}

function tbSelectPreset(idx) {
  TB_ACTIVE_IDX = idx;
  renderTeamBuilder();
}
function tbAddPreset() {
  openPresetModal('add', -1, isEn() ? `Squad #${TB_PRESETS.length + 1}` : `Пачка #${TB_PRESETS.length + 1}`);
}
function tbRenamePreset(idx, ev) {
  if (ev) ev.stopPropagation();
  openPresetModal('rename', idx, TB_PRESETS[idx]?.name || '');
}
function tbDeletePreset(idx, ev) {
  if (ev) ev.stopPropagation();
  if (TB_PRESETS.length <= 1) return;
  TB_PRESETS.splice(idx, 1);
  if (TB_ACTIVE_IDX >= TB_PRESETS.length) TB_ACTIVE_IDX = TB_PRESETS.length - 1;
  tbSavePresets();
  renderTeamBuilder();
}
function tbTogglePoke(pid) {
  const cur = TB_PRESETS[TB_ACTIVE_IDX];
  if (!cur) return;
  const idx = cur.ids.indexOf(pid);
  if (idx >= 0) cur.ids.splice(idx, 1);
  else if (cur.ids.length < 6) cur.ids.push(pid);
  tbSavePresets();
  renderTeamBuilder();
}
function tbClear() {
  if (!TB_PRESETS[TB_ACTIVE_IDX]) return;
  TB_PRESETS[TB_ACTIVE_IDX].ids = [];
  tbSavePresets();
  renderTeamBuilder();
}
function tbLoadFromParty() {
  if (!SAVE_DATA || !SAVE_DATA.ok || !TB_PRESETS[TB_ACTIVE_IDX]) return;
  const ids = [];
  for (const m of (SAVE_DATA.party || [])) {
    if (POKEDEX_BY_ID[m.id] && !ids.includes(m.id)) ids.push(m.id);
  }
  TB_PRESETS[TB_ACTIVE_IDX].ids = ids.slice(0, 6);
  tbSavePresets();
  renderTeamBuilder();
}
function toggleTbChip(key, btn) {
  if (TB_CHIPS.has(key)) { TB_CHIPS.delete(key); btn.classList.remove('active'); }
  else { TB_CHIPS.add(key); btn.classList.add('active'); }
  renderTeamBuilder();
}

function tbToggleTypeTier() {
  const panel = document.getElementById('tbTypeTierPanel');
  const btn = document.getElementById('tbTierToggleBtn');
  if (!panel) return;
  const open = panel.style.display === 'none';
  panel.style.display = open ? 'block' : 'none';
  if (btn) btn.classList.toggle('active', open);
}

function getUniqueOwnedPool() {
  return [...buildUniqueOwnedGroups(getAllOwnedMons()).values()].map(g => g.p);
}

function renderTeamBuilder() {
  const presetsBar = document.getElementById('tbPresetsBar');
  const slotsEl = document.getElementById('tbSlotsGrid');
  const analysisEl = document.getElementById('tbAnalysisPanel');
  const poolEl = document.getElementById('tbPoolGrid');
  if (!slotsEl || !poolEl || !POKEDEX.length) return;
  if (!TB_PRESETS.length) TB_PRESETS = tbLoadPresets();
  if (TB_ACTIVE_IDX >= TB_PRESETS.length) TB_ACTIVE_IDX = 0;

  const curPreset = TB_PRESETS[TB_ACTIVE_IDX];
  const draftIds = (curPreset.ids || []).filter(id => !!POKEDEX_BY_ID[id]);

  if (presetsBar) {
    presetsBar.innerHTML = TB_PRESETS.map((pr, idx) => `
      <button class="chip ${idx === TB_ACTIVE_IDX ? 'active' : ''}" onclick="tbSelectPreset(${idx})">
        <span>${escapeHtml(pr.name)}</span> <span class="mono" style="opacity:0.7;">(${pr.ids.length}/6)</span>
        <span onclick="tbRenamePreset(${idx}, event)" title="${isEn() ? 'Rename' : 'Переименовать'}" style="margin-left:4px; opacity:0.65; display:inline-flex;">${ico('pencil', 12)}</span>
        ${TB_PRESETS.length > 1 ? `<span onclick="tbDeletePreset(${idx}, event)" title="${isEn() ? 'Delete preset' : 'Удалить шаблон'}" style="margin-left:2px; opacity:0.65; display:inline-flex;">${ico('x', 12)}</span>` : ''}
      </button>
    `).join('') + `<button class="chip" onclick="tbAddPreset()">${ico('plus', 14)}<span>${t('builder_add_preset')}</span></button>`;
  }

  const ownedMegaStones = getOwnedMegaStones();
  const megaBySpecies = getMegaBySpecies();

  const cntBadge = document.getElementById('tbCountBadge');
  if (cntBadge) cntBadge.textContent = `(${draftIds.length} / 6)`;
  const draftPokes = draftIds.map(id => POKEDEX_BY_ID[id]);
  const bstSumEl = document.getElementById('tbBstSummary');
  if (bstSumEl) {
    if (draftPokes.length) {
      const avgBst = Math.round(draftPokes.reduce((s, p) => s + (p.stats?.bst || 0), 0) / draftPokes.length);
      const megasIn = draftPokes.filter(p => megaBySpecies.has(p.id)).length;
      bstSumEl.textContent = t('builder_avg_bst', { bst: avgBst, m: megasIn, n: draftPokes.length });
    } else {
      bstSumEl.textContent = '';
    }
  }

  let slotsHtml = '';
  for (let i = 0; i < 6; i++) {
    const p = draftPokes[i];
    if (p) {
      const hasMega = megaBySpecies.has(p.id);
      const bst = p.stats?.bst || 0;
      slotsHtml += `<div class="card poke-card" data-type="${(p.types && p.types[0]) || 'normal'}" onclick="tbTogglePoke(${p.id})" title="${t('builder_remove_title')}" style="cursor:pointer; padding:12px; display:flex; flex-direction:column; gap:8px; border-color:rgba(52,199,156,0.35);">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
          <div style="display:flex; align-items:center; gap:6px;">
            <span class="mono" style="font-size:11px; color:var(--accent); font-weight:500;">#${i + 1}</span>
            ${favStarBtn(p.id, 14)}
          </div>
          <span style="font-size:11px; color:var(--muted);">${t('builder_remove')}</span>
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <img src="/static/pokemon/${p.id}.png" style="width:44px; height:44px; object-fit:contain; flex-shrink:0;">
          <div style="min-width:0;">
            <div style="font-size:14px; font-weight:500; color:var(--text); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${p.name}</div>
            <div style="display:flex; gap:4px; flex-wrap:wrap; margin-top:4px;">${(p.types || []).map(typeBadge).join('')}</div>
          </div>
        </div>
        <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
          <span class="mono" style="font-size:11px; color:var(--text-sec);">BST ${bst}</span>
          ${hasMega ? `<span style="font-size:11px; font-weight:500; color:var(--purple); background:rgba(176,143,216,0.14); border:1px solid rgba(176,143,216,0.3); border-radius:4px; padding:1px 6px;">Mega</span>` : ''}
        </div>
      </div>`;
    } else {
      slotsHtml += `<div style="background:var(--bg-deep); border:1px dashed var(--border-bright); border-radius:12px; padding:16px; min-height:112px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:4px; color:var(--muted); text-align:center;">
        ${ico('plus', 16)}
        <div style="font-size:12px; font-weight:400;">${t('builder_slot', { n: i + 1 })}</div>
      </div>`;
    }
  }
  slotsEl.innerHTML = slotsHtml;

  const syntheticMons = draftPokes.map(p => ({ id: p.id, types: p.types, iv_sum: 150 }));
  const sc = computeTeamScore(syntheticMons);
  const uncoveredSet = new Set(sc ? sc.uncoveredOff : []);
  if (analysisEl) {
    analysisEl.innerHTML = sc
      ? renderTeamScoreHtml(sc, t('team_synergy', { n: draftPokes.length }), draftPokes.length, false)
      : `<div style="font-size:12.5px; color:var(--muted);">${t('builder_empty_hint')}</div>`;
  }

  const q = (document.getElementById('tbSearch')?.value || '').trim().toLowerCase();
  const tf = document.getElementById('tbTypeFilter')?.value || '';
  const sortMode = document.getElementById('tbSort')?.value || 'bst_desc';

  const countNewGapsCovered = (p) => {
    if (!uncoveredSet.size) return 0;
    let c = 0;
    for (const def of uncoveredSet) {
      if ((p.types || []).some(atk => (TYPE_CHART[atk]?.[def] ?? 1) >= 2)) c++;
    }
    return c;
  };

  let pool = getUniqueOwnedPool().filter(p => {
    const megaEntries = megaBySpecies.get(p.id) || [];
    const hasMega = megaEntries.length > 0;
    const hasStone = megaEntries.some(me => hasMegaStone(me.stone, ownedMegaStones));
    if (TB_CHIPS.has('mega') && !hasMega) return false;
    if (TB_CHIPS.has('stone') && !hasStone) return false;
    if (TB_CHIPS.has('fav') && !isFav(p.id)) return false;
    if (TB_CHIPS.has('gaps') && uncoveredSet.size && countNewGapsCovered(p) === 0) return false;
    if (tf && !(p.types || []).includes(tf)) return false;
    if (q && !p.name.toLowerCase().includes(q) && !String(p.id).includes(q)) return false;
    return true;
  });

  pool.sort((a, b) => {
    const ab = a.stats?.bst || 0, bb = b.stats?.bst || 0;
    if (TB_CHIPS.has('gaps') && uncoveredSet.size) {
      const gc = countNewGapsCovered(b) - countNewGapsCovered(a);
      if (gc !== 0) return gc;
    }
    if (sortMode === 'fav_bst') {
      const fa = isFav(a.id) ? 0 : 1, fb = isFav(b.id) ? 0 : 1;
      if (fa !== fb) return fa - fb;
    }
    if (sortMode === 'mega_bst') {
      return (bb + (megaBySpecies.has(b.id) ? 100 : 0)) - (ab + (megaBySpecies.has(a.id) ? 100 : 0)) || bb - ab;
    }
    return bb - ab || (megaBySpecies.has(b.id) ? 1 : 0) - (megaBySpecies.has(a.id) ? 1 : 0);
  });

  poolEl.innerHTML = pool.map(p => {
    const pos = draftIds.indexOf(p.id);
    const inTeam = pos >= 0;
    const st = p.stats || {};
    const bst = st.bst || 0;
    const megaEntries = megaBySpecies.get(p.id) || [];
    const hasMega = megaEntries.length > 0;
    const hasStone = megaEntries.some(me => hasMegaStone(me.stone, ownedMegaStones));
    const gaps = (!inTeam && uncoveredSet.size) ? countNewGapsCovered(p) : 0;
    const roleTag = (st.atk - st.spa >= 15) ? t('role_phys') : ((st.spa - st.atk >= 15) ? t('role_spec') : t('role_mix'));

    return `<div class="card poke-card" data-type="${(p.types && p.types[0]) || 'normal'}" onclick="tbTogglePoke(${p.id})" style="cursor:pointer; padding:12px; display:flex; flex-direction:column; gap:8px; ${inTeam ? 'border-color:var(--accent);' : ''}">
      <div style="display:flex; align-items:center; gap:10px;">
        <img src="/static/pokemon/${p.id}.png" loading="lazy" style="width:48px; height:48px; object-fit:contain; flex-shrink:0;">
        <div style="flex:1; min-width:0;">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
            <span style="font-size:14px; font-weight:500; color:var(--text); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${p.name}</span>
            <div style="display:flex; align-items:center; gap:4px; flex-shrink:0;">
              ${inTeam ? `<span class="mono" style="font-size:11px; font-weight:500; color:var(--accent);">#${pos + 1}</span>` : ''}
              ${favStarBtn(p.id, 14)}
            </div>
          </div>
          <div style="display:flex; gap:4px; flex-wrap:wrap; margin:4px 0;">${(p.types || []).map(typeBadge).join('')}</div>
          <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center; font-size:11px;">
            <span class="mono" style="color:var(--text-sec);">BST ${bst}</span>
            <span style="color:var(--muted);">${roleTag}</span>
            ${hasMega ? `<span style="color:var(--purple); font-weight:500;">${isEn() ? 'Mega' : 'Мега'}${hasStone ? ' • Stone' : ''}</span>` : ''}
            ${gaps > 0 ? `<span class="mono" style="color:var(--accent); font-weight:500;">+${gaps} STAB</span>` : ''}
          </div>
        </div>
      </div>
    </div>`;
  }).join('') || ((!SAVE_DATA || !SAVE_DATA.ok)
    ? `<div class="card" style="color:var(--muted);">${t('builder_connect_msg')}</div>`
    : `<div class="card" style="color:var(--muted);">${t('builder_no_match')}</div>`);
}

/* ==================== SHOPS & ASSORTMENT ==================== */
let activeShopFilter = 'all';
function setShopFilter(sid) {
  activeShopFilter = sid;
  renderShopsView();
}

function renderShopsView() {
  const bar = document.getElementById('shopFilterBar');
  const container = document.getElementById('shopsContainer');
  if (!bar || !container || !SHOPS.length) return;

  bar.innerHTML = [
    `<button class="chip ${activeShopFilter === 'all' ? 'active' : ''}" onclick="setShopFilter('all')">${t('shops_all', { n: SHOPS.length })}</button>`,
    ...SHOPS.map(s => `<button class="chip ${activeShopFilter === s.id ? 'active' : ''}" onclick="setShopFilter('${s.id}')">${locField(s, 'name', 'name_en').split(' (')[0]} (${s.items.length})</button>`),
  ].join('');

  const q = (document.getElementById('shopSearch')?.value || '').trim().toLowerCase();
  const bagById = new Map(((SAVE_DATA && SAVE_DATA.bag) || []).map(it => [it.id, it]));

  const html = SHOPS.filter(s => activeShopFilter === 'all' || s.id === activeShopFilter).map(shop => {
    const shopName = locField(shop, 'name', 'name_en');
    const shopLoc = locField(shop, 'location', 'location_en');
    const items = shop.items.filter(it => {
      if (!q) return true;
      const hay = `${shop.name} ${shop.name_en || ''} ${shopLoc} ${it.ru} ${it.en} ${it.price} ${it.price_en || ''} ${it.why} ${it.why_en || ''}`.toLowerCase();
      return hay.includes(q);
    });
    if (!items.length) return '';

    const rowsHtml = items.map(it => {
      const inBag = bagById.get(it.id);
      const ownedBadge = inBag
        ? `<span class="mono" style="font-size:11px; font-weight:500; color:var(--accent); background:rgba(52,199,156,0.12); border:1px solid rgba(52,199,156,0.3); padding:1px 6px; border-radius:4px; white-space:nowrap;">${t('bag_in_bag_cnt', { c: inBag.count })}</span>`
        : '';
      const isEv = it.cat === 'ev';
      const itemTitle = locField(it, 'ru', 'en');
      const itemSub = isEn() ? '' : it.en;
      const itemWhy = locField(it, 'why', 'why_en');
      return `<div style="background:var(--bg-deep); border:1px solid ${inBag ? 'rgba(52,199,156,0.3)' : 'var(--border)'}; border-radius:8px; padding:12px; display:flex; flex-direction:column; gap:6px; ${isEv ? 'opacity:0.85;' : ''}">
        <div style="display:flex; align-items:flex-start; justify-content:space-between; gap:8px;">
          <div>
            <div style="font-size:14px; font-weight:500; color:var(--text);">${itemTitle}</div>
            ${itemSub ? `<div style="font-size:11px; color:var(--muted);">${itemSub}</div>` : ''}
          </div>
          <div style="display:flex; flex-direction:column; align-items:flex-end; gap:4px; flex-shrink:0;">
            <span class="mono" style="font-size:12px; font-weight:500; color:var(--gold); background:var(--panel); border:1px solid var(--border); padding:2px 8px; border-radius:6px; white-space:nowrap;">${locField(it, 'price', 'price_en')}</span>
            ${ownedBadge}
          </div>
        </div>
        ${itemWhy ? `<div style="font-size:12px; color:var(--text-sec); line-height:1.45;">${itemWhy}</div>` : ''}
      </div>`;
    }).join('');

    return `<div class="card" style="padding:20px;">
      <div style="display:flex; align-items:flex-start; justify-content:space-between; gap:12px; flex-wrap:wrap; margin-bottom:12px;">
        <div>
          <div style="font-size:17px; font-weight:500; color:var(--text);">${shopName}</div>
          <div style="font-size:12px; color:var(--muted); margin-top:4px;">${shopLoc} • ${locField(shop, 'unlock', 'unlock_en')} • ${locField(shop, 'currency', 'currency_en')}</div>
        </div>
        ${isZoneOnMap(shop.zone_id) ? `<button class="chip" onclick="jumpToZone('${shop.zone_id}')">${ico('map-pin', 14)}<span>${t('shops_show_map')}</span></button>` : ''}
      </div>
      <div style="font-size:13px; color:var(--text-sec); line-height:1.5; margin-bottom:16px;">${locField(shop, 'desc', 'desc_en')}</div>
      <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(300px, 1fr)); gap:12px;">${rowsHtml}</div>
    </div>`;
  }).filter(Boolean).join('');

  container.innerHTML = html || `<div class="card" style="color:var(--muted);">${t('shops_nothing', { q: escapeHtml(q) })}</div>`;
}

let ANTI_SPOILER = localStorage.getItem('lumiosepad_antispoiler') === '1';

function updateSpoilerBtn() {
  const btn = document.getElementById('spoilerToggleBtn');
  if (!btn) return;
  btn.classList.toggle('active', ANTI_SPOILER);
  btn.innerHTML = `${ico(ANTI_SPOILER ? 'eye-off' : 'eye', 14)}<span>${ANTI_SPOILER ? t('hud_spoiler_on') : t('hud_spoiler_off')}</span>`;
}

function toggleLang() {
  LANG = LANG === 'ru' ? 'en' : 'ru';
  try { localStorage.setItem('lumiosepad_lang', LANG); } catch (e) {}
  fetch('/api/lang', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lang: LANG }),
  }).catch(() => {});
  applyStaticI18n();
  const allOpt = document.getElementById('dexAllOpt');
  if (allOpt) allOpt.textContent = t('dex_all', { n: POKEDEX.length });
  updateSpoilerBtn();
  syncScoreBtnUi();
  syncEvoBtnUi();
  rebuildCaught();
  updatePlayerMarker();
  updateMapTooltips();
  initGuides();
  renderTypeMatrix();
  updateHudTrainerPill();
  ALL_RENDER_VIEWS.forEach(v => _dirtyViews.add(v));
  renderViewByName(currentView);
  if (currentView !== 'evo') renderEvoView();
  if (currentView !== 'megas') renderMegas();
}

function toggleAntiSpoiler() {
  ANTI_SPOILER = !ANTI_SPOILER;
  localStorage.setItem('lumiosepad_antispoiler', ANTI_SPOILER ? '1' : '0');
  updateSpoilerBtn();
  if (selectedZoneId) selectZone(selectedZoneId);
  onMapSearch();
  renderDexList();
  if (selectedPokeId) selectPokemon(selectedPokeId);
  renderEvoView();
  renderTeamView();
  renderTeamBuilder();
  renderMegas();
  renderBagView();
  renderAchievements();
}

const ACH_STORAGE_KEY = 'lumiosepad_unlocked_ach_v2';
function loadKnownAchMap() {
  try {
    const raw = JSON.parse(localStorage.getItem(ACH_STORAGE_KEY) || '{}');
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw;
  } catch (e) {}
  return {};
}
let KNOWN_ACH_BY_SAVE = loadKnownAchMap();
let LAST_SYNC_SAVE_ID = null;

let _audioCtx = null;
function playTrophySound() {
  try {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    if (!_audioCtx || _audioCtx.state === 'closed') _audioCtx = new AudioCtor();
    if (_audioCtx.state === 'suspended') _audioCtx.resume().catch(() => {});
    const ctx = _audioCtx;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const t = ctx.currentTime + i * 0.09;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.14, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(t); osc.stop(t + 0.48);
    });
  } catch (e) {}
}

let toastTimer = null;
function showAchToast(ach) {
  document.getElementById('achToastIcon').innerHTML = ico(achIconName(ach.id), 18);
  document.getElementById('achToastTitle').textContent = `${locField(ach, 'title', 'title_en')} (+${ach.pts} pts)`;
  document.getElementById('achToastDesc').textContent = locField(ach, 'desc', 'desc_en');
  const el = document.getElementById('achToast');
  el.classList.add('show');
  playTrophySound();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 4800);
}



async function triggerNativeOverlayTest() {
  try {
    const r = await fetch('/api/test-overlay', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: I18N.ru.ach_test_title,
        title_en: I18N.en.ach_test_title,
        desc: I18N.ru.ach_test_desc,
        desc_en: I18N.en.ach_test_desc,
        tier: 'platinum',
        pts: 50,
      }),
    });
    const j = await r.json();
    if (!j.ok) {
      showAchToast({ id: 'platinum_za', title: t('ach_test_fallback_title'), pts: 50, desc: t('ach_test_fallback_desc') });
    }
  } catch (e) {}
}

const REVEALED_ACH = new Set();
function revealSpoilerAch(aid) {
  REVEALED_ACH.add(aid);
  renderAchievements();
}

function renderAchievements() {
  const data = SAVE_DATA && SAVE_DATA.achievements;
  const grid = document.getElementById('achGrid');
  if (!SAVE_DATA || !SAVE_DATA.ok || !data || !data.list || !data.list.length) {
    document.getElementById('achScoreBadge').textContent = '';
    document.getElementById('achSummary').textContent = t('ach_no_save_sub');
    document.getElementById('achMainBar').style.width = '0%';
    if (grid) {
      grid.innerHTML = `<div class="card" style="color:var(--muted); display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap;"><span>${t('team_no_save_card')}</span><button class="chip active" onclick="browseSaveFile()">${t('btn_pick_save')}</button></div>`;
    }
    return;
  }
  const pct = data.total_count ? Math.round((data.unlocked_count / data.total_count) * 100) : 0;
  document.getElementById('achScoreBadge').textContent = `• ${data.points} / ${data.max_points} pts`;
  document.getElementById('achSummary').textContent = t('ach_summary', { u: data.unlocked_count, t: data.total_count, p: pct });
  document.getElementById('achMainBar').style.width = `${pct}%`;

  const tierNames = { bronze: t('ach_tier_bronze'), silver: t('ach_tier_silver'), gold: t('ach_tier_gold'), platinum: t('ach_tier_platinum') };
  const list = data.list;

  document.getElementById('achGrid').innerHTML = list.map(a => {
    const isHiddenSpoiler = ANTI_SPOILER && a.spoiler && !a.unlocked && !REVEALED_ACH.has(a.id);
    if (isHiddenSpoiler) {
      return `<div class="ach-card spoiler-hidden tier-${a.tier}" onclick="revealSpoilerAch('${a.id}')">
        <div class="ach-icon" style="color:var(--gold);">${ico('lock', 18)}</div>
        <div style="flex:1; min-width:0;">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:4px;">
            <span class="ach-tier">${tierNames[a.tier] || a.tier} • +${a.pts}</span>
            <span style="font-size:12px; font-weight:500; color:var(--gold);">${t('ach_reveal')}</span>
          </div>
          <div style="font-size:14px; font-weight:500; color:var(--text); margin-bottom:4px;">${t('ach_hidden_title')}</div>
          <div style="font-size:12px; color:var(--muted); line-height:1.45;">${t('ach_hidden_desc')}</div>
        </div>
      </div>`;
    }
    const p = a.target > 0 ? Math.min(100, Math.round((a.cur / a.target) * 100)) : 0;
    return `<div class="ach-card ${a.unlocked ? 'unlocked' : ''} tier-${a.tier}">
      <div class="ach-icon">${ico(achIconName(a.id), 18)}</div>
      <div style="flex:1; min-width:0;">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:4px;">
          <span class="ach-tier">${tierNames[a.tier] || a.tier} • +${a.pts}</span>
          <span class="mono" style="font-size:12px; font-weight:500; color:${a.unlocked ? 'var(--accent)' : 'var(--muted)'};">${a.unlocked ? t('ach_unlocked') : `${a.cur.toLocaleString()} / ${a.target.toLocaleString()}`}</span>
        </div>
        <div style="font-size:14px; font-weight:500; color:var(--text); margin-bottom:4px;">${locField(a, 'title', 'title_en')}</div>
        <div style="font-size:12px; color:var(--text-sec); line-height:1.45; margin-bottom:8px;">${locField(a, 'desc', 'desc_en')}</div>
        <div style="height:4px; background:var(--panel2); border-radius:4px; overflow:hidden;">
          <div style="height:100%; width:${p}%; background:${a.unlocked ? 'var(--accent)' : 'var(--muted)'};"></div>
        </div>
      </div>
    </div>`;
  }).join('');
}

async function browseSaveFile() {
  const btn = document.getElementById('hudSaveBtn');
  if (btn) btn.disabled = true;
  try {
    const r = await fetch('/api/browse-save', { method: 'POST' });
    const j = await r.json();
    if (j.ok && j.save_path) {
      await syncSave(true);
    }
  } catch (e) {
  } finally {
    if (btn) btn.disabled = false;
  }
}

const _dirtyViews = new Set();
const ALL_RENDER_VIEWS = ['evo', 'team', 'builder', 'bag', 'shops', 'ach', 'dex', 'megas', 'map', 'calc'];

function renderViewByName(name) {
  if (name === 'evo') renderEvoView();
  else if (name === 'team') renderTeamView();
  else if (name === 'builder') renderTeamBuilder();
  else if (name === 'bag') renderBagView();
  else if (name === 'shops') renderShopsView();
  else if (name === 'ach') renderAchievements();
  else if (name === 'dex') {
    renderDexList();
    if (selectedPokeId) selectPokemon(selectedPokeId, { skipHistory: true });
  } else if (name === 'megas') renderMegas();
  else if (name === 'calc') renderCalc();
  else if (name === 'map' && selectedZoneId) selectZone(selectedZoneId, { skipHistory: true });
  _dirtyViews.delete(name);
}

function updateHudTrainerPill() {
  const hudEl = document.getElementById('hudTrainerPill');
  if (!hudEl || !SAVE_DATA) return;
  if (SAVE_DATA.ok) {
    hudEl.innerHTML = `<svg class="pokeball-dot" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="9"/><path d="M3 12h6m6 0h6"/><circle cx="12" cy="12" r="3"/></svg><span>${t('hud_trainer')} <b>${escapeHtml(SAVE_DATA.trainer || 'Z-A')}</b></span><span style="opacity:0.35;">•</span><span class="hud-money">${(SAVE_DATA.money || 0).toLocaleString()} ₽</span><span style="opacity:0.35;">•</span><span class="mono">${(SAVE_DATA.party || []).length}/6</span>`;
  } else {
    hudEl.innerHTML = `<svg class="pokeball-dot" viewBox="0 0 24 24" fill="none" stroke="var(--gold)" stroke-width="1.5"><circle cx="12" cy="12" r="9"/><path d="M3 12h6m6 0h6"/><circle cx="12" cy="12" r="3"/></svg><span onclick="browseSaveFile()" style="cursor:pointer; color:var(--gold); font-weight:500;">${t('hud_pick_save')}</span>`;
  }
}

async function syncSave(forceRender = false) {
  try {
    const r = await fetch('/api/save');
    const sv = await r.json();
    const saveId = sv.save_id || '';
    const switchedSave = Boolean(saveId && LAST_SYNC_SAVE_ID && saveId !== LAST_SYNC_SAVE_ID);
    const changed = !SAVE_DATA || SAVE_DATA.mtime !== sv.mtime || switchedSave || forceRender;
    SAVE_DATA = sv;
    updateHudTrainerPill();
    if (sv.ok) {
      SAVE_CAUGHT = new Set(sv.caught || []);
      // Detect newly unlocked achievements for web-mode toast (suppress when native desktop overlay is active or switching saves)
      if (sv.achievements && sv.achievements.list) {
        const key = saveId || 'default';
        const firstForSave = !Array.isArray(KNOWN_ACH_BY_SAVE[key]);
        const knownSet = new Set(KNOWN_ACH_BY_SAVE[key] || []);
        const allowToast = !firstForSave && !switchedSave && !sv.native_overlay;
        for (const a of sv.achievements.list) {
          if (a.unlocked && !knownSet.has(a.id)) {
            knownSet.add(a.id);
            if (allowToast) showAchToast(a);
          }
        }
        KNOWN_ACH_BY_SAVE[key] = [...knownSet];
        LAST_SYNC_SAVE_ID = saveId || LAST_SYNC_SAVE_ID;
        try { localStorage.setItem(ACH_STORAGE_KEY, JSON.stringify(KNOWN_ACH_BY_SAVE)); } catch (e) {}
      }
    }
    rebuildCaught();
    updatePlayerMarker();
    if (changed) {
      ALL_RENDER_VIEWS.forEach(v => _dirtyViews.add(v));
      renderViewByName(currentView);
      // Keep evo & mega sidebar badges up to date
      if (currentView !== 'evo') renderEvoView();
      if (currentView !== 'megas') renderMegas();
    }
  } catch (e) {}
}

function typeBadge(t) { return `<span class="type-badge t-${t}">${t}</span>`; }

const VALID_VIEWS = new Set(['map', 'ach', 'dex', 'evo', 'team', 'builder', 'bag', 'shops', 'megas', 'guides', 'calc']);
let currentView = 'map';
let _restoringHistory = false;

function pushRoute(path, replace = false) {
  if (_restoringHistory) return;
  if (window.location.pathname === path) return;
  try {
    if (replace) history.replaceState({ path }, '', path);
    else history.pushState({ path }, '', path);
  } catch (e) {}
}

function applyRouteFromUrl(pathname) {
  const parts = (pathname || '/').replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
  const view = (parts[0] && VALID_VIEWS.has(parts[0])) ? parts[0] : 'map';
  const param = parts[1] ? decodeURIComponent(parts[1]) : null;
  _restoringHistory = true;
  try {
    switchView(view, { skipHistory: true });
    if (view === 'dex' && param) {
      const pid = /^\d+$/.test(param) ? Number(param) : (POKEDEX_BY_SLUG[param.toLowerCase()]?.id || null);
      if (pid && POKEDEX_BY_ID[pid]) selectPokemon(pid, { skipHistory: true });
    } else if (view === 'map' && param) {
      const z = ZONES.find(x => x.id === param);
      if (z) selectZone(z.id, { skipHistory: true });
    }
  } finally {
    _restoringHistory = false;
  }
}

window.addEventListener('popstate', () => {
  applyRouteFromUrl(window.location.pathname);
});

function switchView(name, opts = {}) {
  if (!VALID_VIEWS.has(name)) name = 'map';
  currentView = name;
  document.querySelectorAll('.nav-tab').forEach(b => b.classList.toggle('active', b.dataset.view === name));
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + name));
  if (name === 'map' && map) setTimeout(() => map.invalidateSize(), 60);
  if (_dirtyViews.has(name) || ['evo', 'team', 'builder', 'bag', 'shops'].includes(name)) {
    renderViewByName(name);
  }
  if (!opts.skipHistory) {
    let targetPath = '/' + name;
    if (name === 'dex' && selectedPokeId) targetPath = '/dex/' + selectedPokeId;
    else if (name === 'map' && selectedZoneId) targetPath = '/map/' + selectedZoneId;
    pushRoute(targetPath);
  }
}

/* ==================== TEAM SCORE ==================== */
function computeTeamScore(teamMons) {
  if (!teamMons.length) return null;
  // 1. Offensive STAB coverage (max 35 pts): how many of 18 types are hit 2x by team's STAB types
  const stabTypes = new Set();
  teamMons.forEach(m => (m.types || []).forEach(t => stabTypes.add(t)));
  const coveredOff = [];
  const uncoveredOff = [];
  for (const def of TYPES) {
    let hit = false;
    for (const atk of stabTypes) {
      if ((TYPE_CHART[atk]?.[def] ?? 1) >= 2) { hit = true; break; }
    }
    if (hit) coveredOff.push(def); else uncoveredOff.push(def);
  }
  const offScore = Math.round((coveredOff.length / 18) * 35);

  // 2. Defensive resilience (max 35 pts): resists/immunities minus stacked weaknesses
  let resistedTypes = 0;
  const weakHoles = [];
  const vulnTypes = [];
  for (const atk of TYPES) {
    let weak = 0, resist = 0;
    for (const m of teamMons) {
      let mult = 1;
      for (const dt of (m.types || [])) {
        const val = TYPE_CHART[atk]?.[dt];
        if (val !== undefined) mult *= val;
      }
      if (mult >= 2) weak++;
      else if (mult <= 0.5) resist++;
    }
    if (resist >= 1) resistedTypes++;
    if (weak >= 2) vulnTypes.push({ type: atk, weak, resist });
    if (weak >= 3) weakHoles.push(`${atk} (${weak} слаб.)`);
  }
  vulnTypes.sort((a, b) => (a.resist === 0 ? 0 : 1) - (b.resist === 0 ? 0 : 1) || b.weak - a.weak);
  const defRaw = (resistedTypes / 18) * 35 - weakHoles.length * 5;
  const defScore = Math.max(0, Math.min(35, Math.round(defRaw)));

  // 3. Physical / Special balance + diversity (max 15 pts)
  let phys = 0, spec = 0;
  teamMons.forEach(m => {
    const pRef = POKEDEX_BY_ID[m.id];
    const atk = pRef?.stats?.atk ?? 70;
    const spa = pRef?.stats?.spa ?? 70;
    if (atk >= spa) phys++; else spec++;
  });
  const balScore = (phys > 0 && spec > 0) ? (Math.min(phys, spec) >= 2 ? 15 : 11) : 6;

  // 4. IV quality + Mega potential (max 15 pts)
  const avgIvPct = teamMons.reduce((s, m) => s + (m.iv_sum || 0) / 186, 0) / teamMons.length;
  const megaCount = teamMons.filter(m => MEGA_IDS_SET.has(m.id)).length;
  const hasMega = megaCount > 0;
  const qualScore = Math.min(15, Math.round(avgIvPct * 11) + (hasMega ? 4 : 0));

  const sizePenalty = teamMons.length < 6 ? (teamMons.length / 6) : 1;
  const total = Math.round((offScore + defScore + balScore + qualScore) * sizePenalty);
  return { total, offScore, defScore, balScore, qualScore, coveredOff: coveredOff.length, uncoveredOff, resistedTypes, weakHoles, vulnTypes, phys, spec, avgIvPct: Math.round(avgIvPct * 100), hasMega, megaCount };
}

function initGuides() {
  const nav = document.getElementById('guidesNav');
  const panes = document.getElementById('guidesPanes');
  if (!nav || !panes || !GUIDES.length) return;
  nav.innerHTML = GUIDES.map((g, i) =>
    `<button class="guide-btn${i === 0 ? ' active' : ''}" onclick="openGuide('${g.id}', this)">${locField(g, 'label', 'label_en')}</button>`
  ).join('');
  panes.innerHTML = GUIDES.map((g, i) =>
    `<div id="guide-${g.id}" class="guide-pane${i === 0 ? ' active' : ''}">${locField(g, 'html', 'html_en')}</div>`
  ).join('');
}

function openGuide(id, btn) {
  document.querySelectorAll('.guide-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.querySelectorAll('.guide-pane').forEach(p => p.classList.toggle('active', p.id === 'guide-' + id));
}

async function init() {
  hydrateStaticIcons();
  applyStaticI18n();
  fetch('/api/lang', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lang: LANG }),
  }).catch(() => {});
  const r = await fetch('/api/bootstrap');
  const d = await r.json();
  POKEDEX = d.pokedex;
  MOVES = d.moves;
  ZONES = d.zones;
  MEGAS = d.megas;
  MEGA_IDS_SET = new Set(MEGAS.map(m => m.id).filter(Boolean));
  SHOPS = d.shops || [];
  EVO_STONES = d.evo_stones || [];
  GUIDES = d.guides || [];

  POKEDEX.forEach(p => {
    POKEDEX_BY_ID[p.id] = p;
    POKEDEX_BY_SLUG[p.slug] = p;
  });
  const allOpt = document.getElementById('dexAllOpt');
  if (allOpt) allOpt.textContent = t('dex_all', { n: POKEDEX.length });

  initGuides();
  syncScoreBtnUi();
  syncEvoBtnUi();
  updateSpoilerBtn();
  saveCaught();
  initMap();
  updateMapZoneCrowns();
  initDexControls();
  renderDexList();
  selectPokemon(POKEDEX_BY_SLUG['zygarde-50'] ? POKEDEX_BY_SLUG['zygarde-50'].id : POKEDEX[0].id);
  renderMegas();
  initTeamControls();
  renderTeamView();
  initTeamBuilderControls();
  renderTeamBuilder();
  renderShopsView();
  initTypeCalc();
  await syncSave(true);
  applyRouteFromUrl(window.location.pathname);
  if (window.location.pathname === '/' || window.location.pathname === '/index.html') {
    pushRoute('/map', true);
  }
  setInterval(() => syncSave(false), 3000);
}

/* ==================== MAP ==================== */
const IMG_SIZE = 900;
function initMap() {
  map = L.map('map', {
    crs: L.CRS.Simple,
    minZoom: -0.75,
    maxZoom: 2.25,
    zoomSnap: 0.25,
    attributionControl: false
  });
  const bounds = [[0, 0], [IMG_SIZE, IMG_SIZE]];
  L.imageOverlay('/static/assets/lumiose_map.png', bounds).addTo(map);
  map.fitBounds(bounds, { padding: [28, 28] });

  ZONES.forEach(z => {
    const lat = (100 - z.y) * (IMG_SIZE / 100);
    const lng = z.x * (IMG_SIZE / 100);
    const isWz = z.id.startsWith('wz-');
    const wzNum = isWz ? z.id.replace('wz-', '') : '';
    let inner = '';
    if (z.type === 'alpha') {
      inner = `${ico('flame', 16)}${isWz ? `<span class="wz-num" style="border-color:var(--red); color:#f28b8e;">${wzNum}</span>` : ''}`;
    } else {
      inner = `<img src="${MARKER_ICONS[z.type]}">${isWz ? `<span class="wz-num">${wzNum}</span>` : ''}`;
    }
    const size = z.type === 'mega' ? 40 : (z.type === 'wild' ? 34 : 38);
    const icon = L.divIcon({
      html: `<div class="za-marker ${z.type}" id="mk-${z.id}">${inner}</div>`,
      className: '',
      iconSize: [size, size],
      iconAnchor: [size/2, size/2],
    });
    const m = L.marker([lat, lng], { icon }).addTo(map);
    const cnt = z.spawns.length;
    m.bindTooltip(`${locField(z, 'name_ru', 'name')} • ${locField(z, 'unlock', 'unlock_en')}${cnt ? ' (' + t('map_pokes_cnt', { n: cnt }) + ')' : ''}`, { direction: 'top', offset: [0, -16] });
    m.on('click', () => selectZone(z.id));
    mapMarkers.push({ zone: z, marker: m });
  });
}

function updateMapTooltips() {
  mapMarkers.forEach(({ zone: z, marker: m }) => {
    const cnt = z.spawns.length;
    m.setTooltipContent(`${locField(z, 'name_ru', 'name')} • ${locField(z, 'unlock', 'unlock_en')}${cnt ? ' (' + t('map_pokes_cnt', { n: cnt }) + ')' : ''}`);
  });
}

function applyMapFilters() {
  mapMarkers.forEach(({ zone, marker }) => {
    const okCat = activeCats.has(zone.type);
    const okSec = activeSector === 'ALL' || zone.sector === activeSector;
    if (okCat && okSec) { if (!map.hasLayer(marker)) marker.addTo(map); }
    else { if (map.hasLayer(marker)) map.removeLayer(marker); }
  });
}

function toggleMapCat(el) {
  const cat = el.dataset.cat;
  if (activeCats.has(cat)) { activeCats.delete(cat); el.classList.remove('active'); }
  else { activeCats.add(cat); el.classList.add('active'); }
  applyMapFilters();
}

function setSector(sec, btn) {
  activeSector = sec;
  document.querySelectorAll('.sec-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  applyMapFilters();
}

function onMapSearch() {
  const q = document.getElementById('mapPokeSearch').value.trim().toLowerCase();
  const statusEl = document.getElementById('mapSearchStatus');
  document.querySelectorAll('.za-marker').forEach(el => el.classList.remove('match-pulse'));
  if (!q) {
    statusEl.style.display = 'none';
    if (selectedZoneId) selectZone(selectedZoneId);
    return;
  }
  const matchedZones = new Set();
  const matchedNames = new Set();
  ZONES.forEach(z => {
    z.spawns.forEach(sp => {
      const p = POKEDEX_BY_SLUG[sp.slug];
      if (!p) return;
      if (ANTI_SPOILER && !CAUGHT.has(p.id)) return;
      if (p.name.toLowerCase().includes(q) || sp.slug.includes(q) || String(p.id) === q) {
        matchedZones.add(z.id);
        matchedNames.add(p.name);
      }
    });
  });
  matchedZones.forEach(zid => {
    const el = document.getElementById('mk-' + zid);
    if (el) el.classList.add('match-pulse');
  });
  statusEl.style.display = 'block';
  if (matchedNames.size === 0) {
    statusEl.textContent = t('map_not_found', { q });
  } else {
    statusEl.textContent = t('map_found', { names: [...matchedNames].slice(0, 3).join(', '), n: matchedZones.size });
  }
  if (selectedZoneId) selectZone(selectedZoneId);
}

function selectZone(zid, opts = {}) {
  const prevZone = selectedZoneId;
  selectedZoneId = zid;
  const z = ZONES.find(x => x.id === zid);
  if (z && currentView === 'map' && !opts.skipHistory && prevZone !== zid) {
    pushRoute('/map/' + z.id);
  }
  if (!z) return;
  const q = document.getElementById('mapPokeSearch').value.trim().toLowerCase();

  let spawnsHtml = '';
  if (z.spawns.length) {
    const sortedSpawns = [...z.spawns].sort((a, b) => {
      const pa = POKEDEX_BY_SLUG[a.slug], pb = POKEDEX_BY_SLUG[b.slug];
      const ca = pa && CAUGHT.has(pa.id) ? 1 : 0;
      const cb = pb && CAUGHT.has(pb.id) ? 1 : 0;
      return ca - cb;
    });
    const caughtInZone = z.spawns.filter(sp => { const p = POKEDEX_BY_SLUG[sp.slug]; return p && CAUGHT.has(p.id); }).length;
    const doneColor = caughtInZone === z.spawns.length ? 'var(--gold)' : 'var(--text-sec)';
    spawnsHtml = `<div class="mono" style="font-size:12px; font-weight:500; color:${doneColor}; margin: 16px 0 8px;">${t('map_zone_spawns', { c: caughtInZone, t: z.spawns.length })}${caughtInZone === z.spawns.length ? t('map_zone_cleared') : ''}</div>
    <div class="spawn-grid">` + sortedSpawns.map(sp => {
      const p = POKEDEX_BY_SLUG[sp.slug];
      if (!p) return '';
      const hl = q && (p.name.toLowerCase().includes(q) || sp.slug.includes(q)) ? 'highlight' : '';
      const isC = CAUGHT.has(p.id);
      const noteTxt = locField(sp, 'note', 'note_en');
      if (ANTI_SPOILER && !isC) {
        return `<div class="spawn-card mystery">
          <img src="/static/pokemon/${p.id}.png" loading="lazy">
          <div>
            <div class="spawn-name" style="color:var(--gold);">???</div>
            <div class="spawn-meta">${t('map_uncaught')}</div>
            ${noteTxt ? `<span class="note-tag">${noteTxt}</span>` : ''}
          </div>
        </div>`;
      }
      return `<div class="spawn-card ${hl} ${isC ? 'caught' : ''}" onclick="openPokeFromMap(${p.id})">
        <img src="/static/pokemon/${p.id}.png" loading="lazy">
        <div>
          <div class="spawn-name">${isC ? `<span style="color:var(--accent); display:inline-flex;">${ico('pokeball-caught', 13)}</span>` : ''}${p.name}</div>
          <div class="spawn-meta" style="display:flex; gap:4px; flex-wrap:wrap; margin-top:4px;">${p.types.map(typeBadge).join('')}</div>
          ${noteTxt ? `<span class="note-tag">${noteTxt}</span>` : ''}
        </div>
      </div>`;
    }).join('') + `</div>`;
  } else if (z.items && z.items.length) {
    spawnsHtml = `<div style="font-size:12px; font-weight:500; color:var(--text-sec); margin: 16px 0 8px;">${t('map_shop_assort')}</div>
      <div style="display:flex; flex-direction:column; gap:8px;">` + z.items.map(it => `
        <div style="background:var(--panel); border:1px solid var(--border); border-radius:8px; padding:10px 12px;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <span style="font-weight:500; font-size:13px; color:var(--text);">${locField(it, 'name', 'name_en')}</span>
            <span class="mono" style="font-size:12px; font-weight:500; color:var(--gold); white-space:nowrap;">${locField(it, 'price', 'price_en')}</span>
          </div>
          ${locField(it, 'note', 'note_en') ? `<div style="font-size:12px; color:var(--muted); margin-top:4px;">${locField(it, 'note', 'note_en')}</div>` : ''}
        </div>`).join('') + `</div>`;
  } else {
    spawnsHtml = `<div style="font-size:13px; color:var(--muted); margin-top:12px;">${t('map_landmark_note')}</div>`;
  }

  document.getElementById('locDetail').innerHTML = `
    <div class="loc-title">${locField(z, 'name_ru', 'name')}</div>
    <div class="loc-sub">
      ${isEn() ? '' : `<span>${z.name}</span>`}
      <span class="pill pill-unlock">${ico('unlock', 12)}<span>${locField(z, 'unlock', 'unlock_en')}</span></span>
      <span class="pill pill-sector">${t('map_sector', { sec: z.sector })}</span>
    </div>
    <div class="loc-desc">${locField(z, 'desc', 'desc_en')}</div>
    ${spawnsHtml}
  `;
}

function openPokeFromMap(pid) {
  selectPokemon(pid, { skipHistory: true });
  switchView('dex');
}

function jumpToZone(zid) {
  switchView('map', { skipHistory: true });
  selectZone(zid);
  const z = ZONES.find(x => x.id === zid);
  if (z && map) {
    const lat = (100 - z.y) * (IMG_SIZE / 100);
    const lng = z.x * (IMG_SIZE / 100);
    map.setView([lat, lng], 1.25, { animate: true });
    document.querySelectorAll('.za-marker').forEach(x => x.classList.remove('match-pulse'));
    const el = document.getElementById('mk-' + zid);
    if (el) el.classList.add('match-pulse');
  }
}

/* ==================== POKEDEX ==================== */
function initDexControls() {
  populateTypeSelect('dexTypeFilter');
}

function toggleCaught(pid, ev) {
  ev.stopPropagation();
  if (MANUAL_CAUGHT.has(pid)) MANUAL_CAUGHT.delete(pid);
  else MANUAL_CAUGHT.add(pid);
  updateSpoilerBtn();
  saveCaught();
  renderDexList();
  if (selectedPokeId === pid) selectPokemon(pid);
  if (selectedZoneId) selectZone(selectedZoneId);
}

function renderDexList() {
  const q = document.getElementById('dexSearch').value.trim().toLowerCase();
  const tf = document.getElementById('dexTypeFilter').value;
  const sf = document.getElementById('dexStatusFilter').value;

  const filtered = POKEDEX.filter(p => {
    if (ANTI_SPOILER && !CAUGHT.has(p.id)) return false;
    const lnum = String(p.lumiose_id || '');
    const lpad = lnum.padStart(3, '0');
    if (q && !p.name.toLowerCase().includes(q) && !lnum.includes(q.replace(/^#/, '')) && !lpad.includes(q.replace(/^#/, ''))) return false;
    if (tf && !p.types.includes(tf)) return false;
    if (sf === 'fav' && !isFav(p.id)) return false;
    if (sf === 'caught' && !CAUGHT.has(p.id)) return false;
    if (sf === 'missing' && CAUGHT.has(p.id)) return false;
    if (sf === 'wild' && (!p.zones || p.zones.length === 0)) return false;
    return true;
  }).sort((a, b) => (a.lumiose_id || a.id) - (b.lumiose_id || b.id));

  document.getElementById('dexList').innerHTML = filtered.map(p => {
    const isC = CAUGHT.has(p.id);
    const isA = p.id === selectedPokeId;
    const isF = isFav(p.id);
    return `<div class="dex-card ${isA ? 'active' : ''} ${isC ? 'caught' : ''}" style="${isF ? 'border-color:rgba(217,180,74,0.45);' : ''}" onclick="selectPokemon(${p.id})">
      <span class="dex-num">${lumioseNumStr(p)}</span>
      <div style="position:absolute; top:6px; right:6px; display:flex; align-items:center; gap:2px;">
        ${favStarBtn(p.id, 14)}
        <button class="dex-caught-btn ${isC ? 'on' : ''}" style="position:static;" title="${isEn() ? 'Toggle caught' : 'Отметить пойманным'}" onclick="toggleCaught(${p.id}, event)">${ico(isC ? 'pokeball-caught' : 'pokeball', 15)}</button>
      </div>
      <img src="/static/pokemon/${p.id}.png" loading="lazy">
      <div class="dex-card-name">${p.name}</div>
      <div style="display:flex; gap:4px; flex-wrap:wrap; justify-content:center;">${p.types.map(typeBadge).join('')}</div>
    </div>`;
  }).join('');
}

function statColor(v) {
  if (v >= 120) return '#4cc38a';
  if (v >= 90) return '#7ca8c9';
  if (v >= 65) return '#d9b44a';
  return '#e5484d';
}

function classBadge(cls) {
  if (cls === 'physical') return `<span class="cls-badge cls-physical">${t('cls_phys')}</span>`;
  if (cls === 'special')  return `<span class="cls-badge cls-special">${t('cls_spec')}</span>`;
  return `<span class="cls-badge cls-status">${t('cls_stat')}</span>`;
}

function selectPokemon(pid, opts = {}) {
  let p = POKEDEX_BY_ID[pid];
  if (!p) return;
  if (ANTI_SPOILER && !CAUGHT.has(p.id)) {
    const firstCaught = POKEDEX.find(x => CAUGHT.has(x.id));
    if (firstCaught) {
      p = firstCaught;
      pid = firstCaught.id;
    } else {
      selectedPokeId = pid;
      renderDexList();
      document.getElementById('dexDetail').innerHTML = `<div class="card" style="padding:32px; text-align:center; color:var(--text-sec); font-size:14px;">${t('dex_spoiler_empty')}</div>`;
      return;
    }
  }
  const prevPid = selectedPokeId;
  selectedPokeId = pid;
  if (currentView === 'dex' && !opts.skipHistory && prevPid !== pid) {
    pushRoute('/dex/' + pid);
  }
  renderDexList();

  const isC = CAUGHT.has(p.id);
  const st = p.stats;
  const statRows = [['HP',st.hp],['ATK',st.atk],['DEF',st.def],['SPA',st.spa],['SPD',st.spd],['SPE',st.spe]].map(([lbl,val]) => `
    <div class="stat-row">
      <div class="stat-label">${lbl}</div>
      <div class="stat-val">${val}</div>
      <div class="stat-bar-bg"><div class="stat-bar-fill" style="width:${Math.min(100, val/180*100)}%; background:${statColor(val)};"></div></div>
    </div>
  `).join('') + `<div class="mono" style="margin-top:12px; font-size:12px; color:var(--text-sec); font-weight:500;">${t('dex_bst', { bst: st.bst })}</div>`;

  const evoHtml = (p.evo_chain || []).length > 1
    ? `<div class="evo-strip">` + p.evo_chain.map((step, idx) => {
        const isCur = step.id === p.id;
        const hideStep = ANTI_SPOILER && !CAUGHT.has(step.id);
        const canClick = !hideStep && !!POKEDEX_BY_ID[step.id];
        const prevStep = idx > 0 ? p.evo_chain[idx - 1] : null;
        const isBranch = idx > 0 && step.from && prevStep && step.from !== prevStep.name;
        const condTxt = locField(step, 'cond', 'cond_en');
        const arrowHtml = idx > 0
          ? (isBranch
              ? `<div class="evo-arrow" style="border-left:1px dashed rgba(250,204,21,0.45); padding-left:8px; margin-left:4px;">${t('dex_evo_from', { name: step.from })}<br>→ ${condTxt}</div>`
              : `<div class="evo-arrow">→<br>${condTxt}</div>`)
          : '';
        return `
        ${arrowHtml}
        <div class="evo-node" style="${isCur ? 'border-color:var(--accent); background:var(--panel2);' : ''}${canClick ? 'cursor:pointer;' : 'opacity:0.6; cursor:default;'}" onclick="${canClick ? `selectPokemon(${step.id})` : ''}">
          <img src="/static/pokemon/${step.id}.png" style="${hideStep ? 'filter:brightness(0); opacity:0.5;' : ''}">
          <span style="${hideStep ? 'color:var(--gold);' : ''}">${hideStep ? '???' : step.name}</span>
        </div>`;
      }).join('') + `</div>`
    : `<div style="font-size:13px; color:var(--muted);">${t('dex_no_evo')}</div>`;

  const def = calcDefense(p.types);
  const atkBlocks = p.types.map(at => {
    const s2 = TYPES.filter(dt => (TYPE_CHART[at]?.[dt] ?? 1) >= 2);
    const r05 = TYPES.filter(dt => { const m = TYPE_CHART[at]?.[dt] ?? 1; return m > 0 && m < 1; });
    const r0 = TYPES.filter(dt => (TYPE_CHART[at]?.[dt] ?? 1) === 0);
    return `<div style="margin-bottom:8px; padding:10px 12px; border-radius:8px; background:var(--bg-deep); border:1px solid var(--border);">
      <div style="margin-bottom:6px; font-size:12px; font-weight:500; color:var(--text);">${t('dex_atk_hdr', { badge: typeBadge(at) })}</div>
      <div style="margin-bottom:4px; font-size:12px;"><span style="color:var(--text-sec); font-weight:500;">${t('dex_atk_2x')}</span> ${s2.length ? s2.map(typeBadge).join(' ') : `<span style="color:var(--muted);">${t('dex_none')}</span>`}</div>
      ${r05.length ? `<div style="margin-bottom:${r0.length ? '4px' : '0'}; font-size:12px;"><span style="color:var(--text-sec); font-weight:500;">${t('dex_atk_05x')}</span> ${r05.map(typeBadge).join(' ')}</div>` : ''}
      ${r0.length ? `<div style="font-size:12px;"><span style="color:var(--text-sec); font-weight:500;">${t('dex_atk_0x')}</span> ${r0.map(typeBadge).join(' ')}</div>` : ''}
    </div>`;
  }).join('');

  // Recommend best coverage (3rd/4th move) types: close STAB immunities/resists & counter own weaknesses
  const already2x = new Set(TYPES.filter(dt => p.types.some(at => (TYPE_CHART[at]?.[dt] ?? 1) >= 2)));
  const stabImmune = new Set(TYPES.filter(dt => p.types.some(at => (TYPE_CHART[at]?.[dt] ?? 1) === 0)));
  const stabAllRes = new Set(TYPES.filter(dt => p.types.every(at => (TYPE_CHART[at]?.[dt] ?? 1) < 1)));
  const weak4Set = new Set(def[4]);
  const weak2Set = new Set(def[2]);
  const covCandidates = TYPES.filter(t => !p.types.includes(t)).map(cov => {
    let score = 0;
    const hits = [];
    const reasons = [];
    for (const dt of TYPES) {
      if ((TYPE_CHART[cov]?.[dt] ?? 1) >= 2) {
        let pts = 0;
        if (weak4Set.has(dt)) { pts += 4.5; reasons.push(dt); }
        else if (weak2Set.has(dt)) { pts += 2.5; reasons.push(dt); }
        if (stabImmune.has(dt)) { pts += 3.5; if (!reasons.includes(dt)) reasons.push(dt); }
        if (stabAllRes.has(dt)) { pts += 3.0; if (!reasons.includes(dt)) reasons.push(dt); }
        if (!already2x.has(dt)) { pts += 1.0; hits.push(dt); }
        score += pts;
      }
    }
    const showTargets = [...new Set([...reasons, ...hits])].slice(0, 5);
    return { cov, score, showTargets, hitsWeak: reasons.some(r => weak4Set.has(r) || weak2Set.has(r)), hitsImm: reasons.some(r => stabImmune.has(r)) };
  }).filter(x => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 3);

  const covHtml = covCandidates.length ? `
    <div style="margin-top:8px; padding:10px 12px; border-radius:8px; background:var(--bg-deep); border:1px solid rgba(52,199,156,0.28);">
      <div style="font-size:12px; font-weight:500; color:var(--accent); margin-bottom:8px;">${t('dex_cov_hdr')}</div>
      ${covCandidates.map(c => {
        const tag = c.hitsImm ? t('dex_cov_imm') : (c.hitsWeak ? t('dex_cov_weak') : t('dex_cov_new'));
        return `<div style="display:flex; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:6px; font-size:12px;">
          ${typeBadge(c.cov)} <span class="mono" style="color:var(--muted);">×2</span> ${c.showTargets.map(typeBadge).join(' ')} <span style="color:var(--muted); font-size:11px;">(${tag})</span>
        </div>`;
      }).join('')}
    </div>` : '';

  const effHtml = `
    ${def[4].length ? `<div style="margin-bottom:6px; font-size:13px;"><span class="mono" style="color:var(--red); font-weight:500;">${t('dex_def_4x')}</span> ${def[4].map(typeBadge).join(' ')}</div>` : ''}
    ${def[2].length ? `<div style="margin-bottom:6px; font-size:13px;"><span class="mono" style="color:#f59e0b; font-weight:500;">${t('dex_def_2x')}</span> ${def[2].map(typeBadge).join(' ')}</div>` : ''}
    ${def[0.5].length ? `<div style="margin-bottom:6px; font-size:13px;"><span class="mono" style="color:var(--emerald); font-weight:500;">${t('dex_def_05x')}</span> ${def[0.5].map(typeBadge).join(' ')}</div>` : ''}
    ${def[0.25].length ? `<div style="margin-bottom:6px; font-size:13px;"><span class="mono" style="color:var(--cyan); font-weight:500;">${t('dex_def_025x')}</span> ${def[0.25].map(typeBadge).join(' ')}</div>` : ''}
    ${def[0].length ? `<div style="margin-bottom:6px; font-size:13px;"><span class="mono" style="color:var(--purple); font-weight:500;">${t('dex_def_0x')}</span> ${def[0].map(typeBadge).join(' ')}</div>` : ''}
    <div style="margin-top:12px; padding-top:12px; border-top:1px solid var(--border);">
      ${atkBlocks}
      ${covHtml}
    </div>
  `;

  const locHtml = p.zones && p.zones.length
    ? `<div class="loc-btn-list">` + p.zones.map(z => {
        const zObj = ZONES.find(x => x.id === z.zone_id);
        const zLabel = zObj ? locField(zObj, 'name_ru', 'name') : z.zone_name;
        const noteMap = { 'День': 'Day', 'Ночь': 'Night', 'Солнце/День': 'Sun/Day' };
        const zNote = isEn() ? (noteMap[z.note] || z.note) : z.note;
        return `<button class="loc-jump-btn" onclick="jumpToZone('${z.zone_id}')">${ico('map-pin', 14)}<span>${zLabel}${zNote ? ` <span style="color:var(--muted)">(${zNote})</span>` : ''}</span></button>`;
      }).join('') + `</div>`
    : `<div style="font-size:13px; color:var(--muted);">${t('dex_no_wild')}</div>`;

  // Owned instances of this Pokémon in Party & Pokebox
  let ownedCardHtml = '';
  if (SAVE_DATA && SAVE_DATA.ok) {
    const allOwned = getAllOwnedMons();
    const myMons = allOwned
      .filter(m => m.id === p.id)
      .sort((a, b) => {
        const aParty = a.source === 'party' ? 0 : 1;
        const bParty = b.source === 'party' ? 0 : 1;
        if (aParty !== bParty) return aParty - bParty;
        const fc = favRankMon(a) - favRankMon(b);
        if (fc !== 0) return fc;
        const aSp = (a.shiny ? 2 : 0) + (a.alpha ? 1 : 0);
        const bSp = (b.shiny ? 2 : 0) + (b.alpha ? 1 : 0);
        if (bSp !== aSp) return bSp - aSp;
        return b.iv_sum - a.iv_sum || b.level - a.level;
      });

    const myCardsHtml = myMons.length
      ? `<div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(265px, 1fr)); gap:10px;">` + myMons.map(m => {
          const pct = Math.round((m.iv_sum / 186) * 100);
          const isParty = m.source === 'party';
          const fav = isFavMon(m);
          const locPill = isParty
            ? `<span class="pill" style="background:rgba(52,199,156,0.12);color:var(--accent);border:1px solid rgba(52,199,156,0.3);">${t('loc_party_short')}</span>`
            : `<span class="pill mono" style="background:var(--panel2);color:var(--text-sec);border:1px solid var(--border);">${t('loc_box_slot', { b: m.box_num || '?', p: m.box_pos || '?' })}</span>`;
          const badges = (m.alpha ? '<span class="pill" style="background:rgba(229,72,77,0.14);color:#f28b8e;border:1px solid rgba(229,72,77,0.32);">Alpha</span>' : '')
            + (m.shiny ? '<span class="pill" style="background:rgba(217,180,74,0.14);color:var(--gold);border:1px solid rgba(217,180,74,0.32);">Shiny</span>' : '');
          const natMeta = formatNatureHtml(m);
          const ivPills = IV_KEYS.map(([lbl, k]) => {
            const v = m.ivs?.[k] ?? 0;
            return `<span class="mono" style="background:var(--panel); border:1px solid var(--border); border-radius:4px; padding:2px 5px; font-size:11px; white-space:nowrap;">
              <span style="color:var(--muted);">${lbl}</span> <b style="color:${ivColor(v)}; font-weight:500;">${v}</b>
            </span>`;
          }).join('');
          const borderStyle = fav
            ? 'border:1px solid rgba(217,180,74,0.45); background:var(--bg-deep);'
            : (isParty ? 'border:1px solid rgba(52,199,156,0.35); background:var(--bg-deep);' : 'border:1px solid var(--border); background:var(--bg-deep);');
          return `<div style="${borderStyle} border-radius:8px; padding:10px 12px; display:flex; flex-direction:column; gap:6px;">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap;">
              <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                ${favMonStarBtn(m, 14)}
                ${locPill}
                ${badges}
              </div>
              <span class="mono" style="background:var(--panel2); border:1px solid var(--border); color:var(--text); padding:2px 8px; border-radius:4px; font-size:11px; font-weight:500;">Lv.${m.level}</span>
            </div>
            <div style="font-size:12px; color:var(--text-sec); display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap;">
              <span>${natMeta}</span>
              <span class="mono" style="font-size:12px; color:${pct >= 75 ? 'var(--emerald)' : 'var(--text)'}; font-weight:500;">IV ${m.iv_sum}/186 (${pct}%)</span>
            </div>
            <div style="display:flex; flex-wrap:wrap; gap:4px;">${ivPills}</div>
          </div>`;
        }).join('') + `</div>`
      : `<div style="font-size:12.5px; color:var(--muted);">${t('dex_no_owned', { name: p.name })}</div>`;

    // Also show if user owns other stages in the same evolution chain
    const chainOthers = (p.evo_chain || [])
      .filter(step => step.id !== p.id)
      .map(step => ({ step, cnt: allOwned.filter(m => m.id === step.id).length }))
      .filter(x => x.cnt > 0);
    const chainNote = chainOthers.length
      ? `<div style="margin-top:9px; padding-top:8px; border-top:1px solid rgba(148,163,184,0.14); font-size:12px; color:var(--muted); display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
          <span>${t('dex_other_stages')}</span>
          ${chainOthers.map(x => `<button onclick="selectPokemon(${x.step.id})" style="background:rgba(30,41,59,0.9); border:1px solid rgba(56,189,248,0.35); color:#e2e8f0; border-radius:8px; padding:3px 8px; font-size:12px; font-weight:700; cursor:pointer;">${x.step.name} ×${x.cnt}</button>`).join('')}
        </div>`
      : '';

    const partyCnt = myMons.filter(m => m.source === 'party').length;
    const boxCnt = myMons.length - partyCnt;
    const countLabel = myMons.length
      ? `(${myMons.length}${partyCnt ? ` • ${t('dex_in_party', { n: partyCnt })}` : ''}${boxCnt ? ` • ${t('dex_in_box', { n: boxCnt })}` : ''})`
      : '(0)';

    ownedCardHtml = `
      <div class="card" style="margin-bottom:16px;">
        <h3>${t('dex_my_instances')} <span style="color:var(--cyan); font-weight:700; text-transform:none;">${countLabel}</span></h3>
        ${myCardsHtml}
        ${chainNote}
      </div>`;
  }

  // Combine own level-up moves + inherited moves from pre-evolutions!
  const ownMoveSet = new Set((p.moves_lv || []).map(m => m.move));
  const inheritedMoves = [];
  const ancestorIds = getLineageIds(p).slice(1);
  for (const aid of ancestorIds) {
    const anc = POKEDEX_BY_ID[aid];
    if (!anc || !anc.moves_lv) continue;
    for (const m of anc.moves_lv) {
      if (!ownMoveSet.has(m.move)) {
        ownMoveSet.add(m.move);
        inheritedMoves.push({ ...m, _from: anc.name });
      }
    }
  }
  const allMoves = [...(p.moves_lv || []), ...inheritedMoves];

  const lvMovesHtml = allMoves.map(m => {
    const info = MOVES[m.move] || { name: m.move, type: 'normal', power: '-', accuracy: '-', class: 'status' };
    const isStab = info.class !== 'status' && p.types.includes(info.type);
    const fromTag = m._from
      ? `<span style="display:inline-block; margin-left:6px; padding:1px 6px; border-radius:6px; font-size:10px; font-weight:800; background:rgba(255,216,77,0.14); color:var(--gold); border:1px solid rgba(255,216,77,0.35);">${t('dex_from_anc', { name: m._from })}</span>`
      : '';
    return `<tr${m._from ? ' style="background:rgba(255,216,77,0.03);"' : ''}>
      <td><b>${m.level === 0 ? t('dex_start_lv') : 'Lv.' + m.level}</b></td>
      <td><b>${info.name}</b>${isStab ? '<span class="stab-badge">STAB ×1.5</span>' : ''}${fromTag}</td>
      <td>${typeBadge(info.type)}</td>
      <td>${classBadge(info.class)}</td>
      <td><b>${info.power ?? '—'}</b></td>
      <td>${info.accuracy ? info.accuracy + '%' : '—'}</td>
    </tr>`;
  }).join('');

  document.getElementById('dexDetail').innerHTML = `
    <div class="dex-hero" data-type="${(p.types && p.types[0]) || 'normal'}">
      <img src="/static/pokemon/${p.id}.png">
      <div style="flex:1; min-width:240px;">
        <h1><span class="id-tag">${lumioseNumStr(p)}</span> ${p.name}
          <button class="chip ${isC ? 'active' : ''}" onclick="toggleCaught(${p.id}, event)" style="margin-left:auto;">
            ${ico(isC ? 'pokeball-caught' : 'pokeball', 15)}<span>${isC ? t('dex_caught_yes') : t('dex_caught_no')}</span>
          </button>
        </h1>
        <div style="display:flex; align-items:center; flex-wrap:wrap; gap:8px; margin-top:8px;">
          ${p.types.map(typeBadge).join('')}
          <span style="color:var(--muted); font-size:13px; white-space:nowrap;">${locField(p, 'genus', 'genus_en')} • ${t('dex_hw', { h: p.height, w: p.weight })}</span>
        </div>
        <div class="dex-flavor">${locField(p, 'flavor', 'flavor_en')}</div>
      </div>
    </div>

    <div class="dex-grid-2">
      <div class="card"><h3>${t('dex_sec_stats')}</h3>${statRows}</div>
      <div class="card"><h3>${t('dex_sec_eff')}</h3>${effHtml}</div>
    </div>

    ${ownedCardHtml}

    <div class="dex-grid-2">
      <div class="card"><h3>${t('dex_sec_evo')}</h3>${evoHtml}</div>
      <div class="card"><h3>${t('dex_sec_loc')}</h3>${locHtml}</div>
    </div>

    <div class="card">
      <h3>${t('dex_sec_moves')}</h3>
      <table class="moves-tbl">
        <thead><tr><th>${t('dex_th_lv')}</th><th>${t('dex_th_move')}</th><th>${t('dex_th_type')}</th><th>${t('dex_th_cls')}</th><th>${t('dex_th_pow')}</th><th>${t('dex_th_acc')}</th></tr></thead>
        <tbody>${lvMovesHtml || `<tr><td colspan="6" style="color:var(--muted)">${t('dex_no_moves')}</td></tr>`}</tbody>
      </table>
    </div>
  `;
}

/* ==================== MEGAS ==================== */
function renderMegas() {
  const ownedMegaStones = getOwnedMegaStones();
  const hasSave = Boolean(SAVE_DATA && SAVE_DATA.ok);
  const ownedSpecies = new Set(getAllOwnedMons().map(m => m.id));
  const inSave = (id) => ownedSpecies.has(id) || CAUGHT.has(id);

  const needStoneCnt = hasSave
    ? MEGAS.filter(m => inSave(m.id) && !hasMegaStone(m.stone, ownedMegaStones)).length
    : 0;
  const navBadge = document.getElementById('megaNeedBadge');
  if (navBadge) navBadge.textContent = needStoneCnt ? `(${needStoneCnt})` : '';

  const q = (document.getElementById('megaSearch')?.value || '').trim().toLowerCase();
  const shopF = document.getElementById('megaShopFilter')?.value || '';

  const list = MEGAS.filter(m => {
    if (hasSave && !inSave(m.id)) return false;
    const hasStone = hasMegaStone(m.stone, ownedMegaStones);
    if (q) {
      if (ANTI_SPOILER && !hasStone) return false;
      const hay = `${m.name} ${m.stone} ${m.stone_loc || ''} ${m.stone_loc_en || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (shopF) {
      const loc = (m.stone_loc || '').toLowerCase();
      if (shopF === 'emporium' && !loc.includes('stone emporium')) return false;
      if (shopF === 'quasartico' && !loc.includes('quasartico')) return false;
      if (shopF === 'rogue' && !loc.includes('rogue') && !loc.includes('сюжет')) return false;
    }
    return true;
  }).sort((a, b) => {
    const aHas = hasMegaStone(a.stone, ownedMegaStones) ? 1 : 0;
    const bHas = hasMegaStone(b.stone, ownedMegaStones) ? 1 : 0;
    return aHas - bHas;
  });

  document.getElementById('megaGrid').innerHTML = list.map(m => {
    const isNew = m.tag.includes('NEW');
    const isC = CAUGHT.has(m.id);
    const hasStone = m.stone && hasMegaStone(m.stone, ownedMegaStones);
    const hide = ANTI_SPOILER && !hasStone;
    const stoneLoc = locField(m, 'stone_loc', 'stone_loc_en');
    if (hide) {
      return `<div class="mega-card" style="cursor:default; opacity:0.86;">
        <img src="/static/pokemon/${m.id}.png" loading="lazy" style="filter:brightness(0); opacity:0.5;">
        <div style="flex:1;">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap; margin-bottom:4px;">
            <span class="mega-tag ${isNew ? '' : 'classic'}" style="margin-bottom:0;">${m.tag}</span>
            ${isC ? `<span style="font-size:11px; font-weight:500; color:var(--accent);">${t('megas_caught')}</span>` : ''}
          </div>
          <div style="font-size:16px; font-weight:500; color:var(--gold); margin-bottom:4px;">${t('megas_mystery')}</div>
          ${stoneLoc ? `<div style="font-size:12px; color:var(--text-sec);">${stoneLoc}</div>` : ''}
        </div>
      </div>`;
    }
    return `<div class="mega-card poke-card" data-type="${(m.types && m.types[0]) || 'normal'}" onclick="${m.id ? `openPokeFromMap(${m.id})` : ''}" style="${isC ? 'border-color:rgba(52,199,156,0.35);' : ''}">
      <img src="/static/pokemon/${m.id}.png" loading="lazy">
      <div style="flex:1; min-width:0;">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap; margin-bottom:4px;">
          <span class="mega-tag ${isNew ? '' : 'classic'}" style="margin-bottom:0;">${m.tag}</span>
          <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
            ${hasStone ? `<span style="font-size:11px; font-weight:500; color:var(--purple); background:rgba(176,143,216,0.14); border:1px solid rgba(176,143,216,0.3); padding:1px 6px; border-radius:4px;">${t('megas_stone_owned')}</span>` : ''}
            ${isC ? `<span style="font-size:11px; font-weight:500; color:var(--accent);">${t('megas_caught')}</span>` : ''}
          </div>
        </div>
        <div style="font-size:15px; font-weight:500; color:var(--text); margin-bottom:6px;">${m.name}</div>
        <div style="display:flex; gap:4px; margin-bottom:6px; flex-wrap:wrap;">${m.types.map(typeBadge).join('')}</div>
        <div style="font-size:12px; color:var(--text-sec); font-weight:500; margin-bottom:2px;">${m.stone}</div>
        ${stoneLoc ? `<div style="font-size:12px; color:var(--muted);">${stoneLoc}</div>` : ''}
      </div>
    </div>`;
  }).join('') || `<div class="card" style="color:var(--muted);">${t('megas_empty')}</div>`;
}

/* ==================== TYPE CALC ==================== */
function initTypeCalc() {
  const picker = document.getElementById('calcTypePicker');
  picker.innerHTML = TYPES.map(t =>
    `<button class="type-pick-btn t-${t}" data-t="${t}" onclick="toggleCalcType('${t}')">${t}</button>`
  ).join('');
  renderCalc();
  renderTypeMatrix();
}

const TYPE_SHORT = {
  normal:'NOR', fire:'FIR', water:'WAT', electric:'ELE', grass:'GRA', ice:'ICE',
  fighting:'FIG', poison:'POI', ground:'GRO', flying:'FLY', psychic:'PSY', bug:'BUG',
  rock:'ROC', ghost:'GHO', dragon:'DRA', dark:'DAR', steel:'STE', fairy:'FAI'
};

function renderTypeMatrix() {
  const wrap = document.getElementById('typeMatrixWrap');
  if (!wrap) return;
  const headCols = TYPES.map((dt, ci) =>
    `<th class="tc-col-hdr t-${dt}" data-c="${ci}" title="${t('calc_col_tip', { type: dt.toUpperCase() })}" onclick="toggleCalcType('${dt}')">${TYPE_SHORT[dt] || dt.slice(0,3)}</th>`
  ).join('');
  const bodyRows = TYPES.map((at, ri) => {
    const cells = TYPES.map((dt, ci) => {
      const m = TYPE_CHART[at]?.[dt] ?? 1;
      const cls = m === 2 ? 'tc-2' : (m === 0.5 ? 'tc-05' : (m === 0 ? 'tc-0' : ''));
      const txt = m === 2 ? '×2' : (m === 0.5 ? '½' : (m === 0 ? '×0' : '·'));
      const effTip = m === 2 ? t('calc_tip_2') : (m === 0.5 ? t('calc_tip_05') : (m === 0 ? t('calc_tip_0') : t('calc_tip_1')));
      const tip = `${at.toUpperCase()} → ${dt.toUpperCase()}: ${effTip}`;
      return `<td class="tc-cell ${cls}" data-r="${ri}" data-c="${ci}" title="${tip}">${txt}</td>`;
    }).join('');
    return `<tr><th class="tc-row-hdr" data-r="${ri}">${typeBadge(at)}</th>${cells}</tr>`;
  }).join('');

  wrap.innerHTML = `<table class="tc-table" id="typeMatrixTable">
    <thead><tr><th style="font-size:10px; color:var(--muted); text-align:left; padding:4px 8px;">ATK ↘ / DEF →</th>${headCols}</tr></thead>
    <tbody>${bodyRows}</tbody>
  </table>`;

  const tbl = document.getElementById('typeMatrixTable');
  if (tbl) {
    let lastCells = [];
    const clearHl = () => { lastCells.forEach(el => el.classList.remove('tc-hl')); lastCells = []; };
    tbl.addEventListener('mouseover', (e) => {
      const td = e.target.closest('td.tc-cell');
      if (!td) return;
      clearHl();
      const r = td.dataset.r, c = td.dataset.c;
      lastCells = [...tbl.querySelectorAll(`[data-r="${r}"], [data-c="${c}"]`)];
      lastCells.forEach(el => el.classList.add('tc-hl'));
    });
    tbl.addEventListener('mouseleave', clearHl);
  }
}

function toggleCalcType(t) {
  const idx = calcSelected.indexOf(t);
  if (idx >= 0) { if (calcSelected.length > 1) calcSelected.splice(idx, 1); }
  else { if (calcSelected.length >= 2) calcSelected.shift(); calcSelected.push(t); }
  renderCalc();
}

function renderCalc() {
  document.querySelectorAll('.type-pick-btn').forEach(b => b.classList.toggle('selected', calcSelected.includes(b.dataset.t)));
  document.getElementById('calcSelectedInfo').innerHTML = `${t('calc_def_type')} ` + calcSelected.map(typeBadge).join(' + ');
  const eff = calcDefense(calcSelected);
  const groups = [
    { key: 4, title: t('calc_4x'), color: '#f43f5e' },
    { key: 2, title: t('calc_2x'), color: '#fb923c' },
    { key: 0.5, title: t('calc_05x'), color: '#34d399' },
    { key: 0.25, title: t('calc_025x'), color: '#22d3ee' },
    { key: 0, title: t('calc_0x'), color: '#c084fc' },
  ];
  document.getElementById('calcResults').innerHTML = groups.map(g => `
    <div class="eff-box">
      <h4 style="color:${g.color}">${g.title}</h4>
      <div class="eff-list">${eff[g.key].length ? eff[g.key].map(typeBadge).join('') : `<span style="color:var(--muted); font-size:12.5px;">${t('calc_none')}</span>`}</div>
    </div>
  `).join('');
  renderCalcCounters(calcSelected);
}

function renderCalcCounters(defTypes) {
  const wrap = document.getElementById('calcMyCounters');
  if (!wrap) return;
  if (!SAVE_DATA || !SAVE_DATA.ok) {
    wrap.innerHTML = '';
    return;
  }
  const allOwned = getAllOwnedMons();
  if (!allOwned.length) {
    wrap.innerHTML = '';
    return;
  }

  // Pick best instance per species (Party > higher level > higher IV)
  const bestBySpecies = new Map();
  for (const m of allOwned) {
    const prev = bestBySpecies.get(m.id);
    if (
      !prev ||
      (m.source === 'party' && prev.source !== 'party') ||
      (m.source === prev.source && (m.level > prev.level || (m.level === prev.level && m.iv_sum > prev.iv_sum)))
    ) {
      bestBySpecies.set(m.id, m);
    }
  }

  const scored = [];
  for (const m of bestBySpecies.values()) {
    const myTypes = m.types || POKEDEX_BY_ID[m.id]?.types || [];
    if (!myTypes.length) continue;
    // Best STAB offensive multiplier against enemy defTypes
    let bestOff = 0;
    let bestAtkType = null;
    for (const atk of myTypes) {
      let mult = 1;
      for (const dt of defTypes) {
        const v = TYPE_CHART[atk]?.[dt];
        if (v !== undefined) mult *= v;
      }
      if (mult > bestOff) {
        bestOff = mult;
        bestAtkType = atk;
      }
    }
    if (bestOff < 2) continue;

    // Worst incoming multiplier from enemy STAB types
    let worstIn = 0;
    for (const enemyAtk of defTypes) {
      let mult = 1;
      for (const myDef of myTypes) {
        const v = TYPE_CHART[enemyAtk]?.[myDef];
        if (v !== undefined) mult *= v;
      }
      if (mult > worstIn) worstIn = mult;
    }
    const safeScore = worstIn <= 0.5 ? 2 : (worstIn <= 1 ? 1 : 0);
    scored.push({ m, myTypes, bestOff, bestAtkType, worstIn, safeScore });
  }

  scored.sort((a, b) =>
    b.bestOff - a.bestOff ||
    b.safeScore - a.safeScore ||
    (a.m.source === 'party' ? 0 : 1) - (b.m.source === 'party' ? 0 : 1) ||
    b.m.level - a.m.level ||
    b.m.iv_sum - a.m.iv_sum
  );
  const top = scored.slice(0, 12);

  if (!top.length) {
    wrap.innerHTML = `<div class="card" style="color:var(--muted); font-size:13px;">${t('calc_no_counters', { types: defTypes.map(typeBadge).join(' + ') })}</div>`;
    return;
  }

  const cardsHtml = top.map(({ m, myTypes, bestOff, bestAtkType, worstIn }) => {
    const isParty = m.source === 'party';
    const locPill = isParty
      ? `<span style="background:rgba(52,199,156,0.12); color:var(--accent); border:1px solid rgba(52,199,156,0.3); border-radius:4px; padding:1px 6px; font-size:11px; font-weight:500;">${t('loc_party_short')}</span>`
      : `<span class="mono" style="background:var(--panel2); color:var(--text-sec); border:1px solid var(--border); border-radius:4px; padding:1px 6px; font-size:11px; font-weight:500;">${t('loc_box_slot', { b: m.box_num || '?', p: m.box_pos || '?' })}</span>`;
    const offPill = bestOff >= 4
      ? `<span class="mono" style="background:rgba(229,72,77,0.14); color:#f28b8e; border:1px solid rgba(229,72,77,0.32); border-radius:4px; padding:1px 6px; font-size:11px; font-weight:500;">×4 ${bestAtkType}</span>`
      : `<span class="mono" style="background:rgba(52,199,156,0.14); color:var(--accent); border:1px solid rgba(52,199,156,0.32); border-radius:4px; padding:1px 6px; font-size:11px; font-weight:500;">×2 ${bestAtkType}</span>`;
    const defNote = worstIn === 0
      ? `<span style="color:var(--purple); font-size:11px; font-weight:500;">${t('calc_immune')}</span>`
      : (worstIn <= 0.5
          ? `<span style="color:var(--emerald); font-size:11px; font-weight:500;">${t('calc_resist')}</span>`
          : (worstIn >= 2
              ? `<span style="color:#f59e0b; font-size:11px; font-weight:500;">${t('calc_takes', { m: worstIn })}</span>`
              : `<span style="color:var(--muted); font-size:11px;">${t('calc_neutral_def')}</span>`));
    return `<div class="card poke-card" data-type="${myTypes[0] || 'normal'}" onclick="${POKEDEX_BY_ID[m.id] ? `openPokeFromMap(${m.id})` : ''}" style="cursor:pointer; padding:12px; display:flex; align-items:center; gap:12px;">
      <img src="/static/pokemon/${m.id}.png" loading="lazy" style="width:48px; height:48px; object-fit:contain; flex-shrink:0;">
      <div style="flex:1; min-width:0;">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
          <span style="font-size:14px; font-weight:500; color:var(--text); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${m.name}</span>
          <span class="mono" style="font-size:11px; font-weight:500; color:var(--text-sec); flex-shrink:0;">Lv.${m.level}</span>
        </div>
        <div style="display:flex; flex-wrap:wrap; gap:4px; margin:4px 0;">${offPill} ${locPill}</div>
        <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
          <div style="display:flex; gap:4px; flex-wrap:wrap;">${myTypes.map(typeBadge).join('')}</div>
          ${defNote}
        </div>
      </div>
    </div>`;
  }).join('');

  wrap.innerHTML = `<div class="card">
    <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px; margin-bottom:12px;">
      <h3 style="margin:0;">${t('calc_counters_hdr', { n: scored.length })}</h3>
      <span style="font-size:12px; color:var(--muted);">${t('calc_counters_sub', { n: top.length })}</span>
    </div>
    <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(275px, 1fr)); gap:10px;">${cardsHtml}</div>
  </div>`;
}

init();
