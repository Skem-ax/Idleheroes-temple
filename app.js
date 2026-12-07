// --- APPLICATION STATE ---
const STORAGE_KEYS = [
  'ih_destiny_temple_v10',
  'ih_destiny_temple_v9',
  'ih_destiny_temple_v8',
  'ih_destiny_temple_v7',
  'ih_destiny_temple_v6'
];

const stateLists = {
  nonTrans: [],
  infusion: [],
  partialCore: []
};
let customChests = [];

// --- UTILITIES ---
const $ = id => document.getElementById(id);

function parseNum(val) {
  if (val === null || val === undefined) return 0;
  let s = String(val).trim().toLowerCase();
  if (!s) return 0;

  let mult = 1;
  if (s.endsWith('b')) { mult = 1e9; s = s.slice(0, -1); }
  else if (s.endsWith('m')) { mult = 1e6; s = s.slice(0, -1); }
  else if (s.endsWith('k')) { mult = 1e3; s = s.slice(0, -1); }

  const parts = s.split(',');
  if (parts.length === 2 && !s.includes('.') && parts[1].length !== 3) {
    s = parts[0] + '.' + parts[1];
  } else {
    s = s.replace(/,/g, '');
  }

  const n = parseFloat(s);
  return isNaN(n) ? 0 : Math.max(0, n * mult);
}

const getNum = id => parseNum($(id)?.value);
const fmt = n => Math.round(n).toLocaleString('en-US');
const fmtDec = (n, d = 2) =>
  Math.abs(n - Math.round(n)) < 1e-6 ? fmt(n) : Number(n.toFixed(d)).toLocaleString('en-US');
