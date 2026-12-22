'use strict';
/* ===== Garagem: veículos do usuário (valem para todas as viagens) + histórico de manutenção e consumo ===== */
const MAINT_TYPES = ['Óleo e filtro de óleo', 'Filtro de ar', 'Filtro de combustível', 'Pneus', 'Freios (pastilhas/discos)', 'Corrente / relação', 'Velas', 'Bateria', 'Revisão geral', 'Outro'];
const garageList = () => (Array.isArray(meta.garage) ? meta.garage : (meta.garage = []));
const gvFind = id => garageList().find(g => g.id === id);
const cleanPlate = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7);
const showPlate = s => { const p = cleanPlate(s); return p.length === 7 ? p.slice(0, 3) + '-' + p.slice(3) : p; };
const plateOk = p => /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(p); /* antiga (ABC1234) e Mercosul (ABC1D23) */
const gvLabel = g => g.nick || [g.make, g.model].filter(Boolean).join(' ') || showPlate(g.plate) || 'Veículo';
const gvDesc = g => [g.make, g.model, g.year].filter(Boolean).join(' • ');

/* Mantém os veículos das viagens alinhados com a garagem (nome) e a garagem com o odômetro mais recente. */
function syncGarageNames() {
  if (!state || !Array.isArray(state.vehicles)) return;
  let changed = false;
  state.vehicles.forEach(v => {
    if (!v.gid) return;
    const g = gvFind(v.gid); if (!g) return;
    const n = gvLabel(g); if (v.name !== n) { v.name = n; changed = true; }
    const cur = vehicleOdo(v);
    if (isNum(cur) && cur > (g.odo || 0)) { g.odo = cur; changed = true; }
  });
  if (changed) save();
}
function gvToTripVehicles(ids) {
  return ids.map(gid => gvFind(gid)).filter(Boolean).map(g => {
    const v = { id: uid(), gid: g.id, name: gvLabel(g), active: true };
    if (isNum(g.odo) && g.odo > 0) { v.odo0 = g.odo; v.odo0Ref = 0; }
    return v;
  });
}
function gvAddToTrip(gid) {
  const g = gvFind(gid); if (!g) return;
  if (state.vehicles.some(v => v.gid === gid)) return toast('Este veículo já está na viagem.');
  const [v] = gvToTripVehicles([gid]);
  if (isNum(g.odo) && g.odo > 0) v.odo0Ref = currentOdo() || 0;
  state.vehicles.push(v); save(); renderView(); renderHeader(); toast(`${v.name} adicionado à viagem.`);
}
function planGarageHTML() {
  const list = garageList();
  if (!list.length) return `<p class="small muted">🚘 Dica: cadastre seus veículos na <b>Garagem</b> (nova aba) para escolhê-los aqui.</p>`;
  return `<div class="sub">🚘 Veículo(s) desta viagem</div>` + list.map(g => `<label class="ck"><input type="checkbox" class="pl-gv" value="${g.id}"> ${esc(gvLabel(g))}${g.plate ? ` <span class="muted small">(${esc(showPlate(g.plate))})</span>` : ''}</label>`).join('');
}

