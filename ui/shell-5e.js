/**
 * 5E Quinto Elemento — Cáscara Profesional de 2 Niveles (`shell-5e.js`)
 * -----------------------------------------------------------------------------
 * Nivel 1: App SaaS (Cabecera 48px + Sidebar 224px con 11 botones + 5 Temas)
 * Nivel 2: Visor Satelital Intacto (Sidebar plegado a 56px + Mapa 2x3 + M2 Crameri)
 * 100% conectado a las APIs autónomas de :7778.
 */
(function () {
  'use strict';
  if (window.AGRITWIN_PRODUCT !== 'satelite') return;
  if (window.__e5ShellMounted) return;
  window.__e5ShellMounted = true;

  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const getJSON = (u) => fetch(u, { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); });

  const THEMES = [
    { id: 'grafito-papel', name: 'Grafito & Papel (Principal)', desc: 'Marco Grafito & Ámbar oscuro con hoja clara de alta lectura.', swatch: '#f59e0b' },
    { id: 'grafito',       name: 'Grafito Nocturno', desc: 'Todo oscuro en Grafito & Ámbar para trabajo nocturno.', swatch: '#d97706' },
    { id: 'terreno',       name: 'Luz de Campo (Todo Claro)', desc: 'Modo diurno completo para lectura directa bajo sol.', swatch: '#0369a1' }
  ];

  const NAV_ITEMS = [
    { id: 'resumen',       icon: '📊', label: 'Resumen de Cuenca' },
    { id: 'mapa',          icon: '🗺️', label: 'Visor Satelital' },
    { id: 'cobertura',     icon: '🛸', label: 'Cobertura & Paisaje' },
    { id: 'clima',         icon: '⚡', label: 'Clima, Crecidas & Riesgos' },
    { id: 'hidrologia',    icon: '💧', label: 'Hidrología' },
    { id: 'suelo',         icon: '🌱', label: 'Análisis de Suelo' },
    { id: 'estaciones',    icon: '📡', label: 'Red de Estaciones' },
    { id: 'expediente',    icon: '📜', label: 'Expediente' },
    { id: 'asesores',      icon: '🧭', label: 'Asesores' },
    { id: 'documentacion', icon: '📚', label: 'Documentación' },
    { id: 'configuracion', icon: '⚙️', label: 'Configuración' }
  ];

  const state = {
    tab: 'resumen',
    theme: THEMES.some(t => t.id === localStorage.getItem('e5_theme_v3')) ? localStorage.getItem('e5_theme_v3') : 'grafito-papel',
    weather: null,
    telemetry: null,
    stac: null,
    pipelines: null,
    alerts: [],
    alertCfg: (() => { try { return Object.assign({ frostC: 2.0, windKmh: 22, fwi: 18, rawVwc: 0.27 }, JSON.parse(localStorage.getItem('e5_alert_cfg') || '{}')); } catch (e) { return { frostC: 2.0, windKmh: 22, fwi: 18, rawVwc: 0.27 }; } })(),
    fieldActions: (() => { try { return JSON.parse(localStorage.getItem('e5_field_actions_v1') || '{}') || {}; } catch (e) { return {}; } })()
  };

  const ALERT_ACTIONS = {
    frost: 'Control preventivo en vaguadas activado',
    fwi: 'Faja cortafuego y restricción de chispa verificada',
    wind: 'Pulverización suspendida por deriva',
    raw: 'Pulso de riego programado en sector'
  };

  function saveFieldActions() {
    try { localStorage.setItem('e5_field_actions_v1', JSON.stringify(state.fieldActions)); } catch (e) {}
  }

  function updateAlertBadge() {
    const badge = document.getElementById('e5AlertBadge');
    if (!badge) return;
    const accId = getActiveAccount()?.id || 'cuenca-maule-sur';
    const pending = state.alerts.filter(a => a.sev !== 'ok' && !state.fieldActions[`${accId}:${a.id}`]).length;
    badge.textContent = pending ? String(pending) : '';
    badge.style.display = pending ? 'inline-flex' : 'none';
  }

  function setTheme(id) {
    state.theme = THEMES.some(t => t.id === id) ? id : 'grafito-papel';
    document.documentElement.setAttribute('data-5e-theme', state.theme);
    try { localStorage.setItem('e5_theme_v3', state.theme); } catch (e) {}
    if (state.tab === 'configuracion') renderMainContent();
  }

  function getActiveAccount() {
    try {
      if (window.farmProfileManager && typeof window.farmProfileManager.getActiveSatAccount === 'function') {
        return window.farmProfileManager.getActiveSatAccount();
      }
    } catch (e) {}
    return { id: 'cuenca-maule-sur', basinName: 'Cuenca Maule Sur · Río Longaví', ownerName: 'Titular', areaHa: 122070, lat: -36.208, lng: -71.608, isReference: true };
  }

  function buildAlertsFromWeather(w) {
    const h = w && w.hourly;
    if (!h) return [];
    const cfg = state.alertCfg;
    const out = [];
    const temps = h.temperature_2m || [];
    const winds = h.wind_speed_10m || [];
    const fwis  = h.fwi || [];
    const vwcs  = h.soil_moisture_0_10 || [];
    const minT = temps.length ? Math.min(...temps) : 5;
    const minTIdx = temps.indexOf(minT);
    if (minT <= cfg.frostC) out.push({ id: 'frost', sev: minT <= 0 ? 'crit' : 'warn', title: minT <= 0 ? `Helada proyectada (${minT.toFixed(1)} °C)` : `Riesgo de helada bajo ${cfg.frostC} °C (${minT.toFixed(1)} °C)`, detail: `Hora +${minTIdx}h del pronóstico 168h. Activar control preventivo en vaguadas.`, hourIdx: minTIdx, crameriVar: 'temp' });
    const maxFwi = fwis.length ? Math.max(...fwis) : 0;
    const maxFwiIdx = fwis.indexOf(maxFwi);
    if (maxFwi >= cfg.fwi) out.push({ id: 'fwi', sev: maxFwi >= 25 ? 'crit' : 'warn', title: `Peligro de incendio FWI ${maxFwi.toFixed(1)} (umbral ${cfg.fwi})`, detail: `Pico en hora +${maxFwiIdx}h. Revisar fajas cortafuego y capa Rothermel 2D.`, hourIdx: maxFwiIdx, crameriVar: 'fwi' });
    const maxW = winds.length ? Math.max(...winds) : 0;
    const maxWIdx = winds.indexOf(maxW);
    if (maxW >= cfg.windKmh) out.push({ id: 'wind', sev: 'warn', title: `Ráfagas de viento (${maxW.toFixed(1)} km/h · umbral ${cfg.windKmh})`, detail: `Pico en hora +${maxWIdx}h. Evitar pulverizaciones por deriva.`, hourIdx: maxWIdx, crameriVar: 'wind' });
    const minVwc = vwcs.length ? Math.min(...vwcs) : 0.30;
    const minVwcIdx = vwcs.indexOf(minVwc);
    if (minVwc <= cfg.rawVwc) out.push({ id: 'raw', sev: 'warn', title: `Agotamiento hídrico bajo RAW (${minVwc.toFixed(3)} m³/m³)`, detail: `Hora +${minVwcIdx}h. Programar pulso de riego.`, hourIdx: minVwcIdx, crameriVar: 'taw' });
    if (!out.length) out.push({ id: 'ok', sev: 'ok', title: 'Sin alertas críticas bajo tus umbrales (168h)', detail: 'Temperatura, viento, FWI y humedad de suelo en rango operativo estable.', hourIdx: 9, crameriVar: 'temp' });
    return out;
  }

  function getCurrentHourIdx(h) {
    const times = h && Array.isArray(h.time) ? h.time : [];
    if (!times.length) return 0;
    const nowMs = Date.now();
    let bestIdx = 0, bestDiff = Infinity;
    for (let i = 0; i < times.length; i++) {
      const t = Date.parse(times[i]);
      if (Number.isFinite(t)) {
        const d = Math.abs(t - nowMs);
        if (d < bestDiff) { bestDiff = d; bestIdx = i; }
      }
    }
    return bestIdx;
  }

  function buildWeeklyAgroSummary(w) {
    const h = w && w.hourly;
    if (!h || !Array.isArray(h.temperature_2m) || h.temperature_2m.length < 24) return null;
    const temps = h.temperature_2m || [];
    const winds = h.wind_speed_10m || [];
    const rains = h.precipitation_mm || h.precipitation || [];
    const days = [];
    let totalChill = 0, totalGdd = 0, totalRain = 0, optSprayDays = 0;
    const dayNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    const now = new Date();

    for (let d = 0; d < 7; d++) {
      const s = d * 24, e = Math.min(temps.length, s + 24);
      if (s >= temps.length) break;
      const tSlice = temps.slice(s, e).map(Number);
      const wSlice = winds.slice(s, e).map(Number);
      const rSlice = rains.slice(s, e).map(Number);
      const tMin = Math.min(...tSlice), tMax = Math.max(...tSlice);
      const windMax = wSlice.length ? Math.max(...wSlice) : 0;
      const rainMm = rSlice.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0);
      const chill = tSlice.filter(v => v < 7.0).length;
      const gdd = Math.max(0, ((tMin + tMax) / 2) - 10.0);
      totalChill += chill; totalGdd += gdd; totalRain += rainMm;

      let spray = { code: 'ok', icon: '🟢', label: 'Óptima', color: 'var(--e5-ok)' };
      if (rainMm >= 2.0 || windMax >= 22 || tMax >= 32) spray = { code: 'crit', icon: '🔴', label: 'Evitar', color: 'var(--e5-crit)' };
      else if (windMax >= 15 || tMax >= 28 || tMin <= 1.0) spray = { code: 'warn', icon: '🟡', label: 'Parcial', color: 'var(--e5-warn)' };
      if (spray.code === 'ok') optSprayDays++;

      const dt = new Date(now.getTime() + d * 86400000);
      const label = d === 0 ? 'Hoy' : d === 1 ? 'Mañana' : `${dayNames[dt.getDay()]} ${dt.getDate()}`;
      days.push({ label, tMin, tMax, rainMm, windMax, chill, gdd, spray, hourIdx: s + 9 });
    }
    return { days, totalChill, totalGdd: Number(totalGdd.toFixed(1)), totalRain: Number(totalRain.toFixed(1)), optSprayDays };
  }

  function svgLineChart(values, opts) {
    if (!Array.isArray(values) || values.length < 2) return '<div class="e5-mono" style="font-size:11px;color:var(--e5-muted);">Sin serie horaria disponible.</div>';
    const W = 520, H = 130, P = 18;
    const min = opts.min != null ? Math.min(opts.min, ...values) : Math.min(...values);
    const max = opts.max != null ? Math.max(opts.max, ...values) : Math.max(...values);
    const span = Math.max(1e-6, max - min);
    const xOf = (i) => P + (i / (values.length - 1)) * (W - P * 2);
    const yOf = (v) => H - P - ((v - min) / span) * (H - P * 2);
    const pts = values.map((v, i) => `${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).join(' ');
    const areaPts = `${P},${H - P} ${pts} ${(W - P).toFixed(1)},${H - P}`;
    const thrY = opts.threshold != null ? yOf(opts.threshold) : null;
    return `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:130px;display:block;">
        ${thrY != null ? `<line x1="${P}" y1="${thrY.toFixed(1)}" x2="${W - P}" y2="${thrY.toFixed(1)}" stroke="${opts.thresholdColor || '#ef4444'}" stroke-width="1" stroke-dasharray="4 4" />
        <text x="${W - P - 2}" y="${Math.max(11, thrY - 3).toFixed(1)}" text-anchor="end" fill="${opts.thresholdColor || '#ef4444'}" font-size="9.5" font-family="ui-monospace,monospace">${esc(opts.thresholdLabel || '')}</text>` : ''}
        <polygon points="${areaPts}" fill="${opts.fill || 'rgba(14,165,233,0.12)'}" />
        <polyline points="${pts}" fill="none" stroke="${opts.stroke || 'var(--e5-accent)'}" stroke-width="2" />
        <text x="${P}" y="11" fill="var(--e5-muted)" font-size="9.5" font-family="ui-monospace,monospace">Máx ${max.toFixed(opts.dec ?? 1)} ${esc(opts.unit || '')}</text>
        <text x="${P}" y="${H - 3}" fill="var(--e5-muted)" font-size="9.5" font-family="ui-monospace,monospace">Mín ${min.toFixed(opts.dec ?? 1)} ${esc(opts.unit || '')} · 168 horas (7 días)</text>
      </svg>`;
  }

  function runWhenMapReady(fn, opts = {}) {
    selectTab('mapa');
    const targetId = opts.targetId || null;
    const deadline = performance.now() + (opts.timeoutMs || 2500);
    const check = () => {
      const vt = document.getElementById('view-territory');
      const mapVisible = vt && vt.offsetWidth > 0 && document.documentElement.getAttribute('data-5e-mode') === 'map';
      const targetOk = !targetId || Boolean(document.getElementById(targetId));
      const leafletOk = Boolean(window.map || typeof window.openCerroMap === 'function');
      if (mapVisible && targetOk && leafletOk) {
        try { window.map?.invalidateSize?.(); } catch (e) {}
        try { fn(); } catch (e) {}
        return;
      }
      if (performance.now() < deadline) {
        requestAnimationFrame(check);
      } else {
        try { fn(); } catch (e) {}
      }
    };
    requestAnimationFrame(check);
  }
  window.__e5WhenMapReady = runWhenMapReady;

  function openMapAt(crameriVar, hourIdx) {
    runWhenMapReady(() => {
      if (hourIdx != null) {
        const sl = document.getElementById('hubScrubberSlider');
        if (sl) { sl.value = String(hourIdx); if (typeof window.onHubScrubberInput === 'function') window.onHubScrubberInput(hourIdx); }
      }
      if (crameriVar) {
        const sel = document.getElementById('agriCrameriVarSel');
        if (sel) { sel.value = crameriVar; sel.dispatchEvent(new Event('change')); }
      }
    }, { targetId: crameriVar ? 'agriCrameriVarSel' : (hourIdx != null ? 'hubScrubberSlider' : null) });
  }

  function exportExecutiveReport() {
    const acc = getActiveAccount();
    const t = state.telemetry || {};
    const ws = t.weather_summary || {};
    const rv = t.hydrology?.river || {};
    const rs = t.hydrology?.reservoir || {};
    const w = window.open('', '_blank', 'width=860,height=720');
    if (!w) return;
    w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Boletín 5E · ${esc(acc.basinName)}</title>
      <style>body{font-family:-apple-system,BlinkMacSystemFont,sans-serif;color:#0f172a;padding:32px;max-width:780px;margin:auto;line-height:1.5;}
      h1{font-size:20px;margin:0 0 4px;} .meta{color:#475569;font-size:12px;margin-bottom:20px;border-bottom:1px solid #cbd5e1;padding-bottom:10px;}
      .grid{display:grid;grid-template-columns:repeat(2,1fr);gap:12px;margin:16px 0;} .box{border:1px solid #cbd5e1;border-radius:8px;padding:12px;}
      .k{font-size:11px;color:#475569;text-transform:uppercase;} .v{font-size:18px;font-weight:700;font-family:ui-monospace,monospace;}
      ul{padding-left:18px;} @media print{button{display:none;}}</style></head><body>
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <div><h1>5E Quinto Elemento — Boletín Ejecutivo de Cuenca</h1>
        <div class="meta">${esc(acc.basinName)} · ${acc.areaHa ? Number(acc.areaHa).toLocaleString('es-CL') + ' ha' : 'Área por definir'} · Emitido: ${new Date().toLocaleString('es-CL')}</div></div>
        <button onclick="window.print()" style="padding:8px 14px;background:#0369a1;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:700;">Imprimir / Guardar PDF</button>
      </div>
      <div class="grid">
        <div class="box"><div class="k">Clima Actual (Open-Meteo 168h)</div><div class="v">${ws.temp_air_c ?? '--'} °C · HR ${ws.humidity_pct ?? '--'}%</div><div>Viento ${ws.wind_speed_kmh ?? '--'} km/h · Lluvia 24h: ${ws.precip_24h_mm ?? 0} mm</div></div>
        <div class="box"><div class="k">Hidrología de Cuenca (DGA / Modelo)</div><div class="v">${rv.caudal_m3_s ?? '--'} m³/s · Bullileo ${rs.llenado_pct ?? '--'}%</div><div>Volumen embalse: ${rs.volumen_actual_hm3 ?? '--'} hm³</div></div>
      </div>
      <h3>Alertas Proyectadas (Próximas 168h)</h3>
      <ul>${state.alerts.map(a => `<li><b>${esc(a.title)}</b> — ${esc(a.detail)}</li>`).join('')}</ul>
      <h3>Estaciones Públicas de Cuenca</h3>
      <ul>${(t.stations || []).map(s => `<li><b>${esc(s.name)}</b> (${esc(s.network)}) — ${esc(JSON.stringify(s.readings || {}))}</li>`).join('')}</ul>
    </body></html>`);
    w.document.close();
  }

  function renderMainContent() {
    const main = document.getElementById('e5Main');
    if (!main) return;
    const acc = getActiveAccount();

    if (state.tab === 'resumen') {
      const h = state.weather?.hourly || {};
      const nowIdx = getCurrentHourIdx(h);
      const tArr = h.temperature_2m || [];
      const vwcArr = h.soil_moisture_0_10 || [];
      const tNow = tArr[nowIdx] != null ? Number(tArr[nowIdx]).toFixed(1) : '--';
      const wNow = h.wind_speed_10m?.[nowIdx] != null ? Number(h.wind_speed_10m[nowIdx]).toFixed(1) : '--';
      const fwiNow = h.fwi?.[nowIdx] != null ? Number(h.fwi[nowIdx]).toFixed(1) : '--';
      const vwcNow = vwcArr[nowIdx] != null ? Number(vwcArr[nowIdx]).toFixed(3) : '--';
      const minTIdx = tArr.length ? tArr.indexOf(Math.min(...tArr)) : nowIdx;
      const minVwcIdx = vwcArr.length ? vwcArr.indexOf(Math.min(...vwcArr)) : nowIdx;
      const rv = state.telemetry?.hydrology?.river || {};
      const rs = state.telemetry?.hydrology?.reservoir || {};
      const scenes = state.stac?.scenes || [];
      const pipeOk = state.pipelines?.summary?.ok ?? 0;
      const weekly = buildWeeklyAgroSummary(state.weather);

      main.innerHTML = `
        <div style="max-width:1180px;margin:0 auto;display:flex;flex-direction:column;gap:16px;">
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
            <div>
              <div class="e5-mono" style="font-size:11px;color:var(--e5-accent);font-weight:700;text-transform:uppercase;">Pulso de los 4 Elementos · ${esc(acc.basinName)}</div>
              <h2 style="margin:2px 0 0;font-size:20px;font-weight:800;">Resumen Ejecutivo de Cuenca</h2>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="e5-btn" id="e5BtnPdfResumen">📄 Boletín PDF</button>
              <button type="button" class="e5-btn e5-btn-primary" id="e5BtnGoMap">🗺️ Abrir Visor Satelital ↗</button>
            </div>
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;">
            <div class="e5-card">
              <div style="font-size:11px;color:var(--e5-muted);font-weight:600;">🌬️ AIRE · CLIMA 168H</div>
              <div class="e5-mono" style="font-size:22px;font-weight:800;margin:6px 0 2px;">${tNow} °C · ${wNow} km/h</div>
              <div style="font-size:11px;color:var(--e5-muted);">🧮 Simulación horaria ECMWF/5E (hora actual)</div>
            </div>
            <div class="e5-card">
              <div style="font-size:11px;color:var(--e5-muted);font-weight:600;">💧 AGUA · CAUCE & EMBALSE</div>
              <div class="e5-mono" style="font-size:22px;font-weight:800;margin:6px 0 2px;">${rv.caudal_m3_s ?? '--'} m³/s · ${rs.llenado_pct ?? '--'}%</div>
              <div style="font-size:11px;color:var(--e5-muted);">🧮 Simulación acoplada Río Longaví & Bullileo</div>
            </div>
            <div class="e5-card">
              <div style="font-size:11px;color:var(--e5-muted);font-weight:600;">🌱 TIERRA · RESERVA TAW/RAW</div>
              <div class="e5-mono" style="font-size:22px;font-weight:800;margin:6px 0 2px;">${vwcNow} m³/m³</div>
              <div style="font-size:11px;color:var(--e5-muted);">🧮 Balance hídrico radicular 0–10 cm</div>
            </div>
            <div class="e5-card">
              <div style="font-size:11px;color:var(--e5-muted);font-weight:600;">🔥 FUEGO · ÍNDICE FWI</div>
              <div class="e5-mono" style="font-size:22px;font-weight:800;margin:6px 0 2px;">${fwiNow} FWI · ${pipeOk}/5 Capas</div>
              <div style="font-size:11px;color:var(--e5-muted);">🧮 Rothermel 2D + Pipelines Offline</div>
            </div>
          </div>

          ${weekly ? `
          <div class="e5-card" style="display:flex;flex-direction:column;gap:12px;">
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;">
              <div>
                <b style="font-size:13.5px;">📅 Planificación Semanal (7 Días) & Ventanas de Pulverización</b>
                <div class="e5-mono" style="font-size:11px;color:var(--e5-muted);margin-top:2px;">
                  Horas Frío (&lt;7 °C): <b style="color:var(--e5-text);">${weekly.totalChill} h</b> · Grados-Día (Base 10°): <b style="color:var(--e5-text);">${weekly.totalGdd} °D</b> · Lluvia 7d: <b style="color:var(--e5-water);">${weekly.totalRain} mm</b> · Pulverización óptima: <b style="color:var(--e5-ok);">${weekly.optSprayDays}/7 días</b>
                </div>
              </div>
              <span style="font-size:11px;color:var(--e5-muted);">Haz clic en un día para abrir esa hora en el Mapa</span>
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;">
              ${weekly.days.map(d => `
                <button type="button" class="e5-week-day" data-hr="${d.hourIdx}" style="text-align:left;cursor:pointer;padding:10px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-bg);color:var(--e5-text);display:flex;flex-direction:column;gap:4px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <b style="font-size:12px;">${esc(d.label)}</b>
                    <span class="e5-mono" style="font-size:10px;font-weight:700;color:${d.spray.color};">${d.spray.icon} ${d.spray.label}</span>
                  </div>
                  <div class="e5-mono" style="font-size:13px;font-weight:800;">${d.tMin.toFixed(0)}° / ${d.tMax.toFixed(0)}°C</div>
                  <div class="e5-mono" style="font-size:10.5px;color:var(--e5-muted);">💧 ${d.rainMm.toFixed(1)} mm · 💨 ${d.windMax.toFixed(0)} km/h</div>
                  <div class="e5-mono" style="font-size:10px;color:var(--e5-muted);">❄️ ${d.chill}h frío · ☀️ ${d.gdd.toFixed(1)} °D</div>
                </button>`).join('')}
            </div>
          </div>` : ''}

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:12px;">
            <div class="e5-card">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <b style="font-size:13px;">Temperatura 168h & Umbral de Helada (0 °C)</b>
                <button type="button" class="e5-btn" style="padding:3px 8px;font-size:11px;" id="e5ChartTempMap">Ver en Mapa →</button>
              </div>
              ${svgLineChart(tArr, { unit: '°C', dec: 1, threshold: 0, thresholdLabel: 'Helada 0 °C', thresholdColor: '#ef4444', stroke: '#0ea5e9', fill: 'rgba(14,165,233,0.12)' })}
            </div>
            <div class="e5-card">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <b style="font-size:13px;">Reserva Hídrica de Suelo TAW/RAW (7 días)</b>
                <button type="button" class="e5-btn" style="padding:3px 8px;font-size:11px;" id="e5ChartTawMap">Ver en Mapa →</button>
              </div>
              ${svgLineChart(vwcArr, { unit: 'm³/m³', dec: 3, min: 0.16, max: 0.42, threshold: 0.27, thresholdLabel: 'Umbral riego RAW (0.27)', thresholdColor: '#f59e0b', stroke: '#10b981', fill: 'rgba(16,185,129,0.12)' })}
            </div>
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px;">
            <div class="e5-card" id="e5ResumenAlertsCard">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <b style="font-size:13px;">🔔 Alertas Activas (Próximas 168h)</b>
                <button type="button" class="e5-btn" style="padding:3px 8px;font-size:11px;" onclick="window.__e5SelectTab('configuracion')">⚙️ Configurar umbrales</button>
              </div>
              <div style="display:flex;flex-direction:column;gap:6px;">
                ${state.alerts.map(a => {
                  const actKey = `${acc.id}:${a.id}`;
                  const logged = state.fieldActions[actKey];
                  const done = Boolean(logged);
                  const when = logged?.at ? new Date(logged.at).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' }) : '';
                  return `
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-bg);opacity:${done ? '0.68' : '1'};">
                    <div>
                      <div style="font-size:12px;font-weight:700;${done ? 'text-decoration:line-through;' : ''}">${a.sev === 'crit' ? '🔴' : a.sev === 'warn' ? '🟠' : '🟢'} ${esc(a.title)}</div>
                      <div style="font-size:11px;color:var(--e5-muted);">${esc(a.detail)}</div>
                      ${done ? `<div class="e5-mono" style="font-size:10.5px;color:var(--e5-ok);margin-top:2px;">✅ Última acción (${esc(when)}): ${esc(logged.action)}</div>` : ''}
                    </div>
                    <div style="display:flex;gap:4px;flex-shrink:0;">
                      ${a.id !== 'ok' ? `<button type="button" class="e5-btn e5-alert-rev" data-id="${esc(a.id)}" title="${done ? 'Reabrir alerta' : 'Registrar acción en campo'}" style="padding:4px 7px;font-size:10px;">${done ? '↺' : '✓ Actuar'}</button>` : ''}
                      <button type="button" class="e5-btn e5-alert-jump" data-var="${esc(a.crameriVar)}" data-hr="${a.hourIdx}" style="padding:4px 8px;font-size:10.5px;white-space:nowrap;">Mapa →</button>
                    </div>
                  </div>`;
                }).join('')}
              </div>
            </div>
            <div class="e5-card">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <b style="font-size:13px;">🛰️ Últimas Pasadas Sentinel-2 L2A</b>
                <button type="button" class="e5-btn" style="padding:3px 8px;font-size:11px;" onclick="window.__e5SelectTab('cobertura')">Cobertura →</button>
              </div>
              <div class="e5-mono" style="font-size:11.5px;display:flex;flex-direction:column;gap:6px;">
                ${scenes.length ? scenes.slice(0, 4).map(s => `<div style="display:flex;justify-content:space-between;padding:6px 8px;border-radius:6px;border:1px solid var(--e5-border);"><span>🛰️ ${esc(s.date || String(s.datetime || '').slice(0, 10))}</span><span style="color:var(--e5-muted);">Nubes ${s.cloud_cover != null ? Math.round(s.cloud_cover) + '%' : '—'}</span></div>`).join('') : '<div style="color:var(--e5-muted);">Consultando catálogo STAC…</div>'}
              </div>
            </div>
          </div>
        </div>`;

      document.getElementById('e5BtnGoMap')?.addEventListener('click', () => selectTab('mapa'));
      document.getElementById('e5BtnPdfResumen')?.addEventListener('click', exportExecutiveReport);
      document.getElementById('e5ChartTempMap')?.addEventListener('click', () => openMapAt('temp', minTIdx));
      document.getElementById('e5ChartTawMap')?.addEventListener('click', () => openMapAt('taw', minVwcIdx));
      main.querySelectorAll('.e5-week-day').forEach(b => b.addEventListener('click', () => openMapAt('temp', parseInt(b.dataset.hr, 10))));
      main.querySelectorAll('.e5-alert-rev').forEach(b => b.addEventListener('click', () => {
        const id = b.dataset.id;
        const actKey = `${acc.id}:${id}`;
        if (state.fieldActions[actKey]) {
          delete state.fieldActions[actKey];
        } else {
          state.fieldActions[actKey] = { action: ALERT_ACTIONS[id] || 'Medida ejecutada en terreno', at: new Date().toISOString() };
        }
        saveFieldActions();
        updateAlertBadge();
        renderMainContent();
      }));
      main.querySelectorAll('.e5-alert-jump').forEach(b => b.addEventListener('click', () => openMapAt(b.dataset.var, parseInt(b.dataset.hr, 10))));
      return;
    }

    if (state.tab === 'estaciones') {
      const stations = state.telemetry?.stations || state.telemetry?.sentinel_network?.public || [];
      const FIELD_LABELS = {
        flow_m3s: 'Caudal (m³/s)', level_m: 'Nivel cauce (m)', volume_hm3: 'Volumen (hm³)',
        fill_pct: 'Llenado (%)', temp_c: 'Temperatura (°C)', rh_pct: 'Humedad rel. (%)',
        wind_kmh: 'Viento (km/h)', precip_24h_mm: 'Lluvia 24h (mm)'
      };
      const loraNodes = [
        { id: 'GW-CERRO-01', name: 'Gateway LoRaWAN Cumbre (915 MHz)', cota: '680 m', status: 'Referencia de diseño', rssi: '-78 dBm', snr: '+9.2 dB', desc: 'Cobertura proyectada 18 km sobre valle central y precordillera.' },
        { id: 'APR-LONGAVI-01', name: 'Nodo Nivel Pozo APR Longaví', cota: '248 m', status: 'Referencia de diseño', rssi: '-86 dBm', snr: '+7.5 dB', desc: 'Perfil objetivo de telemetría piezométrica cada 15 min.' },
        { id: 'MET-BULLILEO-02', name: 'Nodo Microclima Cabecera Bullileo', cota: '542 m', status: 'Referencia de diseño', rssi: '-91 dBm', snr: '+6.1 dB', desc: 'Perfil objetivo para alerta temprana de ráfaga Puelche y precipitación alta.' }
      ];
      main.innerHTML = `
        <div style="max-width:1140px;margin:0 auto;display:flex;flex-direction:column;gap:16px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <div><div class="e5-mono" style="font-size:11px;color:var(--e5-accent);font-weight:700;">RED PÚBLICA DGA / INIA / DMC & COBERTURA LORA</div><h2 style="margin:2px 0 0;font-size:20px;font-weight:800;">Red de Estaciones</h2></div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="e5-btn" id="e5DlStationsCsv">⬇ Descargar Lecturas (CSV)</button>
              <a href="/data/dga_observed_streamflows_2013_2020.csv" download class="e5-btn" style="text-decoration:none;">⬇ Histórico DGA 2013–2020 (CSV)</a>
              <button type="button" class="e5-btn e5-btn-primary" onclick="window.__e5SelectTab('mapa')">🗺️ Ver Pines en Mapa</button>
            </div>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;">
            ${stations.length ? stations.map(s => {
              const entries = Object.entries(s.readings || {}).filter(([k]) => k !== 'last_tx');
              const tx = s.readings?.last_tx ? new Date(s.readings.last_tx).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' }) : 'En vivo';
              const isSim = Boolean(s.is_simulated || s.status === 'simulated');
              return `
              <div class="e5-card" style="display:flex;flex-direction:column;gap:8px;">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;">
                  <div><b style="font-size:13px;">${esc(s.name)}</b><div class="e5-mono" style="font-size:10.5px;color:var(--e5-muted);margin-top:2px;">${esc(s.id)} · ${esc(s.network)} · ${esc(s.type)}</div></div>
                  <span class="e5-pill" style="color:${isSim ? 'var(--e5-accent)' : 'var(--e5-ok)'};white-space:nowrap;">${isSim ? '🧮 Simulación' : '🟢 En Terreno'}</span>
                </div>
                <div class="e5-mono" style="font-size:11.5px;display:flex;flex-direction:column;gap:4px;padding:8px;border-radius:6px;border:1px solid var(--e5-border);background:var(--e5-bg);">
                  ${entries.map(([k, v]) => `<div style="display:flex;justify-content:space-between;"><span style="color:var(--e5-muted);">${esc(FIELD_LABELS[k] || k)}</span><b>${esc(v)}</b></div>`).join('')}
                </div>
                <div class="e5-mono" style="font-size:10.5px;color:var(--e5-muted);display:flex;justify-content:space-between;gap:6px;">
                  <span>${esc(s.provenance || ('Coords: ' + s.lat + ', ' + s.lng))}</span><span>Act. ${tx}</span>
                </div>
              </div>`;
            }).join('') : '<div class="e5-card" style="font-size:12px;color:var(--e5-muted);">Cargando estaciones públicas de cuenca…</div>'}
          </div>
          <div class="e5-card" style="display:flex;flex-direction:column;gap:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <b style="font-size:13.5px;">📡 Red LoRaWAN de Cuenca (Telemetría Pública & APR)</b>
              <span class="e5-pill e5-mono">915 MHz · AU915</span>
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;">
              ${loraNodes.map(n => `
                <div style="padding:10px 12px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-bg);">
                  <div style="display:flex;justify-content:space-between;align-items:center;"><b style="font-size:12.5px;">${esc(n.name)}</b><span class="e5-mono" style="font-size:10.5px;color:var(--e5-accent);">🧮 ${n.status}</span></div>
                  <div class="e5-mono" style="font-size:11px;color:var(--e5-muted);margin:4px 0;">${n.id} · Cota ${n.cota} · RSSI ${n.rssi} · SNR ${n.snr}</div>
                  <div style="font-size:11.5px;color:var(--e5-muted);">${esc(n.desc)}</div>
                </div>`).join('')}
            </div>
          </div>
        </div>`;
      document.getElementById('e5DlStationsCsv')?.addEventListener('click', () => {
        const rows = [['id', 'nombre', 'red', 'tipo', 'lat', 'lng', 'lecturas']];
        stations.forEach(s => rows.push([s.id, s.name, s.network, s.type, s.lat, s.lng, JSON.stringify(s.readings || {})]));
        const csv = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
        const a = document.createElement('a');
        a.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv);
        a.download = `estaciones_5e_${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
      });
      if (!stations.length) refreshData();
      return;
    }

    if (state.tab === 'configuracion') {
      const cfg = state.alertCfg;
      main.innerHTML = `
        <div style="max-width:920px;margin:0 auto;display:flex;flex-direction:column;gap:16px;">
          <div>
            <div class="e5-mono" style="font-size:11px;color:var(--e5-accent);font-weight:700;">PREFERENCIAS DE LA PLATAFORMA</div>
            <h2 style="margin:2px 0 0;font-size:20px;font-weight:800;">Configuración</h2>
          </div>

          <div class="e5-card" style="display:flex;flex-direction:column;gap:12px;">
            <div>
              <b style="font-size:14px;">🎨 Apariencia y Tema de Color</b>
              <div style="font-size:12px;color:var(--e5-muted);margin-top:2px;">Elige la paleta visual de 5E Quinto Elemento (se guarda automáticamente).</div>
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;">
              ${THEMES.map(t => `
                <button type="button" class="e5-card e5-cfg-theme" data-theme="${t.id}" style="text-align:left;cursor:pointer;border-color:${state.theme === t.id ? 'var(--e5-accent)' : 'var(--e5-border)'};background:${state.theme === t.id ? 'var(--e5-accent-soft)' : 'var(--e5-bg)'};">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                    <span style="display:inline-flex;align-items:center;gap:8px;font-size:13px;font-weight:700;color:var(--e5-text);">
                      <span style="width:12px;height:12px;border-radius:3px;background:${t.swatch};display:inline-block;"></span>${esc(t.name)}
                    </span>
                    ${state.theme === t.id ? '<span class="e5-pill">Activo</span>' : ''}
                  </div>
                  <div style="font-size:11.5px;color:var(--e5-muted);margin-top:6px;">${esc(t.desc)}</div>
                </button>`).join('')}
            </div>
          </div>

          <div class="e5-card" style="display:flex;flex-direction:column;gap:12px;">
            <div>
              <b style="font-size:14px;">🔔 Configuración de Alertas 168h</b>
              <div style="font-size:12px;color:var(--e5-muted);margin-top:2px;">Define los umbrales de disparo; cuando una alerta se active, aparecerá automáticamente en <b>Resumen de Cuenca</b>.</div>
            </div>
            <div style="display:flex;flex-wrap:wrap;align-items:flex-end;gap:10px;font-size:11.5px;">
              <label>Helada ≤ (°C)<input id="e5CfgFrost" type="number" step="0.5" value="${cfg.frostC}" class="e5-mono" style="display:block;width:96px;margin-top:3px;padding:6px 8px;border-radius:6px;border:1px solid var(--e5-border);background:var(--e5-bg);color:var(--e5-text);"></label>
              <label>Viento ≥ (km/h)<input id="e5CfgWind" type="number" step="1" value="${cfg.windKmh}" class="e5-mono" style="display:block;width:96px;margin-top:3px;padding:6px 8px;border-radius:6px;border:1px solid var(--e5-border);background:var(--e5-bg);color:var(--e5-text);"></label>
              <label>FWI ≥<input id="e5CfgFwi" type="number" step="1" value="${cfg.fwi}" class="e5-mono" style="display:block;width:84px;margin-top:3px;padding:6px 8px;border-radius:6px;border:1px solid var(--e5-border);background:var(--e5-bg);color:var(--e5-text);"></label>
              <label>RAW ≤ (m³/m³)<input id="e5CfgRaw" type="number" step="0.01" value="${cfg.rawVwc}" class="e5-mono" style="display:block;width:104px;margin-top:3px;padding:6px 8px;border-radius:6px;border:1px solid var(--e5-border);background:var(--e5-bg);color:var(--e5-text);"></label>
              <button type="button" class="e5-btn e5-btn-primary" id="e5SaveAlertCfg">Guardar Umbrales</button>
              <span id="e5AlertCfgSaved" class="e5-mono" style="font-size:11px;color:var(--e5-ok);"></span>
            </div>
          </div>

          <div class="e5-card" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
            <div>
              <b style="font-size:13.5px;">🌐 Cuenca Activa: ${esc(acc.basinName)}</b>
              <div class="e5-mono" style="font-size:11.5px;color:var(--e5-muted);margin-top:2px;">Lat ${acc.lat ?? -36.208} · Lng ${acc.lng ?? -71.608} · Servidor autónomo :7778</div>
            </div>
            <button type="button" class="e5-btn" id="e5CfgNewBasin">+ Registrar Nueva Cuenca</button>
          </div>
          ${window.E5Auth?.isAdmin?.() ? `
          <div class="e5-card" style="display:flex;flex-direction:column;gap:10px;">
            <div>
              <b style="font-size:14px;">👥 Gestión de Usuarios y Roles (Solo Admin)</b>
              <div style="font-size:12px;color:var(--e5-muted);margin-top:2px;">Promueve un <b>visitante</b> a <b>cliente</b> para desbloquearle Análisis de Suelo en su cuenca.</div>
            </div>
            <div id="e5AdminUsersList" class="e5-mono" style="font-size:12px;color:var(--e5-muted);">Cargando usuarios registrados…</div>
          </div>` : ''}
        </div>`;
      main.querySelectorAll('.e5-cfg-theme').forEach(b => b.addEventListener('click', () => setTheme(b.dataset.theme)));
      document.getElementById('e5SaveAlertCfg')?.addEventListener('click', () => {
        state.alertCfg = {
          frostC: parseFloat(document.getElementById('e5CfgFrost')?.value) || 2.0,
          windKmh: parseFloat(document.getElementById('e5CfgWind')?.value) || 22,
          fwi: parseFloat(document.getElementById('e5CfgFwi')?.value) || 18,
          rawVwc: parseFloat(document.getElementById('e5CfgRaw')?.value) || 0.27
        };
        try { localStorage.setItem('e5_alert_cfg', JSON.stringify(state.alertCfg)); } catch (e) {}
        state.alerts = buildAlertsFromWeather(state.weather);
        updateAlertBadge();
        const msg = document.getElementById('e5AlertCfgSaved');
        if (msg) msg.textContent = `✅ Guardado (${state.alerts.filter(a => a.sev !== 'ok').length} activas)`;
      });
      if (window.E5Auth?.isAdmin?.()) {
        const tok = localStorage.getItem('e5_auth_token') || '';
        const loadUsers = async () => {
          const box = document.getElementById('e5AdminUsersList');
          if (!box) return;
          try {
            const resp = await fetch('/api/auth/users', { headers: { Authorization: 'Bearer ' + tok }, cache: 'no-store' }).then(r => r.json());
            const list = resp.users || [];
            box.innerHTML = list.map(u => `
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;padding:8px 10px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-bg);margin-bottom:6px;color:var(--e5-text);">
                <div><b>${esc(u.name)}</b> <span style="color:var(--e5-muted);">(${esc(u.email)})</span><div style="font-size:10.5px;color:var(--e5-muted);">Cuenca: ${esc(u.basinId || '—')}</div></div>
                <div style="display:flex;gap:6px;align-items:center;">
                  <select class="e5-user-role" data-uid="${esc(u.id)}" ${u.id === 'usr_admin' ? 'disabled' : ''} style="padding:4px 8px;border-radius:6px;border:1px solid var(--e5-border);background:var(--e5-card);color:var(--e5-text);font-size:11.5px;">
                    <option value="visitante" ${u.role === 'visitante' ? 'selected' : ''}>visitante (solo riesgos)</option>
                    <option value="cliente" ${u.role === 'cliente' ? 'selected' : ''}>cliente (suelo habilitado)</option>
                    <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>admin</option>
                  </select>
                  ${u.id !== 'usr_admin' ? `<button type="button" class="e5-btn e5-user-del" data-uid="${esc(u.id)}" style="padding:4px 8px;font-size:11px;color:var(--e5-crit);">Eliminar</button>` : ''}
                </div>
              </div>`).join('');
            box.querySelectorAll('.e5-user-role').forEach(sel => sel.addEventListener('change', async () => {
              await fetch('/api/auth/users/' + encodeURIComponent(sel.dataset.uid), { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ role: sel.value }) });
              loadUsers();
            }));
            box.querySelectorAll('.e5-user-del').forEach(btn => btn.addEventListener('click', async () => {
              if (!confirm('¿Eliminar esta cuenta de usuario?')) return;
              await fetch('/api/auth/users/' + encodeURIComponent(btn.dataset.uid), { method: 'DELETE', headers: { Authorization: 'Bearer ' + tok } });
              loadUsers();
            }));
          } catch (e) { box.textContent = 'No se pudo cargar la lista de usuarios.'; }
        };
        loadUsers();
      }
      document.getElementById('e5CfgNewBasin')?.addEventListener('click', () => {
        const name = prompt('Nombre de la nueva cuenca (ej. Cuenca Río Tinguiririca):');
        if (!name || !name.trim()) return;
        const lat = parseFloat(prompt('Latitud (ej. -34.58):', '-34.58')) || -34.58;
        const lng = parseFloat(prompt('Longitud (ej. -71.00):', '-71.00')) || -71.00;
        window.farmProfileManager?.createSatAccount({ basinName: name.trim(), lat, lng, areaHa: 80000 });
      });
      return;
    }

    // Delegar las 7 vistas unificadas de Nivel 1 a E5Views (views-5e.js)
    if (window.E5Views && typeof window.E5Views.render === 'function') {
      window.E5Views.render(state.tab, main, { state, selectTab, openMapAt, runWhenMapReady, getActiveAccount, exportExecutiveReport });
    }
  }

  function selectTab(id) {
    state.tab = id;
    document.querySelectorAll('.e5-nav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === id));
    if (id === 'mapa') {
      document.documentElement.setAttribute('data-5e-mode', 'map');
      if (typeof window.openCerroMap === 'function') window.openCerroMap();
      else if (typeof window.switchMasterView === 'function') window.switchMasterView('territory');
      setTimeout(() => { try { window.map?.invalidateSize(); } catch (e) {} }, 220);
    } else {
      document.documentElement.setAttribute('data-5e-mode', 'app');
      renderMainContent();
    }
  }
  window.__e5SelectTab = selectTab;

  async function refreshData() {
    const acc = getActiveAccount();
    const lat = Number.isFinite(Number(acc.lat)) ? acc.lat : -36.208;
    const lon = Number.isFinite(Number(acc.lng)) ? acc.lng : -71.608;
    const [w, t, s, p] = await Promise.all([
      getJSON(`/api/weather/full-168h?lat=${lat}&lon=${lon}`).catch(() => null),
      getJSON(`/api/telemetry/summary?lat=${lat}&lon=${lon}`).catch(() => null),
      getJSON(`/api/sat/stac/passes?lat=${lat}&lon=${lon}`).catch(() => null),
      getJSON('/api/pipelines/status').catch(() => null)
    ]);
    state.weather = w; state.telemetry = t; state.stac = s; state.pipelines = p;
    state.alerts = buildAlertsFromWeather(w);
    updateAlertBadge();
    if (state.tab !== 'mapa') renderMainContent();
  }

  function refreshBasinMenu() {
    const acc = getActiveAccount();
    const u = window.E5Auth?.getUser?.();
    const isAdmin = window.E5Auth?.isAdmin?.();
    const lbl = document.getElementById('e5BasinLabel');
    if (lbl) lbl.textContent = acc.basinName || 'Cuenca Maule Sur';
    const owner = document.getElementById('e5OwnerName');
    if (owner) owner.innerHTML = `${esc(u?.name || acc.ownerName || 'Titular')} <span class="e5-pill e5-mono" style="margin-left:4px;font-size:9px;text-transform:uppercase;">${esc(u?.role || 'cliente')}</span>`;
    const list = document.getElementById('e5BasinMenuList');
    if (!list || !window.farmProfileManager) return;
    const allRaw = Object.values(window.farmProfileManager.satAccounts || {});
    const all = isAdmin ? allRaw : allRaw.filter(a => !u?.basinId || a.id === u.basinId);
    list.innerHTML = all.map(a => `
      <button type="button" class="e5-nav-btn ${a.id === acc.id ? 'active' : ''}" data-satid="${esc(a.id)}" style="height:32px;font-size:12px;">
        <span>🌐</span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(a.basinName)}</span>
      </button>`).join('') + (isAdmin ? `
      <div style="border-top:1px solid var(--e5-border);margin:4px 0;"></div>
      <button type="button" class="e5-nav-btn" id="e5BtnNewBasin" style="height:32px;font-size:12px;color:var(--e5-accent);">+ Nueva / Gestionar Cuencas</button>` : '');
    list.querySelectorAll('[data-satid]').forEach(btn => btn.addEventListener('click', () => {
      window.farmProfileManager.setActiveSatAccount(btn.dataset.satid);
      document.getElementById('e5BasinMenu')?.classList.add('e5-hidden');
    }));
    document.getElementById('e5BtnNewBasin')?.addEventListener('click', () => {
      document.getElementById('e5BasinMenu')?.classList.add('e5-hidden');
      const name = prompt('Nombre de la nueva cuenca (ej. Cuenca Río Tinguiririca):');
      if (!name || !name.trim()) return;
      const lat = parseFloat(prompt('Latitud (ej. -34.58):', '-34.58')) || -34.58;
      const lng = parseFloat(prompt('Longitud (ej. -71.00):', '-71.00')) || -71.00;
      window.farmProfileManager.createSatAccount({ basinName: name.trim(), lat, lng, areaHa: 80000 });
    });
  }

  function mountShell() {
    document.documentElement.setAttribute('data-5e-shell', 'on');
    document.documentElement.setAttribute('data-5e-mode', 'app');
    setTheme(state.theme);

    const header = document.createElement('div');
    header.id = 'e5Header';
    header.innerHTML = `
      <div style="display:flex;align-items:center;gap:10px;">
        <span style="font-size:15px;">🛰️</span>
        <b style="font-size:13.5px;letter-spacing:0.3px;">5E QUINTO ELEMENTO</b>
        <span class="e5-pill e5-mono">AUTÓNOMO</span>
      </div>
      <div style="display:flex;align-items:center;gap:8px;position:relative;">
        <div style="position:relative;">
          <button type="button" class="e5-btn" id="e5BasinBtn"><span>🌐</span><span id="e5BasinLabel">Cuenca Maule Sur</span><span>▾</span></button>
          <div id="e5BasinMenu" class="e5-dropdown e5-hidden"><div id="e5BasinMenuList"></div></div>
        </div>
        <button type="button" class="e5-btn" id="e5BellBtn" title="Alertas de cuenca">🔔 <span id="e5AlertBadge" class="e5-mono" style="display:none;background:var(--e5-crit);color:#fff;border-radius:4px;padding:0 5px;font-size:10px;"></span></button>
      </div>`;

    const sidebar = document.createElement('aside');
    sidebar.id = 'e5Sidebar';
    sidebar.innerHTML = `
      <nav id="e5NavList">
        ${NAV_ITEMS.map(it => `<button type="button" class="e5-nav-btn ${it.id === 'resumen' ? 'active' : ''}" data-tab="${it.id}" title="${esc(it.label)}">
          <span style="font-size:14px;width:20px;text-align:center;">${it.icon}</span><span class="e5-nav-label">${esc(it.label)}</span>
        </button>`).join('')}
      </nav>
      <div style="padding:10px 8px;border-top:1px solid var(--e5-border);display:flex;flex-direction:column;gap:6px;">
        <div class="e5-footer-text" style="padding:4px 6px;">
          <div id="e5OwnerName" style="font-size:12px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Titular de Cuenca</div>
          <div style="display:flex;gap:10px;margin-top:4px;font-size:11px;flex-wrap:wrap;">
            <a href="#" id="e5TutorialLink" style="color:var(--e5-muted);text-decoration:none;">Tutorial</a>
            <a href="${esc(window.AGRITWIN_GEMELO_URL || 'http://localhost:7777/gemelo/')}" style="color:var(--e5-accent);text-decoration:none;">xGemeloDigital ↗</a>
            <a href="#" id="e5LogoutLink" style="color:var(--e5-crit);text-decoration:none;">Salir</a>
          </div>
        </div>
      </div>`;

    const main = document.createElement('main');
    main.id = 'e5Main';

    document.body.appendChild(header);
    document.body.appendChild(sidebar);
    document.body.appendChild(main);

    sidebar.querySelectorAll('.e5-nav-btn').forEach(btn => btn.addEventListener('click', () => selectTab(btn.dataset.tab)));
    document.getElementById('e5BellBtn')?.addEventListener('click', () => {
      selectTab('resumen');
      setTimeout(() => document.getElementById('e5ResumenAlertsCard')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
    });
    document.getElementById('e5TutorialLink')?.addEventListener('click', (e) => { e.preventDefault(); document.documentElement.setAttribute('data-5e-mode', 'map'); window.switchMasterView?.('tutorial'); });
    document.getElementById('e5LogoutLink')?.addEventListener('click', (e) => { e.preventDefault(); window.E5Auth?.logout?.(); });

    document.getElementById('e5BasinBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      refreshBasinMenu();
      document.getElementById('e5BasinMenu')?.classList.toggle('e5-hidden');
    });
    document.addEventListener('click', () => {
      document.getElementById('e5BasinMenu')?.classList.add('e5-hidden');
    });

    window.addEventListener('agritwin:satAccountChanged', () => { refreshBasinMenu(); refreshData(); });
    refreshBasinMenu();
    renderMainContent();
    refreshData();
  }

  function bootWithAuth() {
    if (window.E5Auth && typeof window.E5Auth.requireAuth === 'function') {
      window.E5Auth.requireAuth((user) => {
        if (user?.basinId && window.farmProfileManager?.satAccounts?.[user.basinId]) {
          window.farmProfileManager.setActiveSatAccount(user.basinId);
        }
        mountShell();
      });
    } else {
      mountShell();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootWithAuth);
  else bootWithAuth();
})();
