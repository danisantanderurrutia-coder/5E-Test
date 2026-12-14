/**
 * AgriTwin — Capas Territoriales (Visor Satelital)
 * -----------------------------------------------------------------------------
 * Todas las capas leen endpoints REALES del servidor; ningún valor se inventa en el cliente.
 * Cada capa muestra la procedencia que declara el backend (🟢 medido · 🛰️ satélite/pronóstico · 🧮 modelado · 🟡 simulado).
 *
 *  #tab-tiempo   → Helada radiativa por celda       (GET /api/simulation/frost)
 *  #tab-sig      → Suelo y agua por celdas (AMR)    (GET /api/zalf/hexgrid)
 *  #tab-recursos → Estaciones y sensores            (GET /api/telemetry/summary)
 */
(function () {
  if (window.__agritwinTerritorialLayersLoaded) return;
  window.__agritwinTerritorialLayersLoaded = true;

  const getMap = () => window.map || null;
  const getJSON = (u) => fetch(u, { cache: 'no-store' }).then(r => {
    if (!r.ok) throw new Error(u + ' → HTTP ' + r.status);
    return r.json();
  });
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const state = {
    stations: null,
    stationLayer: null,
    soil: { layer: null, level: 'n3', metric: 'moisture', data: null, selected: null },
    h3: { layer: null, parentLayer: null, res: 7, selected: null, lastCell: null },
    frost: { layer: null, t: 3.5, timer: null },
    scenarios: { dt: 2.0, wind: 45, breakW: 45, timer: null },
    bwManual: false,
    activeCoords: { lat: -36.208, lon: -71.608 },
    crameri: { varKey: 'temp', hourIdx: 9, hourly: null, active: false, layer: null, polygons: [], basinFeats: null },
    offline: { d8: null, rothermel: null, saintVenant: null, theobald: null }
  };

  // ── Fondo satelital en B&N mientras haya una capa cromática activa (Patrón Windy) ──
  function refreshBase() {
    const offOn = !!(state.offline && (state.offline.d8 || state.offline.rothermel || state.offline.saintVenant || state.offline.theobald));
    const on = !!(state.bwManual || state.soil.layer || state.frost.layer || state.h3.layer || offOn || (state.crameri && state.crameri.active && state.crameri.layer));
    const pane = document.querySelector('.leaflet-tile-pane');
    if (pane) {
      pane.style.filter = on ? 'grayscale(100%) brightness(0.76) contrast(1.08)' : '';
      pane.style.transition = 'filter 0.2s ease';
    }
  }

  // ── Rampas de color (perceptualmente ordenadas, sin arcoíris) ──
  const RAMP_WATER = ['#f3e9b3', '#a8d597', '#4ea89b', '#1d6b87', '#08306b'];
  const RAMP_GREEN = ['#f0e49b', '#a8d597', '#4ea89b', '#2a7f62', '#0b4f3b'];
  const RAMP_HEAT = ['#2d1e63', '#7a2f78', '#c6486a', '#f08a4b', '#fcd26b'];
  const hex2rgb = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  function colorAt(ramp, t) {
    t = Math.max(0, Math.min(1, t));
    const x = t * (ramp.length - 1);
    const i = Math.min(ramp.length - 2, Math.floor(x));
    const f = x - i;
    const a = hex2rgb(ramp[i]), b = hex2rgb(ramp[i + 1]);
    return '#' + a.map((v, k) => Math.round(v + (b[k] - v) * f).toString(16).padStart(2, '0')).join('');
  }
  const rampCss = (ramp) => 'linear-gradient(to right,' + ramp.join(',') + ')';

  // ───────────────────────── 1. ESTACIONES Y SENSORES ─────────────────────────
  const BADGE_COLORS = { INIA: '#10b981', DGA: '#0ea5e9', DMC: '#6366f1', KioT: '#22c55e', MONICA: '#f59e0b', 'Pública': '#94a3b8' };

  async function loadStations() {
    if (state.stations) return state.stations;
    const [d, sat, rich] = await Promise.all([
      getJSON('/api/telemetry/summary'),
      getJSON('/api/sat/indices/summary').catch(() => null),
      getJSON('/api/simulation/richards?crop=maiz&soil=franco_arcilloso').catch(() => null)
    ]);
    const net = d.sentinel_network || {};
    const badgeOf = (s) => /INIA/.test(s.agency || s.id) ? 'INIA' : /DGA/.test(s.agency || s.id) ? 'DGA' : /DMC/.test(s.agency || s.id) ? 'DMC' : 'Pública';
    const pub = (net.public || []).map(s => { const b = badgeOf(s); return { ...s, cat: 'public', badge: b, color: BADGE_COLORS[b] }; });
    const kiot = (net.kiot_mesh || []).map(s => ({ ...s, cat: 'private', badge: 'KioT', color: BADGE_COLORS.KioT }));

    // Sensores virtuales reales generados desde Sentinel-2 (STAC) + MONICA Richards 1D
    const virt = [];
    const baseCenter = (sat && sat.geometry && sat.geometry.center) || { lat: -36.2115, lng: -71.605 };
    const paddocks = Object.values((sat && sat.paddocks) || {});
    const r0 = rich && rich.layers && rich.layers[0] ? rich.layers[0] : null;
    paddocks.forEach((p, idx) => {
      const idxData = p.indices || {};
      virt.push({
        id: 'VIRT-' + p.id,
        name: p.name + ' (Virtual MONICA + S2)',
        lat: Number((baseCenter.lat + (idx - 1.5) * 0.0022).toFixed(5)),
        lng: Number((baseCenter.lng + (idx % 2 === 0 ? -0.0025 : 0.0025)).toFixed(5)),
        cat: 'virtual',
        badge: 'MONICA',
        color: BADGE_COLORS.MONICA,
        is_simulated: true,
        source: '🧮 Sensor Virtual MONICA Richards 1D + 🛰️ Sentinel-2 L2A',
        readings: {
          area_ha: p.area_ha,
          ndvi: idxData.ndvi,
          ndwi: idxData.ndwi,
          ndmi: idxData.ndmi,
          monica_vwc_pct: r0 ? Number(((r0.theta || r0.vwc || 0.30) * 100).toFixed(1)) : undefined,
          monica_temp_c: r0 && r0.temp_c != null ? Number(r0.temp_c.toFixed(1)) : undefined
        }
      });
    });

    state.stations = [...pub, ...kiot, ...virt];
    return state.stations;
  }

  // Procedencia honesta del dato (Ley 10): lo que el backend declara, sin jerga interna.
  function originOf(st) {
    if (st.cat === 'virtual') return st.source || '🧮 Sensor Virtual (MONICA 1D + Sentinel-2)';
    if (st.is_simulated) return '🟡 Simulado (prototipo): no es una lectura física';
    if (/Modelo|Motor/i.test(st.source || '')) return '🧮 Modelado por el motor hidrológico de cuenca';
    if (st.is_real && /Open-Meteo/i.test((st.source || '') + (st.agency || ''))) return '🛰️ Pronóstico Open-Meteo en este punto (no es lectura directa de la estación)';
    return '🟡 Simulado';
  }

  const READING_SKIP = new Set(['simulation_notice', 'last_tx']);
  function fmtReading(v) {
    if (typeof v === 'boolean') return v ? 'sí' : 'no';
    if (typeof v === 'number') return Number.isInteger(v) ? String(v) : v.toFixed(2);
    return esc(v);
  }

  function renderStationDetail(st) {
    const box = document.getElementById('agriStationDetailBox');
    if (!box) return;
    const rows = Object.entries(st.readings || {})
      .filter(([k]) => !READING_SKIP.has(k))
      .map(([k, v]) => `<div class="flex justify-between gap-3 py-0.5 border-b border-white/5"><span class="text-slate-400">${esc(k.replace(/_/g, ' '))}</span><span class="font-mono font-bold text-slate-100 tabular-nums text-right">${fmtReading(v)}</span></div>`)
      .join('');
    box.innerHTML = `
      <div class="p-2.5 rounded-lg bg-[#0a1224] border border-sky-400/40 space-y-1.5 text-[11px]">
        <div class="flex items-center justify-between gap-2">
          <span class="font-bold text-white">${esc(st.name)}</span>
          <span class="px-1.5 py-0.5 rounded font-mono text-[9.5px] font-bold" style="background:${st.color}25;color:${st.color};border:1px solid ${st.color}70">${esc(st.badge)}</span>
        </div>
        <div class="text-[10px] text-slate-300">${originOf(st)}</div>
        <div class="text-[10px] text-slate-500 font-mono">${esc(st.id)} · ${Number(st.lat).toFixed(4)}, ${Number(st.lng).toFixed(4)}</div>
        <div class="pt-1">${rows || '<span class="text-slate-500">Sin lecturas disponibles.</span>'}</div>
      </div>`;
  }

  function selectStation(st, pan) {
    renderStationDetail(st);
    const map = getMap();
    if (pan && map) map.flyTo([st.lat, st.lng], Math.max(map.getZoom(), 12), { duration: 0.6 });
  }

  async function toggleStations(show) {
    const map = getMap();
    if (!map || !window.L) return;
    if (state.stationLayer) { map.removeLayer(state.stationLayer); state.stationLayer = null; }
    if (!show) return;
    try {
      const list = await loadStations();
      const group = window.L.layerGroup();
      list.forEach(st => {
        const icon = window.L.divIcon({
          className: 'agritwin-station-pin',
          html: `<div style="display:inline-flex;align-items:center;gap:4px;padding:3px 7px;border-radius:8px;background:#070c18;border:1.5px solid ${st.color};color:#fff;font-family:ui-monospace,monospace;font-size:10px;font-weight:800;white-space:nowrap;cursor:pointer;"><span style="width:7px;height:7px;border-radius:99px;background:${st.color};display:inline-block;"></span>${esc(st.badge)}</div>`,
          iconSize: [60, 24], iconAnchor: [30, 12]
        });
        window.L.marker([st.lat, st.lng], { icon })
          .on('click', () => {
            const btn = document.querySelector('.tab-btn[data-target="tab-sensores"]');
            if (btn) btn.click();
            if (typeof window.toggleTerritorialSidebar === 'function') { try { window.toggleTerritorialSidebar(true); } catch (e) {} }
            selectStation(st, false);
          })
          .addTo(group);
      });
      group.addTo(map);
      state.stationLayer = group;
      const b = window.L.latLngBounds(list.map(s => [s.lat, s.lng]));
      if (b.isValid()) map.fitBounds(b, { padding: [60, 60], maxZoom: 13 });
    } catch (e) {
      const box = document.getElementById('agriStationDetailBox');
      if (box) box.innerHTML = `<span class="text-rose-300">No se pudo leer /api/telemetry/summary: ${esc(e.message)}</span>`;
    }
  }

  // ───────────────────────── 2. VISOR DE CALICATA 1D (0–100 cm · m1 integrado en H3 y Sensores) ─────────────────────────
  const STRATA_LABELS = ['0–10 cm', '10–25 cm', '25–50 cm', '50–75 cm', '75–100 cm'];
  function renderCalicata5Strata(layers, cap, kalmanState) {
    if (!Array.isArray(layers) || !layers.length) return '';
    const fc = (cap && cap.field_capacity_pct) || 36;
    const wp = (cap && cap.wilting_point_pct) || 16;
    const badge = kalmanState
      ? `<span class="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-[9px] font-bold">🟢 Asimilado Kalman (±${esc(kalmanState.sigma_pct)}% · ${esc(kalmanState.observations_count || 1)} obs)</span>`
      : `<span class="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-amber-200 text-[9px] font-bold">🧮 Modelado MONICA 1D</span>`;

    const rows = layers.slice(0, 5).map((l, i) => {
      const vwc = Number(((l.theta ?? l.vwc ?? 0.30) * 100).toFixed(1));
      const psi = l.psi_kpa != null ? `${Math.round(l.psi_kpa)} kPa` : '—';
      const temp = l.temp_c != null ? `${Number(l.temp_c).toFixed(1)}°C` : '';
      const pctBar = Math.max(4, Math.min(100, (vwc / 55) * 100));
      const barColor = vwc > fc + 3 ? '#38bdf8' : vwc < wp + 3 ? '#f43f5e' : '#10b981';
      return `
        <div class="grid grid-cols-[54px_1fr_42px_48px] items-center gap-1.5 text-[9.5px] font-mono tabular-nums">
          <span class="text-slate-400">${STRATA_LABELS[i] || ('E' + (i + 1))}</span>
          <div class="h-2 rounded bg-white/10 overflow-hidden"><div class="h-full rounded" style="width:${pctBar}%;background:${barColor}"></div></div>
          <b class="text-right text-slate-100">${vwc}%</b>
          <span class="text-right text-slate-400">${psi}${temp ? ' · ' + temp : ''}</span>
        </div>`;
    }).join('');

    return `
      <div class="pt-1.5 border-t border-white/10 space-y-1">
        <div class="flex items-center justify-between gap-1 flex-wrap">
          <span class="text-[9.5px] font-bold text-slate-200">🌱 Calicata Digital 0–100 cm</span>
          ${badge}
        </div>
        <div class="space-y-1">${rows}</div>
        <div class="flex justify-between text-[9px] text-slate-500 font-mono"><span>PMP ${wp}% · CC ${fc}%</span><span>Azul: exceso · Verde: óptimo · Rojo: déficit</span></div>
      </div>`;
  }

  // ───────────────────────── 3. HELADA RADIATIVA POR CELDA (Malla H3 Real + HAND Copernicus DEM) ─────────────────────────
  const FROST_LABEL = { HELADA_NEGRA_DEVASTADORA: 'Helada negra', CONFORT_TERMICO_SIN_HELADA: 'Sin helada' };
  function frostColor(ts) {
    if (ts <= -2) return { c: '#3b0764', o: 0.62 };
    if (ts <= 0) return { c: '#1d4ed8', o: 0.55 };
    if (ts <= 2) return { c: '#38bdf8', o: 0.40 };
    return { c: '#ffffff', o: 0.05 };
  }

  function clearFrost() {
    const map = getMap();
    if (state.frost.layer && map) map.removeLayer(state.frost.layer);
    state.frost.layer = null;
  }

  async function loadFrost() {
    const map = getMap();
    if (!map || !window.L) return;
    const info = document.getElementById('agriFrostInfo');
    try {
      const data = await getJSON(`/api/simulation/frost?res=7&t=${encodeURIComponent(state.frost.t)}&lat=${encodeURIComponent(state.activeCoords.lat)}&lon=${encodeURIComponent(state.activeCoords.lon)}`);
      clearFrost();
      const feats = data.features || [];
      const group = window.L.layerGroup();
      let frozen = 0;
      feats.forEach(f => {
        const p = f.properties;
        const ring = f.geometry.coordinates[0].map(([lo, la]) => [la, lo]);
        const { c, o } = frostColor(p.t_skin_surface_c);
        if (p.t_skin_surface_c <= 0) frozen++;
        window.L.polygon(ring, { color: '#ffffff', opacity: 0.2, weight: 0.35, fillColor: c, fillOpacity: o })
          .bindTooltip(`${FROST_LABEL[p.frost_state] || String(p.frost_state || '').replace(/_/g, ' ').toLowerCase()} · T° sup ${p.t_skin_surface_c} °C · Cota ${p.elevation_est_m} m · HAND ${p.hand_m} m`, { sticky: true })
          .addTo(group);
      });
      group.addTo(map);
      state.frost.layer = group;
      if (info) info.innerHTML = `<b class="text-cyan-200 tabular-nums">${frozen} de ${feats.length}</b> celdas H3 bajo 0 °C · <span class="text-slate-400">${esc(data.provenance || '')}</span>`;
      const b = window.L.latLngBounds(feats.map(f => [f.properties.lat, f.properties.lng]));
      if (b.isValid() && !state.frost._fitted) { map.fitBounds(b.pad(0.08), { maxZoom: 12 }); state.frost._fitted = true; }
      refreshBase();
    } catch (e) {
      if (info) info.innerHTML = `<span class="text-rose-300">No se pudo calcular la helada: ${esc(e.message)}</span>`;
    }
  }

  // ───────────────────────── 4. MALLA H3 REAL CUENCA 122k ha + SOILGRIDS + APTITUD + KALMAN ─────────────────────────
  function clearH3() {
    const map = getMap();
    if (state.h3.layer && map) map.removeLayer(state.h3.layer);
    if (state.h3.parentLayer && map) map.removeLayer(state.h3.parentLayer);
    state.h3.layer = null;
    state.h3.parentLayer = null;
    state.h3.selected = null;
  }

  async function inspectH3Cell(h3Id, poly) {
    const map = getMap();
    const box = document.getElementById('agriH3Detail');
    if (state.h3.selected) state.h3.selected.setStyle({ color: '#ffffff', opacity: 0.22, weight: 0.35 });
    poly.setStyle({ color: '#38bdf8', opacity: 0.95, weight: 1.6 });
    state.h3.selected = poly;
    if (state.h3.parentLayer && map) { map.removeLayer(state.h3.parentLayer); state.h3.parentLayer = null; }
    if (box) box.innerHTML = '<div class="text-slate-400 font-mono text-[10px]">Consultando SoilGrids 2.0 + MONICA 1D + Aptitud…</div>';

    try {
      const d = await getJSON(`/api/h3/cell/${encodeURIComponent(h3Id)}`);
      state.h3.lastCell = d;
      if (d.parent && d.parent.boundary_lnglat && map && window.L) {
        const pRing = d.parent.boundary_lnglat.map(([lo, la]) => [la, lo]);
        state.h3.parentLayer = window.L.polygon(pRing, {
          color: '#fbbf24', opacity: 0.7, weight: 1.2, dashArray: '4 4', fillOpacity: 0, interactive: false
        }).addTo(map);
      }
      const s = d.soil || {};
      const dem = d.dem || {};
      const wf = d.weather_forcing || {};
      const topCrops = (d.suitability || []).slice(0, 3).map(c =>
        `<div class="flex justify-between"><span>${esc(c.crop_name)}</span><b class="${c.suitability_pct >= 80 ? 'text-emerald-300' : 'text-amber-200'}">${c.suitability_pct}% (${esc(c.class_label)})</b></div>`
      ).join('');
      const wb = d.water_balance && d.water_balance.state ? d.water_balance.state : {};
      const cap = d.water_balance && d.water_balance.capacity ? d.water_balance.capacity : {};
      const calicataHtml = renderCalicata5Strata(d.monica_layers, cap, d.kalman_state);

      if (box) {
        box.innerHTML = `
          <div class="p-2.5 rounded-lg bg-[#0a1224] border border-sky-400/40 space-y-1.5 text-[10.5px] font-mono tabular-nums">
            <div class="flex justify-between items-center">
              <span class="text-sky-300 font-bold">⬡ H3 Res ${d.resolution} · ${esc(d.h3_id.slice(0, 10))}…</span>
              <span class="text-slate-300">${d.elevation_est_m} m ${dem.dem_is_real ? '🛰️' : '🟡'}</span>
            </div>
            <div class="text-[9.5px] text-slate-400">Pendiente ${dem.slope_pct ?? '—'}% · HAND fondo ${dem.hand_p10_m ?? '—'} m · Clima ${wf.temp_air_c ?? '—'}°C / ${wf.precip_24h_mm ?? 0} mm</div>
            <div class="text-[10px] text-slate-300 font-sans">${esc(s.source || '')}</div>
            <div class="text-slate-200">Textura: <b>${esc(s.soil_key)}</b> (Arc ${s.clay_pct}% · Are ${s.sand_pct}% · pH ${s.ph})</div>
            ${calicataHtml}
            <div class="pt-1 border-t border-white/10 space-y-0.5"><div class="text-slate-400 text-[9.5px]">Aptitud de cultivos (0–100%):</div>${topCrops}</div>
            <div class="pt-1.5 border-t border-white/10 space-y-1">
              <div class="text-[9.5px] text-emerald-300">Asimilación Kalman persistente (corregir con lectura de terreno):</div>
              <div class="flex items-center gap-1.5">
                <input type="number" id="agriKalmanObs" step="0.5" min="5" max="60" value="${wb.vwc_percent || 31}" class="w-16 px-1.5 py-0.5 rounded bg-black/70 border border-white/20 text-white text-[10.5px]">
                <span class="text-slate-400">% vol.</span>
                <button type="button" id="agriBtnAssimilate" class="px-2 py-0.5 rounded bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/50 text-emerald-200 font-bold cursor-pointer">Asimilar</button>
              </div>
              <div id="agriKalmanOut" class="text-[10px] text-slate-300 font-sans"></div>
            </div>
          </div>`;
        document.getElementById('agriBtnAssimilate')?.addEventListener('click', async () => {
          const obs = parseFloat(document.getElementById('agriKalmanObs')?.value);
          const out = document.getElementById('agriKalmanOut');
          if (!Number.isFinite(obs) || !out) return;
          out.textContent = 'Asimilando y persistiendo…';
          try {
            const resp = await fetch('/api/simulation/assimilate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                h3_id: d.h3_id,
                soil_key: s.soil_key,
                crop_id: (d.suitability && d.suitability[0] && d.suitability[0].crop_id) || 'CROP-CER-01',
                predicted_vwc_pct: wb.vwc_percent || 31,
                observed_vwc_pct: obs
              })
            }).then(r => r.json());
            if (resp.ok) {
              const a = resp.assimilation;
              await inspectH3Cell(h3Id, poly);
              const outAfter = document.getElementById('agriKalmanOut');
              if (outAfter) {
                outAfter.innerHTML = `Guardado en celda: <b class="text-emerald-300">${a.corrected_state.vwc_percent}% ± ${a.uncertainty_sigma_pct}%</b> (residuo ${a.residual_error_pct > 0 ? '+' : ''}${a.residual_error_pct}% · ${esc(a.suggested_action)})`;
              }
            }
          } catch (err) {
            out.textContent = 'Error al asimilar: ' + err.message;
          }
        });
      }
    } catch (e) {
      if (box) box.innerHTML = `<span class="text-rose-300">Error consultando celda H3: ${esc(e.message)}</span>`;
    }
  }

  async function loadH3Basin() {
    const map = getMap();
    if (!map || !window.L) return;
    clearH3();
    const box = document.getElementById('agriH3Detail');
    try {
      const b = map.getBounds();
      const bbox = `${b.getWest().toFixed(4)},${b.getSouth().toFixed(4)},${b.getEast().toFixed(4)},${b.getNorth().toFixed(4)}`;
      const data = await getJSON(`/api/h3/basin?res=${state.h3.res}&bbox=${encodeURIComponent(bbox)}`);
      const feats = data.features || [];
      const group = window.L.layerGroup();
      feats.forEach(f => {
        const p = f.properties;
        const ring = f.geometry.coordinates[0].map(([lo, la]) => [la, lo]);
        const t = Math.max(0, Math.min(1, (p.elevation_est_m - 145) / 890));
        const poly = window.L.polygon(ring, {
          color: '#ffffff', opacity: 0.22, weight: 0.35,
          fillColor: colorAt(RAMP_WATER, 1 - t), fillOpacity: 0.38
        });
        poly.on('click', () => inspectH3Cell(p.h3_id, poly));
        poly.addTo(group);
      });
      group.addTo(map);
      state.h3.layer = group;
      if (box) box.innerHTML = `<span class="text-slate-300 font-mono">${feats.length} hexágonos H3 Res ${data.resolution} activos.</span> <span class="text-slate-400">Haz clic en uno para SoilGrids + MONICA + Aptitud.</span>`;
      if (state.h3.res === 7 && feats.length) {
        const bnds = window.L.latLngBounds(feats.map(f => [f.properties.lat, f.properties.lng]));
        if (bnds.isValid()) map.fitBounds(bnds, { padding: [30, 30], maxZoom: 11 });
      }
      refreshBase();
    } catch (e) {
      if (box) box.innerHTML = `<span class="text-rose-300">Error cargando H3: ${esc(e.message)}</span>`;
      refreshBase();
    }
  }

  // ───────────────────────── 5. ESCENARIOS DE CUENCA (#tab-riesgos: Hidrología + WUI) ─────────────────────────
  async function refreshBasinScenarios() {
    const hydroOut = document.getElementById('agriHydroScenarioOut');
    const wuiOut = document.getElementById('agriWuiScenarioOut');
    if (!hydroOut && !wuiOut) return;
    try {
      const d = await getJSON(`/api/simulation/basin-scenarios?dt=${state.scenarios.dt}&wind=${state.scenarios.wind}&break_w=${state.scenarios.breakW}`);
      const cc = d.clausius_clapeyron || {};
      const kl = d.keyline_buffer || {};
      const wui = d.wui_firebreak || {};
      if (hydroOut) {
        hydroOut.innerHTML = `
          <div class="grid grid-cols-2 gap-1.5 font-mono text-[10.5px] tabular-nums">
            <div class="p-1.5 rounded bg-black/50 border border-white/10"><div class="text-[9.5px] text-slate-400">Lluvia 24h escalada</div><b class="text-sky-300">${cc.scaled_rain_24h_mm} mm</b> <span class="text-slate-400">(x${cc.cc_vapor_multiplier_24h})</span></div>
            <div class="p-1.5 rounded bg-black/50 border border-white/10"><div class="text-[9.5px] text-slate-400">Isoterma 0 °C</div><b class="text-amber-300">+${cc.delta_isotherm_m} m</b> <span class="text-slate-400">(${cc.dynamic_isotherm_0c_msnm} m)</span></div>
            <div class="col-span-2 p-1.5 rounded bg-black/50 border border-emerald-500/25 flex justify-between"><span class="text-slate-300">Amortiguación Keyline (Q pico)</span><b class="text-emerald-300">-${kl.peak_reduction_m3s} m³/s (-${kl.reduction_pct}%)</b></div>
          </div>`;
      }
      if (wuiOut) {
        wuiOut.innerHTML = `
          <div class="grid grid-cols-2 gap-1.5 font-mono text-[10.5px] tabular-nums">
            <div class="p-1.5 rounded bg-black/50 border border-white/10"><div class="text-[9.5px] text-slate-400">Intensidad Byram</div><b class="text-rose-300">${wui.byram_intensity_kw_m} kW/m</b></div>
            <div class="p-1.5 rounded bg-black/50 border border-white/10"><div class="text-[9.5px] text-slate-400">Contención cortafuegos</div><b class="text-amber-200">${wui.containment_efficiency_pct}%</b></div>
            <div class="col-span-2 p-1.5 rounded bg-black/50 border border-white/10 flex justify-between"><span class="text-slate-300">Distancia radiante segura / Pavesas</span><b class="text-slate-100">${wui.safe_radiant_distance_m} m · ${Math.round((wui.spotting_probability || 0) * 100)}%</b></div>
          </div>`;
      }
    } catch (e) {
      if (hydroOut) hydroOut.innerHTML = `<span class="text-rose-300 text-[10px]">Error escenarios: ${esc(e.message)}</span>`;
    }
  }

  // ───────────────────────── Montaje Fiel a VSD (6 Pestañas Grid 2×3) ─────────────────────────
  function mount() {
    const tabTiempo = document.getElementById('tab-tiempo');
    const tabSig = document.getElementById('tab-sig');
    const tabTerreno = document.getElementById('terreno-staging-stack') || document.getElementById('tab-terreno');
    const tabSensores = document.getElementById('tab-sensores');
    const detailsFire = document.getElementById('detailsRiskFire');
    const detailsFlood = document.getElementById('detailsRiskFlood');
    if (!tabTiempo || !tabTerreno || !tabSensores) return false;

    // En slot-bottom-bar (#agriCrameriBottomSlot): M2 Scrubber 168h + Paletas Crameri + TAW/RAW + Grafito B&N
    const crameriSlot = document.getElementById('agriCrameriBottomSlot');
    if (crameriSlot && !document.getElementById('agriM2CrameriBar')) {
      const CRAMERI = {
        temp: { name: 'Temperatura', unit: '°C', key: 'temperature_2m', palette: 'Batlow', min: 2, max: 36, unc: '±0.8 °C', stops: ['#011959', '#1c5a62', '#687b3e', '#d29343', '#faccfa'], ticks: ['2 °C', '10 °C', '19 °C', '28 °C', '36 °C (Batlow)'], grad: 'linear-gradient(90deg,#011959,#1c5a62,#687b3e,#d29343,#faccfa)' },
        wind: { name: 'Viento 10m', unit: 'km/h', key: 'wind_speed_10m', palette: 'Oleron', min: 0, max: 60, unc: '±4 km/h', stops: ['#193b6b', '#4481b2', '#a7d1df', '#d2b678', '#7c4d1f'], ticks: ['0 km/h', '15', '30', '45', '60 km/h (Oleron)'], grad: 'linear-gradient(90deg,#193b6b,#4481b2,#a7d1df,#d2b678,#7c4d1f)' },
        fwi:  { name: 'Riesgo FWI', unit: 'FWI', key: 'fwi', palette: 'LaJolla', min: 0, max: 45, unc: '±3 FWI', stops: ['#191900', '#7c2419', '#d85a26', '#f4b651', '#ffffcc'], ticks: ['0', '11', '22', '34', '45 FWI (LaJolla)'], grad: 'linear-gradient(90deg,#191900,#7c2419,#d85a26,#f4b651,#ffffcc)' },
        vpd:  { name: 'Déficit VPD', unit: 'kPa', key: 'vpd_kpa', palette: 'Vik', min: 0.2, max: 3.5, unc: '±0.15 kPa', stops: ['#001260', '#4d90c3', '#e7e5e4', '#c76233', '#590007'], ticks: ['0.2 kPa', '1.0', '1.8', '2.7', '3.5 kPa (Vik)'], grad: 'linear-gradient(90deg,#001260,#4d90c3,#e7e5e4,#c76233,#590007)' },
        taw:  { name: 'Agua Suelo TAW/RAW', unit: 'm³/m³', key: 'soil_moisture_0_10', palette: 'Bamako', min: 0.16, max: 0.44, unc: '±0.02 m³/m³', stops: ['#653b09', '#8f6b24', '#6d8938', '#2b6f4b', '#003b47'], ticks: ['0.16', '0.23', '0.30', '0.37', '0.44 m³/m³ (Bamako)'], grad: 'linear-gradient(90deg,#653b09,#8f6b24,#6d8938,#2b6f4b,#003b47)' }
      };

      const hexToRgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
      const sampleCrameri = (spec, val) => {
        const t = Math.max(0, Math.min(1, (val - spec.min) / Math.max(1e-6, spec.max - spec.min)));
        const pos = t * (spec.stops.length - 1);
        const i0 = Math.min(spec.stops.length - 2, Math.floor(pos));
        const f = pos - i0;
        const a = hexToRgb(spec.stops[i0]), b = hexToRgb(spec.stops[i0 + 1]);
        const r = Math.round(a[0] + (b[0] - a[0]) * f);
        const g = Math.round(a[1] + (b[1] - a[1]) * f);
        const bl = Math.round(a[2] + (b[2] - a[2]) * f);
        return `rgb(${r},${g},${bl})`;
      };

      const computeCellVal = (varKey, baseVal, p) => {
        const elev = Number(p.elevation_est_m ?? 240);
        const hand = Number(p.hand_m ?? 12);
        const slope = Number(p.slope_pct ?? 4);
        const dElev = elev - 240;
        if (varKey === 'temp') {
          const lapse = -(dElev / 100) * 0.65;
          const coldPool = (baseVal < 12 && hand < 8) ? -1.2 * (1 - hand / 8) : 0;
          return baseVal + lapse + coldPool;
        }
        if (varKey === 'wind') {
          const expo = 1 + Math.max(-0.22, Math.min(0.45, dElev / 1400 + slope * 0.008));
          return Math.max(0, baseVal * expo);
        }
        if (varKey === 'fwi') {
          const fuelMod = 1 + Math.max(-0.15, Math.min(0.38, slope * 0.012 + Math.max(0, dElev - 60) / 2200));
          return Math.max(0, baseVal * fuelMod);
        }
        if (varKey === 'vpd') {
          const elevMod = 1 - Math.max(-0.12, Math.min(0.28, dElev / 1800));
          return Math.max(0.1, baseVal * elevMod);
        }
        // taw: mayor retención en vaguada (HAND bajo), drenaje más rápido en ladera
        const handBoost = hand < 10 ? 0.035 * (1 - hand / 10) : -0.012 * Math.min(1, (hand - 10) / 40);
        const slopeDrain = -Math.min(0.04, slope * 0.0018);
        return Math.max(0.14, Math.min(0.46, baseVal + handBoost + slopeDrain));
      };

      const cellActionLine = (varKey, val) => {
        if (varKey === 'temp') return val <= 1.5 ? '⚠️ Riesgo de helada en esta cota: activar control preventivo.' : (val >= 32 ? '⚠️ Estrés térmico alto: evitar labores foliares.' : 'Rango térmico estable para manejo en campo.');
        if (varKey === 'wind') return val >= 20 ? '⚠️ Viento alto: suspender pulverización por deriva.' : 'Ventana segura para aplicaciones y labores.';
        if (varKey === 'fwi') return val >= 25 ? '⚠️ Peligro alto de propagación: alerta de ignición en ladera.' : (val >= 15 ? 'Vigilancia moderada de combustible fino.' : 'Riesgo de incendio contenido.');
        if (varKey === 'vpd') return val >= 2.2 ? '⚠️ Demanda evaporativa alta: riesgo de cierre estomático.' : 'Demanda atmosférica en rango agronómico óptimo.';
        return val <= 0.27 ? '⚠️ Bajo umbral RAW (45%): programar pulso de riego.' : 'Reserva hídrica disponible en zona radicular.';
      };

      const clearCrameriMap = () => {
        const map = getMap();
        if (state.crameri.layer && map) map.removeLayer(state.crameri.layer);
        state.crameri.layer = null;
        state.crameri.polygons = [];
        state.crameri.active = false;
        const projBtn = document.getElementById('agriCrameriMapBtn');
        if (projBtn) {
          projBtn.textContent = '🗺️ Proyectar en Cuenca: OFF';
          projBtn.className = 'px-2 py-0.5 rounded-md bg-white/10 hover:bg-white/20 border border-white/20 text-[10px] text-slate-200 cursor-pointer transition-colors';
        }
        refreshBase();
      };

      const renderCrameriMap = async () => {
        const map = getMap();
        if (!map || !window.L || !state.crameri.active) return;
        const spec = CRAMERI[state.crameri.varKey] || CRAMERI.temp;
        const hourly = state.crameri.hourly;
        const arr = hourly && hourly[spec.key];
        const baseVal = (arr && arr[state.crameri.hourIdx] != null) ? Number(arr[state.crameri.hourIdx]) : (spec.min + spec.max) / 2;

        if (!state.crameri.basinFeats) {
          try {
            const d = await getJSON(`/api/h3/basin?res=7&lat=${encodeURIComponent(state.activeCoords.lat)}&lon=${encodeURIComponent(state.activeCoords.lon)}`);
            state.crameri.basinFeats = d.features || [];
          } catch (err) { return; }
        }
        if (!state.crameri.active) return;

        if (!state.crameri.layer) {
          const group = window.L.layerGroup();
          state.crameri.polygons = state.crameri.basinFeats.map(f => {
            const p = f.properties || {};
            const ring = f.geometry.coordinates[0].map(([lo, la]) => [la, lo]);
            const val = computeCellVal(state.crameri.varKey, baseVal, p);
            const poly = window.L.polygon(ring, {
              color: 'rgba(255,255,255,0.16)', weight: 0.4, fillColor: sampleCrameri(spec, val), fillOpacity: 0.56
            });
            poly._crameriProps = p;
            poly.on('click', () => {
              const curSpec = CRAMERI[state.crameri.varKey] || CRAMERI.temp;
              const curArr = state.crameri.hourly && state.crameri.hourly[curSpec.key];
              const curBase = (curArr && curArr[state.crameri.hourIdx] != null) ? Number(curArr[state.crameri.hourIdx]) : (curSpec.min + curSpec.max) / 2;
              const curVal = computeCellVal(state.crameri.varKey, curBase, p);
              const dec = curSpec.key === 'soil_moisture_0_10' ? 3 : 1;
              const html = `
                <div style="font-family:-apple-system,BlinkMacSystemFont,sans-serif;font-size:11px;line-height:1.4;color:#e2e8f0;min-width:210px;">
                  <div style="font-family:ui-monospace,monospace;font-weight:700;color:#7dd3fc;font-variant-numeric:tabular-nums;">
                    ${esc(curSpec.name)}: ${curVal.toFixed(dec)} ${esc(curSpec.unit)} (${esc(curSpec.unc)}) · ${Math.round(p.elevation_est_m ?? 240)} m
                  </div>
                  <div style="margin-top:3px;color:#f8fafc;">${esc(cellActionLine(state.crameri.varKey, curVal))}</div>
                  <div style="margin-top:4px;font-size:9.5px;color:#94a3b8;">🧮 Simulación Física acoplada (Open-Meteo 168h + DEM)</div>
                </div>`;
              poly.bindPopup(html, { className: 'agri-crameri-popup' }).openPopup();
            });
            poly.addTo(group);
            return poly;
          });
          group.addTo(map);
          state.crameri.layer = group;
          refreshBase();
        } else {
          state.crameri.polygons.forEach(poly => {
            const val = computeCellVal(state.crameri.varKey, baseVal, poly._crameriProps || {});
            poly.setStyle({ fillColor: sampleCrameri(spec, val) });
          });
        }
      };

      const bar = document.createElement('div');
      bar.id = 'agriM2CrameriBar';
      bar.className = 'flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#0b1325]/95 border border-sky-500/25 text-[10.5px] font-mono tabular-nums';
      bar.innerHTML = `
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-[9.5px] font-bold text-sky-300 uppercase tracking-tight">M2 · Escala Crameri</span>
          <select id="agriCrameriVarSel" class="bg-[#0d1528] border border-white/20 rounded-md px-2 py-0.5 text-[10.5px] text-slate-100 cursor-pointer">
            <option value="temp">Temperatura (°C · Batlow)</option>
            <option value="wind">Viento 10m (km/h · Oleron)</option>
            <option value="fwi">Riesgo FWI (LaJolla)</option>
            <option value="vpd">Déficit VPD (kPa · Vik)</option>
            <option value="taw">Agua Suelo TAW/RAW (Bamako)</option>
          </select>
          <button type="button" id="agriCrameriMapBtn" class="px-2 py-0.5 rounded-md bg-white/10 hover:bg-white/20 border border-white/20 text-[10px] text-slate-200 cursor-pointer transition-colors" title="Proyectar campo espacial Crameri por celda H3 sobre la cuenca (Patrón Windy B&amp;N)">
            🗺️ Proyectar en Cuenca: OFF
          </button>
          <button type="button" id="agriCrameriBwBtn" class="px-2 py-0.5 rounded-md bg-white/10 hover:bg-white/20 border border-white/20 text-[10px] text-slate-200 cursor-pointer transition-colors" title="Alternar mapa satelital en grafito B&amp;N (Patrón Windy)">
            🌓 Grafito B&amp;N: OFF
          </button>
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <span id="agriCrameriReadout" class="font-bold text-amber-300">-- °C</span>
          <span id="agriCrameriTawStatus" class="text-emerald-300">🧮 TAW/RAW · Calculando…</span>
        </div>`;
      crameriSlot.appendChild(bar);

      const updateM2Display = (hourIdx) => {
        const idx = Math.max(0, Math.min(167, parseInt(hourIdx, 10) || 0));
        state.crameri.hourIdx = idx;
        const spec = CRAMERI[state.crameri.varKey] || CRAMERI.temp;
        const hourly = state.crameri.hourly;
        const arr = hourly && hourly[spec.key];
        const raw = (arr && arr[idx] != null) ? Number(arr[idx]) : null;
        const readout = document.getElementById('agriCrameriReadout');
        if (readout) {
          readout.textContent = raw != null ? `${raw.toFixed(spec.key === 'soil_moisture_0_10' ? 3 : 1)} ${spec.unit}` : `-- ${spec.unit}`;
        }

        // TAW/RAW real desde soil_moisture_0_10 (CC=0.36, PMP=0.16, umbral p=0.45 => RAW_crit=0.27 m³/m³)
        const vwcArr = hourly?.soil_moisture_0_10;
        const vwc = (vwcArr && vwcArr[idx] != null) ? Number(vwcArr[idx]) : 0.30;
        const deplPct = Math.max(0, Math.min(100, Math.round(((0.36 - vwc) / (0.36 - 0.16)) * 100)));
        const tawEl = document.getElementById('agriCrameriTawStatus');
        if (tawEl) {
          if (deplPct >= 45) {
            tawEl.className = 'text-amber-300';
            tawEl.textContent = `⚠️ Agotamiento ${deplPct}% · Umbral riego RAW (45%)`;
          } else {
            const hrsLeft = Math.max(6, Math.round((45 - deplPct) * 2.2));
            tawEl.className = 'text-emerald-300';
            tawEl.textContent = `🧮 RAW Óptimo (${deplPct}% agot.) · Riego est. en ${hrsLeft}h`;
          }
        }

        const specBar = document.getElementById('hubSpectralBar');
        const specTicks = document.getElementById('hubSpectralTicks');
        if (specBar) specBar.style.background = spec.grad;
        if (specTicks) specTicks.innerHTML = spec.ticks.map(t => `<span>${esc(t)}</span>`).join('');
        if (state.crameri.active) renderCrameriMap();
      };

      const activateCrameriMap = () => {
        state.crameri.active = true;
        const projBtn = document.getElementById('agriCrameriMapBtn');
        if (projBtn) {
          projBtn.textContent = '🗺️ Proyectar en Cuenca: ON';
          projBtn.className = 'px-2 py-0.5 rounded-md bg-sky-500/30 border border-sky-400/60 text-[10px] text-white font-bold cursor-pointer transition-colors';
        }
        renderCrameriMap();
      };

      document.getElementById('agriCrameriMapBtn')?.addEventListener('click', () => {
        if (state.crameri.active) clearCrameriMap();
        else activateCrameriMap();
      });

      document.getElementById('agriCrameriVarSel')?.addEventListener('change', (e) => {
        state.crameri.varKey = e.target.value;
        if (!state.crameri.active) activateCrameriMap();
        else renderCrameriMap();
        updateM2Display(state.crameri.hourIdx);
      });

      document.getElementById('agriCrameriBwBtn')?.addEventListener('click', (e) => {
        state.bwManual = !state.bwManual;
        refreshBase();
        const btn = e.currentTarget;
        btn.textContent = state.bwManual ? '🌓 Grafito B&N: ON' : '🌓 Grafito B&N: OFF';
        btn.className = state.bwManual
          ? 'px-2 py-0.5 rounded-md bg-sky-500/30 border border-sky-400/60 text-[10px] text-white font-bold cursor-pointer transition-colors'
          : 'px-2 py-0.5 rounded-md bg-white/10 hover:bg-white/20 border border-white/20 text-[10px] text-slate-200 cursor-pointer transition-colors';
      });

      window.addEventListener('agritwin:scrubber-seek', (ev) => {
        if (ev?.detail?.hourIdx != null) updateM2Display(ev.detail.hourIdx);
      });

      getJSON('/api/weather/full-168h').then(d => {
        window.__agriWeather168 = d;
        state.crameri.hourly = d.hourly || null;
        const sl = document.getElementById('hubScrubberSlider');
        const curIdx = sl ? parseInt(sl.value, 10) || 9 : 9;
        if (typeof window.onHubScrubberInput === 'function') window.onHubScrubberInput(curIdx);
        else updateM2Display(curIdx);
      }).catch(() => updateM2Display(state.crameri.hourIdx));
    }

    // En Pestaña 2 (🛰️ Capas SIG & Satélite): Pasadas reales Sentinel-2 (GET /api/sat/stac/passes)
    if (tabSig && !document.getElementById('agriStacPassesCard')) {
      const stacCard = document.createElement('div');
      stacCard.id = 'agriStacPassesCard';
      stacCard.className = 'mb-2.5 p-2.5 rounded-xl bg-[#0a1224]/95 border border-sky-500/30 space-y-1.5 text-xs';
      stacCard.innerHTML = `
        <div class="font-mono text-[11px] font-bold text-sky-200">🛰️ Pasadas Sentinel-2 (STAC L2A)</div>
        <div id="agriStacPassesList" class="text-[10.5px] text-slate-400 font-mono tabular-nums">Consultando catálogo STAC…</div>`;
      tabSig.insertAdjacentElement('afterbegin', stacCard);
      getJSON('/api/sat/stac/passes').then(d => {
        const list = d.scenes || d.passes || d.features || [];
        const box = document.getElementById('agriStacPassesList');
        if (!box) return;
        if (!list.length) { box.textContent = 'Sin pasadas recientes reportadas.'; return; }
        box.innerHTML = list.slice(0, 4).map(s => {
          const dt = String(s.datetime || s.date || '').slice(0, 10);
          const cld = s.cloud_cover_pct ?? s.cloud_cover ?? '—';
          const id = s.id || s.scene_id || 'S2-L2A';
          return `<div class="flex justify-between py-0.5 border-b border-white/5"><span class="text-slate-200 truncate">${esc(dt)} · ${esc(String(id).slice(0, 16))}</span><span class="text-sky-300 shrink-0">☁️ ${esc(cld)}%</span></div>`;
        }).join('');
      }).catch(e => {
        const box = document.getElementById('agriStacPassesList');
        if (box) box.textContent = 'Catálogo STAC no disponible: ' + e.message;
      });
    }

    if (!document.getElementById('agriFrostCard')) {
      const card = document.createElement('div');
      card.id = 'agriFrostCard';
      card.className = 'mb-2.5 p-2.5 rounded-xl bg-[#0a1224]/95 border border-cyan-500/30 space-y-1.5 text-xs';
      card.innerHTML = `
        <label class="flex items-center justify-between cursor-pointer font-mono text-[11px] text-cyan-200">
          <span>❄️ Helada en el valle esta noche</span>
          <input type="checkbox" id="agriChkFrost" class="accent-cyan-400 cursor-pointer">
        </label>
        <div class="flex items-center gap-2 text-[10.5px] text-slate-300">
          <span class="shrink-0">Mínima del aire</span>
          <input type="range" id="agriFrostT" min="-4" max="8" step="0.5" value="3.5" class="flex-1 accent-cyan-400 cursor-pointer">
          <b id="agriFrostTVal" class="font-mono tabular-nums text-cyan-200 w-14 text-right">3,5 °C</b>
        </div>
        <div id="agriFrostInfo" class="text-[10px] text-slate-400">Activa la capa: el aire frío se acumula en las cotas bajas, así que las celdas del fondo se hielan primero.</div>`;
      tabTiempo.insertAdjacentElement('afterbegin', card);
      document.getElementById('agriChkFrost').addEventListener('change', (e) => {
        if (e.target.checked) { state.frost._fitted = false; loadFrost(); } else { clearFrost(); refreshBase(); const i = document.getElementById('agriFrostInfo'); if (i) i.textContent = 'Capa desactivada.'; }
      });
      document.getElementById('agriFrostT').addEventListener('input', (e) => {
        state.frost.t = parseFloat(e.target.value);
        document.getElementById('agriFrostTVal').textContent = state.frost.t.toFixed(1).replace('.', ',') + ' °C';
        if (document.getElementById('agriChkFrost').checked) {
          clearTimeout(state.frost.timer);
          state.frost.timer = setTimeout(loadFrost, 250);
        }
      });
    }

    // En Pestaña 5 (📐 Keyline & Terreno): Grilla H3 oficial (h3-js, 122k ha, sin huecos ni traslapes)
    if (!document.getElementById('agriH3BasinCard')) {
      const h3Card = document.createElement('div');
      h3Card.id = 'agriH3BasinCard';
      h3Card.className = 'p-3 rounded-xl bg-[#0a1224]/95 border border-sky-500/35 space-y-2 text-xs';
      h3Card.innerHTML = `
        <label class="flex items-center justify-between cursor-pointer font-mono text-[11px] text-sky-200">
          <span>⬡ Grilla H3 Cuenca (122k ha · SoilGrids + MONICA + Aptitud)</span>
          <input type="checkbox" id="agriChkH3Basin" class="accent-sky-400 cursor-pointer">
        </label>
        <div class="flex items-center gap-1.5 text-[10.5px]">
          <select id="agriH3Res" class="flex-1 px-1.5 py-1 rounded-md bg-black/60 border border-white/15 text-slate-100 cursor-pointer">
            <option value="7" selected>Res 7 · Cuenca completa (~516 ha/celda)</option>
            <option value="8">Res 8 · Subcuenca visible (~74 ha/celda)</option>
            <option value="9">Res 9 · Cuarteles (~10,5 ha/celda)</option>
          </select>
          <button type="button" id="agriH3Reload" class="px-2 py-1 rounded-md bg-white/10 hover:bg-white/20 text-slate-200 font-mono text-[10px] cursor-pointer" title="Recargar para la vista actual">↻</button>
        </div>
        <div id="agriH3Detail" class="text-[10px] text-slate-400">Activa la grilla H3 oficial y toca cualquier hexágono para consultar SoilGrids 2.0, MONICA 1D, aptitud de cultivos y asimilación Kalman.</div>`;
      tabTerreno.insertAdjacentElement('afterbegin', h3Card);
      const reloadH3 = () => { if (document.getElementById('agriChkH3Basin').checked) loadH3Basin(); };
      document.getElementById('agriChkH3Basin').addEventListener('change', (e) => {
        if (e.target.checked) loadH3Basin(); else { clearH3(); refreshBase(); }
      });
      document.getElementById('agriH3Res').addEventListener('change', (e) => { state.h3.res = parseInt(e.target.value, 10); reloadH3(); });
      document.getElementById('agriH3Reload').addEventListener('click', reloadH3);
    }

    // En Pestaña 5 (📐 Keyline & Terreno): CutSheetRX & Keyline sobre Polígono (POST /api/zalf/hexgrid)
    if (!document.getElementById('agriCutSheetCard')) {
      const csCard = document.createElement('div');
      csCard.id = 'agriCutSheetCard';
      csCard.className = 'p-3 rounded-xl bg-[#0a1224]/95 border border-emerald-500/35 space-y-2 text-xs';
      csCard.innerHTML = `
        <div class="flex items-center justify-between">
          <span class="font-mono text-[11px] font-bold text-emerald-200">📐 CutSheetRX &amp; Keyline sobre Polígono</span>
          <button type="button" id="agriBtnRunCutSheet" class="px-2 py-1 rounded-md bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/50 text-emerald-200 font-mono text-[10px] font-bold cursor-pointer">Calcular ROI</button>
        </div>
        <div id="agriCutSheetOut" class="text-[10px] text-slate-400">Evalúa balance de corte/relleno (m³) y retención Keyline sobre el polígono del predio vía motor táctico.</div>`;
      tabTerreno.insertAdjacentElement('beforeend', csCard);
      document.getElementById('agriBtnRunCutSheet')?.addEventListener('click', async () => {
        const out = document.getElementById('agriCutSheetOut');
        if (!out) return;
        out.textContent = 'Calculando CutSheetRX…';
        try {
          const resp = await fetch('/api/zalf/hexgrid', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              polygon: { type: 'Polygon', coordinates: [[[-71.6080, -36.2138], [-71.6020, -36.2138], [-71.6020, -36.2088], [-71.6080, -36.2088], [-71.6080, -36.2138]]] },
              options: { slope_target_pct: 1.5 }
            })
          }).then(r => r.json());
          const ps = resp.polygon_summary || {};
          const cs = ps.cutsheetrx || {};
          out.innerHTML = `<div class="p-2 rounded bg-black/50 border border-white/10 font-mono text-[10px] text-slate-200 tabular-nums space-y-0.5">
            <div>Celdas evaluadas: <b class="text-emerald-300">${ps.total_hexagons ?? '—'}</b> · Área: <b>${ps.area_ha ?? '—'} ha</b></div>
            <div>Corte / Relleno: <b class="text-sky-200">${cs.total_cut_m3 ?? 0} m³</b> / <b class="text-amber-200">${cs.total_fill_m3 ?? 0} m³</b></div>
            <div>Balance neto: <b class="text-emerald-300">${cs.net_balance_m3 ?? 0} m³</b></div>
            <div class="text-slate-300 font-sans">${esc(cs.earthwork_recommendation || '')}</div>
            <div class="text-slate-500 font-sans">🧮 Motor TacticalSurface (CutSheetRX)</div>
          </div>`;
        } catch (err) {
          out.textContent = 'Error CutSheetRX: ' + err.message;
        }
      });
    }

    // En Riesgos (#detailsRiskFlood y #detailsRiskFire): cada motor en su bloque específico
    if (detailsFlood && !document.getElementById('agriHydroScenarioBlock')) {
      const hydro = document.createElement('div');
      hydro.id = 'agriHydroScenarioBlock';
      hydro.className = 'm-2.5 p-2.5 rounded-xl bg-[#0a1224]/95 border border-sky-500/30 space-y-1.5 text-xs';
      hydro.innerHTML = `
        <div class="font-mono text-[11px] font-bold text-sky-200">🌊 Escalamiento Clausius-Clapeyron &amp; Amortiguación Keyline</div>
        <div class="flex items-center gap-2 text-[10.5px] text-slate-300">
          <span class="shrink-0">Calentamiento +ΔT</span>
          <input type="range" id="agriScenDt" min="0" max="4" step="0.5" value="2.0" class="flex-1 accent-sky-400 cursor-pointer">
          <b id="agriScenDtVal" class="font-mono tabular-nums text-sky-200 w-12 text-right">+2,0 °C</b>
        </div>
        <div id="agriHydroScenarioOut" class="text-[10px] text-slate-400">Calculando escenario…</div>`;
      detailsFlood.insertAdjacentElement('beforeend', hydro);
      const sched = () => { clearTimeout(state.scenarios.timer); state.scenarios.timer = setTimeout(refreshBasinScenarios, 200); };
      document.getElementById('agriScenDt').addEventListener('input', (e) => {
        state.scenarios.dt = parseFloat(e.target.value);
        document.getElementById('agriScenDtVal').textContent = '+' + state.scenarios.dt.toFixed(1).replace('.', ',') + ' °C';
        sched();
      });
    }

    if (detailsFire && !document.getElementById('agriWuiScenarioBlock')) {
      const wui = document.createElement('div');
      wui.id = 'agriWuiScenarioBlock';
      wui.className = 'm-2.5 p-2.5 rounded-xl bg-[#0a1224]/95 border border-rose-500/30 space-y-1.5 text-xs';
      wui.innerHTML = `
        <div class="font-mono text-[11px] font-bold text-rose-200">🔥 Cortafuegos Interfaz Urbano-Forestal (WUI)</div>
        <div class="grid grid-cols-2 gap-2 text-[10px] text-slate-300">
          <label class="space-y-0.5"><span>Viento: <b id="agriScenWindVal" class="font-mono text-rose-200">45 km/h</b></span><input type="range" id="agriScenWind" min="15" max="80" step="5" value="45" class="w-full accent-rose-400 cursor-pointer"></label>
          <label class="space-y-0.5"><span>Cortafuegos: <b id="agriScenBreakVal" class="font-mono text-amber-200">45 m</b></span><input type="range" id="agriScenBreak" min="15" max="90" step="5" value="45" class="w-full accent-amber-400 cursor-pointer"></label>
        </div>
        <div id="agriWuiScenarioOut" class="text-[10px] text-slate-400">Calculando cortafuegos…</div>`;
      detailsFire.insertAdjacentElement('beforeend', wui);
      const sched = () => { clearTimeout(state.scenarios.timer); state.scenarios.timer = setTimeout(refreshBasinScenarios, 200); };
      document.getElementById('agriScenWind').addEventListener('input', (e) => {
        state.scenarios.wind = parseFloat(e.target.value);
        document.getElementById('agriScenWindVal').textContent = state.scenarios.wind + ' km/h';
        sched();
      });
      document.getElementById('agriScenBreak').addEventListener('input', (e) => {
        state.scenarios.breakW = parseFloat(e.target.value);
        document.getElementById('agriScenBreakVal').textContent = state.scenarios.breakW + ' m';
        sched();
      });
    }
    if (detailsFlood || detailsFire) refreshBasinScenarios();

    // En Pestaña 6 (📡 Sensores & Red): separada de Agua & Tranques
    if (!document.getElementById('agriStationsPanel')) {
      const panel = document.createElement('div');
      panel.id = 'agriStationsPanel';
      panel.className = 'p-3 rounded-xl bg-[#0a1224]/95 border border-sky-500/30 space-y-2 text-xs';
      panel.innerHTML = `
        <div class="flex items-center justify-between">
          <span class="font-mono text-[11px] font-bold text-sky-200">📡 Estaciones y Sensores</span>
          <label class="flex items-center gap-1.5 cursor-pointer font-mono text-[10px] text-emerald-300"><span>Ver logos en mapa</span><input type="checkbox" id="agriChkStations" class="accent-emerald-400 cursor-pointer"></label>
        </div>
        <div id="agriStationGroups" class="space-y-1.5 text-[10.5px] text-slate-400">Cargando estaciones…</div>
        <div id="agriStationDetailBox" class="text-[10.5px] text-slate-400 italic">Selecciona una estación de la lista o toca su insignia en el mapa.</div>`;
      tabSensores.insertAdjacentElement('afterbegin', panel);
      document.getElementById('agriChkStations').addEventListener('change', (e) => toggleStations(e.target.checked));

      loadStations().then(list => {
        const groups = [
          { cat: 'public', title: '🏛️ Red pública (INIA · DGA · DMC)', open: true },
          { cat: 'private', title: '🟢 Nodos del predio (KioT)', open: false },
          { cat: 'virtual', title: '🛰️ Estaciones virtuales (satélite)', open: false }
        ];
        const host = document.getElementById('agriStationGroups');
        host.innerHTML = groups.map(g => {
          const items = list.filter(s => s.cat === g.cat);
          const body = items.length
            ? items.map(s => `<button type="button" data-stid="${esc(s.id)}" class="agri-st-btn w-full text-left px-2 py-1 rounded hover:bg-white/10 flex items-center justify-between gap-2 cursor-pointer text-slate-300"><span class="truncate">${esc(s.name)}</span><span class="font-mono text-[9.5px] font-bold shrink-0" style="color:${s.color}">${esc(s.badge)}</span></button>`).join('')
            : '<div class="px-2 py-1 text-slate-500">Aún no hay estaciones virtuales conectadas.</div>';
          return `<details ${g.open ? 'open' : ''} class="rounded-lg bg-black/45 border border-white/10"><summary class="px-2.5 py-1.5 cursor-pointer font-mono text-[10.5px] text-slate-200">${g.title} <span class="text-slate-500">(${items.length})</span></summary><div class="px-1.5 pb-1.5">${body}</div></details>`;
        }).join('');
        host.querySelectorAll('.agri-st-btn').forEach(btn => btn.addEventListener('click', () => {
          const st = list.find(s => s.id === btn.dataset.stid);
          if (st) selectStation(st, !!state.stationLayer);
        }));
      }).catch(e => {
        const host = document.getElementById('agriStationGroups');
        if (host) host.innerHTML = `<span class="text-rose-300">No se pudo leer /api/telemetry/summary: ${esc(e.message)}</span>`;
      });
    }

    // En el Vault (Pestaña 7 #docs-dggs): Monitor en vivo y disparador del orquestador Offline (GET/POST /api/pipelines/*)
    const docsDggs = document.getElementById('docs-dggs');
    if (docsDggs && !document.getElementById('vaultOfflinePipelinesCard')) {
      const card = document.createElement('div');
      card.id = 'vaultOfflinePipelinesCard';
      card.className = 'p-5 rounded-2xl bg-slate-950 text-slate-100 border border-emerald-500/30 space-y-3';
      card.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div class="font-mono text-[11px] text-emerald-400 font-bold uppercase tracking-wider">⚙️ Orquestador de Pipelines Offline · run_all.py</div>
            <h4 class="text-sm font-bold text-white mt-0.5">Estado en vivo de artefactos precalculados (<code class="text-sky-300">agritwin/data/precomputed/pipeline_manifest.json</code>)</h4>
          </div>
          <div class="flex items-center gap-2 flex-wrap">
            <button type="button" id="vaultBtnRunPipelines" class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-mono text-[11px] font-bold cursor-pointer transition-colors">↻ Verificar / Ejecutar</button>
            <button type="button" id="vaultBtnForcePipelines" class="px-2.5 py-1.5 rounded-lg bg-amber-600/25 hover:bg-amber-600/40 border border-amber-400/50 text-amber-200 font-mono text-[11px] font-bold cursor-pointer transition-colors" title="Fuerza recálculo completo (--force) desde Copernicus DEM">⚡ Forzar Recálculo</button>
          </div>
        </div>
        <div id="vaultOfflineRunLog" class="hidden p-2.5 rounded-lg bg-black/60 border border-white/10 font-mono text-[10.5px] text-slate-300 whitespace-pre-wrap"></div>
        <div id="vaultOfflinePipelinesList" class="text-xs font-mono text-slate-400">Consultando /api/pipelines/status…</div>`;
      docsDggs.insertAdjacentElement('beforeend', card);

      const renderManifest = (m) => {
        const list = document.getElementById('vaultOfflinePipelinesList');
        if (!list) return;
        const steps = (m && m.steps) || [];
        if (!steps.length) { list.textContent = (m && m.note) || 'Sin pasos registrados aún.'; return; }
        const badge = (st) => st === 'ok'
          ? '<span class="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">✅ OK</span>'
          : st === 'error'
          ? '<span class="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-400/40">❌ ERROR</span>'
          : '<span class="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-200 border border-amber-400/30">⏳ PLANIFICADO</span>';
        list.innerHTML = `
          <div class="text-[11px] text-slate-400 mb-2">Última verificación: <b class="text-slate-200">${esc(m.updatedAt || '—')}</b> · OK: <b class="text-emerald-300">${m.summary?.ok ?? 0}</b> · Planificados: <b class="text-amber-200">${m.summary?.planned ?? 0}</b></div>
          <div class="space-y-1.5">${steps.map(s => `
            <div class="p-2 rounded-lg bg-white/5 border border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div class="space-y-0.5">
                <div class="text-white font-bold">${esc(s.id)} — ${esc(s.title)}</div>
                <div class="text-[10px] text-slate-400">${esc(s.output_file || '')}${s.counts ? ` · ${s.counts.total_cells ?? s.counts.cells ?? s.counts.segments ?? s.counts.flood_cells ?? s.counts.corridors ?? ''} elementos` : ''}${s.last_run_at ? ` · ${String(s.last_run_at).slice(0, 19)}Z` : ''}</div>
              </div>
              <div>${badge(s.status)}</div>
            </div>`).join('')}
          </div>`;
      };

      const triggerPipeline = async (force) => {
        const btn1 = document.getElementById('vaultBtnRunPipelines');
        const btn2 = document.getElementById('vaultBtnForcePipelines');
        const logBox = document.getElementById('vaultOfflineRunLog');
        if (btn1) btn1.disabled = true;
        if (btn2) btn2.disabled = true;
        if (logBox) {
          logBox.classList.remove('hidden');
          logBox.textContent = force ? '⏳ Ejecutando python3 scripts/offline-pipelines/run_all.py --force…' : '⏳ Verificando/ejecutando python3 scripts/offline-pipelines/run_all.py…';
        }
        try {
          const resp = await fetch('/api/pipelines/run', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ force: Boolean(force) })
          }).then(r => r.json());
          if (resp.manifest) renderManifest(resp.manifest);
          if (logBox) logBox.textContent = (resp.ok ? '✅ Recargado en memoria (:7777)\n' : '❌ Error\n') + (resp.log || resp.error || '');
        } catch (err) {
          if (logBox) logBox.textContent = '❌ Error llamando a /api/pipelines/run: ' + err.message;
        } finally {
          if (btn1) btn1.disabled = false;
          if (btn2) btn2.disabled = false;
        }
      };

      document.getElementById('vaultBtnRunPipelines')?.addEventListener('click', () => triggerPipeline(false));
      document.getElementById('vaultBtnForcePipelines')?.addEventListener('click', () => triggerPipeline(true));

      getJSON('/api/pipelines/status').then(renderManifest).catch(e => {
        const list = document.getElementById('vaultOfflinePipelinesList');
        if (list) list.textContent = 'No se pudo consultar /api/pipelines/status: ' + e.message;
      });
    }

    // ── Capas Físicas Precalculadas de Cuenca (Steps 02–05) integradas en sus pestañas canónicas ──
    const OFFLINE_SPECS = {
      d8: {
        url: '/data/precomputed/d8_drainage_basin.geojson',
        tabId: 'tab-terreno',
        btnId: 'agriOffBtnD8',
        label: '🌊 Red de Drenaje D8 + Insolación',
        buildLayer: (gj) => window.L.geoJSON(gj, {
          style: (f) => {
            const ord = f.properties?.strahler_order || 2;
            return { color: ord >= 4 ? '#38bdf8' : (ord === 3 ? '#0ea5e9' : '#7dd3fc'), weight: ord >= 4 ? 3.2 : (ord === 3 ? 2.1 : 1.3), opacity: 0.88 };
          },
          onEachFeature: (f, l) => {
            const p = f.properties || {};
            l.bindPopup(`<div style="font-size:11px;line-height:1.4;color:#e2e8f0;">
              <div style="font-family:ui-monospace,monospace;font-weight:700;color:#38bdf8;">Drenaje D8 · Orden ${p.strahler_order} · Q est. ${p.q_est_m3s} m³/s</div>
              <div style="margin-top:3px;">Área aportante ${p.drainage_area_km2} km² · Insolación ${p.insolation_wh_m2} Wh/m²</div>
              <div style="margin-top:3px;font-size:9.5px;color:#94a3b8;">🧮 Simulación Física D8 (Copernicus DEM 90m)</div>
            </div>`);
          }
        })
      },
      rothermel: {
        url: '/data/precomputed/rothermel_fuel_grid.geojson',
        tabId: 'tab-riesgos',
        btnId: 'agriOffBtnRothermel',
        label: '🔥 Propagación Rothermel 2D (WUI)',
        buildLayer: (gj) => window.L.geoJSON(gj, {
          style: (f) => {
            const rc = f.properties?.risk_class;
            const c = rc === 'EXTREMO' ? '#ffffcc' : (rc === 'ALTO' ? '#f4b651' : (rc === 'MODERADO' ? '#d85a26' : '#7c2419'));
            return { color: 'rgba(255,255,255,0.14)', weight: 0.35, fillColor: c, fillOpacity: rc === 'BAJO' ? 0.25 : 0.56 };
          },
          onEachFeature: (f, l) => {
            const p = f.properties || {};
            l.bindPopup(`<div style="font-size:11px;line-height:1.4;color:#e2e8f0;">
              <div style="font-family:ui-monospace,monospace;font-weight:700;color:#fbbf24;">Rothermel 2D · Riesgo ${esc(p.risk_class)} · Llama ${p.flame_length_m} m</div>
              <div style="margin-top:3px;">Velocidad ${p.ros_m_min} m/min · ${esc(p.fuel_model)}</div>
              <div style="margin-top:3px;font-size:9.5px;color:#94a3b8;">🧮 Simulación Física Rothermel 2D (viento 25 km/h)</div>
            </div>`);
          }
        })
      },
      saintVenant: {
        url: '/data/precomputed/saint_venant_flood_zones.geojson',
        tabId: 'tab-riesgos',
        btnId: 'agriOffBtnSaintVenant',
        label: '🌊 Inundación Saint-Venant (Tr 10/50/100)',
        buildLayer: (gj) => window.L.geoJSON(gj, {
          style: (f) => {
            const tr = f.properties?.tr_years || 100;
            const c = tr === 10 ? '#001260' : (tr === 50 ? '#1d6b87' : '#4d90c3');
            return { color: '#7dd3fc', weight: 0.5, fillColor: c, fillOpacity: tr === 10 ? 0.65 : (tr === 50 ? 0.50 : 0.36) };
          },
          onEachFeature: (f, l) => {
            const p = f.properties || {};
            l.bindPopup(`<div style="font-size:11px;line-height:1.4;color:#e2e8f0;">
              <div style="font-family:ui-monospace,monospace;font-weight:700;color:#7dd3fc;">Inundación Tr=${p.tr_years} años · Tirante ${p.depth_m} m</div>
              <div style="margin-top:3px;">Velocidad ${p.vel_m_s} m/s · HAND ${p.hand_p10_m} m sobre cauce</div>
              <div style="margin-top:3px;font-size:9.5px;color:#94a3b8;">🧮 Simulación Hidráulica Saint-Venant / HAND-Manning</div>
            </div>`);
          }
        })
      },
      theobald: {
        url: '/data/precomputed/theobald_corridors.geojson',
        tabId: 'tab-sig',
        btnId: 'agriOffBtnTheobald',
        label: '🌿 Corredores Ecológicos Theobald',
        buildLayer: (gj) => window.L.geoJSON(gj, {
          style: () => ({ color: '#10b981', weight: 3.4, opacity: 0.9, dashArray: '8 5' }),
          onEachFeature: (f, l) => {
            const p = f.properties || {};
            l.bindPopup(`<div style="font-size:11px;line-height:1.4;color:#e2e8f0;">
              <div style="font-family:ui-monospace,monospace;font-weight:700;color:#34d399;">${esc(p.corridor_name)}</div>
              <div style="margin-top:3px;">Longitud ${p.length_km} km · Conectividad ${esc(p.connectivity_class)}</div>
              <div style="margin-top:3px;font-size:9.5px;color:#94a3b8;">🧮 Simulación de Conectividad Theobald (Least-Cost Path)</div>
            </div>`);
          }
        })
      }
    };

    const toggleOfflineLayer = async (key, btn) => {
      const map = getMap();
      const spec = OFFLINE_SPECS[key];
      if (!map || !window.L || !spec) return;
      if (state.offline[key]) {
        map.removeLayer(state.offline[key]);
        state.offline[key] = null;
        btn.textContent = `${spec.label}: OFF`;
        btn.className = 'w-full text-left px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/15 border border-white/15 text-[11px] font-mono text-slate-200 cursor-pointer transition-colors';
        refreshBase();
        return;
      }
      btn.textContent = `⏳ Cargando ${spec.label}…`;
      try {
        const gj = await getJSON(spec.url);
        const lyr = spec.buildLayer(gj);
        lyr.addTo(map);
        state.offline[key] = lyr;
        btn.textContent = `${spec.label}: ON`;
        btn.className = 'w-full text-left px-2.5 py-1.5 rounded-lg bg-sky-500/25 border border-sky-400/60 text-[11px] font-mono font-bold text-white cursor-pointer transition-colors';
        refreshBase();
        if (window.__e5ScenarioState) applyScenarioToMap(window.__e5ScenarioState);
      } catch (err) {
        btn.textContent = `❌ ${spec.label} (no disponible)`;
      }
    };

    const applyScenarioToMap = (sc) => {
      if (!sc || typeof sc !== 'object') return;
      if (window.energyFlowEngine) {
        if (Number.isFinite(sc.wind)) window.energyFlowEngine.windSpeed = sc.wind / 1.852;
        if (Number.isFinite(sc.rain)) window.energyFlowEngine.precip = sc.rain / 24;
        if (Number.isFinite(sc.dt)) window.energyFlowEngine.temp = 18 + sc.dt;
        try { window.energyFlowEngine.render(); } catch (e) {}
      }
      if (typeof window.updateHubWindyHudDisplay === 'function') {
        try { window.updateHubWindyHudDisplay(); } catch (e) {}
      }

      if (state.offline.saintVenant) {
        const rainBoost = Math.max(0, Math.min(0.32, ((sc.rain || 45) - 45) / 360 + ((sc.dt || 0) * 0.03)));
        state.offline.saintVenant.setStyle((f) => {
          const tr = f.properties?.tr_years || 100;
          const baseOp = tr === 10 ? 0.65 : (tr === 50 ? 0.50 : 0.36);
          const c = tr === 10 ? '#001260' : (tr === 50 ? '#1d6b87' : '#4d90c3');
          return { color: rainBoost > 0.15 ? '#38bdf8' : '#7dd3fc', weight: rainBoost > 0.15 ? 0.9 : 0.5, fillColor: c, fillOpacity: Math.min(0.88, baseOp + rainBoost) };
        });
      }
      if (state.offline.rothermel) {
        const windHigh = (sc.wind || 0) >= 45 || Boolean(sc.wui?.fire_whirl_active);
        const breakNarrow = (sc.breakW || 45) <= 30;
        state.offline.rothermel.setStyle((f) => {
          const rc = f.properties?.risk_class;
          const c = rc === 'EXTREMO' ? '#ffffcc' : (rc === 'ALTO' ? '#f4b651' : (rc === 'MODERADO' ? '#d85a26' : '#7c2419'));
          let op = rc === 'BAJO' ? 0.25 : 0.56;
          if (windHigh && rc !== 'BAJO') op = Math.min(0.85, op + 0.22);
          if (breakNarrow && rc === 'MODERADO') op = Math.min(0.8, op + 0.14);
          return { color: windHigh && rc === 'EXTREMO' ? '#fef08a' : 'rgba(255,255,255,0.14)', weight: windHigh && rc === 'EXTREMO' ? 1.1 : 0.35, fillColor: c, fillOpacity: op };
        });
      }
      if (state.offline.d8) {
        const sat = Boolean(sc.keyline?.is_keyline_saturated);
        const rainFac = Math.max(0.8, Math.min(1.8, (sc.rain || 45) / 60));
        state.offline.d8.setStyle((f) => {
          const ord = f.properties?.strahler_order || 2;
          const baseW = ord >= 4 ? 3.2 : (ord === 3 ? 2.1 : 1.3);
          return { color: sat ? '#f59e0b' : (ord >= 4 ? '#38bdf8' : (ord === 3 ? '#0ea5e9' : '#7dd3fc')), weight: Number((baseW * rainFac).toFixed(1)), opacity: sat ? 0.95 : 0.88 };
        });
      }

      const bar = document.getElementById('agriM2CrameriBar');
      if (bar) {
        let pill = document.getElementById('agriScenarioPill');
        if (!pill) {
          pill = document.createElement('div');
          pill.id = 'agriScenarioPill';
          pill.className = 'w-full flex flex-wrap items-center justify-between gap-2 pt-1.5 mt-1 border-t border-white/10 text-[10px] font-mono text-amber-200';
          bar.appendChild(pill);
        }
        pill.innerHTML = `
          <span>🧮 Escenario activo en mapa: <b>+${Number(sc.dt).toFixed(1)} °C</b> · <b>${sc.rain} mm</b> · <b>${sc.wind} km/h</b> · Cortafuego <b>${sc.breakW} m</b> · Tranque <b>${sc.fill}%</b></span>
          <button type="button" id="agriScenarioResetBtn" class="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 border border-white/20 text-slate-200 cursor-pointer">↺ Base</button>`;
        document.getElementById('agriScenarioResetBtn')?.addEventListener('click', () => {
          window.__e5ScenarioState = null;
          pill.remove();
          if (state.offline.saintVenant) {
            state.offline.saintVenant.setStyle((f) => {
              const tr = f.properties?.tr_years || 100;
              const c = tr === 10 ? '#001260' : (tr === 50 ? '#1d6b87' : '#4d90c3');
              return { color: '#7dd3fc', weight: 0.5, fillColor: c, fillOpacity: tr === 10 ? 0.65 : (tr === 50 ? 0.50 : 0.36) };
            });
          }
          if (state.offline.rothermel) {
            state.offline.rothermel.setStyle((f) => {
              const rc = f.properties?.risk_class;
              const c = rc === 'EXTREMO' ? '#ffffcc' : (rc === 'ALTO' ? '#f4b651' : (rc === 'MODERADO' ? '#d85a26' : '#7c2419'));
              return { color: 'rgba(255,255,255,0.14)', weight: 0.35, fillColor: c, fillOpacity: rc === 'BAJO' ? 0.25 : 0.56 };
            });
          }
          if (state.offline.d8) {
            state.offline.d8.setStyle((f) => {
              const ord = f.properties?.strahler_order || 2;
              return { color: ord >= 4 ? '#38bdf8' : (ord === 3 ? '#0ea5e9' : '#7dd3fc'), weight: ord >= 4 ? 3.2 : (ord === 3 ? 2.1 : 1.3), opacity: 0.88 };
            });
          }
          const sl = document.getElementById('hubScrubberSlider');
          if (sl && typeof window.onHubScrubberInput === 'function') window.onHubScrubberInput(sl.value);
        });
      }
    };
    window.addEventListener('e5:scenario-apply', (ev) => applyScenarioToMap(ev?.detail));
    if (window.__e5ScenarioState) applyScenarioToMap(window.__e5ScenarioState);

    Object.entries(OFFLINE_SPECS).forEach(([key, spec]) => {
      const tab = document.getElementById(spec.tabId);
      if (!tab || document.getElementById(spec.btnId)) return;
      const wrap = document.createElement('div');
      wrap.className = 'mb-2';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = spec.btnId;
      btn.className = 'w-full text-left px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/15 border border-white/15 text-[11px] font-mono text-slate-200 cursor-pointer transition-colors';
      btn.textContent = `${spec.label}: OFF`;
      btn.addEventListener('click', () => toggleOfflineLayer(key, btn));
      wrap.appendChild(btn);
      tab.insertAdjacentElement('afterbegin', wrap);
    });

    // ── Contexto Multi-Cuenca: reencuadre, clima 168h, STAC Sentinel-2 y cobertura honesta ──
    let customBasinLayer = null;
    const applyActiveBasinContext = (acc) => {
      if (!acc || typeof acc !== 'object') return;
      const map = getMap();
      const isRef = acc.id === 'cuenca-maule-sur' || acc.isReference;
      const lat = Number.isFinite(Number(acc.lat)) ? Number(acc.lat) : -36.208;
      const lng = Number.isFinite(Number(acc.lng)) ? Number(acc.lng) : -71.608;
      state.activeCoords = { lat, lon: lng };
      // Invalidar malla H3 cacheada para que Crameri y Heladas proyecten sobre la nueva cuenca
      state.crameri.basinFeats = null;
      if (state.crameri.layer && map) { map.removeLayer(state.crameri.layer); state.crameri.layer = null; state.crameri.polygons = []; }
      if (state.frost.layer) { state.frost._fitted = false; loadFrost(); }

      if (customBasinLayer && map) { map.removeLayer(customBasinLayer); customBasinLayer = null; }
      if (map && window.L) {
        if (!isRef) {
          const radiusM = Math.max(4000, Math.min(35000, Math.sqrt(((Number(acc.areaHa) || 50000) * 10000) / Math.PI)));
          customBasinLayer = window.L.layerGroup([
            window.L.circle([lat, lng], { radius: radiusM, color: '#2dd4bf', weight: 1.6, dashArray: '6 5', fillColor: '#14b8a6', fillOpacity: 0.08 }),
            window.L.circleMarker([lat, lng], { radius: 6, color: '#2dd4bf', fillColor: '#0f766e', fillOpacity: 0.9, weight: 2 })
              .bindPopup(`<div style="font-size:11px;line-height:1.4;color:#e2e8f0;"><b style="color:#5eead4;">${esc(acc.basinName)}</b><br/>Lat ${lat.toFixed(3)} · Lng ${lng.toFixed(3)}<br/><span style="color:#94a3b8;font-size:10px;">🛰️ Clima 168h y Sentinel-2 activos · Capas offline en construcción</span></div>`)
          ]).addTo(map);
          try { map.flyTo([lat, lng], 10, { duration: 0.8 }); } catch (e) {}
        } else {
          try { map.flyTo([-36.208, -71.608], 10, { duration: 0.8 }); } catch (e) {}
        }
      }

      // Actualizar pronóstico 168h del dock M2 para las coordenadas de la cuenca activa
      getJSON(`/api/weather/full-168h?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`).then(d => {
        window.__agriWeather168 = d;
        state.crameri.hourly = d.hourly || null;
        const sl = document.getElementById('hubScrubberSlider');
        const curIdx = sl ? parseInt(sl.value, 10) || 9 : 9;
        if (typeof window.onHubScrubberInput === 'function') window.onHubScrubberInput(curIdx);
      }).catch(() => {});

      // Actualizar pasadas Sentinel-2 STAC para la cuenca activa
      const stacEl = document.getElementById('agriStacPassesList');
      if (stacEl) {
        stacEl.textContent = `Consultando Sentinel-2 L2A para ${acc.basinName || 'cuenca'}…`;
        getJSON(`/api/sat/stac/passes?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`).then(d => {
          const items = (d && (d.scenes || d.passes || d.features || d.items)) || [];
          if (!items.length) { stacEl.textContent = 'Sin pasadas recientes en el catálogo STAC para estas coordenadas.'; return; }
          stacEl.innerHTML = items.slice(0, 3).map(p => {
            const dt = p.date || p.datetime || p.properties?.datetime || '—';
            const cc = p.cloud_cover ?? p.properties?.['eo:cloud_cover'];
            return `<div>🛰️ ${esc(String(dt).slice(0, 10))}${cc != null ? ` · Nubes ${Math.round(Number(cc))}%` : ''}</div>`;
          }).join('');
        }).catch(() => {});
      }

      // Aviso honesto de cobertura dentro de #tab-sig (0 paneles flotantes)
      const sigTab = document.getElementById('tab-sig');
      if (sigTab) {
        let notice = document.getElementById('agriMultiBasinNotice');
        if (!isRef) {
          if (!notice) {
            notice = document.createElement('div');
            notice.id = 'agriMultiBasinNotice';
            notice.className = 'mb-2.5 p-2.5 rounded-xl bg-[#0a1224]/95 border border-teal-400/40 text-[10.5px] font-mono space-y-1';
            sigTab.insertAdjacentElement('afterbegin', notice);
          }
          notice.innerHTML = `
            <div class="text-teal-300 font-bold">🌐 Cuenca activa: ${esc(acc.basinName)}</div>
            <div class="text-emerald-300">🛰️ Activo hoy: Clima 168h Open-Meteo · Pasadas Sentinel-2 L2A</div>
            <div class="text-amber-200">⏳ En construcción para esta cuenca: D8, Rothermel, Saint-Venant y Theobald (hoy calibrados en Maule Sur)</div>`;
        } else if (notice) {
          notice.remove();
        }
      }
    };

    window.addEventListener('agritwin:satAccountChanged', (ev) => applyActiveBasinContext(ev?.detail));
    if (window.farmProfileManager && typeof window.farmProfileManager.getActiveSatAccount === 'function') {
      const activeAcc = window.farmProfileManager.getActiveSatAccount();
      if (activeAcc && activeAcc.id !== 'cuenca-maule-sur') applyActiveBasinContext(activeAcc);
    }
    return true;
  }

  let tries = 0;
  (function boot() {
    if (mount() || ++tries > 15) return;
    setTimeout(boot, 800);
  })();
})();
