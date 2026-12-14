/**
 * 5E-Test Static Runtime Shim (demo-5e-test.js)
 * -----------------------------------------------------------------------------
 * 1. Resuelve rutas absolutas /... de forma relativa al subdirectorio donde esté
 *    desplegado 5E-Test (funciona tanto en / como en /5E-Test/ de GitHub Pages).
 * 2. Intercepta llamadas /api/* devolviendo snapshots precalculados en fixtures/.
 * 3. Bloquea la creación de nuevas cuencas/predios y oculta enlaces locales (:7777).
 */
(function () {
  'use strict';

  const BASE_URL = (function () {
    try {
      const cs = document.currentScript;
      if (cs && cs.src) {
        return cs.src.replace(/\/ui\/demo-5e-test\.js(?:\?.*)?$/, '/');
      }
    } catch (e) {}
    const p = window.location.pathname || '/';
    return window.location.origin + (p.endsWith('/') ? p : p.replace(/\/[^/]*$/, '/'));
  })();
  window.__E5_TEST_BASE_URL__ = BASE_URL;

  function toRel(pathOrUrl) {
    const clean = String(pathOrUrl || '').replace(/^\/+/, '');
    return BASE_URL + clean;
  }

  const nativeFetch = window.fetch.bind(window);
  const mem = {};

  async function loadFixture(relPath) {
    if (!mem[relPath]) {
      const r = await nativeFetch(toRel(relPath));
      if (!r.ok) throw new Error('Fixture HTTP ' + r.status + ': ' + relPath);
      mem[relPath] = await r.json();
    }
    return mem[relPath];
  }

  function jsonResponse(obj, status = 200) {
    return new Response(JSON.stringify(obj), {
      status,
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    });
  }

  function pickClosest(arr, scoreFn) {
    if (!arr || !arr.length) return {};
    let best = arr[0];
    let bestD = Infinity;
    for (let i = 0; i < arr.length; i++) {
      const d = scoreFn(arr[i]);
      if (d < bestD) { bestD = d; best = arr[i]; }
    }
    return best;
  }

  window.fetch = async function (input, init) {
    let rawUrl = typeof input === 'string' ? input : (input && input.url) || '';
    const method = ((init && init.method) || (typeof input !== 'string' && input && input.method) || 'GET').toUpperCase();

    // No tocar peticiones externas HTTPS (OpenStreetMap, ESRI, Tailwind, Leaflet, KaTeX)
    if (/^https?:\/\//i.test(rawUrl) && !rawUrl.startsWith(window.location.origin)) {
      return nativeFetch(input, init);
    }

    let pathname = rawUrl;
    let searchParams = new URLSearchParams();
    try {
      const u = new URL(rawUrl, window.location.href);
      pathname = u.pathname;
      searchParams = u.searchParams;
    } catch (e) {}

    // Quitar prefijo del subpath (ej. /5E-Test/api/... -> /api/...)
    let basePath = '/';
    try { basePath = new URL(BASE_URL).pathname; } catch (e) {}
    let normPath = pathname;
    if (basePath !== '/' && normPath.startsWith(basePath)) {
      normPath = '/' + normPath.slice(basePath.length);
    }
    if (!normPath.startsWith('/')) normPath = '/' + normPath;

    // Archivos estáticos servidos desde la raíz de 5E-Test
    if (/^\/(data|partials|docs|scripts|5e-assets|assets|ui|js)\//i.test(normPath)) {
      const target = toRel(normPath.slice(1) + (searchParams.toString() ? '?' + searchParams.toString() : ''));
      return nativeFetch(target, init);
    }

    // Interceptar endpoints /api/* con fixtures estáticos precalculados
    if (normPath.startsWith('/api/') || normPath.startsWith('/cuenca/api/')) {
      const apiPath = normPath.replace(/^\/cuenca/, '');

      if (apiPath === '/api/weather/full-168h') {
        return jsonResponse(await loadFixture('fixtures/weather_full_168h.json'));
      }
      if (apiPath === '/api/telemetry/summary') {
        return jsonResponse(await loadFixture('fixtures/telemetry_summary.json'));
      }
      if (apiPath === '/api/sat/stac/passes') {
        return jsonResponse(await loadFixture('fixtures/stac_passes.json'));
      }
      if (apiPath === '/api/sat/indices/summary') {
        return jsonResponse(await loadFixture('fixtures/sat_indices.json'));
      }
      if (apiPath === '/api/pipelines/status') {
        return jsonResponse(await loadFixture('data/precomputed/pipeline_manifest.json'));
      }
      if (apiPath === '/api/pipelines/run') {
        return jsonResponse({
          ok: false,
          log: '🔒 Modo 5E-Test (Demo Estático): los pipelines Python offline están deshabilitados en el cascarón público.'
        });
      }
      if (apiPath === '/api/h3/basin') {
        const res = searchParams.get('res') || '7';
        const file = res === '8' ? 'fixtures/h3_basin_res8.json' : (res === '9' ? 'fixtures/h3_basin_res9.json' : 'fixtures/h3_basin_res7.json');
        return jsonResponse(await loadFixture(file));
      }
      if (apiPath.startsWith('/api/h3/cell/')) {
        const h3Id = decodeURIComponent(apiPath.split('/').pop() || '');
        const bundle = await loadFixture('fixtures/h3_cells_bundle.json');
        const hit = bundle[h3Id] || bundle[Object.keys(bundle)[0]];
        return jsonResponse(hit || { error: 'Celda base no encontrada' }, hit ? 200 : 404);
      }
      if (apiPath === '/api/simulation/frost') {
        return jsonResponse(await loadFixture('fixtures/frost_grid.json'));
      }
      if (apiPath === '/api/simulation/basin-scenarios') {
        const lut = await loadFixture('fixtures/basin_scenarios_lut.json');
        const dt = parseFloat(searchParams.get('dt')); const dtV = Number.isFinite(dt) ? dt : 2.5;
        const rain = parseFloat(searchParams.get('rain')); const rainV = Number.isFinite(rain) ? rain : 45;
        const fill = parseFloat(searchParams.get('tranque_fill')); const fillV = Number.isFinite(fill) ? fill : 65;
        const wind = parseFloat(searchParams.get('wind')); const windV = Number.isFinite(wind) ? wind : 58;
        const shear = parseFloat(searchParams.get('shear')); const shearV = Number.isFinite(shear) ? shear : 14;
        const brk = parseFloat(searchParams.get('break_w')); const brkV = Number.isFinite(brk) ? brk : 45;

        const cc = pickClosest(lut.cc_lut, x => Math.abs(x.dt - dtV) * 25 + Math.abs(x.rain - rainV));
        const kl = pickClosest(lut.keyline_lut, x => Math.abs(x.q_in - (cc.amplified_peak_flow_m3s || 120)) + Math.abs(x.fill - fillV) * 1.5);
        const wu = pickClosest(lut.wui_lut, x => Math.abs(x.wind - windV) + Math.abs(x.shear - shearV) * 4 + Math.abs(x.breakW - brkV));
        return jsonResponse({
          autonomous_5e: true,
          demo_5e_test: true,
          inputs: { dt: dtV, rain24h: rainV, windKmh: windV, breakW: brkV, shearMs: shearV },
          clausius_clapeyron: cc,
          keyline_buffer: kl,
          wui_firebreak: wu,
          nocturnal_frost: lut.frost_pair,
          provenance: '🧮 Lookup Table Precalculada 5E-Test (0 motores expuestos)'
        });
      }
      if (apiPath === '/api/simulation/assimilate') {
        return jsonResponse({
          ok: false,
          error: '🔒 Calibración Kalman en servidor deshabilitada en 5E-Test (Demo Estático).'
        });
      }
      if (apiPath === '/api/simulation/run') {
        return jsonResponse(await loadFixture('fixtures/simulation_run.json'));
      }
      if (apiPath.startsWith('/api/ogc/edr/collections/soil_moisture_profiles/position')) {
        return jsonResponse(await loadFixture('fixtures/ogc_edr_default.json'));
      }
      if (apiPath === '/api/zalf/hexgrid') {
        if (method === 'POST') {
          return jsonResponse({
            ok: false,
            demo_5e_test: true,
            is_inside_meniel: true,
            materialize_in_3d: false,
            message: '🔒 Edición y generación dinámica de mallas CutSheetRX deshabilitada en 5E-Test.'
          });
        }
        const lvl = searchParams.get('level') || 'n3';
        const f = lvl === 'n2' ? 'fixtures/hexgrid_n2.json' : (lvl === 'n4' ? 'fixtures/hexgrid_n4.json' : 'fixtures/hexgrid_n3.json');
        return jsonResponse(await loadFixture(f));
      }
      if (apiPath === '/api/canonical/accounts') {
        return jsonResponse(await loadFixture('fixtures/canonical_accounts.json'));
      }
      if (apiPath.startsWith('/api/canonical/accounts/') || apiPath === '/api/canonical/accounts/sync') {
        return jsonResponse(await loadFixture('fixtures/canonical_accounts.json'));
      }
      if (apiPath === '/api/canonical/health' || apiPath === '/api/health') {
        return jsonResponse({ status: 'ok', ok: true, demo_5e_test: true, service: '5E-Test Demo Estático', gemelos: 1, satelites: 1 });
      }
      if (apiPath === '/api/notes' || apiPath === '/api/projects') {
        return jsonResponse([]);
      }
      if (apiPath === '/api/enclosure/status') {
        return jsonResponse({ status: 'ok', demo_5e_test: true, enclosure: 'nominal' });
      }
      return jsonResponse({ ok: false, demo_5e_test: true, message: 'Endpoint no activo en 5E-Test: ' + apiPath }, 200);
    }

    return nativeFetch(input, init);
  };

  // Reescribir enlaces y avatares con / inicial tras renderizarse en #e5Main / body
  function rewriteRootRelativeDomUrls(root) {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll('a[href^="/"], img[src^="/"]').forEach(el => {
      const attr = el.tagName === 'IMG' ? 'src' : 'href';
      const val = el.getAttribute(attr);
      if (val && /^\/(docs|data|5e-assets|assets|scripts|partials)\//i.test(val)) {
        el.setAttribute(attr, toRel(val.slice(1)));
      }
    });
  }

  function applyDemoLockdowns() {
    // 1. Etiqueta visual clara en cabecera 5E-Test
    const pill = document.querySelector('#e5Header .e5-pill');
    if (pill && pill.textContent !== '5E-TEST DEMO') {
      pill.textContent = '5E-TEST DEMO';
      pill.title = 'Cascarón estático de demostración sobre Cuenca Base Maule Sur (sin motores privados ni alta de predios)';
    }

    // 2. Bloquear creación/eliminación de cuencas y predios en farmProfileManager
    if (window.farmProfileManager && !window.farmProfileManager.__e5TestLocked) {
      window.farmProfileManager.__e5TestLocked = true;
      const blocked = () => {
        alert('🔒 Modo 5E-Test (Demo Estático): solo está disponible la Cuenca Base Maule Sur (Fundo Meniel). Para crear nuevos predios o cuencas utiliza 5E Full.');
        return null;
      };
      window.farmProfileManager.createSatAccount = blocked;
      window.farmProfileManager.deleteSatAccount = blocked;
      window.farmProfileManager.createProfile = blocked;
      window.farmProfileManager.deleteProfile = blocked;
    }

    // 3. Bloquear botón "+ Registrar Nueva Cuenca" y link localhost:7777
    const newBasinCfg = document.getElementById('e5CfgNewBasin');
    if (newBasinCfg && !newBasinCfg.dataset.locked) {
      newBasinCfg.dataset.locked = '1';
      newBasinCfg.textContent = '🔒 Solo Cuenca Base (5E-Test)';
      newBasinCfg.style.opacity = '0.65';
      newBasinCfg.onclick = (e) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        alert('🔒 En 5E-Test no se pueden crear nuevas cuencas. Estás explorando la cuenca base precargada (Cuenca Maule Sur).');
      };
    }
    const gemeloLink = document.querySelector('#e5Sidebar a[href*="7777"]');
    if (gemeloLink && !gemeloLink.dataset.locked) {
      gemeloLink.dataset.locked = '1';
      gemeloLink.textContent = '🔒 Gemelo 3D (Solo Full)';
      gemeloLink.style.opacity = '0.6';
      gemeloLink.onclick = (e) => {
        e.preventDefault();
        alert('🔒 xGemeloDigital 3D (:7777) no forma parte de 5E-Test. Solicita al equipo la versión Full local.');
      };
    }
    rewriteRootRelativeDomUrls(document.body);
  }

  document.addEventListener('DOMContentLoaded', () => {
    applyDemoLockdowns();
    const obs = new MutationObserver(() => applyDemoLockdowns());
    obs.observe(document.body, { childList: true, subtree: true });
  });
})();