/* ===== Aba Garagem ===== */
function openGarage() { /* volta para a aba Garagem (usado pelos botões "Voltar" das janelas) */
  syncGarageNames(); closeModal();
  if (curView !== 'garage') setView('garage'); else renderView();
}
function renderGarage() {
  syncGarageNames();
  const list = garageList(), M = modeOf();
  let h = `<div class="stage">🚘 Minha garagem</div><div class="card">
    <p class="small muted" style="margin-bottom:6px">Cadastre seus veículos uma vez e use em qualquer viagem. O histórico de manutenção e de abastecimentos fica guardado por veículo.</p>`;
  if (!list.length) h += `<p class="muted small">Nenhum veículo na garagem ainda.</p>`;
  h += list.map(g => `<div class="person"><div class="full"><b>${esc(gvLabel(g))}</b>${g.plate ? ` <span class="small" style="border:1px solid var(--line);border-radius:4px;padding:0 5px">${esc(showPlate(g.plate))}</span>` : ''}${state.vehicles.some(v => v.gid === g.id) ? ' <span class="tag">NESTA VIAGEM</span>' : ''}
      <div class="small muted">${esc(gvDesc(g)) || 'sem dados do modelo'}${isNum(g.odo) && g.odo > 0 ? ` • ${nf(g.odo)} km` : ''}</div></div>
      <div class="full row"><button class="btn sm grow" data-act="gvHist" data-id="${g.id}">📋 Histórico</button><button class="btn sm amber" data-act="mtNew" data-g="${g.id}">🔧 Manutenção</button><button class="btn sm ghost" data-act="gvEdit" data-id="${g.id}">✏️ Dados</button></div></div>`).join('');
  h += `<div class="btnrow"><button class="btn amber" data-act="gvNew">＋ Novo veículo</button></div></div>`;

  if (vehiclesOn()) {
    h += `<div class="stage">${M.icon} Veículos desta viagem</div><div class="card">
      <p class="small muted" style="margin-bottom:6px">Informe de quantos em quantos km o veículo precisa trocar óleo e filtro e em que odômetro foi a última troca. O app avisa quando estiver chegando a hora de procurar uma oficina.</p>`;
    if (!state.vehicles.length) h += `<p class="muted small">Nenhum veículo cadastrado.</p>`;
    h += state.vehicles.map(vehicleCardHTML).join('');
    const av = activeVehicles();
    if (av.length > 1) h += `<div class="fg" style="margin-top:8px"><label>Veículo de referência do odômetro diário</label><select data-chg="setting" data-key="refVehicle">${av.map(v => `<option value="${v.id}" ${v.id === refVehicleId() ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select></div>`;
    const free = list.filter(g => !state.vehicles.some(v => v.gid === g.id));
    if (free.length) h += `<div class="row" style="margin-top:10px"><select id="g-add">${free.map(g => `<option value="${g.id}">🚘 ${esc(gvLabel(g))}${g.plate ? ' (' + esc(showPlate(g.plate)) + ')' : ''}</option>`).join('')}</select><button class="btn" data-act="gvAddTrip">Usar nesta viagem</button></div>`;
    h += `<div class="row" style="margin-top:10px"><input type="text" id="new-vehicle" placeholder="Veículo avulso (ex.: ${M.vname} do Daniel)"><button class="btn" data-act="addVehicle">Adicionar</button></div></div>`;
  } else {
    h += `<p class="small muted" style="margin-top:10px">O modo desta viagem (${M.icon} ${esc(M.label)}) não usa veículo. Sua garagem continua disponível para as outras viagens.</p>`;
  }
  $('view').innerHTML = h;
}

/* ===== Cadastro / edição do veículo (campos individuais) ===== */
function openGarageForm(id) {
  const g = id ? gvFind(id) : null, v = k => esc(g && g[k] != null ? g[k] : '');
  openModal(`<h2>${g ? '✏️ Dados do veículo' : '🚘 Novo veículo'}</h2>
    <div class="fgrid">
      <div class="fg"><label>Placa</label><input type="text" id="g-plate" value="${esc(showPlate(g ? g.plate : ''))}" placeholder="ABC1D23" autocapitalize="characters" maxlength="8"></div>
      <div class="fg"><label>Ano</label><input type="text" inputmode="numeric" id="g-year" value="${v('year')}" placeholder="2022" maxlength="4"></div>
      <div class="fg"><label>Fabricante</label><input type="text" id="g-make" value="${v('make')}" placeholder="BMW"></div>
      <div class="fg"><label>Modelo</label><input type="text" id="g-model" value="${v('model')}" placeholder="F 850 GS"></div>
    </div>
    <div class="fgrid">
      <div class="fg"><label>Apelido (opcional)</label><input type="text" id="g-nick" value="${v('nick')}" placeholder="A Guerreira"></div>
      <div class="fg"><label>Odômetro atual (km)</label><input type="text" inputmode="numeric" id="g-odo" value="${g && isNum(g.odo) ? g.odo : ''}" placeholder="12345"></div>
    </div>
    <div class="fg"><label>Observações (opcional)</label><textarea id="g-notes" placeholder="cor, chassi, seguro, pressão dos pneus…">${v('notes')}</textarea></div>
    <p class="small muted">Cada campo é independente: preencha só o que quiser. A busca automática dos dados pela placa (base FIPE) depende de um serviço online e ainda não está ativa; por enquanto os dados são digitados.</p>
    ${btns(B('gvSave', 'Salvar', 'ok', `data-id="${g ? g.id : ''}"`), B('openGarage', 'Voltar', 'ghost'), g ? B('gvDel', 'Excluir', 'danger', `data-id="${g.id}"`) : '')}`);
}
function saveGarageVehicle(id) {
  const val = k => $(k).value.trim();
  const plate = cleanPlate(val('g-plate')), year = val('g-year'), make = val('g-make'), model = val('g-model'), nick = val('g-nick');
  if (!plate && !make && !model && !nick) return toast('Informe ao menos a placa, o fabricante, o modelo ou um apelido.');
  if (plate && !plateOk(plate) && !confirm(`A placa "${plate}" não parece um formato válido (ABC1234 ou ABC1D23). Salvar mesmo assim?`)) return;
  if (year && !(/^\d{4}$/.test(year) && +year >= 1950 && +year <= new Date().getFullYear() + 1)) return toast('Informe o ano com 4 dígitos (ex.: 2022).');
  if (plate && garageList().some(g => g.id !== id && cleanPlate(g.plate) === plate)) return toast('Já existe um veículo com esta placa na garagem.');
  const odo = num(val('g-odo'));
  let g = id ? gvFind(id) : null;
  if (!g) { g = { id: uid(), maint: [] }; garageList().push(g); }
  Object.assign(g, { plate, year: year ? +year : '', make, model, nick, notes: val('g-notes') });
  if (!isNaN(odo) && odo >= 0) g.odo = Math.round(odo); else delete g.odo;
  syncGarageNames(); save(); persist(); toast('Veículo salvo na garagem.'); openGarage(); refresh();
}

/* ===== Manutenção ===== */
function openMaint(gid, id) {
  const g = gvFind(gid); if (!g) return;
  const m = id ? (g.maint || []).find(x => x.id === id) : null, v = (k, d = '') => esc(m && m[k] != null ? m[k] : d);
  openModal(`<h2>🔧 ${m ? 'Editar' : 'Registrar'} manutenção</h2><p class="small muted" style="margin-bottom:6px">${esc(gvLabel(g))}</p>
    <div class="fg"><label>O que foi feito</label><select id="m-type">${MAINT_TYPES.map(t => `<option ${m && m.type === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>
    <div class="fgrid">
      <div class="fg"><label>Data</label><input type="date" id="m-date" value="${v('date', todayISO())}"></div>
      <div class="fg"><label>Odômetro (km)</label><input type="text" inputmode="numeric" id="m-odo" value="${m && isNum(m.odo) ? m.odo : (isNum(g.odo) ? g.odo : '')}"></div>
      <div class="fg"><label>Valor (R$)</label><input type="text" inputmode="decimal" id="m-cost" value="${m && isNum(m.cost) ? String(m.cost).replace('.', ',') : ''}" placeholder="opcional"></div>
      <div class="fg"><label>Repetir a cada (km)</label><input type="text" inputmode="numeric" id="m-every" value="${m && isNum(m.every) ? m.every : ''}" placeholder="ex.: 10000"></div>
    </div>
    <div class="fg"><label>Detalhes (oficina, marca da peça…)</label><textarea id="m-notes">${v('notes')}</textarea></div>
    ${btns(B('mtSave', 'Salvar', 'ok', `data-g="${g.id}" data-id="${m ? m.id : ''}"`), B('gvHist', 'Voltar', 'ghost', `data-id="${g.id}"`), m ? B('mtDel', 'Excluir', 'danger', `data-g="${g.id}" data-id="${m.id}"`) : '')}`);
}
function saveMaint(gid, id) {
  const g = gvFind(gid); if (!g) return;
  const date = $('m-date').value, odo = num($('m-odo').value), cost = num($('m-cost').value), every = num($('m-every').value);
  if (!date) return toast('Informe a data.');
  const e = { id: id || uid(), type: $('m-type').value, date, notes: $('m-notes').value.trim() };
  if (!isNaN(odo) && odo >= 0) e.odo = Math.round(odo);
  if (!isNaN(cost) && cost > 0) e.cost = cost;
  if (!isNaN(every) && every > 0) e.every = Math.round(every);
  g.maint = g.maint || [];
  const i = g.maint.findIndex(x => x.id === e.id);
  if (i >= 0) g.maint[i] = e; else g.maint.push(e);
  if (isNum(e.odo) && e.odo > (g.odo || 0)) g.odo = e.odo;
  /* troca de óleo: alimenta também o alerta da viagem */
  if (/^Óleo/.test(e.type) && isNum(e.odo)) state.vehicles.forEach(v => { if (v.gid === g.id) v.oilLastOdo = e.odo; });
  save(); persist(); toast('Manutenção registrada.'); openHistory(g.id);
}

/* ===== Histórico (manutenção + abastecimentos de todas as viagens) ===== */
async function gvFuelEntries(gid) {
  const out = [];
  for (const t of meta.trips) {
    let s = null;
    try { s = t.id === state.id ? state : await readTrip(t.id); } catch (e) { s = null; }
    if (!s) continue;
    const ids = (s.vehicles || []).filter(v => v.gid === gid).map(v => v.id);
    if (!ids.length) continue;
    (s.expenses || []).forEach(e => { if (e.category === 'abastecimento' && ids.includes(e.who)) out.push({ ...e, trip: s.settings.tripName }); });
  }
  return out.sort((a, b) => (b.ts || 0) - (a.ts || 0));
}
function gvConsumption(fuels) {
  const arr = fuels.filter(e => e.odo > 0).sort((a, b) => a.odo - b.odo || a.ts - b.ts);
  let prev = null, acc = 0, km = 0, l = 0;
  arr.forEach(e => {
    if (prev) acc += e.liters || 0;
    if (e.full) { if (prev && acc > 0 && e.odo > prev.odo) { km += e.odo - prev.odo; l += acc; } prev = e; acc = 0; }
  });
  return { km, l, kml: l > 0 ? km / l : null };
}
async function openHistory(gid) {
  const g = gvFind(gid); if (!g) return openGarage();
  openModal(`<h2>📋 ${esc(gvLabel(g))}</h2><p class="small muted">Carregando histórico…</p>`);
  const fuels = await gvFuelEntries(gid);
  if (!modalOpen || !$('sheet').querySelector('h2') || !$('sheet').querySelector('h2').textContent.includes(gvLabel(g))) return; /* a janela foi fechada/trocada */
  const maint = (g.maint || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const cons = gvConsumption(fuels), fuelCost = fuels.reduce((a, e) => a + (e.brl || 0), 0), liters = fuels.reduce((a, e) => a + (e.liters || 0), 0);
  const maintCost = maint.reduce((a, m) => a + (m.cost || 0), 0), cur = isNum(g.odo) ? g.odo : 0;
  const due = [];
  const lastByType = {};
  maint.slice().reverse().forEach(m => { if (isNum(m.every) && isNum(m.odo)) lastByType[m.type] = m; });
  Object.values(lastByType).forEach(m => { const left = m.odo + m.every - cur; due.push({ type: m.type, left, at: m.odo + m.every }); });
  let h = `<h2>📋 ${esc(gvLabel(g))}</h2><div class="small muted">${esc(gvDesc(g))}${g.plate ? ` • ${esc(showPlate(g.plate))}` : ''}${cur ? ` • ${nf(cur)} km` : ''}</div>
    <div class="fgrid" style="margin:10px 0">
      <div class="box"><div class="small muted">Consumo médio</div><b>${cons.kml ? nf(cons.kml, 1) + ' km/l' : '—'}</b></div>
      <div class="box"><div class="small muted">Combustível (${nf(liters, 1)} L)</div><b>${BRL(fuelCost)}</b></div>
      <div class="box"><div class="small muted">Manutenção</div><b>${BRL(maintCost)}</b></div>
      <div class="box"><div class="small muted">Abastecimentos</div><b>${fuels.length}</b></div></div>`;
  if (due.length) h += `<div class="sub">⏰ Próximas manutenções</div>` + due.map(d => `<div class="small ${d.left <= 0 ? 'neg' : d.left <= 500 ? 'neg' : 'pos'}">${esc(d.type)}: ${d.left <= 0 ? `VENCIDA há ${nf(-d.left)} km` : `em ${nf(d.left)} km (odômetro ${nf(d.at)})`}</div>`).join('');
  h += `<div class="sub" style="margin-top:10px">🔧 Manutenções</div>`;
  h += maint.length ? maint.map(m => `<div class="cat"><div><b>${esc(m.type)}</b><div class="small muted">${esc(fmtDate(m.date))}${isNum(m.odo) ? ` • ${nf(m.odo)} km` : ''}${m.cost ? ` • ${BRL(m.cost)}` : ''}${m.notes ? `<br>${esc(m.notes)}` : ''}</div></div>
      <button class="btn sm ghost" data-act="mtEdit" data-g="${g.id}" data-id="${m.id}">✏️</button></div>`).join('') : `<p class="small muted">Nada registrado ainda. Registre trocas de óleo, filtros, pneus, freios…</p>`;
  h += `<div class="btnrow"><button class="btn amber" data-act="mtNew" data-g="${g.id}">＋ Registrar manutenção</button></div>`;
  h += `<div class="sub" style="margin-top:10px">⛽ Abastecimentos (todas as viagens)</div>`;
  h += fuels.length ? fuels.slice(0, 30).map(e => `<div class="cat"><div><b>${e.liters ? nf(e.liters, 2) + ' L' : 'Abastecimento'}</b> <span class="small muted">${BRL(e.brl)}</span>
      <div class="small muted">${e.ts ? esc(fmtDate(isoOf(new Date(e.ts)))) : ''}${e.odo ? ` • ${nf(e.odo)} km` : ''} • ${esc(e.trip)}</div></div></div>`).join('') + (fuels.length > 30 ? `<p class="small muted">… e mais ${fuels.length - 30} abastecimentos.</p>` : '')
    : `<p class="small muted">Os abastecimentos lançados em viagens com este veículo aparecem aqui automaticamente. Para isso, adicione o veículo à viagem pela aba Garagem.</p>`;
  h += btns(B('gvEdit', '✏️ Dados do veículo', 'ghost', `data-id="${g.id}"`), B('openGarage', 'Garagem', 'ghost'), B('closeModal', 'Fechar', 'ghost'));
  openModal(h);
}

Object.assign(ACT, {
  openGarage: () => openGarage(),
  gvNew: () => openGarageForm(''),
  gvEdit: d => openGarageForm(d.id),
  gvSave: d => saveGarageVehicle(d.id || ''),
  gvDel: d => {
    const g = gvFind(d.id); if (!g) return;
    if (!confirm(`Excluir "${gvLabel(g)}" da garagem, com todo o histórico de manutenção? As viagens que usam o veículo continuam com o nome atual.`)) return;
    meta.garage = garageList().filter(x => x.id !== g.id);
    state.vehicles.forEach(v => { if (v.gid === g.id) delete v.gid; });
    save(); persist(); toast('Veículo excluído da garagem.'); openGarage(); refresh();
  },
  gvHist: d => openHistory(d.id),
  mtNew: d => openMaint(d.g, ''),
  mtEdit: d => openMaint(d.g, d.id),
  mtSave: d => saveMaint(d.g, d.id || ''),
  mtDel: d => {
    const g = gvFind(d.g); if (!g || !confirm('Excluir este registro de manutenção?')) return;
    g.maint = (g.maint || []).filter(m => m.id !== d.id); save(); persist(); openHistory(g.id);
  },
  gvAddTrip: () => { const s = $('g-add'); if (s && s.value) gvAddToTrip(s.value); else toast('Escolha um veículo da garagem.'); }
});