const fmtShort = n => {
  const a = Math.abs(n);
  if (a >= 1e9) return (n / 1e9).toFixed(2) + 'B';
  if (a >= 1e6) return (n / 1e6).toFixed(2) + 'M';
  if (a >= 1e3) return (n / 1e3).toFixed(1) + 'K';
  return fmtDec(n, 1);
};
const escHtml = s => String(s).replace(/[&<>"']/g, m => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[m]));

function imgFallback(img, text) {
  img.onerror = null;
  img.src = `https://placehold.co/32x32/142236/e0c777?text=${encodeURIComponent(text || 'IH')}`;
}

function adjustInput(id, delta) {
  const el = $(id);
  if (!el) return;
  el.value = Math.max(0, (parseInt(el.value) || 0) + delta);
  saveAndCalc();
}

function openModal(id) {
  $(id)?.classList.remove('hidden');
  document.body.classList.add('overflow-hidden');
}

function closeModal(id) {
  $(id)?.classList.add('hidden');
  if (!document.querySelector('.modal-backdrop:not(.hidden)')) {
    document.body.classList.remove('overflow-hidden');
  }
}

function toggleMobileResults() {
  $('step5')?.classList.toggle('drawer-open');
}

// --- INFUSION REFUND LOGIC ---
function getSingleInfusionRefund(lvl) {
  const L = Math.max(1, Math.min(75, parseInt(lvl) || 1));
  const lvls16to40 = Math.max(0, Math.min(L, 40) - 15);
  const lvls41to75 = Math.max(0, L - 40);

  const cores = [56, 61, 66, 71].filter(m => L >= m).length;
  const res = {
    stellars: (lvls16to40 + lvls41to75) * 300000,
    cot: lvls16to40 * 300000,
    essences: lvls41to75 * 38000,
    cores
  };

  Object.entries(INFUSION_SUB_LEVELS).forEach(([branch, lvls]) => {
    res[branch] = lvls.filter(m => L >= m).length * 25800;
  });
  return res;
}

// --- EVENT PICK SMART OPTIMIZER ---
const SUB_META = [
  { key: 'Active', deficitKey: 'subActive', c: 'blue' },
  { key: 'P1',     deficitKey: 'subP1',     c: 'amber' },
  { key: 'P2',     deficitKey: 'subP2',     c: 'violet' },
  { key: 'P3',     deficitKey: 'subP3',     c: 'rose' }
];

const expandSubOpts = amt => SUB_META.map(s => ({ ...s, amount: amt }));

function allocateChestType(count, opts, deficits) {
  let rem = Math.floor(count);
  const picks = { saved: 0 };
  const added = {};
  opts.forEach(o => { picks[o.key] = 0; added[o.deficitKey] = 0; });

  const isSub = dk => dk.startsWith('sub');
  const getSubDef = () =>
    (deficits.subActive || 0) + (deficits.subP1 || 0) + (deficits.subP2 || 0) + (deficits.subP3 || 0);

  // Exclude Essence or any option without an Event Pick benchmark
  const validOpts = opts.filter(o => {
    const unit = isSub(o.deficitKey) ? EVENT_PICK.sub : EVENT_PICK[o.deficitKey];
    return unit > 0 && o.amount > 0;
  });

  while (rem > 0) {
    const totalSubDef = getSubDef();
    const active = validOpts
      .filter(o => (deficits[o.deficitKey] || 0) > 1e-9)
      .map(o => {
        const sub = isSub(o.deficitKey);
        const unit = sub ? EVENT_PICK.sub : EVENT_PICK[o.deficitKey];
        return {
          ...o,
          sub,
          pickValue: o.amount / unit,
          missingPicks: (sub ? totalSubDef : deficits[o.deficitKey]) / unit,
          ownDeficit: deficits[o.deficitKey]
        };
      })
      .sort((a, b) => {
        // 1. Highest Event Pick exchange rate ("most worth")
        if (Math.abs(b.pickValue - a.pickValue) > 1e-9) return b.pickValue - a.pickValue;
        // 2. Most Event Picks missing ("what we are missing", with all 4 sub branches grouped)
        if (Math.abs(b.missingPicks - a.missingPicks) > 1e-9) return b.missingPicks - a.missingPicks;
        // 3. Within Sublimation branches, pick the branch with the largest individual gap
        return b.ownDeficit - a.ownDeficit;
      });

    if (!active.length) {
      picks.saved += rem;
      break;
    }

    const best = active[0];
    let step = Math.min(rem, Math.max(1, Math.ceil(best.ownDeficit / best.amount)));

    // Cap step so we never overshoot any same-value competitor
    if (active.length > 1 && Math.abs(best.pickValue - active[1].pickValue) <= 1e-9) {
      let minGap = Infinity;
      for (let i = 1; i < active.length; i++) {
        const other = active[i];
        if (Math.abs(best.pickValue - other.pickValue) > 1e-9) break;
        const g = (best.sub && other.sub)
          ? Math.floor((best.ownDeficit - other.ownDeficit) / best.amount)
          : Math.floor((best.missingPicks - other.missingPicks) / best.pickValue);
        if (g < minGap) minGap = g;
      }
      step = minGap >= 1
        ? Math.min(step, minGap)
        : (rem > 2000 ? Math.min(step, Math.max(1, Math.floor(rem / 500))) : 1);
    }

    picks[best.key] += step;
    const gain = step * best.amount;
    added[best.deficitKey] += gain;
    deficits[best.deficitKey] = Math.max(0, deficits[best.deficitKey] - gain);
    rem -= step;
  }

  return { picks, added };
}

function formatPickBadges(opts, res, labelFn) {
  const badges = [];
  opts.forEach(o => {
    if (res.picks[o.key] > 0) {
      const val = res.added[o.deficitKey];
      const gain = o.deficitKey === 'cores' ? `${fmtDec(val)} Cores`
        : o.deficitKey === 'auroraGems' ? `${fmtDec(val)} Gems`
        : fmtShort(val);
      const text = labelFn ? labelFn(o, res.picks[o.key], gain) : `${fmt(res.picks[o.key])}× ${o.key} (+${gain})`;
      badges.push(`<span class="px-1.5 py-0.5 rounded bg-${o.c}-500/20 border border-${o.c}-500/40 text-${o.c}-300 text-[10px] font-mono">${text}</span>`);
    }
  });
  if (res.picks.saved > 0) {
    badges.push(`<span class="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300 text-[10px] font-mono">${fmt(res.picks.saved)}× Save</span>`);
  }
  return badges;
}

function processChests(id, rawOpts, defs, chestAdded) {
  const count = getNum('chest_' + id);
  const opts = [];
  rawOpts.forEach(o => {
    if (typeof o === 'string' && o.startsWith('SUB_')) opts.push(...expandSubOpts(parseInt(o.split('_')[1])));
    else if (o && o.deficitKey !== 'essences') opts.push(o);
  });

  const res = allocateChestType(count, opts, defs);
  Object.keys(res.added).forEach(k => chestAdded[k] = (chestAdded[k] || 0) + res.added[k]);

  const badges = formatPickBadges(opts, res);
  const planEl = $('plan_' + id);
  if (planEl) {
    planEl.innerHTML = count
      ? `<div class="flex flex-wrap gap-1 mt-1">${badges.join('')}</div>`
      : `<span class="text-slate-500 text-[11px]">Enter quantity</span>`;
  }
  return { count, badges };
}

// --- CONSOLIDATED LIST MANAGER (Non-Trans, Infusions, Partial Cores) ---
const LIST_CONFIG = {
  nonTrans:    { input: 'modalNonTransInputCount', def: 'T3',  render: renderNonTransList },
  infusion:    { input: 'modalInfusionInputCount', def: 75,    render: renderInfusionList },
  partialCore: { input: 'partialCoreCount',        def: 100,   render: renderPartialCoresList }
};

function updateListCount(type, deltaOrTarget, isDirect = false) {
  const cfg = LIST_CONFIG[type];
  const arr = stateLists[type];
  const raw = isDirect ? parseInt($(cfg.input).value) || 0 : arr.length + deltaOrTarget;
  const target = Math.max(0, Math.min(30, raw));
  while (arr.length < target) arr.push(cfg.def);
  arr.length = target;
  if (!isDirect) $(cfg.input).value = target;
  cfg.render();
  saveAndCalc();
}

function removeListItem(type, idx) {
  const cfg = LIST_CONFIG[type];
  stateLists[type].splice(idx, 1);
  $(cfg.input).value = stateLists[type].length;
  cfg.render();
  saveAndCalc();
}

function updateListItem(type, idx, val) {
  if (type === 'infusion') stateLists.infusion[idx] = Math.max(1, Math.min(75, parseInt(val) || 1));
  else if (type === 'partialCore') {
    stateLists.partialCore[idx] = Math.max(1, Math.min(399, parseInt(val) || 1));
    const input = document.querySelectorAll('#modalPartialCoresList input')[idx];
    if (input) input.value = stateLists.partialCore[idx];
  } else {
    stateLists.nonTrans[idx] = val;
  }
  saveAndCalc();
  if (type !== 'partialCore') LIST_CONFIG[type].render();
}

// --- STATIC & MODAL UI RENDERERS ---
function renderStaticUI() {
  // 1. Temple level selects
  const optsHtml = `<option value="0">Level 0 (None)</option>` +
    TEMPLE_LEVELS.map(r => `<option value="${r.level}">Level ${r.label}</option>`).join('');
  $('currentLevel').innerHTML = optsHtml;
  $('targetLevel').innerHTML = optsHtml;
  $('currentLevel').value = '1';
  $('targetLevel').value = '5';

  // 2. Destiny Hero Cards
  $('destinyHeroCards').innerHTML = HERO_DEFS.map(h => `
    <div class="dash-card p-2 flex flex-col justify-between border-brand-border/80 hover:border-brand-borderLight transition">
      <div class="flex items-center justify-between pb-1 border-b border-brand-border/60">
        <span class="text-xs font-extrabold text-${h.color}-400 font-mono">${h.label}</span>
      </div>
      <div class="my-1.5 flex justify-center">
        <img src="icons/dt_${h.iconIndex}.webp" alt="${h.label}" class="w-8 h-8 object-contain drop-shadow" onerror="imgFallback(this,'${h.label}')">
      </div>
      <div class="text-[9px] font-mono text-slate-300 space-y-0.5 border-t border-brand-border/40 pt-1 mb-1.5 leading-tight">
        <div class="flex justify-between"><span>Stell:</span><span class="text-sky-300 font-bold">${fmtShort(h.costs.stellars)}</span></div>
        <div class="flex justify-between"><span>Vein:</span><span class="text-orange-300 font-bold">${fmtShort(h.costs.spiritveins)}</span></div>
        <div class="flex justify-between"><span>Gems:</span><span class="text-cyan-300 font-bold">${h.costs.auroraGems}</span></div>
      </div>
      <div class="flex items-center justify-between bg-[#08111e] rounded p-0.5 border border-brand-border">
        <button onclick="adjustInput('hero_${h.id}', -1)" class="btn-stepper w-5 h-5 text-xs">−</button>
        <input id="hero_${h.id}" type="number" min="0" value="0" placeholder="0" oninput="saveAndCalc()" class="input-clean w-7 h-5 text-[11px] border-none bg-transparent" />
        <button onclick="adjustInput('hero_${h.id}', 1)" class="btn-stepper w-5 h-5 text-xs">+</button>
      </div>
    </div>
  `).join('');

  // 3. Bag Modal Inputs
  $('bagCoresInputs').innerHTML = BAG_FIELDS.cores.map(f => `
    <div>
      <label class="block text-[11px] text-slate-300 mb-1" for="${f.id}">${f.label}</label>
      <input id="${f.id}" type="text" placeholder="${f.ph}" oninput="saveAndCalc()" class="input-clean w-full h-8 px-2 text-left focus:border-rose-400 font-mono" />
    </div>
  `).join('');

  $('bagSubInputs').innerHTML = BAG_FIELDS.subs.map(f => `
    <div>
      <label class="block text-[10px] text-${f.col}-300 font-bold mb-1" for="${f.id}">${f.label}</label>
      <input id="${f.id}" type="text" placeholder="${f.ph}" oninput="saveAndCalc()" class="input-clean w-full h-8 px-2 text-left font-mono" />
    </div>
  `).join('');

  $('bagCurrencyInputs').innerHTML = BAG_FIELDS.currencies.map(f => `
    <div>
      <label class="block text-[11px] text-${f.col}-300 mb-1" for="${f.id}">${f.label}</label>
      <input id="${f.id}" type="text" placeholder="${f.ph}" oninput="saveAndCalc()" class="input-clean w-full h-8 px-2 text-left font-mono" />
    </div>
  `).join('');

  // 4. Chest Modal Inputs
  $('modalPureSubGrid').innerHTML = PURE_SUB_CHESTS.map(c => `
    <div>
      <label class="block text-[10px] text-slate-300 mb-1" for="chest_${c.id}">${c.label}</label>
      <input id="chest_${c.id}" type="text" placeholder="0" oninput="saveAndCalc()" class="input-clean w-full h-8 px-2 font-mono" />
    </div>
  `).join('');

  $('modalMixedChestsGrid').innerHTML = MIXED_CHESTS.map(c => `
    <div class="dash-card p-3 border-brand-border space-y-2">
      <div class="flex items-start justify-between gap-2">
        <div>
          <span class="text-xs font-bold text-white">${c.title}</span>
          <p class="text-[10px] text-brand-muted">${c.desc}</p>
        </div>
        <input id="chest_${c.id}" type="text" value="0" placeholder="0" oninput="saveAndCalc()" class="input-clean w-16 h-8 text-xs font-mono font-bold" />
      </div>
      <div id="plan_${c.id}" class="text-[11px] text-slate-400"></div>
    </div>
  `).join('');
}

function renderNonTransList() {
  const tiers = Object.keys(NON_TRANS_TIERS);
  $('modalNonTransList').innerHTML = stateLists.nonTrans.map((tier, idx) => `
    <div class="dash-card p-2 flex items-center justify-between text-xs border-brand-border/70">
      <span class="font-bold text-amber-300 font-mono">Hero #${idx + 1}</span>
      <div class="flex items-center gap-2">
        <select onchange="updateListItem('nonTrans', ${idx}, this.value)" class="bg-[#08111e] border border-brand-border rounded py-1 px-2 text-xs font-bold text-amber-300 focus:outline-none focus:border-amber-400 cursor-pointer">
          ${tiers.map(t => `<option value="${t}"${t === tier ? ' selected' : ''}>${t}</option>`).join('')}
        </select>
        <button type="button" onclick="removeListItem('nonTrans', ${idx})" class="text-rose-400 hover:text-rose-300 px-1 font-bold" title="Remove">✕</button>
      </div>
    </div>
  `).join('') || `<div class="text-slate-500 text-xs italic py-2">No normal heroes configured.</div>`;
}

function renderInfusionList() {
  $('modalInfusionList').innerHTML = stateLists.infusion.map((lvl, idx) => `
    <div class="dash-card p-2 flex items-center justify-between text-xs border-brand-border/70">
      <span class="font-bold text-cyan-300 font-mono">Hero #${idx + 1}</span>
      <div class="flex items-center gap-2">
        <label class="text-brand-muted text-[11px]" for="infusionLevel_${idx}">Level:</label>
        <input id="infusionLevel_${idx}" type="number" min="1" max="75" value="${lvl}" onchange="updateListItem('infusion', ${idx}, this.value)" class="input-clean w-16 h-7 text-xs text-cyan-300 font-mono" />
        <button type="button" onclick="removeListItem('infusion', ${idx})" class="text-rose-400 hover:text-rose-300 px-1 font-bold" title="Remove">✕</button>
      </div>
    </div>
  `).join('') || `<div class="text-slate-500 text-xs italic py-2">No infusion heroes configured.</div>`;
}

function renderPartialCoresList() {
  $('modalPartialCoresList').innerHTML = stateLists.partialCore.map((shards, idx) => `
    <div class="dash-card p-2 flex items-center justify-between text-xs border-brand-border/70">
      <span class="font-bold text-rose-300 font-mono">#${idx + 1}</span>
      <div class="flex items-center gap-1">
        ${[100, 200, 300].map(v => `<button type="button" onclick="updateListItem('partialCore', ${idx}, ${v})" class="btn-stepper w-auto px-1.5 h-6 text-[10px]">${v}</button>`).join('')}
        <input type="number" min="1" max="399" value="${shards}" oninput="updateListItem('partialCore', ${idx}, this.value)" class="input-clean w-12 h-6 text-xs text-rose-300 font-mono" />
      </div>
    </div>
  `).join('') || `<div class="text-slate-500 text-xs italic py-1 col-span-2">No heroes with partial cores added.</div>`;
}

// --- CUSTOM CHEST BUILDER ---
function renderCustomChests() {
  $('modalCustomChestsGrid').innerHTML = customChests.map((c, i) => `
    <div class="dash-card p-3 border-brand-gold/20 space-y-2 relative group">
      <button type="button" onclick="deleteCustomChest(${i})" class="absolute top-2 right-2 text-rose-500 hidden group-hover:block text-xs" title="Delete Chest">🗑️</button>
      <div class="flex items-start justify-between gap-2 pr-6">
        <div>
          <span class="text-xs font-bold text-brand-gold">${escHtml(c.title)}</span>
          <div class="text-[9px] text-brand-muted mt-0.5 flex flex-wrap gap-1 leading-tight">
            ${c.opts.map(o => {
              if (typeof o === 'string') return `<span>${fmtShort(parseInt(o.replace('SUB_', '')))} Sub</span>`;
              const a = o.key === 'Cores' ? `${Math.round(o.amount * 100)} Shards`
                : o.key === 'AuroraGems' ? `${Math.round(o.amount * 5000)} Shards`
                : fmtShort(o.amount);
              return `<span>${a} ${o.key.replace('AuroraGems', 'Gems').replace('Spiritveins', 'Veins')}</span>`;
            }).join('<span class="text-slate-600">|</span>')}
          </div>
        </div>
        <input id="chest_${c.id}" type="text" value="${escHtml(c.count ?? 0)}" placeholder="0" oninput="saveAndCalc()" class="input-clean w-14 h-8 text-xs font-mono font-bold flex-shrink-0" />
      </div>
      <div id="plan_${c.id}" class="text-[11px] text-slate-400"></div>
    </div>
  `).join('') || `<div class="text-[11px] text-slate-500 italic py-1 col-span-2">No custom chests created.</div>`;
}

function saveCustomChest() {
  const title = $('cc_title').value.trim() || 'Custom Chest';
  const vals = {
    stellars: getNum('cc_stellars'),
    cot: getNum('cc_cot'),
    veins: getNum('cc_veins'),
    sub: getNum('cc_sub'),
    coreShards: getNum('cc_coreshards'),
    gemShards: getNum('cc_gemshards')
  };

  const newOpts = [];
  if (vals.stellars > 0)   newOpts.push({ key: 'Stellars',    deficitKey: 'stellars',    amount: vals.stellars,         c: 'sky' });
  if (vals.cot > 0)        newOpts.push({ key: 'CoT',         deficitKey: 'cot',         amount: vals.cot,              c: 'purple' });
  if (vals.veins > 0)      newOpts.push({ key: 'Spiritveins', deficitKey: 'spiritveins', amount: vals.veins,            c: 'orange' });
  if (vals.coreShards > 0) newOpts.push({ key: 'Cores',       deficitKey: 'cores',       amount: vals.coreShards / 100, c: 'rose' });
  if (vals.gemShards > 0)  newOpts.push({ key: 'AuroraGems',  deficitKey: 'auroraGems',  amount: vals.gemShards / 5000, c: 'cyan' });
  if (vals.sub > 0)        newOpts.push('SUB_' + Math.round(vals.sub));

  if (!newOpts.length) {
    alert('Please enter at least one resource amount to create a chest.');
    return;
  }

  customChests.push({ id: 'cc_' + Date.now(), title, opts: newOpts, count: 0 });
  ['title', 'stellars', 'cot', 'veins', 'sub', 'coreshards', 'gemshards'].forEach(k => $('cc_' + k).value = '');
  $('customChestForm').classList.add('hidden');
  renderCustomChests();
  saveAndCalc();
}

function deleteCustomChest(idx) {
  customChests.splice(idx, 1);
  renderCustomChests();
  saveAndCalc();
}

function onLevelChange() {
  const cur = Math.max(0, Math.min(30, parseInt($('currentLevel').value) || 0));
  const tgt = Math.max(cur, Math.min(30, parseInt($('targetLevel').value) || 0));
  $('currentLevel').value = cur;
  $('targetLevel').value = tgt;
  saveAndCalc();
}

// --- MAIN CALCULATION & DASHBOARD UPDATE ---
function saveAndCalc() {
  // 1. Sync & persist state (v10 schema)
  customChests.forEach(c => {
    const el = $('chest_' + c.id);
    if (el) c.count = el.value;
  });

  const state = {
    nonTransLevels: stateLists.nonTrans,
    infusionLevels: stateLists.infusion,
    partialCoreShards: stateLists.partialCore,
    customChests
  };
  INPUT_IDS.forEach(id => {
    const el = $(id);
    if (el) state[id] = el.value === '' ? '0' : el.value;
  });
  localStorage.setItem(STORAGE_KEYS[0], JSON.stringify(state));

  // 2. Temple levels
  const curRow = TEMPLE_LEVELS.find(x => x.level === (parseInt($('currentLevel').value) || 0));
  const tgtRow = TEMPLE_LEVELS.find(x => x.level === (parseInt($('targetLevel').value) || 1)) || TEMPLE_LEVELS[0];

  $('currentDpBadge').textContent = `DP +${curRow?.dp || 0}`;
  $('targetDpBadge').textContent = `DP +${tgtRow.dp}`;

  const renderReqIcons = (row, isTarget) => {
    if (!row) return '<span>None</span>';
    const sz = isTarget ? 'w-6 h-6' : 'w-4 h-4';
    const icons = row.d
      .map((c, i) => c ? `<span class="inline-flex items-center gap-0.5"><img src="icons/dt_${i + 1}.webp" class="${sz} object-contain inline" alt="D${i + 1}" onerror="imgFallback(this,'D')">×${c}</span>` : '')
      .join(' ');
    return `<span class="inline-flex items-center gap-0.5 text-white">Heroes ×${row.heroes}</span> ${icons}`;
  };
  $('currentReqIcons').innerHTML = renderReqIcons(curRow, false);
  $('targetReqIcons').innerHTML = renderReqIcons(tgtRow, true);

  // 3. Invested hero resources
  let totDestinyHeroes = 0;
  const invested = {
    cores: 0, subActive: 0, subP1: 0, subP2: 0, subP3: 0,
    essences: 0, stellars: 0, cot: getNum('hero_extraTrans') * 5000000,
    spiritveins: 0, auroraGems: 0
  };

  HERO_DEFS.forEach(h => {
    const count = getNum('hero_' + h.id);
    totDestinyHeroes += count;
    invested.cores += count * 4;
    ['subActive', 'subP1', 'subP2', 'subP3'].forEach(k => invested[k] += count * 180000);
    invested.essences += count * 1248120;
    invested.cot += count * (5420000 + (h.costs.cotOff || 0));
    invested.stellars += count * h.costs.stellars;
    invested.spiritveins += count * h.costs.spiritveins;
    invested.auroraGems += count * h.costs.auroraGems;
  });
  $('totalOwnedHeroesBadge').textContent = totDestinyHeroes;

  // 4A. Non-Trans Tenants / Supports
  const ntTotals = { stellars: 0, essences: 0 };
  stateLists.nonTrans.forEach(tier => {
    const t = NON_TRANS_TIERS[tier];
    if (t) { ntTotals.stellars += t.stellars; ntTotals.essences += t.essences; }
  });
  invested.stellars += ntTotals.stellars;
  invested.essences += ntTotals.essences;

  $('nonTransCountBadge').textContent = `${stateLists.nonTrans.length} configured`;
  const ntPills = $('nonTransRefundPills');
  ntPills.classList.toggle('hidden', !stateLists.nonTrans.length);
  if (stateLists.nonTrans.length) {
    ntPills.innerHTML = `<span class="text-sky-300">+${fmtShort(ntTotals.stellars)} St</span><span class="text-amber-300">+${fmtShort(ntTotals.essences)} Ess</span>`;
  }

  // 4B. Infusion Temporary Regression Refunds
  const infTotals = { stellars: 0, cot: 0, essences: 0, cores: 0, subActive: 0, subP1: 0, subP2: 0, subP3: 0 };
  stateLists.infusion.forEach(lvl => {
    const r = getSingleInfusionRefund(lvl);
    Object.keys(infTotals).forEach(k => infTotals[k] += r[k]);
  });
  Object.keys(infTotals).forEach(k => invested[k] += infTotals[k]);

  const infSubTotal = infTotals.subActive + infTotals.subP1 + infTotals.subP2 + infTotals.subP3;
  $('infusionCountBadge').textContent = `${stateLists.infusion.length} configured`;
  $('infusionChipsContainer').innerHTML = stateLists.infusion.length
    ? stateLists.infusion.map((lvl, idx) => `<span class="px-1.5 py-0.5 rounded bg-[#08111e] border border-cyan-500/40 text-cyan-300 font-mono text-[10px] font-bold">#${idx + 1}: Lv.${lvl}</span>`).join('')
    : `<span class="text-[11px] text-slate-500 italic">None configured. Click ⚙ to configure.</span>`;

  const infPills = $('infusionRefundPills');
  infPills.classList.toggle('hidden', !stateLists.infusion.length);
  if (stateLists.infusion.length) {
    infPills.innerHTML = `
      <span class="text-sky-300">+${fmtShort(infTotals.stellars)} St</span>
      <span class="text-purple-300">+${fmtShort(infTotals.cot)} CoT</span>
      <span class="text-amber-300">+${fmtShort(infTotals.essences)} Ess</span>
      <span class="text-rose-300">+${infTotals.cores} Cores</span>
      <span class="text-emerald-300">+${fmtShort(infSubTotal)} Sub</span>`;
  }

  $('modalInfusionDetailedBreakdown').innerHTML = `
    <div class="font-bold text-cyan-300 mb-1">Total Refunded Materials:</div>
    <div class="grid grid-cols-2 gap-1 text-[11px] font-mono">
      <div>Stellars: <b class="text-sky-300">+${fmt(infTotals.stellars)}</b></div>
      <div>CoT: <b class="text-purple-300">+${fmt(infTotals.cot)}</b></div>
      <div>Essences: <b class="text-amber-300">+${fmt(infTotals.essences)}</b></div>
      <div>Cores: <b class="text-rose-300">+${infTotals.cores}</b></div>
      <div class="col-span-2">Sublimation: <b class="text-emerald-300">+${fmt(infSubTotal)}</b></div>
    </div>`;

  // 5. Bag Inventory & Partial Core Shards
  const fCores = getNum('bag_fullCores');
  const uniShards = Math.round(getNum('bag_coreChests50') * 50 + getNum('bag_coreShards'));
  const remHeroSlots = Math.ceil(Math.max(0, tgtRow.cores - invested.cores - fCores * 4) / 4);
  const sortedParts = [...stateLists.partialCore].sort((a, b) => b - a);
  const usablePartsSum = sortedParts.slice(0, remHeroSlots).reduce((a, b) => a + b, 0);
  const lockedPartsSum = sortedParts.slice(remHeroSlots).reduce((a, b) => a + b, 0);

  const bag = {
    cores: fCores * 4 + (uniShards + usablePartsSum) / 100,
    subActive: getNum('bag_subActive'),
    subP1: getNum('bag_subP1'),
    subP2: getNum('bag_subP2'),
    subP3: getNum('bag_subP3'),
    essences: getNum('bag_essences'),
    stellars: getNum('bag_stellars'),
    cot: getNum('bag_cot'),
    spiritveins: getNum('bag_spiritveins'),
    auroraGems: getNum('bag_auroraGems') + getNum('bag_auroraShards') / 5000
  };

  $('bagSummaryCoresVal').textContent = `${fmtDec(bag.cores)} Cores`;
  $('bagSummaryPartialCount').textContent = stateLists.partialCore.length
    ? `${stateLists.partialCore.length} (${lockedPartsSum > 0 ? lockedPartsSum + ' locked' : 'all usable'})`
    : '0 heroes';
  $('bagSummarySubTotal').textContent = fmtShort(bag.subActive + bag.subP1 + bag.subP2 + bag.subP3);
  $('bagSummarySubActive').textContent = `Act: ${fmtShort(bag.subActive)}`;
  $('bagSummarySubP1').textContent = `P1: ${fmtShort(bag.subP1)}`;
  $('bagSummarySubP2').textContent = `P2: ${fmtShort(bag.subP2)}`;
  $('bagSummarySubP3').textContent = `P3: ${fmtShort(bag.subP3)}`;
  $('bagSummaryStellar').textContent = fmtShort(bag.stellars);
  $('bagSummaryCot').textContent = fmtShort(bag.cot);
  $('bagSummaryEssence').textContent = fmtShort(bag.essences);
  $('bagSummaryVeins').textContent = fmtShort(bag.spiritveins);
  $('bagSummaryGems').textContent = fmtDec(bag.auroraGems, 2);

  // 6. Deficits
  const defs = {};
  Object.keys(bag).forEach(k => {
    const req = k.startsWith('sub') ? tgtRow.heroes * 180000 : tgtRow[k];
    defs[k] = Math.max(0, req - invested[k] - bag[k]);
  });

  // 7. Smart Chest Allocation (Narrow -> Broad)
  const chestAdded = {
    cores: 0, subActive: 0, subP1: 0, subP2: 0, subP3: 0,
    stellars: 0, cot: 0, spiritveins: 0, auroraGems: 0
  };

  // 7A. Pure Sublimation Chests
  let totalPureSub = 0;
  const pureSubBadges = [];
  PURE_SUB_CHESTS.forEach(c => {
    const count = getNum('chest_' + c.id);
    totalPureSub += count;
    if (count > 0) {
      const opts = expandSubOpts(c.amt);
      const res = allocateChestType(count, opts, defs);
      Object.keys(res.added).forEach(k => chestAdded[k] += res.added[k]);
      pureSubBadges.push(...formatPickBadges(opts, res, (o, n) => `${fmt(n)}× ${o.key} (${fmtShort(c.amt)})`));
    }
  });
  $('optSummaryPureSubTotal').textContent = `${fmt(totalPureSub)} chests`;
  $('optSummaryPureSubBadges').innerHTML = pureSubBadges.length
    ? pureSubBadges.join('')
    : `<span class="text-slate-500 italic">No pure sub chests entered.</span>`;

  // 7B. Transcendence Spheres & 1-pt Chests
  const transSources = [
    { id: 'chest_transSphere', amt: 250000, tag: 'Sph' },
    { id: 'chest_trans1',      amt: 1,      tag: '1-pt' }
  ];
  let totalTrans = 0;
  const transBadges = [];
  transSources.forEach(src => {
    const count = getNum(src.id);
    totalTrans += count;
    if (count > 0) {
      const opts = [
        { key: 'Stellars', deficitKey: 'stellars', amount: src.amt, c: 'sky' },
        { key: 'CoT',      deficitKey: 'cot',      amount: src.amt, c: 'purple' }
      ];
      const res = allocateChestType(count, opts, defs);
      Object.keys(res.added).forEach(k => chestAdded[k] += res.added[k]);
      transBadges.push(...formatPickBadges(opts, res, (o, n) => `${fmt(n)}× ${src.tag} → ${o.key}`));
    }
  });
  $('optSummaryTransTotal').textContent = `${fmt(totalTrans)} chests`;
  $('optSummaryTransBadges').innerHTML = transBadges.length
    ? transBadges.join('')
    : `<span class="text-slate-500 italic">No spheres or trans chests entered.</span>`;

  // 7C. Mixed & Custom Chests
  let totalMixed = 0;
  const mixedBadges = [];
  [...MIXED_CHESTS, ...customChests].forEach(c => {
    const r = processChests(c.id, c.opts, defs, chestAdded);
    totalMixed += r.count;
    if (r.badges.length) mixedBadges.push(...r.badges);
  });
  $('optSummaryMixedTotal').textContent = `${fmt(totalMixed)} chests`;
  $('optSummaryMixedBadges').innerHTML = mixedBadges.length
    ? mixedBadges.join('')
    : `<span class="text-slate-500 italic">No mixed or custom chests entered.</span>`;

  // 8. Results & Gaps Panel
  $('resSubHeader').textContent = `Target Level ${tgtRow.label} Audit`;

  const branchTarget = tgtRow.heroes * 180000;
  ['Active', 'P1', 'P2', 'P3'].forEach(k => {
    const have = invested['sub' + k] + bag['sub' + k] + chestAdded['sub' + k];
    const miss = Math.max(0, branchTarget - have);
    const card = $('cardSub' + k);
    const badge = $('badgeSub' + k);
    badge.className = `font-mono text-[10px] font-bold ${miss === 0 ? 'text-emerald-400' : 'text-rose-400'}`;
    badge.textContent = miss === 0 ? '✓ Ready' : `-${fmtShort(miss)}`;
    card.classList.toggle('border-emerald-500/40', miss === 0);
    card.classList.toggle('border-rose-500/40', miss > 0);
    $('valSub' + k).textContent = `${fmtShort(have)} / ${fmtShort(branchTarget)}`;
  });

  const heroesDiff = Math.max(0, tgtRow.heroes - totDestinyHeroes);
  $('resHeroAlertBanner').className = `dash-card p-2 mb-3 text-xs flex items-center justify-between ${
    heroesDiff === 0 ? 'border-emerald-500/40 bg-emerald-950/20' : 'border-amber-500/40 bg-amber-950/20'
  }`;
  $('resHeroStatusSpan').className = `font-bold font-mono ${heroesDiff === 0 ? 'text-emerald-300' : 'text-amber-300'}`;
  $('resHeroStatusSpan').textContent = heroesDiff === 0
    ? `✓ ${totDestinyHeroes} / ${tgtRow.heroes} Ready`
    : `${totDestinyHeroes} / ${tgtRow.heroes} (Need ${heroesDiff} more)`;

  const sumSub = obj => obj.subActive + obj.subP1 + obj.subP2 + obj.subP3;
  const rows = [
    {
      name: lockedPartsSum > 0 ? `Cores (${lockedPartsSum} locked excl.)` : 'Cores of Origin',
      icon: 'icons/core_chest.webp', col: 'text-rose-300',
      tar: tgtRow.cores, her: invested.cores, bagAndChests: bag.cores + chestAdded.cores, miss: defs.cores,
      fmtVal: v => `${fmtDec(v, 2)} (${fmt(Math.round(v * 100))} sh.)`,
      exTxt: m => `${fmtDec(m, 2)} Cores`
    },
    {
      name: 'Sublimation (All 4)',
      icon: 'icons/subs.webp', col: 'text-emerald-300',
      tar: tgtRow.sublis, her: sumSub(invested), bagAndChests: sumSub(bag) + sumSub(chestAdded), miss: sumSub(defs),
      exTxt: m => `${fmtShort(m)} (${Math.ceil(m / 45000)}× 45k)`
    },
    {
      name: 'Essences',
      icon: 'icons/spiritual_essence.webp', col: 'text-amber-300',
      tar: tgtRow.essences, her: invested.essences, bagAndChests: bag.essences, miss: defs.essences
    },
    {
      name: 'Stellars',
      icon: 'icons/stellar.webp', col: 'text-sky-300',
      tar: tgtRow.stellars, her: invested.stellars, bagAndChests: bag.stellars + chestAdded.stellars, miss: defs.stellars
    },
    {
      name: 'CoT (w/ Trans)',
      icon: 'icons/cot.webp', col: 'text-purple-300',
      tar: tgtRow.cot, her: invested.cot, bagAndChests: bag.cot + chestAdded.cot, miss: defs.cot
    },
    {
      name: 'Spiritveins',
      icon: 'icons/spiritvein.webp', col: 'text-orange-300',
      tar: tgtRow.spiritveins, her: invested.spiritveins, bagAndChests: bag.spiritveins + chestAdded.spiritveins, miss: defs.spiritveins
    },
    {
      name: 'Aurora Gems',
      icon: 'icons/aurora_gem.webp', col: 'text-cyan-300',
      tar: tgtRow.auroraGems, her: invested.auroraGems, bagAndChests: bag.auroraGems + chestAdded.auroraGems, miss: defs.auroraGems,
      fmtVal: v => `${fmtDec(v, 2)} (${fmt(Math.round(v * 5000))} sh.)`,
      exTxt: m => `${fmtDec(m, 2)} Gems`
    }
  ];

  let anyMissing = heroesDiff > 0;
  $('resultsTableBody').innerHTML = rows.map(r => {
    const missing = Math.max(0, r.miss);
    if (missing > 1e-6) anyMissing = true;
    return `
      <tr class="hover:bg-brand-card/50 transition">
        <td class="py-2 px-1.5 sm:px-2.5 font-bold ${r.col} truncate">
          <img src="${r.icon}" class="resource-icon" alt="${r.name}" onerror="imgFallback(this,'')"><span class="results-resource-label">${r.name}</span>
        </td>
        <td class="py-2 px-1 text-right text-slate-300 font-medium">${fmtShort(r.tar)}</td>
        <td class="py-2 px-1 text-right text-brand-muted">${fmtShort(r.her)}</td>
        <td class="py-2 px-1 text-right text-slate-300">${r.fmtVal ? r.fmtVal(r.bagAndChests) : fmtShort(r.bagAndChests)}</td>
        <td class="py-2 px-1.5 sm:px-2.5 text-right font-bold whitespace-normal">
          ${missing <= 1e-6
            ? `<span class="text-emerald-400">✓ Ready</span>`
            : `<span class="text-rose-400">-${r.exTxt ? r.exTxt(missing) : fmtShort(missing)}</span>`}
        </td>
      </tr>`;
  }).join('');

  $('resOverallBadge').className = `px-2.5 py-1 rounded-md text-xs font-bold font-mono ${
    anyMissing
      ? 'bg-amber-500/20 border border-amber-500/40 text-amber-300'
      : 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-300'
  }`;
  $('resOverallBadge').textContent = anyMissing ? 'Missing Resources' : '✓ All Ready!';
}

// --- INITIALIZATION & RESET ---
function initApp() {
  renderStaticUI();

  // Seamless save migration (v6 -> v10)
  try {
    const raw = STORAGE_KEYS.map(k => localStorage.getItem(k)).find(Boolean) || '{}';
    const stored = JSON.parse(raw);

    INPUT_IDS.forEach(id => {
      const el = $(id);
      if (el && stored[id] !== undefined) el.value = stored[id] === '' ? '0' : stored[id];
    });
    if (Array.isArray(stored.nonTransLevels)) stateLists.nonTrans = stored.nonTransLevels;
    if (Array.isArray(stored.infusionLevels)) stateLists.infusion = stored.infusionLevels;
    if (Array.isArray(stored.partialCoreShards)) stateLists.partialCore = stored.partialCoreShards;
    if (Array.isArray(stored.customChests)) {
      // Strip legacy Essence options if any existed
      customChests = stored.customChests
        .map(c => ({ ...c, opts: (c.opts || []).filter(o => typeof o === 'string' || o.deficitKey !== 'essences') }))
        .filter(c => c.opts.length > 0);
    }
  } catch (err) {
    console.error('Failed to load state', err);
  }

  Object.entries(LIST_CONFIG).forEach(([key, cfg]) => {
    $(cfg.input).value = stateLists[key].length;
    cfg.render();
  });
  renderCustomChests();
  saveAndCalc();
}

function resetAllData() {
  STORAGE_KEYS.forEach(k => localStorage.removeItem(k));
  location.reload();
}

window.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    document.querySelectorAll('.modal-backdrop:not(.hidden)').forEach(m => closeModal(m.id));
  }
});
window.addEventListener('DOMContentLoaded', initApp);