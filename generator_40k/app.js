let DB = null;

const el = id => document.getElementById(id);
const d100 = () => Math.floor(Math.random() * 100) + 1;

let state = { aff: null, arch: null, nat: null, rnk: null, natLocked: false, lockReason: "" };
let logLines = [];

function setControlsEnabled(enabled) {
  el("btnRollAll").disabled = !enabled;
  el("rerollAff").disabled = !enabled;
  el("rerollArch").disabled = !enabled;
  el("rerollNat").disabled = !enabled;
  el("rerollRnk").disabled = !enabled;
  syncGateUI();
}

function initTables() {
  const sel = el("tableSelect");
  sel.innerHTML = "";
  Object.keys(DB.d100_tables).forEach(k => {
    const opt = document.createElement("option");
    opt.value = k;
    opt.textContent = k;
    sel.appendChild(opt);
  });
}

function syncGateUI() {
  const ready = Boolean(DB);
  const oOn = ready && el("gateO").checked;
  el("custodes100").disabled = !oOn;
  el("btnForceCustodes").disabled = !oOn;
  if (!oOn) el("custodes100").checked = false;
}

function lookupRange(rows, roll) {
  return rows.find(r => roll >= r.min && roll <= r.max) || rows[0];
}

function isAllowed(tier) {
  if (tier === "Big_Kids" && !el("gateB").checked) return false;
  if (tier === "Outlier" && !el("gateO").checked) return false;
  return true;
}

function badge(tier) {
  if (tier === "Big_Kids") return '<span class="tag big">Big_Kids</span>';
  if (tier === "Outlier") return '<span class="tag out">Outlier</span>';
  return '<span class="tag">Standard</span>';
}

function rollAffiliation(forceCustodes = false) {
  if (forceCustodes && el("gateO").checked) {
    const c = DB.affiliations.find(a => a.Affiliation_ID === "AFF023");
    state.aff = { ...c, roll: "OVERRIDE" };
    return;
  }
  const tbl = DB.d100_tables[el("tableSelect").value];
  for (let i = 0; i < 500; i++) {
    const r = d100();
    if (el("gateO").checked && el("custodes100").checked && r === 100) {
      const c = DB.affiliations.find(a => a.Affiliation_ID === "AFF023");
      state.aff = { ...c, roll: 100 };
      return;
    }
    const hit = lookupRange(tbl, r);
    if (isAllowed(hit.Power_Tier)) {
      state.aff = { ...hit, roll: r };
      return;
    }
  }
}

function rollArchetype() {
  if (!state.aff) return;
  const rows = DB.archetypes[state.aff.Affiliation_ID];
  if (!rows) return;
  for (let i = 0; i < 500; i++) {
    const r = d100();
    const hit = lookupRange(rows, r);
    if (isAllowed(hit.Power_Tier)) {
      state.arch = { ...hit, roll: r };
      return;
    }
  }
}

function applyLoreLock() {
  state.natLocked = false;
  state.lockReason = "";
  const affId = state.aff ? state.aff.Affiliation_ID : "";
  const archId = state.arch ? state.arch.Archetype_ID : "";
  const lock = DB.meta.lore_locks.find(l => l.trigger === affId || l.trigger === archId);
  if (lock) {
    const forced = DB.nature_and_rank.nature.find(n => n.ID === lock.force_nature);
    if (forced) {
      state.nat = { ...forced, roll: "LOCK" };
      state.natLocked = true;
      state.lockReason = lock.reason;
      return true;
    }
  }
  return false;
}

function rollNature() {
  if (applyLoreLock()) return;
  const rows = DB.nature_and_rank.nature;
  for (let i = 0; i < 500; i++) {
    const r = d100();
    const hit = lookupRange(rows, r);
    if (isAllowed(hit.Power_Tier)) {
      state.nat = { ...hit, roll: r };
      return;
    }
  }
}

function rollRank() {
  const rows = DB.nature_and_rank.rank;
  for (let i = 0; i < 500; i++) {
    const r = d100();
    const hit = lookupRange(rows, r);
    if (isAllowed(hit.Power_Tier)) {
      state.rnk = { ...hit, roll: r };
      return;
    }
  }
}

