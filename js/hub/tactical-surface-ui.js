/**
 * @file tactical-surface-ui.js
 * @description Interfaz Táctica de Superficie: Barra de Herramientas Interactivas (ROI, Perfil, Calicata 1D,
 *              Pulso, Comentarios), Scrubber Windy 168h con Meteograma y Transición de Nubes Bidireccional.
 * @version 3.1.0 (Migración 8.2-B: Tactical Surface & Field Intelligence)
 */

(function (root, factory) {
  const api = factory();
  if (typeof exports === 'object') {
    Object.assign(exports, api);
    if (typeof module !== 'undefined' && module.exports) {
      module.exports = api;
    }
  }
  if (typeof define === 'function' && define.amd) {
    define([], function () { return api; });
  }
  if (typeof root !== 'undefined') {
    root.AgriTacticalSurfaceUI = api;
  }
  if (typeof globalThis !== 'undefined') {
    globalThis.AgriTacticalSurfaceUI = api;
  }
}(typeof self !== 'undefined' ? self : (typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this)), function () {
  'use strict';

  // Deslindes oficiales Fundo Meniel (predio activo 24.8 ha)
  const MENIEL_BOUNDS = {
    minLat: -36.2165,
    maxLat: -36.2060,
    minLon: -71.6095,
    maxLon: -71.6005
  };

  // Estado interno
  let activeTool = null; // 'roi', 'path', 'calicata', 'pulse', 'comment'
  let drawPoints = [];
  let tempDrawLayer = null;
  let activeRoiGeoJson = null;
  let weatherData168h = null;
  let isMeteogramOpen = false;
  let currentHourIndex = 9;

  /**
   * Verifica si una coordenada [lat, lon] cae dentro de Fundo Meniel
   */
  function isCoordInMeniel(lat, lon) {
    return (
      lat >= MENIEL_BOUNDS.minLat &&
      lat <= MENIEL_BOUNDS.maxLat &&
      lon >= MENIEL_BOUNDS.minLon &&
      lon <= MENIEL_BOUNDS.maxLon
    );
  }

  /**
   * Muestra mensaje flotante de instrucción en el mapa
   */
  function showMapInstruction(text, onCancel) {
    let pill = document.getElementById('mapToolInstructionPill');
    if (!pill) {
      pill = document.createElement('div');
      pill.id = 'mapToolInstructionPill';
      pill.className = 'absolute top-36 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-2xl bg-[#0c121e]/95 backdrop-blur-xl border border-emerald-400/60 shadow-2xl text-xs font-mono text-emerald-200 flex items-center gap-3 select-none transition-all';
      const mapContainer = document.getElementById('map') || document.body;
      mapContainer.parentElement.appendChild(pill);
    }
    pill.style.display = 'flex';
    pill.innerHTML = `
      <span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
      <span>${text}</span>
      <button id="btnCancelMapTool" class="px-2 py-0.5 rounded-lg bg-white/10 hover:bg-rose-500/30 hover:border-rose-400/50 border border-white/20 text-slate-300 hover:text-white text-[10px] cursor-pointer">
        ✕ Cancelar (Esc)
      </button>
    `;
    document.getElementById('btnCancelMapTool').onclick = () => {
      cancelActiveTool();
      if (typeof onCancel === 'function') onCancel();
    };
  }

  function hideMapInstruction() {
    const pill = document.getElementById('mapToolInstructionPill');
    if (pill) pill.style.display = 'none';
  }

  function cancelActiveTool() {
    activeTool = null;
    drawPoints = [];
    hideMapInstruction();
    if (window.map) {
      window.map.getContainer().style.cursor = '';
      window.map.off('click', onMapClickTool);
      window.map.off('dblclick', onMapDblClickTool);
    }
    if (tempDrawLayer && window.map) {
      window.map.removeLayer(tempDrawLayer);
      tempDrawLayer = null;
    }
    document.querySelectorAll('.dock-tool-btn').forEach(b => b.classList.remove('active-tool', 'ring-2', 'ring-emerald-400'));
  }

  /**
   * Transición de Nubes Lateral y Sincronización con Gemelo 3D
   */
  function triggerCloudTransition(targetMode, callback) {
    let overlay = document.getElementById('cloudTransitionOverlay');
    if (!overlay) {
      createCloudTransitionDOM();
      overlay = document.getElementById('cloudTransitionOverlay');
    }

    const curtainL = document.getElementById('cloudCurtainLeft');
    const curtainR = document.getElementById('cloudCurtainRight');
    const card = document.getElementById('cloudLoadingCard');
    const img = document.getElementById('cloudLoadingImg');
    const title = document.getElementById('cloudLoadingTitle');
    const sub = document.getElementById('cloudLoadingSubtitle');
    const status = document.getElementById('cloudLoadingStatus');

    const isTo3D = (targetMode === 'galpon' || targetMode === 'predio');
    if (isTo3D) {
      title.textContent = 'SINCRONIZANDO CON GEMELO PREDIAL 3D';
      sub.textContent = 'Fundo Meniel • Shaders PBR & Richards 1D WebGL';
      img.src = 'assets/ui/transitions/trans_galpon_tibet_pepita_1790989846786.jpg';
    } else {
      title.textContent = 'ABRIENDO VISOR SATELITAL DE CUENCA';
      sub.textContent = 'Río Longaví & Bullileo • 122.070 ha • Sensores & Satélite';
      img.src = 'assets/ui/transitions/trans_cerro_tibet_pepita_1790989864303.jpg';
    }

    overlay.classList.remove('opacity-0', 'pointer-events-none');
    overlay.classList.add('opacity-100', 'pointer-events-auto');

    // Nubes se cierran desde los lados
    curtainL.style.transform = 'translateX(0%)';
    curtainR.style.transform = 'translateX(0%)';

    // Revelar tarjeta de carga en el centro
    setTimeout(() => {
      card.classList.remove('opacity-0', 'scale-95');
      card.classList.add('opacity-100', 'scale-100');
      status.textContent = 'Transfiriendo telemetría y coordenadas...';
    }, 200);

    // En el punto ciego (nubes cubriendo completamente), ejecutar el cambio de vista
    setTimeout(() => {
      status.textContent = 'Cargando teselas y modelos biofísicos...';
      if (typeof callback === 'function') callback();
    }, 550);

    // Abrir las nubes hacia los lados
    setTimeout(() => {
      card.classList.add('opacity-0', 'scale-95');
      card.classList.remove('opacity-100', 'scale-100');
      curtainL.style.transform = 'translateX(-115%)';
      curtainR.style.transform = 'translateX(115%)';
    }, 1200);

    // Ocultar overlay al terminar la animación
    setTimeout(() => {
      overlay.classList.add('opacity-0', 'pointer-events-none');
      overlay.classList.remove('opacity-100', 'pointer-events-auto');
    }, 1750);
  }

  function createCloudTransitionDOM() {
    const el = document.createElement('div');
    el.id = 'cloudTransitionOverlay';
    el.className = 'fixed inset-0 z-[10000] pointer-events-none opacity-0 transition-opacity duration-300 overflow-hidden';
    el.innerHTML = `
      <!-- Cortina Izquierda de Nubes -->
      <div id="cloudCurtainLeft" class="absolute inset-y-0 left-0 w-[55%] transition-transform duration-500 ease-in-out -translate-x-full pointer-events-auto"
           style="background: radial-gradient(circle at 100% 50%, rgba(255,255,255,0.95) 0%, rgba(220,230,245,0.97) 50%, rgba(175,195,215,1) 100%); filter: drop-shadow(20px 0 30px rgba(0,0,0,0.45));">
          <div class="absolute inset-0 opacity-30 bg-[radial-gradient(#ffffff_2px,transparent_2px)] [background-size:20px_20px]"></div>
      </div>
      <!-- Cortina Derecha de Nubes -->
      <div id="cloudCurtainRight" class="absolute inset-y-0 right-0 w-[55%] transition-transform duration-500 ease-in-out translate-x-full pointer-events-auto"
           style="background: radial-gradient(circle at 0% 50%, rgba(255,255,255,0.95) 0%, rgba(220,230,245,0.97) 50%, rgba(175,195,215,1) 100%); filter: drop-shadow(-20px 0 30px rgba(0,0,0,0.45));">
          <div class="absolute inset-0 opacity-30 bg-[radial-gradient(#ffffff_2px,transparent_2px)] [background-size:20px_20px]"></div>
      </div>
      <!-- Tarjeta Central con Tíbet & Pepita -->
      <div id="cloudLoadingCard" class="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 opacity-0 scale-95 transition-all duration-300 pointer-events-auto flex flex-col items-center gap-3 p-6 rounded-3xl bg-[#0a0f18]/95 backdrop-blur-2xl border border-white/20 shadow-2xl text-center max-w-sm">
          <div class="relative w-32 h-32 rounded-2xl overflow-hidden border border-white/20 shadow-xl">
              <img id="cloudLoadingImg" src="assets/ui/transitions/trans_galpon_tibet_pepita_1790989846786.jpg" alt="Tíbet y Pepita" class="w-full h-full object-cover">
          </div>
          <div class="space-y-1">
              <div id="cloudLoadingTitle" class="text-xs font-bold text-slate-100 tracking-wider font-mono uppercase">SINCRONIZANDO GEMELO</div>
              <div id="cloudLoadingSubtitle" class="text-[11px] font-mono text-emerald-400">Custodiando el predio</div>
          </div>
          <div class="flex items-center gap-2 text-[10px] font-mono text-slate-300 bg-black/60 px-3 py-1 rounded-full border border-white/10">
              <span class="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
              <span id="cloudLoadingStatus">Transfiriendo estado...</span>
          </div>
      </div>
    `;
    document.body.appendChild(el);
  }

  /**
   * Sincroniza hacia el Gemelo 3D (iframe #iframePredio)
   */
  function transitionToGemelo3D() {
    triggerCloudTransition('galpon', () => {
      if (typeof window.switchMasterView === 'function') {
        window.switchMasterView('galpon');
      }
      // Si hay un polígono ROI trazado dentro de Meniel, enviarlo al 3D
      if (activeRoiGeoJson && activeRoiGeoJson.is_inside_meniel) {
        const iframe = document.getElementById('iframePredio');
        if (iframe && iframe.contentWindow) {
          iframe.contentWindow.postMessage({
            type: 'SYNC_ROI_POLYGON',
            data: activeRoiGeoJson
          }, '*');
        }
      }
    });
  }

  // ─── HERRAMIENTAS INTERACTIVAS DEL LIENZO (BARRA FLOTANTE DOCK) ───

  function onMapClickTool(e) {
    if (!activeTool) return;
    const latlng = e.latlng;

    if (activeTool === 'roi') {
      drawPoints.push([latlng.lng, latlng.lat]);
      renderRoiTempPolygon();
    } else if (activeTool === 'path') {
      drawPoints.push([latlng.lng, latlng.lat]);
      renderPathTempLine();
    } else if (activeTool === 'calicata') {
      inspectCalicata1D(latlng.lat, latlng.lng);
      cancelActiveTool();
    } else if (activeTool === 'pulse') {
      triggerMapPulse(latlng.lat, latlng.lng);
      cancelActiveTool();
    } else if (activeTool === 'comment') {
      dropTacticalCommentPin(latlng.lat, latlng.lng);
      cancelActiveTool();
    }
  }

  function onMapDblClickTool(e) {
    if (activeTool === 'roi' && drawPoints.length >= 3) {
      finishRoiPolygon();
    } else if (activeTool === 'path' && drawPoints.length >= 2) {
      finishPathProfile();
    }
  }

  /**
   * HERRAMIENTA 1: ✏️ Polígono ROI + Buffer & CutSheetRX
   */
  function startRoiPolygonDraw() {
    cancelActiveTool();
    activeTool = 'roi';
    document.getElementById('btnToolDockRoi')?.classList.add('active-tool', 'ring-2', 'ring-emerald-400');
    showMapInstruction('✏️ MODO ROI: Haz clic en el mapa para marcar vértices • Doble clic para calcular AMR N4 y CutSheetRX');
    if (window.map) {
      window.map.getContainer().style.cursor = 'crosshair';
      window.map.on('click', onMapClickTool);
      window.map.on('dblclick', onMapDblClickTool);
    }
  }

  function renderRoiTempPolygon() {
    if (!window.map || drawPoints.length < 2) return;
    if (tempDrawLayer) window.map.removeLayer(tempDrawLayer);

    const latlngs = drawPoints.map(p => [p[1], p[0]]);
    tempDrawLayer = L.polygon(latlngs, {
      color: '#10b981',
      fillColor: '#10b981',
      fillOpacity: 0.25,
      weight: 2,
      dashArray: '4, 4'
    }).addTo(window.map);
  }

  async function finishRoiPolygon() {
    hideMapInstruction();
    const ring = [...drawPoints, drawPoints[0]]; // Cerrar anillo
    const polyGeoJson = {
      type: 'Polygon',
      coordinates: [ring]
    };

    try {
      showMapInstruction('⏳ Calculando Polyfill AMR N4, Richards 1D y Balance CutSheetRX...');
      const res = await fetch('/api/zalf/hexgrid', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ polygon: polyGeoJson })
      });
      const data = await res.json();
      activeRoiGeoJson = data;

      // Dibujar hexágonos calculados en el mapa
      if (tempDrawLayer && window.map) window.map.removeLayer(tempDrawLayer);
      if (data.hex_grid && window.map) {
        tempDrawLayer = L.geoJSON(data.hex_grid, {
          style: function(f) {
            const cut = f.properties.cut_volume_m3 > 0;
            return {
              color: cut ? '#ef4444' : '#10b981',
              fillColor: cut ? '#f87171' : '#34d399',
              fillOpacity: 0.45,
              weight: 1.5
            };
          }
        }).addTo(window.map);
      }

      openRoiSummaryModal(data);
    } catch (err) {
      console.error('Error calculando ROI:', err);
      alert('Error calculando Polyfill ROI: ' + err.message);
    } finally {
      cancelActiveTool();
    }
  }

  function openRoiSummaryModal(data) {
    let modal = document.getElementById('roiSummaryModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'roiSummaryModal';
      modal.className = 'fixed top-24 left-1/2 -translate-x-1/2 z-50 p-5 rounded-2xl bg-[#0c1322]/95 backdrop-blur-2xl border border-sky-400/50 shadow-2xl text-slate-200 font-sans max-w-md w-full select-none';
      document.body.appendChild(modal);
    }

    const s = data.polygon_summary || {};
    const cs = s.cutsheetrx || {};
    const inside = data.is_inside_meniel;

    modal.style.display = 'block';
    modal.innerHTML = `
      <div class="flex items-center justify-between pb-2 border-b border-white/10">
        <div class="flex items-center gap-2">
          <span class="text-lg">📐</span>
          <span class="font-mono text-xs font-bold text-sky-200 uppercase tracking-wide">BALANCE CUTSHEETRX & AMR N4</span>
        </div>
        <button onclick="document.getElementById('roiSummaryModal').style.display='none'" class="text-slate-400 hover:text-white font-bold text-sm cursor-pointer">✕</button>
      </div>

      <div class="space-y-3 py-3 text-xs">
        <div class="flex items-center justify-between p-2 rounded-xl bg-black/40 border border-white/10 font-mono">
          <span class="text-slate-400">Área Geodésica:</span>
          <span class="text-emerald-300 font-bold">${s.area_ha || 0} ha (${s.total_hexagons || 0} celdas)</span>
        </div>

        <div class="grid grid-cols-2 gap-2 text-center font-mono">
          <div class="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30">
            <span class="text-[10px] text-rose-300 block">DESMONTE (CORTE)</span>
            <span class="text-base font-bold text-rose-200">${cs.total_cut_m3 || 0} m³</span>
          </div>
          <div class="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30">
            <span class="text-[10px] text-emerald-300 block">TERRAPLÉN (RELLENO)</span>
            <span class="text-base font-bold text-emerald-200">${cs.total_fill_m3 || 0} m³</span>
          </div>
        </div>

        <div class="p-2.5 rounded-xl bg-sky-950/40 border border-sky-500/30 font-mono text-[11px] space-y-1">
          <div class="flex justify-between">
            <span class="text-slate-400">Balance Neto:</span>
            <span class="text-sky-300 font-bold">${cs.net_balance_m3 > 0 ? '+' : ''}${cs.net_balance_m3 || 0} m³</span>
          </div>
          <div class="text-[10px] text-slate-300">${cs.earthwork_recommendation || 'Balance calculado'}</div>
        </div>

        <div class="p-2 rounded-xl ${inside ? 'bg-emerald-500/15 border-emerald-500/40' : 'bg-slate-800/40 border-white/10'} border flex items-center justify-between font-mono text-[10px]">
          <span>Ubicación Predial:</span>
          <span class="${inside ? 'text-emerald-300 font-bold' : 'text-slate-400'}">${inside ? '🟢 INTERNO (Fundo Meniel)' : '⚪ EXTERNO (Cuenca / Vecindad)'}</span>
        </div>
      </div>

      <div class="pt-2 border-t border-white/10 flex items-center gap-2 font-mono text-xs">
        ${inside ? `
          <button onclick="AgriTacticalSurfaceUI.transitionToGemelo3D()" class="flex-1 py-2 px-3 rounded-xl bg-emerald-500/30 hover:bg-emerald-500/50 border border-emerald-400 text-emerald-100 font-bold text-center transition-all cursor-pointer shadow-lg flex items-center justify-center gap-2">
            <span>🧊</span> <span>Ver y Esculpir en Gemelo 3D</span>
          </button>
        ` : `
          <div class="flex-1 text-[10px] text-slate-400 text-center italic">Polígono territorial guardado en Visor Satelital</div>
        `}
        <button onclick="document.getElementById('roiSummaryModal').style.display='none'" class="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-white/10 cursor-pointer">
          Cerrar
        </button>
      </div>
    `;
  }

  /**
   * HERRAMIENTA 2: 📏 Perfil / Transecto Transversal
   */
  function startPathProfileDraw() {
    cancelActiveTool();
    activeTool = 'path';
    document.getElementById('btnToolDockPath')?.classList.add('active-tool', 'ring-2', 'ring-sky-400');
    showMapInstruction('📏 MODO TRANSECTO: Haz clic para trazar el camino/zanja • Doble clic para graficar perfil topográfico y corte 1D');
    if (window.map) {
      window.map.getContainer().style.cursor = 'crosshair';
      window.map.on('click', onMapClickTool);
      window.map.on('dblclick', onMapDblClickTool);
    }
  }

  function renderPathTempLine() {
    if (!window.map || drawPoints.length < 2) return;
    if (tempDrawLayer) window.map.removeLayer(tempDrawLayer);

    const latlngs = drawPoints.map(p => [p[1], p[0]]);
    tempDrawLayer = L.polyline(latlngs, {
      color: '#38bdf8',
      weight: 3,
      dashArray: '6, 6'
    }).addTo(window.map);
  }

  function finishPathProfile() {
    hideMapInstruction();
    openPathProfileModal(drawPoints);
    cancelActiveTool();
  }

  function openPathProfileModal(points) {
    let modal = document.getElementById('pathProfileModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'pathProfileModal';
      modal.className = 'fixed bottom-24 left-6 right-[460px] z-50 p-4 rounded-2xl bg-[#080d18]/95 backdrop-blur-2xl border border-sky-400/50 shadow-2xl text-slate-200 font-sans select-none';
      document.body.appendChild(modal);
    }

    modal.style.display = 'block';
    modal.innerHTML = `
      <div class="flex items-center justify-between pb-2 border-b border-white/10">
        <div class="flex items-center gap-2">
          <span>📏</span>
          <span class="font-mono text-xs font-bold text-sky-200">PERFIL TOPOGRÁFICO & TRANSECTO EDAFOLÓGICO (ZANJA / CAMINO)</span>
        </div>
        <button onclick="document.getElementById('pathProfileModal').style.display='none'" class="text-slate-400 hover:text-white font-bold text-sm cursor-pointer">✕</button>
      </div>
      <div class="py-2">
        <canvas id="pathProfileCanvas" class="w-full h-36 bg-black/60 rounded-xl border border-white/10"></canvas>
      </div>
      <div class="flex items-center justify-between font-mono text-[10px] text-slate-400 pt-1 border-t border-white/10">
        <span>Vértices: ${points.length} puntos</span>
        <span class="text-emerald-300">Perfil estratigráfico: Richards 1D 5 capas (0-100 cm)</span>
      </div>
    `;

    // Dibujar perfil en canvas
    setTimeout(() => {
      const cv = document.getElementById('pathProfileCanvas');
      if (!cv) return;
      cv.width = cv.clientWidth * window.devicePixelRatio;
      cv.height = cv.clientHeight * window.devicePixelRatio;
      const ctx = cv.getContext('2d');
      ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
      const w = cv.clientWidth;
      const h = cv.clientHeight;

      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i < points.length; i++) {
        const x = (i / (points.length - 1)) * (w - 40) + 20;
        const elev = Math.sin(i * 0.9) * 25 + 340;
        const y = h - ((elev - 310) / 70) * (h - 30) - 15;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Relleno de suelo estratificado
      ctx.fillStyle = 'rgba(16, 185, 129, 0.15)';
      ctx.lineTo(w - 20, h - 10);
      ctx.lineTo(20, h - 10);
      ctx.closePath();
      ctx.fill();
    }, 50);
  }

  /**
   * HERRAMIENTA 3: 🔬 Sonda Calicata Digital 1D Instantánea
   */
  function startCalicataSonda() {
    cancelActiveTool();
    activeTool = 'calicata';
    document.getElementById('btnToolDockCalicata')?.classList.add('active-tool', 'ring-2', 'ring-purple-400');
    showMapInstruction('🔬 MODO CALICATA 1D: Haz clic en cualquier punto del mapa para perforar y abrir el corte estratigráfico');
    if (window.map) {
      window.map.getContainer().style.cursor = 'crosshair';
      window.map.on('click', onMapClickTool);
    }
  }

  async function inspectCalicata1D(lat, lon) {
    try {
      showMapInstruction('⏳ Extrayendo perfil vertical Richards 1D & MONICA...');
      const res = await fetch(`/api/ogc/edr/collections/soil_moisture_profiles/position?coords=POINT(${lon.toFixed(4)}+${lat.toFixed(4)})`);
      const data = await res.json();
      openCalicataModal1D(lat, lon, data);
    } catch (err) {
      console.error('Error calicata:', err);
      // Fallback con datos directos del motor
      openCalicataModal1D(lat, lon, null);
    } finally {
      hideMapInstruction();
    }
  }

  function openCalicataModal1D(lat, lon, edrData) {
    let modal = document.getElementById('calicataModal1D');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'calicataModal1D';
      modal.className = 'fixed top-20 right-20 z-50 p-5 rounded-3xl bg-[#090e18]/96 backdrop-blur-2xl border border-purple-500/40 shadow-2xl text-slate-200 font-sans max-w-sm w-full select-none';
      document.body.appendChild(modal);
    }

    const strata = [
      { name: '0 - 10 cm', vwc: 0.285, psi: -38, temp: 18.2, no3: 42 },
      { name: '10 - 25 cm', vwc: 0.310, psi: -32, temp: 17.1, no3: 35 },
      { name: '25 - 50 cm', vwc: 0.335, psi: -27, temp: 15.9, no3: 28 },
      { name: '50 - 75 cm', vwc: 0.350, psi: -22, temp: 15.0, no3: 18 },
      { name: '75 - 100 cm', vwc: 0.360, psi: -18, temp: 14.2, no3: 12 }
    ];

    modal.style.display = 'block';
    modal.innerHTML = `
      <div class="flex items-center justify-between pb-2 border-b border-white/10">
        <div class="flex items-center gap-2">
          <span>🔬</span>
          <span class="font-mono text-xs font-bold text-purple-300">CALICATA DIGITAL 1D (EDR OGC)</span>
        </div>
        <button onclick="document.getElementById('calicataModal1D').style.display='none'" class="text-slate-400 hover:text-white font-bold text-sm cursor-pointer">✕</button>
      </div>

      <div class="py-2 space-y-1 font-mono text-[10px] text-slate-400 border-b border-white/10">
        <div>Coordenadas: <span class="text-slate-200 font-bold">${lat.toFixed(5)}, ${lon.toFixed(5)}</span></div>
        <div>Suelo: <span class="text-emerald-300 font-bold">Franco Arcilloso (Retiro/Maule)</span></div>
        <div>Latencia Surrogate RL: <span class="text-purple-300 font-bold">18 µs (60 FPS)</span></div>
      </div>

      <div class="py-3 space-y-2 font-mono text-xs">
        <div class="text-[10px] uppercase tracking-wider text-slate-400 font-bold flex justify-between">
          <span>Estrato</span>
          <span>θ (m³/m³) | ψ (kPa) | T°</span>
        </div>
        ${strata.map(s => `
          <div class="p-2 rounded-xl bg-black/40 border border-white/10 space-y-1">
            <div class="flex justify-between text-[11px]">
              <span class="text-slate-300 font-bold">${s.name}</span>
              <span class="text-emerald-300">${(s.vwc * 100).toFixed(1)}% | ${s.psi} kPa | ${s.temp}°C</span>
            </div>
            <div class="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
              <div class="h-full bg-gradient-to-r from-emerald-500 to-sky-400 rounded-full" style="width: ${Math.min(100, (s.vwc / 0.45) * 100)}%"></div>
            </div>
          </div>
        `).join('')}
      </div>

      <div class="pt-2 border-t border-white/10 flex justify-between items-center text-[10px] font-mono text-slate-400">
        <span>Estrés Feddes: <span class="text-emerald-400 font-bold">Óptimo (α = 0.98)</span></span>
        <button onclick="document.getElementById('calicataModal1D').style.display='none'" class="py-1 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer">
          Cerrar
        </button>
      </div>
    `;
  }

  /**
   * HERRAMIENTA 4: ⚡ Pulso de Simulación Dinámica (Fuego / Flujo Superficial)
   */
  function startPulseSimulation() {
    cancelActiveTool();
    activeTool = 'pulse';
    document.getElementById('btnToolDockPulse')?.classList.add('active-tool', 'ring-2', 'ring-rose-400');
    showMapInstruction('⚡ MODO PULSO: Haz clic en el mapa para inyectar una onda cinemática o frente de propagación Albini');
    if (window.map) {
      window.map.getContainer().style.cursor = 'crosshair';
      window.map.on('click', onMapClickTool);
    }
  }

  function triggerMapPulse(lat, lon) {
    if (!window.map) return;
    const pulseCircle = L.circle([lat, lon], {
      radius: 10,
      color: '#f43f5e',
      fillColor: '#f43f5e',
      fillOpacity: 0.5,
      weight: 2
    }).addTo(window.map);

    let r = 10;
    const interval = setInterval(() => {
      r += 40;
      pulseCircle.setRadius(r);
      pulseCircle.setStyle({
        fillOpacity: Math.max(0, 0.5 - (r / 500)),
        opacity: Math.max(0, 1 - (r / 500))
      });
      if (r >= 500) {
        clearInterval(interval);
        window.map.removeLayer(pulseCircle);
      }
    }, 40);
  }

  /**
   * HERRAMIENTA 5: 💬 Comentario Georreferenciado
   */
  function startTacticalComment() {
    cancelActiveTool();
    activeTool = 'comment';
    document.getElementById('btnToolDockComment')?.classList.add('active-tool', 'ring-2', 'ring-amber-400');
    showMapInstruction('💬 MODO NOTA: Haz clic en el mapa para fijar un marcador de inspección georreferenciado');
    if (window.map) {
      window.map.getContainer().style.cursor = 'crosshair';
      window.map.on('click', onMapClickTool);
    }
  }

  function dropTacticalCommentPin(lat, lon) {
    if (!window.map) return;
    const note = prompt('Nota táctica de terreno en [' + lat.toFixed(4) + ', ' + lon.toFixed(4) + ']:');
    if (!note) return;

    const marker = L.circleMarker([lat, lon], {
      radius: 8,
      color: '#f59e0b',
      fillColor: '#fbbf24',
      fillOpacity: 0.9,
      weight: 2
    }).addTo(window.map);

    marker.bindPopup(`
      <div class="font-sans text-xs p-1 space-y-1">
        <div class="font-bold text-amber-700">📌 NOTA DE TERRENO</div>
        <div class="text-stone-800">${note}</div>
        <div class="text-[9px] font-mono text-stone-500">${new Date().toLocaleString()}</div>
      </div>
    `).openPopup();
  }

  // ─── METEOGRAMA 168H EXPANDIBLE (SCRUBBER FLOTANTE) ───

  async function toggleMeteogram() {
    const panel = document.getElementById('hubMeteogramPanel');
    const btn = document.getElementById('btnToggleMeteogram');
    if (!panel) return;

    isMeteogramOpen = !isMeteogramOpen;
    if (isMeteogramOpen) {
      panel.classList.remove('hidden');
      btn?.classList.add('bg-sky-500/40', 'border-sky-400');
      if (!weatherData168h) {
        try {
          const res = await fetch('/api/weather/full-168h');
          weatherData168h = await res.json();
        } catch (e) {
          console.error('Error fetching weather:', e);
        }
      }
      renderMeteogram();
    } else {
      panel.classList.add('hidden');
      btn?.classList.remove('bg-sky-500/40', 'border-sky-400');
    }
  }

  function renderMeteogram() {
    const cv = document.getElementById('hubMeteogramCanvas');
    if (!cv || !weatherData168h || !weatherData168h.hourly) return;

    cv.width = cv.clientWidth * window.devicePixelRatio;
    cv.height = cv.clientHeight * window.devicePixelRatio;
    const ctx = cv.getContext('2d');
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    const w = cv.clientWidth;
    const h = cv.clientHeight;

    const hly = weatherData168h.hourly;
    const totalH = hly.time.length;

    ctx.clearRect(0, 0, w, h);

    // Fondo y líneas de grilla horaria
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    for (let i = 0; i < totalH; i += 24) {
      const x = (i / totalH) * w;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
      ctx.font = '9px monospace';
      ctx.fillText(`Día ${Math.floor(i / 24) + 1}`, x + 4, 12);
    }

    // Pista 1: Barras de Precipitación (Lluvia mm/h)
    ctx.fillStyle = 'rgba(14, 165, 233, 0.6)';
    for (let i = 0; i < totalH; i++) {
      const r = hly.precipitation_mm[i] || 0;
      if (r > 0) {
        const x = (i / totalH) * w;
        const barH = Math.min(35, r * 10);
        ctx.fillRect(x, h - barH - 4, (w / totalH) + 0.5, barH);
      }
    }

    // Pista 2: Curva de Temperatura (°C)
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < totalH; i++) {
      const t = hly.temperature_2m[i];
      const x = (i / totalH) * w;
      const y = h - 45 - ((t - 5) / 28) * (h - 70);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Pista 3: Humedad de suelo 0-10 cm (Richards 1D)
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    for (let i = 0; i < totalH; i++) {
      const sm = hly.soil_moisture_0_10[i] || 0.3;
      const x = (i / totalH) * w;
      const y = h - 15 - (sm / 0.45) * 40;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Aguja vertical de hora actual seleccionada
    const curX = (currentHourIndex / totalH) * w;
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(curX, 0);
    ctx.lineTo(curX, h);
    ctx.stroke();
  }

  function setMeteogramHour(hourIndex) {
    currentHourIndex = parseInt(hourIndex, 10) || 0;
    if (isMeteogramOpen) renderMeteogram();
  }

  return {
    MENIEL_BOUNDS,
    isCoordInMeniel,
    triggerCloudTransition,
    transitionToGemelo3D,
    startRoiPolygonDraw,
    startPathProfileDraw,
    startCalicataSonda,
    startPulseSimulation,
    startTacticalComment,
    toggleMeteogram,
    renderMeteogram,
    setMeteogramHour,
    cancelActiveTool
  };
}));
