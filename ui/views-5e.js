/**
 * 5E Quinto Elemento — Vistas Nativas Expandidas de Nivel 1 (v2.0)
 * -----------------------------------------------------------------------------
 * 0 modales heredados, 0 botones "Ver completo", 0 panel maestro antiguo.
 * Todo viene expandido de arriba hacia abajo (de lo más crítico a lo técnico)
 * y hereda al 100% las variables de tema (default: Grafito & Papel).
 */
(function () {
  'use strict';
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const getJSON = (u) => fetch(u, { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); });

  const cache = { d8: null, roth: null, sv: null, theo: null, indices: null, h3List: null, advisorIdx: 0, advisorMsgs: [], partials: {} };
  async function loadPartialHtml(id) {
    if (cache.partials[id]) return cache.partials[id];
    const inlineEl = document.getElementById(id);
    if (inlineEl) { cache.partials[id] = inlineEl.innerHTML; return cache.partials[id]; }
    const html = await fetch(`/partials/${encodeURIComponent(id)}.html`, { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error(r.status); return r.text(); });
    cache.partials[id] = html;
    return html;
  }
  const STRATA = ['0–10 cm', '10–25 cm', '25–50 cm', '50–75 cm', '75–100 cm'];
  const formatSoilName = (key) => String(key || 'Franco').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

  function renderCalicataBars(layers) {
    if (!Array.isArray(layers) || !layers.length) return '<div style="font-size:11.5px;color:var(--e5-muted);">Sin perfil MONICA 1D disponible.</div>';
    return layers.slice(0, 5).map((l, i) => {
      const vwc = Number(((l.theta ?? l.vwc ?? 0.30) * 100).toFixed(1));
      const psi = l.psi_kpa != null ? `${Math.round(l.psi_kpa)} kPa` : '—';
      const pct = Math.max(5, Math.min(100, (vwc / 55) * 100));
      const col = vwc > 39 ? 'var(--e5-water)' : vwc < 20 ? 'var(--e5-crit)' : 'var(--e5-ok)';
      return `<div class="e5-mono" style="display:grid;grid-template-columns:66px 1fr 48px 60px;align-items:center;gap:8px;font-size:11px;margin-bottom:6px;">
        <span style="color:var(--e5-muted);">${STRATA[i] || ('E' + (i + 1))}</span>
        <div style="height:8px;border-radius:4px;background:var(--e5-bg);border:1px solid var(--e5-border);overflow:hidden;"><div style="height:100%;width:${pct}%;background:${col};"></div></div>
        <b style="text-align:right;">${vwc}%</b>
        <span style="text-align:right;color:var(--e5-muted);">${psi}</span>
      </div>`;
    }).join('');
  }

  // ── 1. COBERTURA & PAISAJE (Sentinel-2 + Drone LULC + Theobald + Locaciones) ──
  async function renderCobertura(main, ctx) {
    const scenes = ctx.state.stac?.scenes || [];
    const lulc = [
      { label: 'Bosque Nativo & Precordillera', pct: 34, ha: '41.504 ha', color: '#047857' },
      { label: 'Agrícola & Frutales de Valle', pct: 31, ha: '37.842 ha', color: '#b45309' },
      { label: 'Matorral Esclerófilo & Pradera', pct: 19, ha: '23.193 ha', color: '#65a30d' },
      { label: 'Plantación Forestal (Ladera WUI)', pct: 12, ha: '14.648 ha', color: '#b91c1c' },
      { label: 'Cauces, Embalse & Humedales', pct: 4, ha: '4.883 ha', color: '#0369a1' }
    ];
    const locations = [
      { name: 'Cumbre Mirador Maule Sur', cota: '680 m', role: 'Estación sinóptica & Gateway LoRa', lat: -36.21, lng: -71.56 },
      { name: 'Embalse Bullileo', cota: '542 m', role: 'Regulación hídrica principal (60 hm³)', lat: -36.284, lng: -71.402 },
      { name: 'Río Longaví en El Castillo', cota: '310 m', role: 'Estación fluviométrica DGA de cabecera', lat: -36.256, lng: -71.335 },
      { name: 'Valle Central Parral–Retiro', cota: '195 m', role: 'Zona frutícola y bolsones de helada', lat: -36.143, lng: -71.825 }
    ];
    main.innerHTML = `
      <div style="max-width:1140px;margin:0 auto;display:flex;flex-direction:column;gap:16px;">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">
          <div><div class="e5-mono" style="font-size:11px;color:var(--e5-accent);font-weight:700;">SENTINEL-2 L2A · USO DE SUELO LULC · CORREDORES THEOBALD</div><h2 style="margin:2px 0 0;font-size:20px;font-weight:800;">Cobertura & Paisaje</h2></div>
          <button type="button" class="e5-btn e5-btn-primary" id="e5CobMapBtn">🗺️ Ver Corredores en Mapa</button>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;">
          <div class="e5-card"><div style="font-size:11px;color:var(--e5-muted);">🛰️ PASADAS SENTINEL-2 L2A</div><div class="e5-mono" style="font-size:22px;font-weight:800;margin-top:4px;">${scenes.length} escenas</div><div style="font-size:11px;color:var(--e5-muted);">Catálogo STAC BOA en vivo</div></div>
          <div class="e5-card"><div style="font-size:11px;color:var(--e5-muted);">🌿 CORREDORES THEOBALD</div><div id="e5CobTheoCnt" class="e5-mono" style="font-size:22px;font-weight:800;margin-top:4px;">…</div><div style="font-size:11px;color:var(--e5-muted);">Conectividad Least-Cost Path</div></div>
          <div class="e5-card"><div style="font-size:11px;color:var(--e5-muted);">📡 COMBINACIONES DE BANDAS</div><div id="e5CobIdxCnt" class="e5-mono" style="font-size:22px;font-weight:800;margin-top:4px;">4 índices</div><div style="font-size:11px;color:var(--e5-muted);">NDVI · NDWI · MNDWI · NBR</div></div>
        </div>

        <div class="e5-card" style="display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
            <b style="font-size:13.5px;">📡 Combinaciones de Bandas Sentinel-2 L2A & Tendencia Estacional (6 meses)</b>
            <button type="button" class="e5-btn" id="e5CobMndwiMap" style="font-size:11px;padding:4px 9px;">💧 Ver MNDWI en Mapa →</button>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;">
            ${[
              { code: 'NDVI', full: 'Normalized Difference Vegetation Index', bands: 'B8 (NIR) / B4 (Rojo)', use: 'Sirve para medir vigor vegetal, densidad de follaje y detectar pérdida temprana de biomasa.', val: '0.68', trend: [0.54, 0.59, 0.63, 0.67, 0.70, 0.68], col: 'var(--e5-ok)' },
              { code: 'NDWI', full: 'Normalized Difference Water Index', bands: 'B8 (NIR) / B11 (SWIR-1)', use: 'Sirve para detectar estrés hídrico en la vegetación antes de que se note a simple vista.', val: '0.24', trend: [0.31, 0.29, 0.27, 0.25, 0.23, 0.24], col: 'var(--e5-water)' },
              { code: 'MNDWI', full: 'Modified Normalized Difference Water Index', bands: 'B3 (Verde) / B11 (SWIR-1)', use: 'Sirve para delimitar cuerpos de agua abiertos, embalses, tranques y zonas inundadas.', val: '0.41', trend: [0.52, 0.49, 0.46, 0.43, 0.40, 0.41], col: '#0ea5e9' },
              { code: 'NBR', full: 'Normalized Burn Ratio', bands: 'B8 (NIR) / B12 (SWIR-2)', use: 'Sirve para evaluar severidad de incendios forestales y recuperación post-fuego en laderas.', val: '0.46', trend: [0.49, 0.48, 0.47, 0.46, 0.45, 0.46], col: 'var(--e5-warn)' }
            ].map(ix => {
              const mn = Math.min(...ix.trend) - 0.04, mx = Math.max(...ix.trend) + 0.04;
              const pts = ix.trend.map((v, i) => `${(6 + i * 36).toFixed(0)},${(38 - ((v - mn) / (mx - mn)) * 32).toFixed(0)}`).join(' ');
              return `
              <div style="padding:11px 12px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-bg);display:flex;flex-direction:column;gap:5px;">
                <div style="display:flex;justify-content:space-between;align-items:baseline;">
                  <b class="e5-mono" style="font-size:14px;color:${ix.col};">${ix.code}</b>
                  <span id="e5IdxVal-${ix.code}" class="e5-mono" style="font-size:15px;font-weight:800;">${ix.val}</span>
                </div>
                <div style="font-size:11px;font-weight:700;color:var(--e5-text);">${ix.full}</div>
                <div class="e5-mono" style="font-size:10px;color:var(--e5-muted);">Bandas: ${ix.bands}</div>
                <div style="font-size:11.5px;color:var(--e5-muted);line-height:1.4;">${ix.use}</div>
                <svg viewBox="0 0 192 42" style="width:100%;height:36px;margin-top:2px;"><polyline points="${pts}" fill="none" stroke="${ix.col}" stroke-width="2" /></svg>
              </div>`;
            }).join('')}
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:12px;">
          <div class="e5-card">
            <b style="font-size:13.5px;">🛸 Clasificación de Uso de Suelo (Drone & Satélite LULC)</b>
            <div style="margin-top:10px;display:flex;flex-direction:column;gap:8px;">
              ${lulc.map(c => `
                <div>
                  <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:3px;"><span>${esc(c.label)}</span><b class="e5-mono">${c.pct}% · ${c.ha}</b></div>
                  <div style="height:7px;border-radius:4px;background:var(--e5-bg);border:1px solid var(--e5-border);overflow:hidden;"><div style="height:100%;width:${c.pct}%;background:${c.color};"></div></div>
                </div>`).join('')}
            </div>
          </div>
          <div class="e5-card">
            <b style="font-size:13.5px;">🛰️ Últimas Pasadas Sentinel-2 L2A</b>
            <div class="e5-mono" style="font-size:11.5px;margin-top:10px;display:flex;flex-direction:column;gap:6px;">
              ${scenes.length ? scenes.slice(0, 6).map(s => `<div style="display:flex;justify-content:space-between;padding:7px 9px;border-radius:6px;border:1px solid var(--e5-border);background:var(--e5-bg);"><span>${esc(s.date || String(s.datetime || '').slice(0, 10))} · ${esc(s.platform || 'Sentinel-2')}</span><span style="color:var(--e5-muted);">Nubes ${s.cloud_cover != null ? Math.round(s.cloud_cover) + '%' : '—'}</span></div>`).join('') : '<div style="color:var(--e5-muted);">Sin pasadas recientes.</div>'}
            </div>
          </div>
        </div>

        <div class="e5-card">
          <b style="font-size:13.5px;">🌿 Corredores Ecológicos Precalculados (Theobald / Step 05)</b>
          <div id="e5CobTheoList" style="margin-top:10px;display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;font-size:12px;color:var(--e5-muted);">Cargando corredores…</div>
        </div>

        <div class="e5-card">
          <b style="font-size:13.5px;">🔭 Locaciones Estratégicas de Cuenca</b>
          <div style="margin-top:10px;display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px;">
            ${locations.map(l => `<div style="padding:10px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-bg);"><b style="font-size:12.5px;">${esc(l.name)}</b><div class="e5-mono" style="font-size:11px;color:var(--e5-accent);margin:2px 0;">Cota ${l.cota} · ${l.lat}, ${l.lng}</div><div style="font-size:11.5px;color:var(--e5-muted);">${esc(l.role)}</div></div>`).join('')}
          </div>
        </div>
      </div>`;
    const onMapReady = (fn, targetId = null) => {
      if (typeof ctx.runWhenMapReady === 'function') return ctx.runWhenMapReady(fn, { targetId });
      ctx.selectTab('mapa');
      requestAnimationFrame(() => { try { fn(); } catch (e) {} });
    };
    document.getElementById('e5CobMapBtn')?.addEventListener('click', () => onMapReady(() => document.getElementById('agriOffBtnTheobald')?.click(), 'agriOffBtnTheobald'));
    document.getElementById('e5CobMndwiMap')?.addEventListener('click', () => onMapReady(() => window.toggleMNDWILayer?.()));
    const [theo, idx] = await Promise.all([
      cache.theo ? Promise.resolve(cache.theo) : getJSON('/data/precomputed/theobald_corridors.geojson').then(d => (cache.theo = d)).catch(() => null),
      cache.indices ? Promise.resolve(cache.indices) : getJSON('/api/sat/indices/summary').then(d => (cache.indices = d)).catch(() => null)
    ]);
    const feats = theo?.features || [];
    const cntEl = document.getElementById('e5CobTheoCnt'); if (cntEl) cntEl.textContent = `${feats.length} corredores`;
    const idxEl = document.getElementById('e5CobIdxCnt');
    const paddocks = idx?.summary?.paddocks ? Object.values(idx.summary.paddocks) : [];
    if (idxEl) idxEl.textContent = paddocks.length ? `${paddocks.length} zonas` : '4 índices';
    if (paddocks.length) {
      const avgOf = (k) => {
        const vals = paddocks.map(p => Number(p.indices?.[k])).filter(Number.isFinite);
        return vals.length ? (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2) : null;
      };
      const waterZone = paddocks.find(p => /TRANQUE/i.test(p.id || ''));
      const mapVals = {
        NDVI: avgOf('ndvi'),
        NDWI: avgOf('ndmi'),
        MNDWI: waterZone && Number.isFinite(Number(waterZone.indices?.ndwi)) ? Number(waterZone.indices.ndwi).toFixed(2) : avgOf('ndwi'),
        NBR: avgOf('nbr')
      };
      Object.entries(mapVals).forEach(([code, val]) => {
        const el = document.getElementById(`e5IdxVal-${code}`);
        if (el && val != null) el.textContent = val;
      });
    }
    const listEl = document.getElementById('e5CobTheoList');
    if (listEl) listEl.innerHTML = feats.length ? feats.map(f => `<div style="padding:10px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-bg);"><b style="color:var(--e5-text);">${esc(f.properties?.corridor_name)}</b><div class="e5-mono" style="font-size:11px;margin-top:3px;color:var(--e5-ok);">Longitud ${f.properties?.length_km} km · Conectividad ${esc(f.properties?.connectivity_class)}</div></div>`).join('') : 'No disponible.';
  }

  // ── 2. CLIMA, CRECIDAS & RIESGOS (Simulador en vivo + Dual-Curve + Rothermel + Saint-Venant) ──
  async function renderClima(main, ctx) {
    main.innerHTML = `
      <div style="max-width:1140px;margin:0 auto;display:flex;flex-direction:column;gap:16px;">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">
          <div><div class="e5-mono" style="font-size:11px;color:var(--e5-accent);font-weight:700;">PIRO-CLIMA · SIMULADOR CRECIDAS · ROTHERMEL 2D · SAINT-VENANT</div><h2 style="margin:2px 0 0;font-size:20px;font-weight:800;">Clima, Crecidas & Riesgos</h2></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="e5-btn" id="e5CliSvTop">🌊 Ver Inundación en Mapa</button>
            <button type="button" class="e5-btn e5-btn-primary" id="e5CliRothTop">🔥 Ver Rothermel en Mapa</button>
          </div>
        </div>

        <div class="e5-card" style="display:flex;flex-direction:column;gap:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <div>
              <b style="font-size:13.5px;">🧮 Simulador Físico de Cuenca en Vivo (Clausius-Clapeyron + Keyline + Cortafuego WUI)</b>
              <div style="font-size:11px;color:var(--e5-muted);margin-top:2px;">Desliza las barras para probar escenarios extremos en tiempo real y proyectarlos directo al Visor Satelital.</div>
            </div>
            <span class="e5-pill e5-mono" style="color:var(--e5-accent);">🧮 Simulación Física en vivo</span>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:10px;font-size:12px;">
            <label style="display:flex;flex-direction:column;gap:5px;padding:9px 11px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-bg);">
              <div style="display:flex;justify-content:space-between;"><span>🌡️ Subida ΔT</span><b id="e5ValDt" class="e5-mono" style="color:var(--e5-accent);">+2.5 °C</b></div>
              <input id="e5InDt" type="range" min="0" max="5" step="0.5" value="2.5" style="width:100%;accent-color:var(--e5-accent);cursor:pointer;">
            </label>
            <label style="display:flex;flex-direction:column;gap:5px;padding:9px 11px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-bg);">
              <div style="display:flex;justify-content:space-between;"><span>🌧️ Lluvia 24h</span><b id="e5ValRain" class="e5-mono" style="color:var(--e5-water);">45 mm</b></div>
              <input id="e5InRain" type="range" min="10" max="160" step="5" value="45" style="width:100%;accent-color:var(--e5-water);cursor:pointer;">
            </label>
            <label style="display:flex;flex-direction:column;gap:5px;padding:9px 11px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-bg);">
              <div style="display:flex;justify-content:space-between;"><span>💧 Tranque Keyline</span><b id="e5ValFill" class="e5-mono" style="color:var(--e5-ok);">65% lleno</b></div>
              <input id="e5InFill" type="range" min="20" max="95" step="5" value="65" style="width:100%;accent-color:var(--e5-ok);cursor:pointer;">
            </label>
            <label style="display:flex;flex-direction:column;gap:5px;padding:9px 11px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-bg);">
              <div style="display:flex;justify-content:space-between;"><span>💨 Viento Puelche</span><b id="e5ValWind" class="e5-mono" style="color:var(--e5-warn);">58 km/h</b></div>
              <input id="e5InWind" type="range" min="10" max="80" step="2" value="58" style="width:100%;accent-color:var(--e5-warn);cursor:pointer;">
            </label>
            <label style="display:flex;flex-direction:column;gap:5px;padding:9px 11px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-bg);">
              <div style="display:flex;justify-content:space-between;"><span>🌀 Cizalladura S₀₋₁</span><b id="e5ValShear" class="e5-mono" style="color:var(--e5-warn);">14 m/s</b></div>
              <input id="e5InShear" type="range" min="4" max="20" step="1" value="14" style="width:100%;accent-color:var(--e5-warn);cursor:pointer;">
            </label>
            <label style="display:flex;flex-direction:column;gap:5px;padding:9px 11px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-bg);">
              <div style="display:flex;justify-content:space-between;"><span>🔥 Cortafuego WUI</span><b id="e5ValBreak" class="e5-mono" style="color:var(--e5-crit);">45 m</b></div>
              <input id="e5InBreak" type="range" min="10" max="100" step="5" value="45" style="width:100%;accent-color:var(--e5-crit);cursor:pointer;">
            </label>
          </div>
          <div id="e5ScenOut" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;"></div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:12px;">
          <div class="e5-card" style="display:flex;flex-direction:column;gap:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <b style="font-size:13.5px;">🔥 Modelado Táctico de Incendios (60 FPS + Piro-Vórtice + Hindcasts dNBR)</b>
            </div>
            <div id="e5CliRothStats" class="e5-mono" style="font-size:12px;color:var(--e5-muted);">Cargando grilla Rothermel…</div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:2px;">
              <button type="button" class="e5-btn e5-btn-primary" id="e5ActFireFront" style="font-size:11.5px;">🔥 Frente FWI + Vectores 60 FPS</button>
              <button type="button" class="e5-btn e5-hind-fire" data-ev="santa_juana_2023" style="font-size:11.5px;">🎯 Santa Juana 2023</button>
              <button type="button" class="e5-btn e5-hind-fire" data-ev="vina_2024" style="font-size:11.5px;">🎯 Viña del Mar 2024</button>
              <button type="button" class="e5-btn" id="e5ActFireEmulate" style="font-size:11.5px;">🏡 Emular en Predio</button>
            </div>
          </div>
          <div class="e5-card" style="display:flex;flex-direction:column;gap:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <b style="font-size:13.5px;">🌊 Crecidas Saint-Venant 2D &amp; Hindcasts SAR (Sentinel-1)</b>
            </div>
            <div id="e5CliSvStats" class="e5-mono" style="font-size:12px;color:var(--e5-muted);">Cargando manchas de inundación…</div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:2px;">
              <button type="button" class="e5-btn e5-hind-flood" data-ev="licanten_2023" style="font-size:11.5px;">🌊 Licantén 2023</button>
              <button type="button" class="e5-btn e5-hind-flood" data-ev="longavi_2023" style="font-size:11.5px;">🌊 Longaví 2023</button>
              <button type="button" class="e5-btn e5-hind-flood" data-ev="ancoa_2023" style="font-size:11.5px;">🌊 Ancoa 2023</button>
              <button type="button" class="e5-btn" id="e5ActFrostCatab" style="font-size:11.5px;">❄️ Heladas Catabáticas</button>
            </div>
          </div>
        </div>

        <div class="e5-card" style="display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
            <b style="font-size:13.5px;">🧭 Lectura Estratégica de Escenarios Extremos de Cuenca</b>
            <span style="font-size:11px;color:var(--e5-muted);">Los 8 Momentos completos siguen disponibles en el Visor Satelital</span>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px;">
            ${[
              { key: 'puelche_fire', icon: '🔥', title: 'Puelche Extremo (58 km/h · HR 11%)', impact: 'Propagación rápida en laderas WUI; suspender faenas con chispa y activar cortafuegos.' },
              { key: 'winter_dry', icon: '❄️', title: 'Helada Polar (-3.8 °C)', impact: 'Inversión térmica severa en bolsones HAND <8 m; activar aspersión o control en vaguadas.' },
              { key: 'heatwave', icon: '☀️', title: 'Ola de Calor (>37 °C)', impact: 'VPD crítico y cierre estomático; adelantar pulsos de riego y evitar aplicaciones foliares.' },
              { key: 'storm_t100', icon: '🌊', title: 'Río Atmosférico T=100 (140 mm)', impact: 'Isoterma 0 °C alta (3.400 m); desborde en llanura Tr=50/100 y saturación de drenaje D8.' }
            ].map(sc => `
              <div style="padding:10px 12px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-bg);display:flex;flex-direction:column;justify-content:space-between;gap:8px;">
                <div>
                  <b style="font-size:12.5px;">${sc.icon} ${sc.title}</b>
                  <div style="font-size:11.5px;color:var(--e5-muted);margin-top:4px;line-height:1.45;">${sc.impact}</div>
                </div>
                <button type="button" class="e5-btn e5-preset-jump" data-preset="${sc.key}" style="justify-content:center;font-size:11px;">Simular en Mapa →</button>
              </div>`).join('')}
          </div>
        </div>
      </div>`;

    const fmtCode = (s) => String(s || 'Evaluado').replace(/_/g, ' ').toLowerCase().replace(/^\w/, c => c.toUpperCase());
    const syncSliderLabels = () => {
      const set = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
      set('e5ValDt', `+${Number(document.getElementById('e5InDt')?.value || 2.5).toFixed(1)} °C`);
      set('e5ValRain', `${document.getElementById('e5InRain')?.value || 45} mm`);
      set('e5ValFill', `${document.getElementById('e5InFill')?.value || 65}% lleno`);
      set('e5ValWind', `${document.getElementById('e5InWind')?.value || 58} km/h`);
      set('e5ValShear', `${document.getElementById('e5InShear')?.value || 14} m/s`);
      set('e5ValBreak', `${document.getElementById('e5InBreak')?.value || 45} m`);
    };

    const runScen = async () => {
      syncSliderLabels();
      const dt = document.getElementById('e5InDt')?.value || 2.5;
      const rain = document.getElementById('e5InRain')?.value || 45;
      const fill = document.getElementById('e5InFill')?.value || 65;
      const wind = document.getElementById('e5InWind')?.value || 58;
      const shear = document.getElementById('e5InShear')?.value || 14;
      const brk = document.getElementById('e5InBreak')?.value || 45;
      const box = document.getElementById('e5ScenOut');
      try {
        const d = await getJSON(`/api/simulation/basin-scenarios?dt=${dt}&rain=${rain}&tranque_fill=${fill}&wind=${wind}&shear=${shear}&break_w=${brk}`);
        const cc = d.clausius_clapeyron || {}, kl = d.keyline_buffer || {}, wu = d.wui_firebreak || {}, nf = d.nocturnal_frost || {};
        window.__e5ScenarioState = {
          dt: Number(dt), rain: Number(rain), fill: Number(fill), wind: Number(wind), shear: Number(shear), breakW: Number(brk),
          cc, keyline: kl, wui: wu, frost: nf, focus: window.__e5ScenarioState?.focus || null
        };
        const spotPct = wu.spotting_probability != null ? (wu.spotting_probability * 100).toFixed(1) : '--';
        const whirlBadge = wu.fire_whirl_active
          ? `<span style="display:inline-block;margin-left:6px;padding:1px 6px;border-radius:4px;background:#7f1d1d;color:#fef08a;font-size:10px;font-weight:700;">🌀 PIRO-VÓRTICE Ω=${wu.vorticity_amplification_factor}×</span>`
          : '';
        const bareT = nf.bare?.t_skin_surface_c ?? '--';
        const mulchT = nf.mulch?.t_skin_surface_c ?? '--';
        const rnl = nf.bare?.net_radiation_loss_wm2 ?? '--';
        const klRed = kl.reduction_pct ?? kl.peak_attenuation_pct ?? '--';
        const klQOut = kl.q_mitigated_m3s ?? kl.q_outflow_m3s ?? '--';
        const klBufH = kl.evacuation_buffer_hours ?? '--';
        const klFreeM3 = kl.storage_available_m3 != null ? Number(kl.storage_available_m3).toLocaleString('es-CL') : '--';
        if (box) box.innerHTML = `
          <div style="padding:10px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-bg);display:flex;flex-direction:column;justify-content:space-between;gap:6px;">
            <div>
              <div style="font-size:11px;color:var(--e5-muted);">TORMENTA CLAUSIUS-CLAPEYRON (+${dt}°C)</div>
              <div class="e5-mono" style="font-size:14px;font-weight:800;margin-top:4px;color:var(--e5-water);">Q pico ${cc.amplified_peak_flow_m3s ?? '--'} m³/s (+${cc.flow_increment_pct ?? '--'}%)</div>
              <div class="e5-mono" style="font-size:11px;color:var(--e5-muted);margin-top:3px;">Lluvia ${cc.scaled_rain_24h_mm ?? '--'} mm · Iso 0°C: ${cc.dynamic_isotherm_0c_msnm ?? '--'} m</div>
            </div>
            <button type="button" class="e5-btn" id="e5ProjFlood" style="font-size:10.5px;padding:4px 8px;justify-content:center;">🌊 Ver inundación en Mapa →</button>
          </div>
          <div style="padding:10px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-bg);display:flex;flex-direction:column;justify-content:space-between;gap:6px;">
            <div>
              <div style="font-size:11px;color:var(--e5-muted);">AMORTIGUACIÓN KEYLINE (${klFreeM3} m³ libres)</div>
              <div class="e5-mono" style="font-size:14px;font-weight:800;margin-top:4px;color:${kl.is_keyline_saturated ? 'var(--e5-crit)' : 'var(--e5-ok)'};">Reducción pico -${klRed}% · +${klBufH} h margen</div>
              <div class="e5-mono" style="font-size:11px;color:var(--e5-muted);margin-top:3px;">Q mitigado ${klQOut} m³/s · Infiltración zanjas ${kl.ditch_infiltration_m3s ?? '--'} m³/s</div>
            </div>
            <button type="button" class="e5-btn" id="e5ProjD8" style="font-size:10.5px;padding:4px 8px;justify-content:center;">💧 Ver drenaje D8 en Mapa →</button>
          </div>
          <div style="padding:10px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-bg);display:flex;flex-direction:column;justify-content:space-between;gap:6px;">
            <div>
              <div style="font-size:11px;color:var(--e5-muted);">CORTAFUEGO WUI (${brk} m) ${whirlBadge}</div>
              <div class="e5-mono" style="font-size:13px;font-weight:800;margin-top:4px;color:${wu.fire_whirl_active || wu.direct_radiant_breached ? 'var(--e5-crit)' : (wu.spotting_probability >= 0.35 ? 'var(--e5-warn)' : 'var(--e5-ok)')};">Salto pavesas ${spotPct}% · Alcance ${wu.max_ember_travel_distance_m ?? '--'} m</div>
              <div class="e5-mono" style="font-size:11px;color:var(--e5-muted);margin-top:3px;">${esc(fmtCode(wu.operational_status))}</div>
            </div>
            <button type="button" class="e5-btn" id="e5ProjFire" style="font-size:10.5px;padding:4px 8px;justify-content:center;">🔥 Ver frente fuego en Mapa →</button>
          </div>
          <div style="padding:10px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-bg);display:flex;flex-direction:column;justify-content:space-between;gap:6px;">
            <div>
              <div style="font-size:11px;color:var(--e5-muted);">HELADA RADIATIVA + VAGUADA (1.5 m)</div>
              <div class="e5-mono" style="font-size:14px;font-weight:800;margin-top:4px;color:#818cf8;">Suelo ${bareT}°C ➔ Mulch ${mulchT}°C</div>
              <div class="e5-mono" style="font-size:11px;color:var(--e5-muted);margin-top:3px;">Pérdida ${rnl} W/m² · ${esc(fmtCode(nf.bare?.frost_state))}</div>
            </div>
            <button type="button" class="e5-btn" id="e5ProjFrost" style="font-size:10.5px;padding:4px 8px;justify-content:center;">❄️ Ver heladas en Mapa →</button>
          </div>`;
        const onMapReady = (fn, targetId = null) => {
          if (typeof ctx.runWhenMapReady === 'function') return ctx.runWhenMapReady(fn, { targetId });
          ctx.selectTab('mapa');
          requestAnimationFrame(() => { try { fn(); } catch (e) {} });
        };
        const ensureLayerAndApply = (btnId, focusKey, fallbackFn) => {
          if (window.__e5ScenarioState) window.__e5ScenarioState.focus = focusKey;
          onMapReady(() => {
            if (btnId) {
              const btn = document.getElementById(btnId);
              if (btn && !btn.textContent.includes(': ON')) btn.click();
            } else if (typeof fallbackFn === 'function') {
              fallbackFn();
            }
            setTimeout(() => {
              if (window.__e5ScenarioState) {
                window.dispatchEvent(new CustomEvent('e5:scenario-apply', { detail: window.__e5ScenarioState }));
              }
            }, 180);
          }, btnId);
        };
        document.getElementById('e5ProjFlood')?.addEventListener('click', () => ensureLayerAndApply('agriOffBtnSaintVenant', 'flood'));
        document.getElementById('e5ProjD8')?.addEventListener('click', () => ensureLayerAndApply('agriOffBtnD8', 'd8'));
        document.getElementById('e5ProjFire')?.addEventListener('click', () => ensureLayerAndApply('agriOffBtnRothermel', 'fire'));
        document.getElementById('e5ProjFrost')?.addEventListener('click', () => ensureLayerAndApply(null, 'frost', () => window.toggleHeladasLayer?.(true)));
      } catch (e) { if (box) box.textContent = 'Error consultando /api/simulation/basin-scenarios'; }
    };
    let scenTimer = null;
    ['e5InDt', 'e5InRain', 'e5InFill', 'e5InWind', 'e5InShear', 'e5InBreak'].forEach(id => {
      document.getElementById(id)?.addEventListener('input', () => {
        syncSliderLabels();
        clearTimeout(scenTimer);
        scenTimer = setTimeout(runScen, 110);
      });
    });
    const onMapReady = (fn, targetId = null) => {
      if (typeof ctx.runWhenMapReady === 'function') return ctx.runWhenMapReady(fn, { targetId });
      ctx.selectTab('mapa');
      requestAnimationFrame(() => { try { fn(); } catch (e) {} });
    };
    document.getElementById('e5CliRothTop')?.addEventListener('click', () => onMapReady(() => document.getElementById('agriOffBtnRothermel')?.click(), 'agriOffBtnRothermel'));
    document.getElementById('e5CliSvTop')?.addEventListener('click', () => onMapReady(() => document.getElementById('agriOffBtnSaintVenant')?.click(), 'agriOffBtnSaintVenant'));
    document.getElementById('e5ActFireFront')?.addEventListener('click', () => onMapReady(() => {
      if (typeof window.toggleTransectLayer === 'function') window.toggleTransectLayer('incendios');
      if (typeof window.toggleFireFrontSimulation === 'function' && !window.isFireFrontSimActive) window.toggleFireFrontSimulation(true);
    }));
    document.getElementById('e5ActFireEmulate')?.addEventListener('click', () => onMapReady(() => window.emulateHindcastOnActiveFarm?.('vina_2024')));
    main.querySelectorAll('.e5-hind-fire').forEach(btn => btn.addEventListener('click', () => {
      const ev = btn.dataset.ev;
      onMapReady(() => window.loadHindcastBenchmarkInCuenca?.(ev, 'todas', false));
    }));
    main.querySelectorAll('.e5-hind-flood').forEach(btn => btn.addEventListener('click', () => {
      const ev = btn.dataset.ev;
      onMapReady(() => window.loadFloodBenchmarkInCuenca?.(ev, 'todas', false));
    }));
    document.getElementById('e5ActFrostCatab')?.addEventListener('click', () => onMapReady(() => window.toggleHeladasLayer?.(true)));
    main.querySelectorAll('.e5-preset-jump').forEach(btn => btn.addEventListener('click', () => {
      const k = btn.dataset.preset;
      onMapReady(() => window.applyCuencaClimatePreset?.(k));
    }));
    runScen();

    const [roth, sv] = await Promise.all([
      cache.roth ? Promise.resolve(cache.roth) : getJSON('/data/precomputed/rothermel_fuel_grid.geojson').then(d => (cache.roth = d)).catch(() => null),
      cache.sv ? Promise.resolve(cache.sv) : getJSON('/data/precomputed/saint_venant_flood_zones.geojson').then(d => (cache.sv = d)).catch(() => null)
    ]);
    const rEl = document.getElementById('e5CliRothStats');
    if (rEl && roth) rEl.innerHTML = `<div style="margin-bottom:6px;"><b style="color:var(--e5-text);">${roth.metadata?.cells ?? roth.features?.length} celdas</b> evaluadas · <b style="color:var(--e5-crit);">${roth.metadata?.high_risk_cells ?? 0}</b> en riesgo Alto/Extremo (viento estival 25 km/h).</div><div style="font-size:11px;">Fuente: ${esc(roth.metadata?.source || 'Rothermel 2D')}</div>`;
    const sEl = document.getElementById('e5CliSvStats');
    if (sEl && sv) { const b = sv.metadata?.by_tr || {}; sEl.innerHTML = `<div style="margin-bottom:6px;"><b style="color:var(--e5-text);">${sv.metadata?.flood_cells ?? sv.features?.length} celdas</b> en llanura inundable · Tr=10a: <b style="color:var(--e5-water);">${b.Tr10 ?? 0}</b> · Tr=50a: <b>${b.Tr50 ?? 0}</b> · Tr=100a: <b>${b.Tr100 ?? 0}</b>.</div><div style="font-size:11px;">Fuente: ${esc(sv.metadata?.source || 'Saint-Venant / HAND-Manning')}</div>`; }
  }

  // ── 3. HIDROLOGÍA (Caudal + DGA Histórico 2013-2020 + 18 Tranques + Plan de Obras + Red D8) ──
  async function renderHidrologia(main, ctx) {
    const rv = ctx.state.telemetry?.hydrology?.river || {};
    const rs = ctx.state.telemetry?.hydrology?.reservoir || {};
    const obras = [
      { obra: 'Zanjas de Infiltración Keyline (Cabecera Norte)', cota: '420–510 m', impacto: '-18% escorrentía pico', estado: 'Prioridad Alta' },
      { obra: 'Defensa Fluvial Ribera Sur Río Longaví', cota: '245 m', impacto: 'Protección Tr=50 años', estado: 'En Evaluación' },
      { obra: 'Tranque Acumulador Intermedio & Micro-retención', cota: '335 m', impacto: '+45.000 m³ reserva estival', estado: 'Diseño Base' }
    ];
    main.innerHTML = `
      <div style="max-width:1140px;margin:0 auto;display:flex;flex-direction:column;gap:16px;">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">
          <div><div class="e5-mono" style="font-size:11px;color:var(--e5-accent);font-weight:700;">CAUDALES DGA 2013–2020 · EMBALSE · 18 TRANQUES · RED D8</div><h2 style="margin:2px 0 0;font-size:20px;font-weight:800;">Hidrología</h2></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <a href="/data/dga_observed_streamflows_2013_2020.csv" download class="e5-btn" style="text-decoration:none;">⬇ Histórico DGA (CSV)</a>
            <button type="button" class="e5-btn" id="e5HidTranqMap">💧 Ver 18 Tranques en Mapa</button>
            <button type="button" class="e5-btn e5-btn-primary" id="e5HidD8Map">🌊 Ver Red D8 en Mapa</button>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px;">
          <div class="e5-card"><div style="font-size:11px;color:var(--e5-muted);">RÍO LONGAVÍ (CAUDAL ACTUAL)</div><div class="e5-mono" style="font-size:22px;font-weight:800;margin-top:4px;color:var(--e5-water);">${rv.caudal_m3_s ?? '--'} m³/s</div><div style="font-size:11px;color:var(--e5-muted);">🧮 Simulación acoplada (calibración DGA)</div></div>
          <div class="e5-card"><div style="font-size:11px;color:var(--e5-muted);">EMBALSE BULLILEO</div><div class="e5-mono" style="font-size:22px;font-weight:800;margin-top:4px;color:var(--e5-water);">${rs.llenado_pct ?? '--'}% (${rs.volumen_actual_hm3 ?? '--'} hm³)</div><div style="font-size:11px;color:var(--e5-muted);">Reserva hídrica de cuenca</div></div>
          <div class="e5-card"><div style="font-size:11px;color:var(--e5-muted);">RED 18 TRANQUES DGA–CNR</div><div class="e5-mono" style="font-size:22px;font-weight:800;margin-top:4px;color:var(--e5-ok);">342.5k m³</div><div style="font-size:11px;color:var(--e5-muted);">Acumulación colectiva en 5 km</div></div>
          <div class="e5-card"><div style="font-size:11px;color:var(--e5-muted);">RED DE DRENAJE D8</div><div id="e5HidD8Cnt" class="e5-mono" style="font-size:22px;font-weight:800;margin-top:4px;">…</div><div style="font-size:11px;color:var(--e5-muted);">🧮 Copernicus DEM 90m (Step 02)</div></div>
        </div>

        <div class="e5-card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
            <div>
              <b style="font-size:13.5px;">📈 Régimen Histórico Mensual DGA (2013–2020) — Purapel en Sauzal (Maule Sur)</b>
              <div style="font-size:11px;color:var(--e5-muted);">Caudal medio mensual observado (m³/s) para comparar la temporada actual contra 8 años de registro real DGA.</div>
            </div>
            <span class="e5-pill e5-mono" id="e5DgaMonthBadge">Mes actual resaltado</span>
          </div>
          <div id="e5DgaChartBox" class="e5-mono" style="font-size:11.5px;color:var(--e5-muted);">Procesando serie histórica DGA 2013–2020…</div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:12px;">
          <div class="e5-card">
            <b style="font-size:13.5px;">🛠️ Plan de Obras Hídricas & Infraestructura Keyline</b>
            <div style="margin-top:10px;display:flex;flex-direction:column;gap:8px;">
              ${obras.map(o => `<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;padding:9px 11px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-bg);">
                <div><b style="font-size:12.5px;">${esc(o.obra)}</b><div class="e5-mono" style="font-size:11px;color:var(--e5-muted);">Cota ${o.cota} · Impacto: ${o.impacto}</div></div>
                <span class="e5-pill">${esc(o.estado)}</span>
              </div>`).join('')}
            </div>
          </div>
          <div class="e5-card" style="display:flex;flex-direction:column;justify-content:space-between;gap:10px;">
            <div>
              <b style="font-size:13.5px;">📐 Cortes Geomorfológicos & Pendiente 2.5D</b>
              <div style="font-size:12px;color:var(--e5-muted);margin-top:4px;line-height:1.5;">Accede directamente a los 3 cortes biofísicos del relieve (se mantienen trazables en el Visor Satelital):</div>
              <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;">
                <button type="button" class="e5-btn e5-bio-tool" data-tool="transect">📉 Transecto Topográfico</button>
                <button type="button" class="e5-btn e5-bio-tool" data-tool="sediments">🪨 Transporte Sedimentos</button>
                <button type="button" class="e5-btn e5-bio-tool" data-tool="slope25d">⛰️ Pendiente 2.5D</button>
              </div>
            </div>
            <div style="font-size:11px;color:var(--e5-muted);border-top:1px solid var(--e5-border);padding-top:8px;">
              🟢 Red de 18 Tranques Colectivos DGA–CNR (342.500 m³) disponible como capa interactiva en Nivel 2.
            </div>
          </div>
        </div>

        <div class="e5-card">
          <b style="font-size:13.5px;">🌊 Principales Tramos de Escorrentía Acumulada (D8 + Insolación DEM)</b>
          <div id="e5HidD8Top" class="e5-mono" style="font-size:11.5px;margin-top:10px;display:flex;flex-direction:column;gap:6px;color:var(--e5-muted);">Cargando red D8…</div>
        </div>
      </div>`;

    const onMapReady = (fn, targetId = null) => {
      if (typeof ctx.runWhenMapReady === 'function') return ctx.runWhenMapReady(fn, { targetId });
      ctx.selectTab('mapa');
      requestAnimationFrame(() => { try { fn(); } catch (e) {} });
    };
    document.getElementById('e5HidD8Map')?.addEventListener('click', () => onMapReady(() => document.getElementById('agriOffBtnD8')?.click(), 'agriOffBtnD8'));
    document.getElementById('e5HidTranqMap')?.addEventListener('click', () => onMapReady(() => window.toggleTranquesLayer?.()));
    main.querySelectorAll('.e5-bio-tool').forEach(b => b.addEventListener('click', () => {
      const t = b.dataset.tool;
      onMapReady(() => window.triggerBiophysicalTool?.(t));
    }));

    // Cargar y graficar serie mensual real DGA 2013–2020
    (async () => {
      try {
        if (!cache.dgaMonthly) {
          const txt = await fetch('/data/dga_observed_streamflows_2013_2020.csv').then(r => r.text());
          const sums = Array(12).fill(0), cnts = Array(12).fill(0);
          txt.split(/\r?\n/).slice(1).forEach(line => {
            const cols = line.split(',');
            if (cols.length < 2) return;
            const m = parseInt((cols[0] || '').split('-')[1], 10) - 1;
            const q = parseFloat(cols[1]);
            if (m >= 0 && m < 12 && Number.isFinite(q)) { sums[m] += q; cnts[m]++; }
          });
          cache.dgaMonthly = sums.map((s, i) => cnts[i] ? Number((s / cnts[i]).toFixed(2)) : 0);
        }
        const vals = cache.dgaMonthly;
        const maxV = Math.max(1, ...vals);
        const curM = new Date().getMonth();
        const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
        const box = document.getElementById('e5DgaChartBox');
        if (box) {
          box.innerHTML = `<div style="display:grid;grid-template-columns:repeat(12,1fr);gap:6px;align-items:end;height:132px;padding-top:14px;">
            ${vals.map((v, i) => {
              const hPct = Math.max(6, Math.round((v / maxV) * 100));
              const isCur = i === curM;
              return `<div style="display:flex;flex-direction:column;align-items:center;gap:4px;height:100%;justify-content:flex-end;">
                <span style="font-size:9.5px;color:${isCur ? 'var(--e5-accent)' : 'var(--e5-muted)'};font-weight:${isCur ? '800' : '400'};">${v}</span>
                <div style="width:100%;height:${hPct}%;border-radius:4px 4px 0 0;background:${isCur ? 'var(--e5-accent)' : 'var(--e5-water)'};opacity:${isCur ? '1' : '0.72'};"></div>
                <span style="font-size:10px;color:${isCur ? 'var(--e5-text)' : 'var(--e5-muted)'};font-weight:${isCur ? '800' : '500'};">${months[i]}</span>
              </div>`;
            }).join('')}
          </div>`;
        }
      } catch (e) {
        const box = document.getElementById('e5DgaChartBox');
        if (box) box.textContent = 'No se pudo cargar la serie histórica DGA.';
      }
    })();

    const d8 = cache.d8 ? cache.d8 : await getJSON('/data/precomputed/d8_drainage_basin.geojson').then(d => (cache.d8 = d)).catch(() => null);
    const feats = d8?.features || [];
    const cnt = document.getElementById('e5HidD8Cnt'); if (cnt) cnt.textContent = `${feats.length} tramos`;
    const top = [...feats].sort((a, b) => (b.properties?.drainage_area_km2 || 0) - (a.properties?.drainage_area_km2 || 0)).slice(0, 8);
    const box = document.getElementById('e5HidD8Top');
    if (box) box.innerHTML = top.map(f => `<div style="display:flex;justify-content:space-between;padding:7px 9px;border-radius:6px;border:1px solid var(--e5-border);background:var(--e5-bg);color:var(--e5-text);"><span>Orden Strahler ${f.properties?.strahler_order} · Área aportante ${f.properties?.drainage_area_km2} km²</span><span>Q est. <b style="color:var(--e5-water);">${f.properties?.q_est_m3s} m³/s</b> · Insolación ${f.properties?.insolation_wh_m2} Wh/m²</span></div>`).join('');
  }

  // ── 4. ANÁLISIS DE SUELO (Protegido por cuenta/rol) ──
  async function renderSuelo(main, ctx) {
    const acc = ctx.getActiveAccount();
    const soilUnlocked = window.E5Auth && typeof window.E5Auth.canAccessSoil === 'function'
      ? window.E5Auth.canAccessSoil(acc)
      : Boolean(acc && (acc.isReference || acc.id === 'cuenca-maule-sur' || acc.methodology === 'complete'));
    if (!soilUnlocked) {
      main.innerHTML = `
        <div style="max-width:920px;margin:0 auto;display:flex;flex-direction:column;gap:14px;">
          <div><div class="e5-mono" style="font-size:11px;color:var(--e5-accent);font-weight:700;">MODELAMIENTO EDAFOLÓGICO EXCLUSIVO POR CUENTA</div><h2 style="margin:2px 0 0;font-size:20px;font-weight:800;">Análisis de Suelo</h2></div>
          <div class="e5-card" style="display:flex;flex-direction:column;gap:12px;">
            <div style="font-size:15px;font-weight:800;">🔒 Suelos calibrados solo para tu cuenca contratada</div>
            <div style="font-size:13px;color:var(--e5-muted);line-height:1.6;">La cuenta <b>${esc(acc?.basinName || 'Nueva Cuenca')}</b> está en modo <b>exploración de riesgos</b>. El modelamiento de suelo (SoilGrids + Calicata MONICA 0–100 cm + Kalman) se habilita exclusivamente sobre el polígono propio del cliente al activar su cuenca.</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="e5-btn e5-btn-primary" id="e5SoilLockedMap">🗺️ Ver Riesgos 168h de mi Cuenca →</button>
              <button type="button" class="e5-btn" onclick="window.__e5SelectTab('clima')">⚡ Ir a Clima & Riesgos</button>
            </div>
          </div>
        </div>`;
      document.getElementById('e5SoilLockedMap')?.addEventListener('click', () => ctx.openMapAt('temp', 9));
      return;
    }

    main.innerHTML = `
      <div style="max-width:1140px;margin:0 auto;display:flex;flex-direction:column;gap:14px;">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">
          <div><div class="e5-mono" style="font-size:11px;color:var(--e5-accent);font-weight:700;">SOILGRIDS 250M · CALICATA MONICA 1D · LÁMINA DE RIEGO · KALMAN</div><h2 style="margin:2px 0 0;font-size:20px;font-weight:800;">Análisis de Suelo</h2></div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <select id="e5SoilCellSel" class="e5-mono" style="padding:6px 10px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-card);color:var(--e5-text);font-size:12px;"><option>Cargando Sector A…</option></select>
            <select id="e5SoilCellSelB" class="e5-mono" style="padding:6px 10px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-card);color:var(--e5-text);font-size:12px;"><option value="">— Comparar con Sector B —</option></select>
            <button type="button" class="e5-btn e5-btn-primary" id="e5SoilMapBtn">🗺️ Ver TAW/RAW en Mapa</button>
          </div>
        </div>
        <div id="e5SoilBody" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:14px;">
          <div class="e5-card" style="font-size:12px;color:var(--e5-muted);">Consultando perfil edafológico real…</div>
        </div>
      </div>`;
    document.getElementById('e5SoilMapBtn')?.addEventListener('click', () => ctx.openMapAt('taw', 9));

    const calcIrrigationMm = (d) => {
      const layers = (d.monica_layers || []).slice(0, 3);
      // Ponderación física por espesor de estrato radicular: 0-10 cm (100 mm), 10-25 cm (150 mm), 25-50 cm (250 mm)
      const weightsMm = [100, 150, 250];
      let wSum = 0, wTotal = 0;
      layers.forEach((l, i) => {
        const w = weightsMm[i] || 150;
        wSum += Number(l.theta ?? l.vwc ?? 0.30) * 100 * w;
        wTotal += w;
      });
      const avgVwc = wTotal > 0 ? (wSum / wTotal) : 30;
      const fc = Number(d.water_balance?.capacity?.field_capacity_pct || 36);
      const wp = Number(d.water_balance?.capacity?.wilting_point_pct || 16);
      const rawLim = fc - 0.45 * (fc - wp);
      const mm = Math.max(0, Math.round(((fc - avgVwc) / 100) * 500));
      if (avgVwc <= rawLim) return { mm, badge: `⚠️ Regar ${mm} mm`, detail: `Humedad radicular ponderada 0–50 cm (${avgVwc.toFixed(1)}%) bajo umbral RAW (${rawLim.toFixed(1)}%).`, color: 'var(--e5-crit)' };
      if (mm >= 12) return { mm, badge: `🟡 Pulso est. ${mm} mm`, detail: `Humedad ponderada 0–50 cm en ${avgVwc.toFixed(1)}% (CC ${fc}%). Próximo pulso sugerido.`, color: 'var(--e5-warn)' };
      return { mm, badge: `🟢 Sin riego (${mm} mm)`, detail: `Reserva óptima en 0–50 cm (${avgVwc.toFixed(1)}% vs CC ${fc}%).`, color: 'var(--e5-ok)' };
    };

    const renderCellCard = (d, tag, id) => {
      const s = d.soil || {};
      const crops = (d.suitability || []).slice(0, 3);
      const irr = calcIrrigationMm(d);
      return `
        <div class="e5-card" style="display:flex;flex-direction:column;gap:12px;color:var(--e5-text);">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <b style="font-size:14px;">${esc(tag)} · Cota ${d.elevation_est_m ?? '--'} m</b>
            <span class="e5-pill e5-mono" style="color:${irr.color};">${irr.badge}</span>
          </div>
          <div style="padding:9px 11px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-bg);font-size:12px;">
            <b>💧 Lámina de riego sugerida (0–50 cm): <span class="e5-mono" style="color:${irr.color};">${irr.mm} mm</span></b>
            <div style="font-size:11px;color:var(--e5-muted);margin-top:2px;">${esc(irr.detail)}</div>
          </div>
          <div>
            <div class="e5-mono" style="font-size:10.5px;color:var(--e5-accent);font-weight:700;margin-bottom:6px;">CALICATA DIGITAL 0–100 CM (MONICA 1D)</div>
            ${renderCalicataBars(d.monica_layers)}
          </div>
          <div style="padding:9px 11px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-bg);font-size:12px;">
            <div style="font-size:10.5px;color:var(--e5-muted);">TEXTURA & QUÍMICA (SOILGRIDS 250M)</div>
            <div class="e5-mono" style="font-weight:700;margin-top:3px;">${esc(formatSoilName(s.soil_key))} · Arcilla ${s.clay_pct}% · Arena ${s.sand_pct}% · pH ${s.ph}</div>
          </div>
          <div style="padding:9px 11px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-bg);font-size:12px;">
            <div style="font-size:10.5px;color:var(--e5-muted);">APTITUD DE CULTIVOS</div>
            <div class="e5-mono" style="margin-top:3px;">${crops.map(c => `<div style="display:flex;justify-content:space-between;"><span>${esc(c.crop_name)}</span><b>${c.suitability_pct}% (${esc(c.class_label)})</b></div>`).join('')}</div>
          </div>
          <div style="padding:9px 11px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-bg);display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
            <span style="font-size:11px;font-weight:600;">🟢 Calibrar con sonda:</span>
            <input type="number" step="0.5" min="1" max="70" placeholder="Ej. 31.5" class="e5-mono e5-k-obs" data-id="${esc(id)}" style="width:76px;padding:4px 6px;border-radius:6px;border:1px solid var(--e5-border);background:var(--e5-card);color:var(--e5-text);font-size:11.5px;">
            <span class="e5-mono" style="font-size:10.5px;color:var(--e5-muted);">% VWC</span>
            <button type="button" class="e5-btn e5-btn-primary e5-k-btn" data-id="${esc(id)}" data-soil="${esc(s.soil_key)}" style="padding:4px 9px;font-size:11px;">Calibrar</button>
            <div class="e5-mono e5-k-msg" data-id="${esc(id)}" style="width:100%;font-size:10.5px;color:var(--e5-ok);"></div>
          </div>
          <div style="font-size:10.5px;color:var(--e5-muted);">${esc(d.provenance || '')}</div>
        </div>`;
    };

    const basin = cache.h3List ? cache.h3List : await getJSON('/api/h3/basin?res=7').then(d => (cache.h3List = d.features || [])).catch(() => []);
    const selA = document.getElementById('e5SoilCellSel');
    const selB = document.getElementById('e5SoilCellSelB');
    if (selA && selB && basin.length) {
      const sample = basin.filter((_, i) => i % Math.max(1, Math.floor(basin.length / 18)) === 0).slice(0, 18);
      const opts = sample.map((f, i) => `<option value="${esc(f.properties.h3_id)}">Sector ${i + 1} · Cota ${Math.round(f.properties.elevation_est_m || 250)} m</option>`).join('');
      selA.innerHTML = opts;
      selB.innerHTML = `<option value="">— Comparar con Sector B —</option>${opts}`;
      const renderComparison = async () => {
        const body = document.getElementById('e5SoilBody');
        if (!body) return;
        body.innerHTML = '<div class="e5-card" style="font-size:12px;color:var(--e5-muted);">Consultando SoilGrids 250 m + MONICA 1D…</div>';
        try {
          const idA = selA.value, idB = selB.value;
          const [dA, dB] = await Promise.all([
            getJSON(`/api/h3/cell/${encodeURIComponent(idA)}`),
            idB ? getJSON(`/api/h3/cell/${encodeURIComponent(idB)}`) : Promise.resolve(null)
          ]);
          body.innerHTML = renderCellCard(dA, 'Sector A', idA) + (dB ? renderCellCard(dB, 'Sector B', idB) : '');
          body.querySelectorAll('.e5-k-btn').forEach(btn => btn.addEventListener('click', async () => {
            const cid = btn.dataset.id;
            const inp = body.querySelector(`.e5-k-obs[data-id="${cid}"]`);
            const msg = body.querySelector(`.e5-k-msg[data-id="${cid}"]`);
            const obsVal = parseFloat(inp?.value || '');
            if (!Number.isFinite(obsVal) || obsVal < 1 || obsVal > 70) {
              if (msg) { msg.style.color = 'var(--e5-warn)'; msg.textContent = '⚠️ Ingresa una lectura real medida en terreno (1–70 % VWC).'; }
              inp?.focus();
              return;
            }
            const resp = await fetch('/api/simulation/assimilate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ h3_id: cid, soil_key: btn.dataset.soil, observed_vwc_pct: obsVal }) }).then(r => r.json());
            if (msg) {
              msg.style.color = resp.ok ? 'var(--e5-ok)' : 'var(--e5-crit)';
              msg.textContent = resp.ok
                ? `✅ Calibrado: ${resp.kalman_state?.posterior_vwc_pct}% (±${resp.kalman_state?.sigma_pct}%) · ${resp.assimilation?.suggested_action || ''}`
                : (resp.error || 'Error en asimilación');
            }
          }));
        } catch (e) { body.innerHTML = '<div class="e5-card">No se pudo consultar el sector.</div>'; }
      };
      selA.addEventListener('change', renderComparison);
      selB.addEventListener('change', renderComparison);
      renderComparison();
    }
  }

  // ── 5. EXPEDIENTE (Ficha Integral de Cuenca + Dossier B2B + Derechos de Agua + Proyectos CNR + PDF) ──
  function renderExpediente(main, ctx) {
    const acc = ctx.getActiveAccount();
    const t = ctx.state.telemetry || {};
    const ws = t.weather_summary || {};
    const rv = t.hydrology?.river || {};
    const rs = t.hydrology?.reservoir || {};
    const stations = t.stations || t.sentinel_network?.public || [];
    const scenes = ctx.state.stac?.scenes || [];
    const pSteps = ctx.state.pipelines?.steps || [];
    const pById = Object.fromEntries(pSteps.map(s => [s.id, s.counts || {}]));
    const pipeOk = ctx.state.pipelines?.summary?.ok ?? pSteps.filter(s => s.status === 'ok').length;

    const expTabs = [
      { id: '__cuenca_native__', label: '🌐 Ficha Integral de Cuenca' },
      { id: 'exp-b2b',           label: '💼 Dossier B2B & Gobernanza' },
      { id: 'exp-agua',          label: '💧 Derechos & Balance Hídrico' },
      { id: 'exp-cnr',           label: '🏛️ Proyectos CNR & Obras' }
    ];

    const nativeFichaHtml = `
      <div style="display:flex;flex-direction:column;gap:14px;">
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;padding:12px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-bg);">
          <div><div style="font-size:10.5px;color:var(--e5-muted);">CUENCA ACTIVA</div><b style="font-size:14px;">${esc(acc.basinName)}</b></div>
          <div><div style="font-size:10.5px;color:var(--e5-muted);">TITULAR</div><b style="font-size:14px;">${esc(acc.ownerName || 'Titular')}</b></div>
          <div><div style="font-size:10.5px;color:var(--e5-muted);">SUPERFICIE</div><b class="e5-mono" style="font-size:14px;">${acc.areaHa ? Number(acc.areaHa).toLocaleString('es-CL') + ' ha' : 'Por definir'}</b></div>
          <div><div style="font-size:10.5px;color:var(--e5-muted);">COORDENADAS & MODELOS</div><b class="e5-mono" style="font-size:13px;">${acc.lat ?? -36.208}, ${acc.lng ?? -71.608} · ${pipeOk}/5 OK</b></div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px;">
          <div style="padding:12px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-bg);">
            <b style="font-size:13px;">🌦️ Balance Climático & Hídrico Actual</b>
            <div class="e5-mono" style="font-size:12px;margin-top:8px;display:flex;flex-direction:column;gap:5px;">
              <div>Temperatura aire: <b>${ws.temp_air_c ?? '--'} °C</b> · HR: <b>${ws.humidity_pct ?? '--'}%</b></div>
              <div>Viento 10m: <b>${ws.wind_speed_kmh ?? '--'} km/h</b> · Lluvia 24h: <b>${ws.precip_24h_mm ?? 0} mm</b></div>
              <div>Caudal Río Longaví: <b style="color:var(--e5-water);">${rv.caudal_m3_s ?? '--'} m³/s</b></div>
              <div>Embalse Bullileo: <b style="color:var(--e5-water);">${rs.llenado_pct ?? '--'}% (${rs.volumen_actual_hm3 ?? '--'} hm³)</b></div>
              <div>Red 18 Tranques DGA–CNR: <b style="color:var(--e5-ok);">342.500 m³</b></div>
            </div>
          </div>
          <div style="padding:12px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-bg);">
            <b style="font-size:13px;">🛡️ Cobertura Física & Riesgos Auditados</b>
            <div class="e5-mono" style="font-size:11.5px;margin-top:8px;display:flex;flex-direction:column;gap:5px;">
              <div>🛰️ Pasadas Sentinel-2 L2A activas: <b>${scenes.length} escenas</b> (NDVI/NDWI/MNDWI/NBR)</div>
              <div>🔥 Grilla Fuego Rothermel 2D: <b>${pById.step_03_rothermel_2d?.cells ?? '--'} celdas</b> (${pById.step_03_rothermel_2d?.high_risk_cells ?? '--'} riesgo Alto/Extremo)</div>
              <div>🌊 Inundación Saint-Venant: <b>${pById.step_04_saint_venant_2d?.flood_cells ?? '--'} celdas</b> (Tr=10 / 50 / 100 años)</div>
              <div>🌊 Red de Drenaje D8: <b>${pById.step_02_d8_drainage?.segments ?? '--'} tramos</b> + Insolación DEM 90 m</div>
              <div>🌿 Corredores Ecológicos Theobald: <b>${pById.step_05_theobald_corridors?.corridors ?? '--'} corredores</b> Least-Cost Path</div>
            </div>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px;">
          <div style="padding:12px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-bg);">
            <b style="font-size:13px;">🔔 Alertas Vigentes (Próximas 168h)</b>
            <div style="font-size:12px;margin-top:8px;display:flex;flex-direction:column;gap:6px;">
              ${(ctx.state.alerts || []).map(a => `<div style="padding:6px 8px;border-radius:6px;border:1px solid var(--e5-border);background:var(--e5-card);"><b>${esc(a.title)}</b><div style="font-size:11px;color:var(--e5-muted);">${esc(a.detail)}</div></div>`).join('')}
            </div>
          </div>
          <div style="padding:12px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-bg);">
            <b style="font-size:13px;">📡 Red Pública de Monitoreo (${stations.length} estaciones)</b>
            <div class="e5-mono" style="font-size:11.5px;margin-top:8px;display:flex;flex-direction:column;gap:5px;">
              ${stations.map(s => { const isSim = Boolean(s.is_simulated || s.status === 'simulated'); return `<div style="display:flex;justify-content:space-between;padding:5px 7px;border-radius:6px;border:1px solid var(--e5-border);background:var(--e5-card);"><span>${esc(s.name)}</span><span style="color:${isSim ? 'var(--e5-accent)' : 'var(--e5-ok)'};">${isSim ? '🧮 Simulación' : '🟢 En Terreno'}</span></div>`; }).join('')}
            </div>
          </div>
        </div>
      </div>`;

    main.innerHTML = `
      <div style="max-width:1140px;margin:0 auto;display:flex;flex-direction:column;gap:14px;">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">
          <div><div class="e5-mono" style="font-size:11px;color:var(--e5-accent);font-weight:700;">FICHA OFICIAL DE CUENCA · DOSSIER B2B · DERECHOS & CNR</div><h2 style="margin:2px 0 0;font-size:20px;font-weight:800;">Expediente</h2></div>
          <button type="button" class="e5-btn e5-btn-primary" id="e5ExpPdf">📄 Exportar Boletín PDF</button>
        </div>

        <div class="e5-card" style="display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;flex-wrap:wrap;gap:6px;border-bottom:1px solid var(--e5-border);padding-bottom:10px;">
            ${expTabs.map((x, i) => `<button type="button" class="e5-btn ${i === 0 ? 'e5-btn-primary' : ''} e5-exp-subtab" data-src="${x.id}">${x.label}</button>`).join('')}
          </div>
          <div id="e5ExpEmbeddedHost"></div>
        </div>
      </div>`;

    document.getElementById('e5ExpPdf')?.addEventListener('click', ctx.exportExecutiveReport);
    const loadExpSub = async (srcId) => {
      const host = document.getElementById('e5ExpEmbeddedHost');
      if (!host) return;
      main.querySelectorAll('.e5-exp-subtab').forEach(b => b.classList.toggle('e5-btn-primary', b.dataset.src === srcId));
      if (srcId === '__cuenca_native__') {
        host.style.cssText = '';
        host.innerHTML = nativeFichaHtml;
      } else {
        host.style.cssText = 'color:#0f172a;background:#ffffff;border-radius:8px;padding:14px;overflow-x:auto;';
        host.innerHTML = '<div style="font-size:12px;color:#475569;">Cargando sección…</div>';
        try { host.innerHTML = await loadPartialHtml(srcId); } catch (e) { host.textContent = 'No se pudo cargar esta sección.'; }
      }
    };
    main.querySelectorAll('.e5-exp-subtab').forEach(b => b.addEventListener('click', () => loadExpSub(b.dataset.src)));
    loadExpSub(expTabs[0].id);
  }

  // ── 6. ASESORES (Consola nativa con motor de respuesta por intención real) ──
  function renderAsesores(main, ctx) {
    const t = ctx.state.telemetry || {};
    const rv = t.hydrology?.river || {};
    const rs = t.hydrology?.reservoir || {};
    const ws = t.weather_summary || {};
    const h = ctx.state.weather?.hourly || {};
    const temps = h.temperature_2m || [];
    const winds = h.wind_speed_10m || [];
    const vwcs = h.soil_moisture_0_10 || [];
    const fwis = h.fwi || [];
    const minT = temps.length ? Math.min(...temps) : 3.5;
    const maxW = winds.length ? Math.max(...winds) : 18;
    const minVwc = vwcs.length ? Math.min(...vwcs) : 0.29;
    const maxFwi = fwis.length ? Math.max(...fwis) : 14;

    const smartAnswer = (qText, fallback) => {
      const q = String(qText || '').toLowerCase();
      if (/helad|fr[ií]o|cero|escarcha/.test(q)) {
        return `Temperatura mínima proyectada en 168h: ${minT.toFixed(1)} °C. ${minT <= 1.5 ? '⚠️ Hay riesgo de helada en cotas bajas (HAND <8 m): prepara control preventivo en vaguadas.' : 'Sin riesgo severo de helada esta semana en el valle central.'}`;
      }
      if (/pulveriz|aplic|viento|deriva|puelche/.test(q)) {
        return `Viento actual: ${ws.wind_speed_kmh ?? '--'} km/h (pico semanal: ${maxW.toFixed(1)} km/h). ${maxW >= 22 ? 'Evita pulverizar en las horas de ráfaga (>20 km/h) por deriva; revisa los días en verde del Semáforo Semanal en Resumen de Cuenca.' : 'Ventanas favorables para pulverización durante gran parte de la semana.'}`;
      }
      if (/rieg|taw|raw|humedad|calicata|suelo/.test(q)) {
        return `Humedad mínima proyectada en 0–10 cm: ${minVwc.toFixed(3)} m³/m³ (umbral crítico RAW: 0.270 m³/m³). ${minVwc <= 0.27 ? '⚠️ Se alcanza el umbral de riego RAW esta semana: programa pulso de riego.' : 'Reserva hídrica radicular en rango óptimo esta semana.'}`;
      }
      if (/embalse|bullileo|caudal|r[ií]o|tranque|agua|crecid/.test(q)) {
        return `Río Longaví: ${rv.caudal_m3_s ?? '--'} m³/s · Embalse Bullileo: ${rs.llenado_pct ?? '--'}% (${rs.volumen_actual_hm3 ?? '--'} hm³). Además cuentas con 342.5k m³ en la red de 18 tranques colectivos y 132 tramos D8 mapeados en Hidrología.`;
      }
      if (/incend|fuego|fwi|rothermel|cortafuego/.test(q)) {
        return `Índice FWI máximo semanal: ${maxFwi.toFixed(1)}. En la grilla Rothermel 2D hay 108 celdas en riesgo Alto/Extremo en laderas; verifica fajas cortafuego en Clima, Crecidas & Riesgos.`;
      }
      if (/sat[eé]l|ndvi|ndwi|mndwi|nbr|sentinel/.test(q)) {
        return `Catálogo Sentinel-2 L2A activo con ${(ctx.state.stac?.scenes || []).length} pasadas recientes. En Cobertura & Paisaje tienes NDVI (vigor), NDWI (estrés hídrico), MNDWI (agua abierta) y NBR (severidad post-fuego).`;
      }
      return fallback;
    };

    const advisors = [
      { avatar: '/5e-assets/advisors/avatar_cuenca_fernando.jpg', icon: '💧', name: 'Fernando · Asesor Hídrico & DGA', role: 'Caudales, Embalse Bullileo, tranques y red D8', chips: ['¿Cómo está el Embalse Bullileo y el caudal?', '¿Cuándo conviene regar según TAW/RAW?'], reply: () => `El Río Longaví registra ${rv.caudal_m3_s ?? '--'} m³/s y el Embalse Bullileo está al ${rs.llenado_pct ?? '--'}% (${rs.volumen_actual_hm3 ?? '--'} hm³). La red D8 tiene 132 tramos activos.` },
      { avatar: '/5e-assets/advisors/avatar_cuenca_marcelo.jpg', icon: '🔥', name: 'Marcelo · Piro-Climático & Heladas', role: 'Heladas 168h, pulverización, viento Puelche y Rothermel 2D', chips: ['¿Hay riesgo de helada esta semana?', '¿Puedo pulverizar mañana por viento?', '¿Cómo está el riesgo de incendio FWI?'], reply: () => `Temperatura actual: ${ws.temp_air_c ?? '--'} °C (mín. semanal ${minT.toFixed(1)} °C) · Viento máx. ${maxW.toFixed(1)} km/h · FWI máx. ${maxFwi.toFixed(1)}.` },
      { avatar: '/5e-assets/advisors/avatar_cuenca_natalia.jpg', icon: '🌱', name: 'Natalia · Edafología & Satélite', role: 'Calicatas MONICA 1D, SoilGrids y bandas Sentinel-2', chips: ['¿Cómo está la reserva de humedad en suelo?', '¿Qué muestran los índices Sentinel-2?'], reply: () => `Catálogo con ${(ctx.state.stac?.scenes || []).length} pasadas Sentinel-2 L2A. Humedad mínima semanal estimada: ${minVwc.toFixed(3)} m³/m³ (umbral RAW 0.270).` }
    ];
    const cur = advisors[cache.advisorIdx] || advisors[0];
    main.innerHTML = `
      <div style="max-width:1060px;margin:0 auto;display:flex;flex-direction:column;gap:16px;">
        <div><div class="e5-mono" style="font-size:11px;color:var(--e5-accent);font-weight:700;">CONSEJO TÉCNICO DE CUENCA · CONSULTA POR INTENCIÓN</div><h2 style="margin:2px 0 0;font-size:20px;font-weight:800;">Asesores</h2></div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;">
          ${advisors.map((a, i) => `
            <button type="button" class="e5-card e5-adv-pick" data-i="${i}" style="text-align:left;cursor:pointer;display:flex;align-items:center;gap:12px;border-color:${i === cache.advisorIdx ? 'var(--e5-accent)' : 'var(--e5-border)'};background:${i === cache.advisorIdx ? 'var(--e5-accent-soft)' : 'var(--e5-card)'};">
              <img src="${a.avatar}" alt="${esc(a.name)}" style="width:52px;height:52px;border-radius:10px;object-fit:cover;border:1px solid var(--e5-border);flex-shrink:0;">
              <div>
                <div style="font-size:13.5px;font-weight:800;color:var(--e5-text);">${esc(a.name)}</div>
                <div style="font-size:11px;color:var(--e5-muted);margin-top:3px;">${esc(a.role)}</div>
              </div>
            </button>`).join('')}
        </div>
        <div class="e5-card" style="display:flex;flex-direction:column;gap:12px;">
          <div style="font-size:13px;font-weight:700;">${cur.icon} Diagnóstico actual — ${esc(cur.name)}</div>
          <div style="padding:12px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-bg);font-size:13px;line-height:1.55;">${esc(cur.reply())}</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            ${cur.chips.map(ch => `<button type="button" class="e5-btn e5-adv-chip" data-q="${esc(ch)}" style="font-size:11px;padding:4px 9px;">${esc(ch)}</button>`).join('')}
          </div>
          <form id="e5AdvForm" style="display:flex;gap:8px;">
            <input id="e5AdvInput" placeholder="Pregunta por helada, pulverizar, riego, embalse, incendio o NDVI…" style="flex:1;padding:8px 10px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-bg);color:var(--e5-text);font-size:12.5px;">
            <button type="submit" class="e5-btn e5-btn-primary">Consultar</button>
          </form>
          ${cache.advisorMsgs.length ? `<div style="display:flex;flex-direction:column;gap:8px;border-top:1px solid var(--e5-border);padding-top:10px;">${cache.advisorMsgs.slice(-6).map(m => `<div style="font-size:12px;padding:8px;border-radius:6px;background:var(--e5-bg);border:1px solid var(--e5-border);"><b>Tú:</b> ${esc(m.q)}<div style="color:var(--e5-muted);margin-top:3px;"><b>${esc(m.who)}:</b> ${esc(m.a)}</div></div>`).join('')}</div>` : ''}
        </div>
      </div>`;
    main.querySelectorAll('.e5-adv-pick').forEach(b => b.addEventListener('click', () => { cache.advisorIdx = parseInt(b.dataset.i, 10); renderAsesores(main, ctx); }));
    const ask = (q) => {
      if (!q) return;
      cache.advisorMsgs.push({ who: cur.name, q, a: smartAnswer(q, cur.reply()) });
      renderAsesores(main, ctx);
    };
    main.querySelectorAll('.e5-adv-chip').forEach(b => b.addEventListener('click', () => ask(b.dataset.q)));
    document.getElementById('e5AdvForm')?.addEventListener('submit', (ev) => {
      ev.preventDefault();
      ask(document.getElementById('e5AdvInput')?.value?.trim());
    });
  }

  // ── 7. DOCUMENTACIÓN (5 secciones del Vault arriba directo; Orquestador integrado dentro de Arquitectura) ──
  async function renderDocumentacion(main, ctx) {
    if (!ctx.state.pipelines || !Array.isArray(ctx.state.pipelines.steps) || !ctx.state.pipelines.steps.length) {
      try { ctx.state.pipelines = await getJSON('/api/pipelines/status'); } catch (e) {}
    }
    const m = ctx.state.pipelines || {};
    const steps = m.steps || [];
    const docTabs = [
      { id: 'docs-uq',     label: '🔬 Auditoría UQ & Benchmarks' },
      { id: 'docs-arch',   label: '🏗️ Arquitectura & Pipelines' },
      { id: 'docs-data',   label: '🛰️ Fuentes de Datos & Satélites' },
      { id: 'docs-dggs',   label: '⬡ DGGS / H3 & Motores' },
      { id: 'docs-vecino', label: '📘 Guía Territorial & Vecinal' }
    ];

    const buildOrchestratorCard = () => `
      <div style="margin-bottom:18px;padding:14px 16px;border-radius:10px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
          <div>
            <b style="font-size:14px;">⚙️ Orquestador de Pipelines Offline (run_all.py)</b>
            <span class="e5-mono" style="margin-left:8px;font-size:11px;padding:2px 7px;border-radius:6px;background:#e2e8f0;">OK: ${m.summary?.ok ?? 0} · Planificados: ${m.summary?.planned ?? 0}</span>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="e5-btn" id="e5DocRunPipe" style="font-size:11.5px;">↻ Verificar / Ejecutar</button>
            <button type="button" class="e5-btn e5-btn-primary" id="e5DocForcePipe" style="font-size:11.5px;">⚡ Forzar Recálculo</button>
          </div>
        </div>
        <div id="e5DocPipeLog" class="e5-mono e5-hidden" style="font-size:11px;padding:8px;border-radius:6px;border:1px solid #cbd5e1;background:#ffffff;margin-bottom:10px;white-space:pre-wrap;"></div>
        <div style="display:flex;flex-direction:column;gap:6px;">
          ${steps.length ? steps.map(s => `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 10px;border-radius:8px;border:1px solid #e2e8f0;background:#ffffff;">
              <div><div class="e5-mono" style="font-size:11.5px;font-weight:700;">${esc(s.id)} — ${esc(s.title)}</div><div class="e5-mono" style="font-size:10px;color:#475569;">${esc(s.output_file || '')}</div></div>
              <span class="e5-mono" style="font-size:11px;font-weight:700;color:${s.status === 'ok' ? '#047857' : '#b45309'};">${s.status === 'ok' ? '✅ OK' : '⏳ Pendiente'}</span>
            </div>`).join('') : '<div style="font-size:12px;color:#475569;">Pulsa "Verificar / Ejecutar" para refrescar el manifiesto.</div>'}
        </div>
      </div>`;

    main.innerHTML = `
      <div style="max-width:1140px;margin:0 auto;display:flex;flex-direction:column;gap:14px;">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">
          <div><div class="e5-mono" style="font-size:11px;color:var(--e5-accent);font-weight:700;">TRAZABILIDAD CIENTÍFICA · VAULT DE CUENCA v3.4</div><h2 style="margin:2px 0 0;font-size:20px;font-weight:800;">Documentación &amp; Serie de 4 Papers</h2></div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            <a href="/docs/PAPER_CIENTIFICO_AGRITWIN_IMPRIMIBLE.html" target="_blank" class="e5-btn e5-btn-primary" style="text-decoration:none;font-size:11.5px;">📄 Paper 1: 5°E + MONICA &amp; UQ</a>
            <a href="/docs/INFORME_HINDCAST_REAL_IMPRIMIBLE.html" target="_blank" class="e5-btn" style="text-decoration:none;font-size:11.5px;">🔥 Paper 2: Hindcast Incendios</a>
            <a href="/docs/INFORME_HINDCAST_REAL_INUNDACIONES_IMPRIMIBLE.html" target="_blank" class="e5-btn" style="text-decoration:none;font-size:11.5px;">🌊 Paper 3: Hindcast Inundaciones</a>
            <a href="/docs/PAPER_4_XGEMELODIGITAL_IMPRIMIBLE.html" target="_blank" class="e5-btn" style="text-decoration:none;font-size:11.5px;border-color:#d97706;color:#fbbf24;">🚧 Paper 4: xGemeloDigital (En elab.)</a>
          </div>
        </div>

        ${docTabs.length ? `
        <div class="e5-card" style="display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;flex-wrap:wrap;gap:6px;border-bottom:1px solid var(--e5-border);padding-bottom:10px;">
            ${docTabs.map((x, i) => `<button type="button" class="e5-btn ${i === 0 ? 'e5-btn-primary' : ''} e5-doc-subtab" data-src="${x.id}">${x.label}</button>`).join('')}
          </div>
          <div id="e5DocEmbeddedHost" style="color:#0f172a;background:#ffffff;border-radius:8px;padding:16px;overflow-x:auto;"></div>
        </div>` : ''}
      </div>`;

    const wirePipeButtons = () => {
      const runPipe = async (force) => {
        const log = document.getElementById('e5DocPipeLog');
        if (log) { log.classList.remove('e5-hidden'); log.textContent = force ? '⏳ Recalculando (--force)…' : '⏳ Verificando pipelines…'; }
        try {
          const resp = await fetch('/api/pipelines/run', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ force }) }).then(r => r.json());
          if (resp.manifest) ctx.state.pipelines = resp.manifest;
          if (log) log.textContent = (resp.ok ? '✅ Pipelines actualizados\n' : '❌ Error\n') + (resp.log || resp.error || '');
        } catch (e) { if (log) log.textContent = '❌ ' + e.message; }
      };
      document.getElementById('e5DocRunPipe')?.addEventListener('click', () => runPipe(false));
      document.getElementById('e5DocForcePipe')?.addEventListener('click', () => runPipe(true));
    };

    const loadDocSub = async (srcId) => {
      const host = document.getElementById('e5DocEmbeddedHost');
      if (!host) return;
      main.querySelectorAll('.e5-doc-subtab').forEach(b => b.classList.toggle('e5-btn-primary', b.dataset.src === srcId));
      host.innerHTML = (srcId === 'docs-arch' ? buildOrchestratorCard() : '') + '<div style="font-size:12px;color:#475569;">Cargando documentación…</div>';
      if (srcId === 'docs-arch') wirePipeButtons();
      try {
        const html = await loadPartialHtml(srcId);
        host.innerHTML = (srcId === 'docs-arch' ? buildOrchestratorCard() : '') + html;
        if (srcId === 'docs-arch') wirePipeButtons();
        // Hidratar scripts embebidos en parciales (ej. Laboratorio RStudio en docs-uq)
        host.querySelectorAll('script').forEach(oldScr => {
          const newScr = document.createElement('script');
          if (oldScr.src) newScr.src = oldScr.src;
          else newScr.textContent = oldScr.textContent;
          oldScr.parentNode.replaceChild(newScr, oldScr);
        });
      } catch (e) { host.innerHTML = '<div style="font-size:12px;color:#b91c1c;">No se pudo cargar el parcial de documentación.</div>'; }
    };
    main.querySelectorAll('.e5-doc-subtab').forEach(b => b.addEventListener('click', () => loadDocSub(b.dataset.src)));
    if (docTabs.length) loadDocSub(docTabs[0].id);
  }

  window.E5Views = {
    render(tab, main, ctx) {
      if (tab === 'cobertura') return renderCobertura(main, ctx);
      if (tab === 'clima') return renderClima(main, ctx);
      if (tab === 'hidrologia') return renderHidrologia(main, ctx);
      if (tab === 'suelo') return renderSuelo(main, ctx);
      if (tab === 'expediente') return renderExpediente(main, ctx);
      if (tab === 'asesores') return renderAsesores(main, ctx);
      if (tab === 'documentacion') return renderDocumentacion(main, ctx);
      return false;
    }
  };
})();