function formatSummary() {
  if (!state.aff) return "";
  const b = el("gateB").checked ? 1 : 0;
  const o = el("gateO").checked ? 1 : 0;
  return `[B=${b}, O=${o} | ${el("tableSelect").value}] ` +
    `${state.aff.Affiliation_ID} ${state.aff.Name} (d100:${state.aff.roll}) | ` +
    `${state.arch.Archetype_ID} ${state.arch.Name} (d100:${state.arch.roll}) | ` +
    `${state.nat.ID} ${state.nat.Name} (${state.natLocked ? "LOCK" : "d100:" + state.nat.roll}) | ` +
    `${state.rnk.ID} ${state.rnk.Name} (d100:${state.rnk.roll})`;
}

function render(appendLog = false) {
  if (state.aff) {
    el("outAff").innerHTML = `<strong>${state.aff.Affiliation_ID}</strong> ${state.aff.Name} <span class="muted">(roll: ${state.aff.roll})</span> ${badge(state.aff.Power_Tier)}`;
  }
  if (state.arch) {
    el("outArch").innerHTML = `<strong>${state.arch.Archetype_ID}</strong> ${state.arch.Name} <span class="muted">(roll: ${state.arch.roll})</span> ${badge(state.arch.Power_Tier)}`;
  }
  if (state.nat) {
    const lk = state.natLocked ? `<span class="tag lock" title="${state.lockReason}">LORE LOCK</span>` : "";
    el("outNat").innerHTML = `<strong>${state.nat.ID}</strong> ${state.nat.Name} <span class="muted">(roll: ${state.nat.roll})</span> ${badge(state.nat.Power_Tier)} ${lk}`;
  }
  if (state.rnk) {
    el("outRnk").innerHTML = `<strong>${state.rnk.ID}</strong> ${state.rnk.Name} <span class="muted">(roll: ${state.rnk.roll})</span> ${badge(state.rnk.Power_Tier)}`;
  }
  if (appendLog && state.aff) {
    logLines.unshift(formatSummary());
    el("sessionLog").textContent = logLines.join("\n");
  }
}

function rollAll(forceCustodes = false) {
  rollAffiliation(forceCustodes);
  rollArchetype();
  rollNature();
  rollRank();
  render(true);
}

async function loadDefaultData() {
  try {
    const res = await fetch("./40k_dl_data.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    DB = await res.json();
    initTables();
    setControlsEnabled(true);
    el("dataStatus").textContent = "Loaded ./40k_dl_data.json";
  } catch (err) {
    setControlsEnabled(false);
    el("dataStatus").textContent = "Could not auto-load ./40k_dl_data.json (serve via local HTTP or use file picker).";
  }
}

el("gateO").addEventListener("change", syncGateUI);
el("btnRollAll").addEventListener("click", () => rollAll(false));
el("btnForceCustodes").addEventListener("click", () => rollAll(true));
el("rerollAff").addEventListener("click", () => { rollAffiliation(false); rollArchetype(); rollNature(); render(true); });
el("rerollArch").addEventListener("click", () => { rollArchetype(); if (!applyLoreLock() && state.natLocked) rollNature(); render(true); });
el("rerollNat").addEventListener("click", () => { rollNature(); render(true); });
el("rerollRnk").addEventListener("click", () => { rollRank(); render(true); });
el("btnCopy").addEventListener("click", () => {
  const txt = formatSummary();
  if (txt && navigator.clipboard) navigator.clipboard.writeText(txt);
});
el("btnClearLog").addEventListener("click", () => {
  logLines = [];
  el("sessionLog").textContent = "No rolls yet.";
});

el("jsonLoader").addEventListener("change", e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    try {
      DB = JSON.parse(ev.target.result);
      initTables();
      setControlsEnabled(true);
      el("dataStatus").textContent = "Loaded external file: " + file.name;
    } catch (err) {
      el("dataStatus").textContent = "Invalid JSON: " + err.message;
    }
  };
  reader.readAsText(file);
});

loadDefaultData();
