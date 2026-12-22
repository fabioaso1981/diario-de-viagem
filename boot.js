'use strict';
/* ===== Service worker ===== */
/* O aviso de nova versão fica na tela até a pessoa tocar (antes sumia em 8 s e passava despercebido) */
function offerUpdate(w) { toast('Nova versão do app disponível.', 'Atualizar', () => w.postMessage('SKIP_WAITING'), true); }
async function checkForUpdate(manual) {
  if (!('serviceWorker' in navigator)) { if (manual) toast('Este navegador não tem atualização automática.'); return; }
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) { if (manual) toast('O app ainda não foi instalado para uso offline. Abra uma vez com internet.'); return; }
    if (manual) toast('Verificando…');
    await reg.update();
    if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
    else if (reg.installing) { if (manual) toast('Baixando a nova versão…'); }
    else if (manual) toast('Você já está na versão mais recente.');
  } catch (e) { if (manual) toast('Sem conexão para verificar agora.'); }
}
function setupSW() {
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading) return; reloading = true; location.reload(); });
  navigator.serviceWorker.register('sw.js').then(reg => {
    const watch = w => w && w.addEventListener('statechange', () => {
      if (w.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(w);
    });
    watch(reg.installing); reg.addEventListener('updatefound', () => watch(reg.installing));
    if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
  }).catch(() => { /* sem offline */ });
  /* o Android mantém o app aberto em segundo plano: confere também ao voltar para ele e a cada hora */
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkForUpdate(false); });
  setInterval(() => checkForUpdate(false), 3600e3);
}

/* ===== Novidades: mostradas uma vez depois que o app atualiza (a cada versão, acrescente uma entrada aqui) ===== */
const WHATS_NEW = {
  'v1.6.0': ['🚘 <b>Nova aba Garagem:</b> seus veículos, a manutenção, o histórico e os veículos da viagem agora ficam juntos, na barra inferior.',
    '📲 <b>Resumo para o WhatsApp</b> no fim da aba Gastos: total, categorias, quem pagou e quem deve a quem, para mandar no grupo.',
    '📑 <b>Clonar roteiro:</b> em "Novo roteiro", reaproveite uma viagem já feita. Basta escolher a data de início.'],
  'v1.5.0': ['🚘 <b>Garagem:</b> cadastre seus veículos com placa, fabricante, modelo e ano (aba Grupo ▸ Minha garagem).',
    '🧭 Escolha o veículo da viagem ao criar um novo roteiro ou depois, na aba Grupo.',
    '📋 <b>Histórico do veículo:</b> trocas de óleo, filtros, pneus e freios, com aviso da próxima manutenção, mais consumo e gastos com combustível.',
    '✏️ O campo <b>Observações</b> do dia agora pode ser editado em "Editar".',
    '🗂️ O backup completo (plano Organizador) também guarda a garagem.']
};
async function showWhatsNew() {
  let cur = '', last = null;
  try { const m = /VERSION\s*=\s*'([^']+)'/.exec(await (await fetch('sw.js')).text()); cur = m ? m[1] : ''; } catch (e) { return; }
  if (!cur) return;
  try { last = localStorage.getItem('dibordo_ver'); } catch (e) { return; }
  const novo = !state.setupDone && !last; /* instalação nova: nada a mostrar */
  if (last === cur) return;
  const notes = WHATS_NEW[cur];
  if (!novo && notes && !modalOpen) {
    openModal(`<h2>✨ Novidades da versão ${esc(cur.replace(/^v/, ''))}</h2><ul style="margin:8px 0 12px 18px">${notes.map(n => `<li style="margin:6px 0">${n}</li>`).join('')}</ul>${btns(B('closeModal', 'Entendi', 'ok'))}`);
  } else if (!novo && notes && modalOpen) return; /* tenta de novo na próxima abertura */
  try { localStorage.setItem('dibordo_ver', cur); } catch (e) { /* ok */ }
}

/* ===== Inicialização (carrega por último, depois de todos os módulos) ===== */
(async function init() {
  await loadState();
  syncGarageNames();
  applyTheme();
  renderHeader(); renderView();
  setupSW();
  setTimeout(showWhatsNew, 1200);
  if (!state.setupDone) openSetup();
  else setTimeout(() => { const id = currentDayId(); const el = id && $('day-' + id); if (el && hasData()) el.scrollIntoView({ block: 'start' }); }, 50);
  window.addEventListener('resize', () => document.documentElement.style.setProperty('--hdr', $('hdr').offsetHeight + 'px'));
})();
