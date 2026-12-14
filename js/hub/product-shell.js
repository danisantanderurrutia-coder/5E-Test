/**
 * AgriTwin — Product Shell
 * -----------------------------------------------------------------------------
 * Una misma base de código, cuatro productos con identidad propia:
 *   satelite  → 5E Quinto Elemento  (/satelite/)   cuenca, clima, heladas, suelo-modelo
 *   gemelo    → xGemeloDigital      (/gemelo/)     predio 3D, cultivos, ganadería, sensores
 *   comunidad → Comunidad & Vecinos (/comunidad/)  mesa de vecinos
 *   rewild    → Rewild              (/rewild/)     suelo & biodiversidad
 *
 * El servidor inyecta window.AGRITWIN_PRODUCT. Este archivo decide qué se ve en cada
 * producto (navegación, landing, expediente, vault, asesores) y mantiene en TODOS el
 * menú de acceso a cuenta (Gemelo Digital o Cuenta Satelital).
 * Sin AGRITWIN_PRODUCT (p. ej. /?mode=satelite&fast=1 del VSD) no hace nada.
 */
(function () {
  'use strict';
  const P = window.AGRITWIN_PRODUCT;
  if (!P) return;

  // ─────────────────────────── Configuración por producto ───────────────────────────
  const CFG = {
    satelite: {
      brand: '5E QUINTO ELEMENTO', badge: 'SATELITAL',
      enterLabel: 'Entrar a la Cuenca (Esc) ⏭️',
      hideNav: ['navBtn-galpon', 'navBtn-cuaderno'],
      expTabs: ['exp-cuenca', 'exp-b2b'],
      vaultTabs: ['docs-vecino', 'docs-uq', 'docs-arch', 'docs-data', 'docs-dggs'],
      expTitle: 'Expediente Satelital', vaultTitle: 'Vault Satelital',
      twins: ['cuenca'], accountKind: 'sat'
    },
    gemelo: {
      brand: 'xGEMELODIGITAL', badge: 'GEMELO',
      enterLabel: 'Entrar al Gemelo (Esc) ⏭️',
      hideNav: ['navBtn-territory', 'navBtn-tutorial'],
      expTabs: ['exp-catastro', 'exp-agua', 'exp-cuarteles', 'exp-prv', 'exp-kiot', 'exp-cnr'],
      vaultTabs: ['docs-uq', 'docs-arch', 'docs-tables', 'docs-dossier'],
      expTitle: 'Expediente Predial 3D', vaultTitle: 'Vault Predial',
      twins: ['predio', 'establo', 'invernadero'], accountKind: 'gem'
    },
    comunidad: {
      brand: 'COMUNIDAD & VECINOS', badge: 'MESA',
      enterLabel: 'Entrar a la Mesa (Esc) ⏭️',
      hideNav: ['navBtn-landing', 'navBtn-galpon', 'navBtn-territory', 'navBtn-cuaderno', 'navBtn-expediente', 'navBtn-docs', 'navBtn-tutorial'],
      expTabs: [], vaultTabs: [], twins: ['vecinal'], accountKind: 'gem'
    },
    rewild: {
      brand: 'REWILD', badge: 'SUELO & BIODIVERSIDAD',
      enterLabel: 'Entrar a Rewild (Esc) ⏭️',
      hideNav: ['navBtn-landing', 'navBtn-galpon', 'navBtn-territory', 'navBtn-cuaderno', 'navBtn-expediente', 'navBtn-docs', 'navBtn-tutorial'],
      expTabs: [], vaultTabs: [], twins: ['excursion'], accountKind: 'gem'
    }
  };
  const C = CFG[P];
  if (!C) return;

  // Estaciones del Taller (landing) que pertenecen a xGemeloDigital, con su nueva posición centrada
  const GEMELO_STATIONS = {
    "openPredioMode()": { top: '28%', left: '28%' },
    "openInvernaderoMode()": { top: '28%', left: '55%' },
    "openEstabloMode()": { top: '28%', left: '80%' },
    "openPredioMasterPanel()": { top: '64%', left: '38%' },
    "switchMasterView('telemetry')": { top: '64%', left: '66%' }
  };

  // ─────────────────────────── CSS por producto ───────────────────────────
  function injectCss() {
    const hide = C.hideNav.map(id => `#${id}`).join(',');
    const allTwins = ['predio', 'invernadero', 'establo', 'excursion', 'cuenca', 'vecinal'];
    const hideTwins = allTwins.filter(t => !C.twins.includes(t)).map(t => `#advFilter-${t}`).join(',');
    const css = `
      ${hide} { display: none !important; }
      ${hideTwins ? hideTwins + ' { display: none !important; }' : ''}
      #productBackBtn, #productAccountBtn { white-space: nowrap; }
      #productAccountLabel { max-width: 180px; overflow: hidden; text-overflow: ellipsis; display: inline-block; vertical-align: bottom; }
      ${P === 'gemelo' ? '#view-landing .workshop-column-sign { display: none !important; }' : ''}
    `;
    const el = document.createElement('style');
    el.id = 'productShellCss';
    el.textContent = css;
    document.head.appendChild(el);
  }

  const $ = (id) => document.getElementById(id);
  const mgr = () => window.farmProfileManager;

  // ─────────────────────────── Cabecera: marca, cuenta, volver ───────────────────────────
  function accountSummary() {
    const m = mgr();
    if (!m) return { label: '—', sub: '' };
    if (C.accountKind === 'sat') {
      const a = m.getActiveSatAccount();
      return { label: a.basinName, sub: `${a.basinName.toUpperCase()} • ${a.areaHa ? Number(a.areaHa).toLocaleString('es-CL') + ' HA' : 'ÁREA POR DEFINIR'}` };
    }
    const g = m.getActiveProfile();
    return { label: g.farmName, sub: `${g.farmName.toUpperCase()} • ${g.areaHa} HA` };
  }

  function refreshHeader() {
    const s = accountSummary();
    const lab = $('productAccountLabel');
    if (lab) lab.textContent = s.label;
    let subEl = $('productHeaderSub');
    if (!subEl) {
      const hdr = document.querySelector('header');
      if (hdr) {
        hdr.querySelectorAll('div').forEach(d => {
          if (!subEl && d.children.length === 0 && d.className.includes('text-[9px]')) {
            d.id = 'productHeaderSub';
            subEl = d;
          }
        });
      }
    }
    if (subEl) subEl.textContent = s.sub;
  }

  function setupHeader() {
    const hdr = document.querySelector('header');
    if (!hdr) return;
    // Marca
    hdr.querySelectorAll('span').forEach(sp => {
      const t = sp.textContent.trim();
      if (t === 'AGRITWIN') sp.textContent = C.brand;
      else if (t === 'SUITE') sp.textContent = C.badge;
    });
    // Botones a la derecha: Productos + Cuenta
    const nav = hdr.querySelector('nav');
    if (nav && !$('productAccountBtn')) {
      const back = document.createElement('a');
      back.id = 'productBackBtn';
      back.href = window.AGRITWIN_LAUNCHER_URL || '/';
      back.className = 'master-nav-btn px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm no-underline';
      back.title = 'Volver al selector de productos';
      back.innerHTML = '<span>⬅</span> <span class="hidden sm:inline">Productos</span>';
      const acc = document.createElement('button');
      acc.id = 'productAccountBtn';
      acc.className = 'master-nav-btn px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm';
      acc.title = C.accountKind === 'sat' ? 'Cambiar o crear cuenta satelital' : 'Cambiar o crear gemelo digital';
      acc.innerHTML = '<span>👤</span> <span id="productAccountLabel" class="hidden md:inline">—</span>';
      acc.addEventListener('click', () => {
        if (window.AGRITWIN_PRODUCT === 'gemelo') { window.location.href = '/predio/acceso.html'; return; }
        if (typeof window.openAlchemicalSplash === 'function') window.openAlchemicalSplash();
      });
      nav.insertBefore(acc, nav.firstChild);
      nav.insertBefore(back, nav.firstChild);

      // En Rewild (:7779): accesos directos a la app PWA de terreno unificada
      if (P === 'rewild') {
        window.openRewildProtocolForm = function (protocolId) {
          const target = protocolId === 'builder' ? '/rewilding-field-suite.html?protocol=builder' : ('/gowild-survey.html?protocol=' + encodeURIComponent(protocolId || 'vess'));
          window.location.href = target;
        };
        const gw = document.createElement('a');
        gw.href = '/gowild-survey.html';
        gw.className = 'master-nav-btn px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm no-underline';
        gw.innerHTML = '<span>📋</span> <span>Encuesta GoWild (PWA)</span>';
        const suite = document.createElement('a');
        suite.href = '/rewilding-field-suite.html';
        suite.className = 'master-nav-btn px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm no-underline';
        suite.innerHTML = '<span>🧭</span> <span>Suite de Campo</span>';
        nav.appendChild(gw);
        nav.appendChild(suite);
      }
      // En Comunidad (:7780): alternar rápido entre Tablero Mesa (6 modales) y El Panal SVG (11 hexágonos)
      if (P === 'comunidad') {
        const mesaBtn = document.createElement('button');
        mesaBtn.type = 'button';
        mesaBtn.className = 'master-nav-btn px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm';
        mesaBtn.innerHTML = '<span>🤝</span> <span>Mesa (6 Herramientas)</span>';
        mesaBtn.addEventListener('click', () => { if (typeof window.openBranchBoard === 'function') window.openBranchBoard('vecinal'); });
        const panalBtn = document.createElement('button');
        panalBtn.type = 'button';
        panalBtn.className = 'master-nav-btn px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm';
        panalBtn.innerHTML = '<span>🐝</span> <span>El Panal (11 Hexágonos)</span>';
        panalBtn.addEventListener('click', () => { if (typeof window.switchMasterView === 'function') window.switchMasterView('panal'); });
        nav.appendChild(mesaBtn);
        nav.appendChild(panalBtn);
      }
    }
    refreshHeader();
    // Texto del botón de entrada del pórtico
    document.querySelectorAll('#alchemicalAppSplash button').forEach(b => {
      if (/Entrar al Predio/i.test(b.textContent)) b.textContent = C.enterLabel;
    });
  }

  // ─────────────────────────── Landing / vistas ───────────────────────────
  let entered = false;
  function enterProduct() {
    if (entered) return;
    entered = true;
    setTimeout(() => {
      if (P === 'comunidad' && window.switchMasterView) window.switchMasterView('panal');
      if (P === 'rewild' && typeof window.openBranchBoard === 'function') window.openBranchBoard('exploracion');
    }, 80);
  }

  function wrapNavigation() {
    const orig = window.switchMasterView;
    if (typeof orig !== 'function') return;
    window.switchMasterView = function (viewId, mode) {
      if (P === 'satelite' && viewId === 'landing') viewId = 'cerrohero';
      if (P === 'comunidad' && viewId === 'landing') viewId = 'panal';
      if (P === 'gemelo' && (viewId === 'territory' || viewId === 'cuenca' || viewId === 'cerro')) {
        toast('🛰️ La cuenca vive en 5E Quinto Elemento. Aquí ves tu predio.');
        viewId = 'landing'; mode = undefined;
      }
      return orig.call(this, viewId, mode);
    };

    const origDismiss = window.dismissAlchemicalSplash;
    if (typeof origDismiss === 'function') {
      window.dismissAlchemicalSplash = function () {
        const r = origDismiss.apply(this, arguments);
        enterProduct();
        return r;
      };
    }
  }

  function toast(msg) {
    let t = $('productShellToast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'productShellToast';
      t.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:20000;background:#141c26;color:#f1f5f9;border:1px solid #2a3646;border-radius:10px;padding:10px 16px;font:600 13px -apple-system,Segoe UI,sans-serif;transition:opacity 200ms ease;opacity:0;pointer-events:none;';
      document.body.appendChild(t);
    }
    t.textContent = msg; t.style.opacity = '1';
    clearTimeout(t._h); t._h = setTimeout(() => { t.style.opacity = '0'; }, 3200);
  }

  function setInitialView() {
    if (P === 'satelite') {
      const land = $('view-landing'), hero = $('view-cerrohero');
      if (land && hero) {
        land.classList.remove('active-view');
        hero.classList.add('active-view');
        window.currentMasterView = 'cerrohero';
      }
    }
    if (P === 'gemelo') {
      const land = $('view-landing');
      if (!land) return;
      // Re-centrar a 5 estaciones; ocultar las que pertenecen a otros productos
      land.querySelectorAll('.diegetic-sprite-anchor').forEach(a => {
        const oc = (a.getAttribute('onclick') || '').trim();
        const key = Object.keys(GEMELO_STATIONS).find(k => oc.startsWith(k));
        if (key) {
          a.style.top = GEMELO_STATIONS[key].top;
          a.style.left = GEMELO_STATIONS[key].left;
        } else {
          a.style.display = 'none';
        }
      });
      // Barra informativa del taller
      land.querySelectorAll('span').forEach(sp => {
        const t = sp.textContent.trim();
        if (t === 'TALLER CENTRAL AOE') sp.textContent = 'TALLER DEL PREDIO';
        else if (t === 'Puesto de Mando Multiescala') sp.textContent = 'Gemelo Digital';
        else if (t === '9 Estaciones Diegéticas') sp.textContent = '5 Estaciones';
      });
    }
  }

  // ─────────────────────────── Expediente y Vault por producto ───────────────────────────
  function renderCuencaExpediente() {
    const box = $('exp-cuenca');
    const m = mgr();
    if (!box || !m) return;
    const a = m.getActiveSatAccount();
    const complete = a.methodology === 'complete';
    const linked = (a.gemeloIds || []).map(id => m.profiles[id]).filter(Boolean);
    const rows = linked.length
      ? linked.map(g => `<div class="flex items-center justify-between py-1.5 border-b border-stone-200 text-xs"><span class="font-semibold text-stone-800">${g.farmName}</span><span class="font-mono text-stone-500">${g.areaHa} ha · ${g.location}</span></div>`).join('')
      : '<div class="text-xs text-stone-500 py-1.5">Aún no hay predios vinculados a esta cuenca.</div>';
    box.innerHTML = `
      <div class="p-5 rounded-2xl bg-white border border-[#E7DAC6] space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div class="text-[10px] font-mono font-bold uppercase tracking-wider text-sky-700">Cuenta satelital activa</div>
            <h3 class="text-lg font-bold text-stone-900 font-serif">${a.basinName}</h3>
          </div>
          <span class="px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border ${complete ? 'bg-emerald-50 text-emerald-800 border-emerald-300' : 'bg-amber-50 text-amber-800 border-amber-300'}">${complete ? 'Metodología completa' : 'Metodología en construcción'}</span>
        </div>
        <div class="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
          <div class="p-2.5 rounded-lg bg-stone-50 border border-stone-200"><div class="text-stone-500">Titular</div><div class="font-bold text-stone-900">${a.ownerName}</div></div>
          <div class="p-2.5 rounded-lg bg-stone-50 border border-stone-200"><div class="text-stone-500">Río principal</div><div class="font-bold text-stone-900">${a.river || '—'}</div></div>
          <div class="p-2.5 rounded-lg bg-stone-50 border border-stone-200"><div class="text-stone-500">Superficie</div><div class="font-bold text-stone-900" style="font-variant-numeric:tabular-nums">${a.areaHa ? Number(a.areaHa).toLocaleString('es-CL') + ' ha' : 'Por definir'}</div></div>
          <div class="p-2.5 rounded-lg bg-stone-50 border border-stone-200"><div class="text-stone-500">Región</div><div class="font-bold text-stone-900">${a.region || '—'}</div></div>
        </div>
        <p class="text-xs text-stone-600 leading-relaxed">${a.description || ''}</p>
      </div>
      <div class="p-5 rounded-2xl bg-white border border-[#E7DAC6] space-y-2">
        <div class="flex items-center justify-between">
          <h4 class="text-sm font-bold text-stone-900 font-serif">Predios de esta cuenca (gemelos digitales)</h4>
          <a href="${window.AGRITWIN_GEMELO_URL || '/gemelo/'}" target="_blank" class="text-xs font-mono font-bold text-amber-700 hover:text-amber-900 no-underline">Abrir xGemeloDigital ↗</a>
        </div>
        ${rows}
      </div>
      <div id="expCuencaHealth" class="p-4 rounded-2xl bg-white border border-[#E7DAC6] text-xs text-stone-600">Verificando coherencia de datos compartidos…</div>`;
    fetch('/api/canonical/health', { cache: 'no-store' }).then(r => r.json()).then(h => {
      const el = $('expCuencaHealth');
      if (!el) return;
      el.innerHTML = h.ok
        ? `🟢 Datos compartidos coherentes · ${h.gemelos} gemelo(s) y ${h.satelites} cuenta(s) satelital(es) leen el mismo almacén.`
        : `🟡 Hay vínculos por revisar: ${h.issues.map(i => i.msg).join(' · ')}`;
    }).catch(() => {});
  }

  function setupExpediente() {
    const anyBtn = $('expTabBtn-b2b') || $('expTabBtn-catastro');
    if (!anyBtn) return;
    const bar = anyBtn.parentElement;
    const anyContent = $('exp-b2b') || $('exp-catastro');
    const holder = anyContent ? anyContent.parentElement : null;

    // Pestaña nueva solo para el Visor Satelital: resumen de la cuenta
    if (P === 'satelite' && bar && holder && !$('expTabBtn-cuenca')) {
      const b = document.createElement('button');
      b.id = 'expTabBtn-cuenca';
      b.className = anyBtn.className;
      b.innerHTML = '<span>🏔️</span> <span>Resumen de Cuenta</span>';
      b.setAttribute('onclick', "switchExpedienteTab('exp-cuenca')");
      bar.insertBefore(b, bar.firstChild);
      const c = document.createElement('div');
      c.id = 'exp-cuenca';
      c.className = 'exp-subcontent hidden space-y-5';
      holder.insertBefore(c, holder.firstChild);
    }

    document.querySelectorAll('.exp-subtab-btn').forEach(btn => {
      const tabId = 'exp-' + btn.id.replace('expTabBtn-', '');
      const keep = C.expTabs.includes(tabId);
      btn.style.display = keep ? '' : 'none';
      const content = $(tabId);
      if (!keep && content) content.remove();
    });

    if (typeof window.switchExpedienteTab === 'function') {
      const orig = window.switchExpedienteTab;
      window.switchExpedienteTab = function (tabId) {
        if (C.expTabs.length && !C.expTabs.includes(tabId)) tabId = C.expTabs[0];
        const r = orig.call(this, tabId);
        if (tabId === 'exp-cuenca') renderCuencaExpediente();
        return r;
      };
      if (C.expTabs.length) window.switchExpedienteTab(C.expTabs[0]);
    }
    const h = document.querySelector('#view-expediente h2');
    if (h && C.expTitle) h.textContent = C.expTitle;
  }

  function setupVault() {
    document.querySelectorAll('.docs-subtab-btn').forEach(btn => {
      const tabId = 'docs-' + btn.id.replace('docsTabBtn-', '');
      btn.style.display = C.vaultTabs.includes(tabId) || !C.vaultTabs.length ? '' : 'none';
    });
    if (typeof window.switchDocsTab === 'function' && C.vaultTabs.length) {
      const orig = window.switchDocsTab;
      window.switchDocsTab = function (tabId) {
        const mapped = tabId;
        const allowedRaw = ['docs-pipeline', 'docs-scripts', 'docs-reporter', 'docs-biomes', 'docs-benchmark-suite', 'docs-benchmark', 'mod-teorico-9-incertidumbre'];
        if (!tabId || (!C.vaultTabs.includes(mapped) && !allowedRaw.includes(mapped))) tabId = C.vaultTabs[0];
        return orig.call(this, tabId);
      };
      window.switchDocsTab(C.vaultTabs[0]);
    }
    const h = document.querySelector('#view-docs h2');
    if (h && C.vaultTitle) h.textContent = C.vaultTitle;

    // Filtrar submódulos de Arquitectura (#docs-arch) según producto para no mezclar explicaciones
    const archKeep = P === 'satelite' ? ['pipeline', 'stack', 'engines', 'destine'] : P === 'gemelo' ? ['arbol', 'aoe', 'nested', 'stack'] : null;
    if (archKeep) {
      ['pipeline', 'nested', 'stack', 'arbol', 'aoe', 'engines', 'destine'].forEach(k => {
        const b = $('arch-nav-' + k);
        if (b) b.style.display = archKeep.includes(k) ? '' : 'none';
      });
      if (typeof window.switchArchModule === 'function') {
        try { window.switchArchModule(archKeep[0]); } catch (e) {}
      }
    }
    const scopeText = P === 'satelite'
      ? '🛰️ Alcance: documentación técnica de 5E Quinto Elemento (Cuenca 122.070 ha · clima, heladas, crecidas y modelos de suelo).'
      : P === 'gemelo'
      ? '🏡 Alcance: documentación técnica de xGemeloDigital (Predio 3D 24.8 ha · manejo de recursos, cultivos, ganadería y sensores).'
      : '';
    if (scopeText) {
      ['docs-arch', 'docs-uq'].forEach(id => {
        const pane = $(id);
        if (pane && !pane.querySelector('.vault-product-scope')) {
          const note = document.createElement('div');
          note.className = 'vault-product-scope mb-3 px-3.5 py-2 rounded-xl bg-stone-900/90 text-stone-100 border border-stone-700 text-xs font-mono';
          note.textContent = scopeText;
          pane.insertBefore(note, pane.firstChild);
        }
      });
    }
  }

  // ─────────────────────────── Asesores por producto ───────────────────────────
  function setupAdvisors() {
    try {
      if (typeof ADVISORS_DATA === 'undefined') return;
      Object.keys(ADVISORS_DATA).forEach(k => {
        if (!C.twins.includes(ADVISORS_DATA[k].twin)) delete ADVISORS_DATA[k];
      });
      const first = Object.keys(ADVISORS_DATA)[0];
      if (first && typeof selectedAdvisorInCarouselId !== 'undefined' && !ADVISORS_DATA[selectedAdvisorInCarouselId]) {
        selectedAdvisorInCarouselId = first;
      }
      if (typeof renderAdvisorCarousel === 'function') renderAdvisorCarousel();
    } catch (e) { console.warn('[ProductShell] asesores:', e); }
  }

  // ─────────────────────────── Sensores en Vivo (solo Gemelo) ───────────────────────────
  function setupSensores() {
    if (P !== 'gemelo') return;
    const sel = $('telemetryNodeSelector');
    if (sel) {
      // Las napas APR son de cuenca → viven en 5E Quinto Elemento
      sel.querySelectorAll('optgroup').forEach(g => { if (/APR/i.test(g.label)) g.remove(); });
      if (!$('btnCajaIP67')) {
        const b = document.createElement('button');
        b.id = 'btnCajaIP67';
        b.type = 'button';
        b.className = 'px-3 py-2 rounded-xl bg-amber-600/20 hover:bg-amber-600/35 border border-amber-500/50 text-amber-200 text-xs font-mono font-bold cursor-pointer transition-colors';
        b.textContent = '📟 Caja de Terreno IP67';
        b.addEventListener('click', () => { if (typeof window.openCajaTerrenoHubModal === 'function') window.openCajaTerrenoHubModal('general'); });
        sel.parentElement.insertBefore(b, sel.nextSibling);
      }
    }
    const t = document.querySelector('#view-telemetry h2');
    if (t) t.textContent = 'Sensores en Vivo';
  }

  // ─────────────────────────── Tutorial por producto ───────────────────────────
  function setupTutorial() {
    if (P !== 'satelite') return;
    ['tree', 'predio', 'vecinos', 'iot'].forEach(id => {
      const btn = $('tabBtn-game-' + id);
      if (btn) btn.style.display = 'none';
    });
    if (typeof window.switchAgroGameTab === 'function') {
      try { window.switchAgroGameTab('cuenca'); } catch (e) {}
    }
  }

  // ─────────────────────────── Arranque ───────────────────────────
  function init() {
    injectCss();
    wrapNavigation();
    setupHeader();
    setInitialView();
    setupExpediente();
    setupVault();
    setupAdvisors();
    setupSensores();
    setupTutorial();
    window.addEventListener('agritwin:profileChanged', refreshHeader);
    window.addEventListener('agritwin:satAccountChanged', refreshHeader);
    // el almacén canónico puede traer cuentas nuevas tras unos ms
    setTimeout(refreshHeader, 900);
    window.__productShellReady = true;
    document.documentElement.classList.add('gemelo-ready');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
