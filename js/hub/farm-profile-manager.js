/**
 * AgriTwin Hub - FarmProfileManager
 * 
 * Gestiona el sistema Multi-Usuario / Multi-Predio del Hub y su propagación
 * hacia las 6 Ramas del Territorio.
 * 
 * Separa estrictamente:
 * 1. Lo Inmutable / Doctrina (Cómo funciona la app, principios, algoritmos y métodos)
 * 2. Lo Particular (Datos específicos del mapa, polígonos, sensores y bitácora)
 * 3. Datos Transversales (Permacultura Zonas 0-5 y Keyline que cruzan las 6 ramas)
 * 4. Datos Verticales (Predio que sostiene al Establo y al Invernadero)
 */

(function(window) {
  class FarmProfileManager {
    constructor() {
      this.storageKey = 'agritwin_profiles_v2';
      this.activeKey = 'agritwin_active_profile_v2';
      
      // Punto representativo central: Casa Patronal / El Galpón (Zona 0)
      this.CASA_ORIGIN = { lat: -36.2115, lon: -71.6050 };

      // Perfil de Referencia Maestro (Pre-poblado al 100%)
      this.defaultMenielProfile = {
        id: 'meniel',
        userName: 'Familia Meniel & AgroTech',
        farmName: 'Fundo Meniel',
        location: 'Sector Río Longaví (Parral - Retiro), Maule, Chile',
        coordinates: { lat: -36.2115, lon: -71.6050, refPoint: 'Casa Patronal / Galpón (Zona 0: 0m E, 0m N)' },
        areaHa: 24.8,
        rolSii: '142-88 Retiro',
        isReference: true,
        methodology: 'complete',
        satelliteAccountId: 'cuenca-maule-sur',
        created: '2026-09-25T00:00:00.000Z',
        status: 'active',
        description: 'Predio de referencia agroecológico de alta resolución (24.8 ha) con coordenadas relativas a la Casa Patronal (Zona 0), 8 cuarteles, parque agrovoltaico, tranque Keyline 18.500 m³ y manejo PRV.',
        
        // Matriz de las 6 Ramas (Instancia Particular de Meniel)
        branches: {
          predio: {
            configured: true,
            parcelsCount: 8,
            waterStorageM3: 18500,
            solarKwp: 9.9,
            sensorsCount: 6,
            statusLabel: 'Operativo 100% (24.8 ha)'
          },
          vecinal: {
            configured: true,
            communityFarms: 10,
            firebreakMeters: 450,
            daoPactStatus: 'Activo',
            statusLabel: 'Mosaico 508 ha'
          },
          cuenca: {
            configured: true,
            river: 'Río Longaví',
            basinAreaHa: 122070,
            fwiRisk: 'Moderado (24)',
            statusLabel: 'Alerta Puelche OK'
          },
          establo: {
            configured: true,
            animalsCount: 24,
            prvPaddocks: 8,
            dailyForageKgMs: 380,
            statusLabel: '8 Potreros PRV'
          },
          invernadero: {
            configured: true,
            varietiesCount: 16,
            biofactoryActive: true,
            fdrSoilMoisturePct: 36.2,
            statusLabel: 'Biofábrica Activa'
          },
          excursion: {
            configured: true,
            soilPitsCount: 4,
            organicMatterPct: 6.8,
            cameraTrapsCount: 4,
            statusLabel: 'Rewilding Activo'
          }
        },

        // Capa Transversal: Permacultura Holística (Mollison Zonas 0-5 & Yeomans Keyline)
        transversal: {
          mollisonZones: ['Zona 0: Casa', 'Zona 1: Biointensivo', 'Zona 2: Frutales', 'Zona 3: Praderas', 'Zona 4: Silvopastoril', 'Zona 5: Reserva'],
          keylineMasterWaterline: 'Cota 182m a tranque 18.5k m³',
          soilCarbonFixedTC: 44.5,
          waterHarvestAnnualLiters: 240000
        }
      };

      this.profiles = this.loadProfiles();
      this.activeProfileId = this.loadActiveProfileId();

      // ── Producto activo (inyectado por el servidor en /satelite/, /gemelo/, /comunidad/, /rewild/) ──
      this.product = window.AGRITWIN_PRODUCT || null;

      // ── Cuentas Satelitales (5E Quinto Elemento): misma lógica que los gemelos, otra clave de almacenamiento ──
      this.satKey = 'agritwin_sat_accounts_v1';
      this.satActiveKey = 'agritwin_active_sat_v1';
      this.defaultSatAccount = {
        id: 'cuenca-maule-sur',
        ownerName: 'AgroTech & Familia Meniel',
        basinName: 'Cuenca Maule Sur · Río Longaví',
        region: 'Parral – Retiro, Maule, Chile',
        river: 'Río Longaví',
        areaHa: 122070,
        isReference: true,
        status: 'active',
        methodology: 'complete',
        description: 'Cuenca de referencia (122.070 ha): Sentinel-2, embalse Bullileo, estaciones DGA/INIA/DMC, heladas, crecidas y riesgo de incendio.',
        created: '2026-09-25T00:00:00.000Z',
        gemeloIds: ['meniel']
      };
      this.satAccounts = this.loadSatAccounts();
      this.activeSatId = this.loadActiveSatId();
      this.ensureLinks();
      this.saveProfiles();
      this.saveSatAccounts();
      this.syncCanonical(true);
    }

    // ───────────── Cuentas Satelitales ─────────────
    loadSatAccounts() {
      try {
        const stored = localStorage.getItem(this.satKey);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (parsed && typeof parsed === 'object') {
            if (!parsed['cuenca-maule-sur']) parsed['cuenca-maule-sur'] = this.defaultSatAccount;
            return parsed;
          }
        }
      } catch (e) { console.warn('Error loading satellite accounts', e); }
      return { 'cuenca-maule-sur': this.defaultSatAccount };
    }

    saveSatAccounts() {
      try { localStorage.setItem(this.satKey, JSON.stringify(this.satAccounts)); }
      catch (e) { console.warn('Error saving satellite accounts', e); }
    }

    loadActiveSatId() {
      try {
        const a = localStorage.getItem(this.satActiveKey);
        if (a && this.satAccounts[a]) return a;
      } catch (e) {}
      return 'cuenca-maule-sur';
    }

    getActiveSatAccount() {
      return this.satAccounts[this.activeSatId] || this.defaultSatAccount;
    }

    // Coherencia: todo gemelo tiene una cuenta satelital y toda cuenta lista a sus gemelos.
    ensureLinks() {
      const sats = this.satAccounts;
      if (this.profiles.meniel && !this.profiles.meniel.satelliteAccountId) this.profiles.meniel.satelliteAccountId = 'cuenca-maule-sur';
      Object.values(this.profiles).forEach(g => {
        if (!g.satelliteAccountId || !sats[g.satelliteAccountId]) {
          const sid = 'sat_' + g.id;
          if (!sats[sid]) {
            sats[sid] = {
              id: sid, ownerName: g.userName, basinName: 'Cuenca de ' + g.farmName,
              region: g.location, river: 'Por identificar', areaHa: 0, isReference: false,
              status: 'bootstrap', methodology: 'pending',
              description: 'Cuenta satelital creada junto con el gemelo; la metodología de cuenca aún está en construcción.',
              created: new Date().toISOString(), gemeloIds: []
            };
          }
          g.satelliteAccountId = sid;
        }
        const s = sats[g.satelliteAccountId];
        s.gemeloIds = s.gemeloIds || [];
        if (!s.gemeloIds.includes(g.id)) s.gemeloIds.push(g.id);
      });
      Object.values(sats).forEach(s => {
        s.gemeloIds = (s.gemeloIds || []).filter(id => this.profiles[id]);
      });
    }

    createSatAccount(formData) {
      const id = 'sat_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 6);
      const gid = formData.gemeloId && this.profiles[formData.gemeloId] ? formData.gemeloId : null;
      const acc = {
        id,
        ownerName: formData.ownerName || 'Nuevo Titular',
        basinName: formData.basinName || 'Nueva Cuenca',
        region: formData.region || 'Chile Central',
        river: formData.river || 'Por identificar',
        areaHa: parseFloat(formData.areaHa) || 0,
        lat: Number.isFinite(parseFloat(formData.lat)) ? parseFloat(formData.lat) : -36.208,
        lng: Number.isFinite(parseFloat(formData.lng)) ? parseFloat(formData.lng) : -71.608,
        isReference: false,
        status: 'bootstrap',
        methodology: 'pending',
        description: 'Cuenta satelital recién creada. Aparece en el Visor Satelital aunque su metodología de cuenca aún esté en construcción.',
        created: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        gemeloIds: gid ? [gid] : []
      };
      this.satAccounts[id] = acc;
      if (gid) {
        // un gemelo pertenece a una sola cuenta: se mueve de la anterior a la nueva
        const prev = this.profiles[gid].satelliteAccountId;
        if (prev && this.satAccounts[prev]) this.satAccounts[prev].gemeloIds = (this.satAccounts[prev].gemeloIds || []).filter(x => x !== gid);
        this.profiles[gid].satelliteAccountId = id;
        this.profiles[gid].updatedAt = new Date().toISOString();
        this.saveProfiles();
      }
      this.saveSatAccounts();
      this.setActiveSatAccount(id);
      return acc;
    }

    setActiveSatAccount(id) {
      if (!this.satAccounts[id]) return false;
      this.activeSatId = id;
      try { localStorage.setItem(this.satActiveKey, id); } catch (e) {}
      this.syncCanonical(false);
      window.dispatchEvent(new CustomEvent('agritwin:satAccountChanged', { detail: this.getActiveSatAccount() }));
      return true;
    }

    selectAndEnterSatAccount(id) {
      this.setActiveSatAccount(id);
      if (typeof window.dismissAlchemicalSplash === 'function') window.dismissAlchemicalSplash();
    }

    async deleteProfile(id) {
      if (!id || id === 'meniel' || !this.profiles[id]) return;
      delete this.profiles[id];
      Object.values(this.satAccounts).forEach(s => {
        if (Array.isArray(s.gemeloIds)) s.gemeloIds = s.gemeloIds.filter(x => x !== id);
      });
      if (this.activeProfileId === id) this.setActiveProfile('meniel');
      this.saveProfiles();
      this.saveSatAccounts();
      try { await fetch('/api/canonical/accounts/gemelos/' + encodeURIComponent(id), { method: 'DELETE' }); } catch (e) {}
      this.renderSplashConsole();
    }

    async deleteSatAccount(id) {
      if (!id || id === 'cuenca-maule-sur' || !this.satAccounts[id]) return;
      delete this.satAccounts[id];
      Object.values(this.profiles).forEach(g => {
        if (g.satelliteAccountId === id) g.satelliteAccountId = 'cuenca-maule-sur';
      });
      if (this.activeSatId === id) this.setActiveSatAccount('cuenca-maule-sur');
      this.saveProfiles();
      this.saveSatAccounts();
      try { await fetch('/api/canonical/accounts/satelites/' + encodeURIComponent(id), { method: 'DELETE' }); } catch (e) {}
      this.renderSplashConsole();
    }

    // ───────────── Almacén canónico en el servidor (compartido entre productos y navegadores) ─────────────
    exportCanonical() {
      return {
        gemelos: this.profiles,
        satelites: this.satAccounts,
        active: { gemelo: this.activeProfileId, satelite: this.activeSatId }
      };
    }

    async syncCanonical(pull) {
      try {
        if (pull) {
          const srv = await fetch('/api/canonical/accounts', { cache: 'no-store' }).then(r => r.json());
          let changed = false;
          const newer = (a, b) => (Date.parse(a.updatedAt || a.created || 0) || 0) > (Date.parse(b.updatedAt || b.created || 0) || 0);
          Object.entries(srv.gemelos || {}).forEach(([id, rec]) => {
            if (!this.profiles[id] || newer(rec, this.profiles[id])) { this.profiles[id] = rec; changed = true; }
          });
          Object.entries(srv.satelites || {}).forEach(([id, rec]) => {
            if (!this.satAccounts[id] || newer(rec, this.satAccounts[id])) { this.satAccounts[id] = rec; changed = true; }
          });
          if (changed) {
            this.ensureLinks();
            this.saveProfiles();
            this.saveSatAccounts();
            if (document.getElementById('splashProfileConsoleContainer')) this.renderSplashConsole();
          }
        }
        await fetch('/api/canonical/accounts', {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(this.exportCanonical())
        });
      } catch (e) { /* servidor no disponible: se trabaja con el almacén local */ }
    }

    loadProfiles() {
      try {
        const stored = localStorage.getItem(this.storageKey);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (parsed && typeof parsed === 'object') {
            if (!parsed.meniel) {
              parsed.meniel = this.defaultMenielProfile;
            }
            return parsed;
          }
        }
      } catch (e) {
        console.warn('Error loading profiles from localStorage', e);
      }
      return { meniel: this.defaultMenielProfile };
    }

    saveProfiles() {
      try {
        localStorage.setItem(this.storageKey, JSON.stringify(this.profiles));
        if (this._syncTimer) clearTimeout(this._syncTimer);
        this._syncTimer = setTimeout(() => this.syncCanonical(false), 400);
      } catch (e) {
        console.warn('Error saving profiles to localStorage', e);
      }
    }

    loadActiveProfileId() {
      try {
        const active = localStorage.getItem(this.activeKey);
        if (active && this.profiles[active]) {
          return active;
        }
      } catch (e) {
        console.warn('Error loading active profile id', e);
      }
      return 'meniel';
    }

    getActiveProfile() {
      return this.profiles[this.activeProfileId] || this.defaultMenielProfile;
    }

    setActiveProfile(profileId) {
      if (!this.profiles[profileId]) return false;
      this.activeProfileId = profileId;
      try {
        localStorage.setItem(this.activeKey, profileId);
      } catch (e) {
        console.warn('Error saving active profile id', e);
      }

      const currentProfile = this.getActiveProfile();
      this.updateHeaderUI(currentProfile);
      this.broadcastProfileChange(currentProfile);
      return true;
    }

    createProfile(formData) {
      const id = 'farm_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 6);
      const newProfile = {
        id,
        userName: formData.userName || 'Nuevo Agricultor',
        farmName: formData.farmName || 'Nuevo Predio',
        location: formData.location || 'Chile Central',
        coordinates: formData.coordinates || { lat: -36.14, lon: -71.82 },
        areaHa: parseFloat(formData.areaHa) || 10.0,
        rolSii: formData.rolSii || 'S/N',
        isReference: false,
        methodology: 'pending',
        created: new Date().toISOString(),
        status: 'bootstrap',
        description: formData.description || 'Gemelo digital recién creado (metodología predial en construcción).',

        // Ramas en modo Semilla (Bootstrap)
        branches: {
          predio: {
            configured: false,
            parcelsCount: 0,
            waterStorageM3: 0,
            solarKwp: 0,
            sensorsCount: 0,
            statusLabel: 'Lienzo Semilla (Sin Polígonos)'
          },
          vecinal: {
            configured: false,
            communityFarms: 0,
            firebreakMeters: 0,
            daoPactStatus: 'Por Iniciar',
            statusLabel: 'Esperando Vecinos'
          },
          cuenca: {
            configured: true, // Datos públicos orográficos disponibles
            river: 'Cuenca Local',
            basinAreaHa: 100000,
            fwiRisk: 'Consultando DGA',
            statusLabel: 'Monitoreo Público OK'
          },
          establo: {
            configured: false,
            animalsCount: 0,
            prvPaddocks: 0,
            dailyForageKgMs: 0,
            statusLabel: 'Planificación Pecuaria'
          },
          invernadero: {
            configured: false,
            varietiesCount: 0,
            biofactoryActive: false,
            fdrSoilMoisturePct: 0,
            statusLabel: 'Por Configurar'
          },
          excursion: {
            configured: false,
            soilPitsCount: 0,
            organicMatterPct: 0,
            cameraTrapsCount: 0,
            statusLabel: 'Calicatas Pendientes'
          }
        },

        transversal: {
          mollisonZones: ['Pendiente de Delimitar en Rama 1'],
          keylineMasterWaterline: 'Cálculo de Curvas de Nivel Disponible',
          soilCarbonFixedTC: 0,
          waterHarvestAnnualLiters: 0
        }
      };

      newProfile.updatedAt = newProfile.created;
      this.profiles[id] = newProfile;
      this.ensureLinks();
      this.saveProfiles();
      this.saveSatAccounts();
      this.setActiveProfile(id);
      return newProfile;
    }

    broadcastProfileChange(profile) {
      const payload = {
        type: 'SYNC_BRANCH_STATE',
        action: 'SET_ACTIVE_PROFILE',
        profile: {
          id: profile.id,
          farmName: profile.farmName,
          userName: profile.userName,
          areaHa: profile.areaHa,
          isReference: profile.isReference,
          status: profile.status,
          branches: profile.branches,
          transversal: profile.transversal
        }
      };

      const iframes = document.querySelectorAll('iframe');
      iframes.forEach(iframe => {
        try {
          iframe.contentWindow?.postMessage(payload, '*');
        } catch (e) {
          console.warn('Error broadcasting profile to iframe', e);
        }
      });

      window.dispatchEvent(new CustomEvent('agritwin:profileChanged', { detail: profile }));
    }

    updateHeaderUI(profile) {
      const farmNameEl = document.getElementById('headerProfileFarmName');
      const userNameEl = document.getElementById('headerProfileUserName');
      if (farmNameEl) farmNameEl.textContent = profile.farmName;
      if (userNameEl) userNameEl.textContent = profile.userName + ' • ' + (profile.isReference ? 'Demo Maestro' : 'Predio Propio');
    }

    renderSplashConsole() {
      if (this.product === 'satelite') return this.renderSatelliteConsole();
      return this.renderGemeloConsole();
    }

    renderGemeloConsole() {
      const container = document.getElementById('splashProfileConsoleContainer');
      if (!container) return;
      const prod = this.product;
      const consoleTag = prod === 'comunidad' ? 'ACCESO A LA MESA DE VECINOS' : prod === 'rewild' ? 'ACCESO A REWILD' : 'ACCESO AL GEMELO DIGITAL';
      const consoleTitle = (prod === 'comunidad' || prod === 'rewild') ? 'Elegir el Predio de Trabajo' : 'Seleccionar o Crear Gemelo Digital';
      const consoleLead = 'Cada gemelo digital es un predio con su propio mapa, sensores y cuaderno. Puedes crear uno nuevo aunque su metodología todavía no esté completa: aparecerá aquí igualmente.';
      const linkedSat = this.satAccounts[this.getActiveProfile().satelliteAccountId];
      const legacyCuencaCard = `

            <!-- Opción 2: Macro-Cuenca Río Longaví (Digital Twin 122.070 ha) -->
            <div onclick="window.openCuencaDirectFromSplash()" class="p-4 rounded-2xl bg-sky-950/40 hover:bg-sky-900/50 border border-sky-500/60 hover:border-sky-400 transition-all cursor-pointer flex flex-col justify-between group shadow-lg">
              <div>
                <div class="flex items-center justify-between">
                  <span class="text-2xl">🏔️</span>
                  <span class="text-[9px] font-mono font-bold px-2 py-0.5 rounded-full bg-sky-500/30 text-sky-200 border border-sky-400/50">Macro-Cuenca</span>
                </div>
                <h3 class="text-sm font-bold text-sky-200 font-serif mt-2 group-hover:text-sky-100">Gemelo de Cuenca</h3>
                <p class="text-[10px] text-stone-300 mt-1 line-clamp-2">
                  122.070 ha • Embalse Bullileo 110 hm³, Río Longaví, radar Sentinel-2, FWI Puelche y balance hidrológico.
                </p>
                <div class="mt-2.5 flex items-center gap-1.5 flex-wrap text-[9px] font-mono text-sky-300/80">
                  <span class="bg-black/40 px-1.5 py-0.5 rounded">Sentinel-2</span>
                  <span class="bg-black/40 px-1.5 py-0.5 rounded">Bullileo</span>
                </div>
              </div>
              <button class="mt-3 w-full py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-mono text-xs font-bold transition-all shadow flex items-center justify-center gap-1 cursor-pointer">
                <span>Explorar Cuenca</span> <span>➔</span>
              </button>
            </div>`;
      const bridgeCard = `
            <div onclick="window.open('http://localhost:7778/', '_blank')" class="p-4 rounded-2xl bg-sky-950/30 hover:bg-sky-900/40 border border-sky-500/40 hover:border-sky-400 transition-all cursor-pointer flex flex-col justify-between group shadow-lg">
              <div>
                <div class="flex items-center justify-between">
                  <span class="text-2xl">🛰️</span>
                  <span class="text-[9px] font-mono font-bold px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-200 border border-sky-400/40">Cuenta vinculada</span>
                </div>
                <h3 class="text-sm font-bold text-sky-200 font-serif mt-2">${linkedSat ? linkedSat.basinName : 'Cuenca del predio'}</h3>
                <p class="text-[10px] text-stone-300 mt-1 line-clamp-2">
                  El clima, las heladas y los riesgos de toda la cuenca viven en 5E Quinto Elemento. Se abre aparte y usa los mismos datos de este gemelo.
                </p>
              </div>
              <button class="mt-3 w-full py-2 rounded-xl bg-sky-700 hover:bg-sky-600 text-white font-mono text-xs font-bold transition-all shadow flex items-center justify-center gap-1 cursor-pointer">
                <span>Abrir 5E Quinto Elemento</span> <span>↗</span>
              </button>
            </div>`;
      const middleCard = prod ? bridgeCard : legacyCuencaCard;

      const currentProfile = this.getActiveProfile();
      const profileIds = Object.keys(this.profiles);

      let otherProfilesHTML = '';
      profileIds.forEach(pid => {
        if (pid === 'meniel') return;
        const p = this.profiles[pid];
        const isSelected = p.id === currentProfile.id;
        const isComplete = p.methodology === 'complete' || p.isReference;
        const methBadge = isComplete
          ? '<span class="text-[9px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">Metodología completa</span>'
          : '<span class="text-[9px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-200 border border-amber-500/40">Metodología en construcción</span>';
        otherProfilesHTML += `
          <div onclick="window.farmProfileManager.selectAndEnterProfile('${p.id}')" class="p-3 rounded-xl ${isSelected ? 'bg-amber-500/20 border-amber-400' : 'bg-stone-900/70 border-stone-700 hover:border-amber-500/50'} border transition-all cursor-pointer flex items-center justify-between gap-2 text-left">
            <div>
              <div class="flex items-center gap-2 flex-wrap">
                <span class="text-xs font-bold text-amber-200 font-serif">${p.farmName}</span>
                ${methBadge}
              </div>
              <div class="text-[10px] text-stone-400 font-mono mt-0.5">${p.userName || ''} • ${p.location} • ${p.areaHa} ha</div>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              <span class="text-xs font-mono font-bold text-amber-300">${isSelected ? 'Activo · ' : ''}Entrar ➔</span>
              <button type="button" onclick="event.stopPropagation(); window.farmProfileManager.deleteProfile('${p.id}')" class="px-1.5 py-0.5 rounded bg-rose-500/15 hover:bg-rose-500/35 border border-rose-500/40 text-rose-300 text-[10px] font-mono cursor-pointer" title="Eliminar este gemelo">🗑️</button>
            </div>
          </div>
        `;
      });

      container.innerHTML = `
        <div class="w-full max-w-xl mx-auto bg-[#180f08]/90 backdrop-blur-xl p-5 sm:p-6 rounded-3xl border border-amber-600/40 shadow-2xl text-center space-y-4">
          
          <!-- Título del Pórtico -->
          <div>
            <div class="text-[10px] font-mono font-bold text-amber-400/90 tracking-widest uppercase flex items-center justify-center gap-2">
              <span>🌳</span>
              <span>${consoleTag}</span>
              <span>🌳</span>
            </div>
            <h2 class="text-lg sm:text-xl font-bold text-stone-100 font-serif mt-1">${consoleTitle}</h2>
            <p class="text-[11px] text-stone-300 font-sans max-w-md mx-auto mt-0.5">
              ${consoleLead}
            </p>
          </div>

          <!-- Matriz de Acceso: Tarjeta Meniel + Botón Nuevo Predio + Botón Cuenca -->
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left">
            
            <!-- Opción 1: Fundo Meniel (Predio Maestro de Referencia) -->
            <div onclick="window.farmProfileManager.selectAndEnterProfile('meniel')" class="p-4 rounded-2xl bg-amber-950/40 hover:bg-amber-900/40 border border-amber-500/50 hover:border-amber-400 transition-all cursor-pointer flex flex-col justify-between group shadow-lg">
              <div>
                <div class="flex items-center justify-between">
                  <span class="text-2xl">🏡</span>
                  <span class="text-[9px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">Demo Maestro 100%</span>
                </div>
                <h3 class="text-sm font-bold text-amber-200 font-serif mt-2 group-hover:text-amber-100">Fundo Meniel</h3>
                <p class="text-[10px] text-stone-300 mt-1 line-clamp-2">
                  Parral–Retiro • 24.8 ha (Rol 142-88), Casa Patronal (Zona 0), 8 cuarteles, tranque 18.5k m³ y PRV.
                </p>
                <div class="mt-2.5 flex items-center gap-1.5 flex-wrap text-[9px] font-mono text-amber-400/80">
                  <span class="bg-black/40 px-1.5 py-0.5 rounded">6 Ramas</span>
                  <span class="bg-black/40 px-1.5 py-0.5 rounded">Keyline</span>
                </div>
              </div>
              <button class="mt-3 w-full py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-mono text-xs font-bold transition-all shadow flex items-center justify-center gap-1 cursor-pointer">
                <span>Cargar Meniel</span> <span>➔</span>
              </button>
            </div>
            ${middleCard}


            <!-- Opción 3: Registrar / Crear Nuevo Predio -->
            <div onclick="window.farmProfileManager.openCreateForm()" class="p-4 rounded-2xl bg-stone-900/60 hover:bg-stone-900/80 border border-stone-700 hover:border-teal-400/60 transition-all cursor-pointer flex flex-col justify-between group shadow-lg">
              <div>
                <div class="flex items-center justify-between">
                  <span class="text-2xl">🌱</span>
                  <span class="text-[9px] font-mono font-bold px-2 py-0.5 rounded-full bg-teal-500/20 text-teal-300 border border-teal-500/40">Semilla / Virgen</span>
                </div>
                <h3 class="text-sm font-bold text-teal-200 font-serif mt-2 group-hover:text-teal-100">+ Nuevo Gemelo Digital</h3>
                <p class="text-[10px] text-stone-300 mt-1 line-clamp-2">
                  Inicializa un gemelo en blanco listo para dibujar con el dock 3D, subir Shapefile o vincular Rol SII.
                </p>
                <div class="mt-2.5 flex items-center gap-1.5 flex-wrap text-[9px] font-mono text-teal-400/80">
                  <span class="bg-black/40 px-1.5 py-0.5 rounded">Lienzo Semilla</span>
                  <span class="bg-black/40 px-1.5 py-0.5 rounded">Shapefile</span>
                </div>
              </div>
              <button class="mt-3 w-full py-2 rounded-xl bg-teal-700 hover:bg-teal-600 text-white font-mono text-xs font-bold transition-all shadow flex items-center justify-center gap-1 cursor-pointer">
                <span>+ Registrar</span>
              </button>
            </div>

          </div>

          <!-- Otros Predios Guardados (si existen) -->
          ${otherProfilesHTML ? `
            <div class="pt-2 border-t border-amber-600/20 text-left">
              <div class="text-[10px] font-mono font-bold text-stone-400 uppercase tracking-wider mb-2">Tus Gemelos Registrados:</div>
              <div class="space-y-1.5 max-h-28 overflow-y-auto">
                ${otherProfilesHTML}
              </div>
            </div>
          ` : ''}

          <!-- Formulario de Creación de Nuevo Predio (Oculto por defecto) -->
          <div id="splashCreateFarmForm" class="hidden text-left bg-stone-950/80 p-4 rounded-2xl border border-teal-500/40 space-y-3">
            <div class="flex items-center justify-between border-b border-stone-800 pb-2">
              <span class="text-xs font-bold text-teal-300 font-serif">🌱 Formulario de Inicialización Predial</span>
              <button type="button" onclick="window.farmProfileManager.closeCreateForm()" class="text-stone-400 hover:text-white text-xs font-mono">✕ Cerrar</button>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono">
              <div>
                <label class="block text-[10px] text-stone-400">Nombre del Agricultor:</label>
                <input id="newFarmUserName" type="text" placeholder="Ej. Daniel Santander" class="w-full px-2.5 py-1.5 rounded-lg bg-stone-900 border border-stone-700 text-white text-xs focus:border-teal-400 focus:outline-none">
              </div>
              <div>
                <label class="block text-[10px] text-stone-400">Nombre del Predio:</label>
                <input id="newFarmName" type="text" placeholder="Ej. Fundo Los Quillayes" class="w-full px-2.5 py-1.5 rounded-lg bg-stone-900 border border-stone-700 text-white text-xs focus:border-teal-400 focus:outline-none">
              </div>
              <div>
                <label class="block text-[10px] text-stone-400">Comuna / Región:</label>
                <input id="newFarmLocation" type="text" placeholder="Ej. San Clemente, Maule" class="w-full px-2.5 py-1.5 rounded-lg bg-stone-900 border border-stone-700 text-white text-xs focus:border-teal-400 focus:outline-none">
              </div>
              <div>
                <label class="block text-[10px] text-stone-400">Superficie Estimada (ha):</label>
                <input id="newFarmAreaHa" type="number" step="0.1" placeholder="Ej. 15.5" class="w-full px-2.5 py-1.5 rounded-lg bg-stone-900 border border-stone-700 text-white text-xs focus:border-teal-400 focus:outline-none">
              </div>
            </div>

            <div class="flex items-center justify-end gap-2 pt-2">
              <button type="button" onclick="window.farmProfileManager.closeCreateForm()" class="px-3 py-1.5 rounded-xl bg-stone-800 text-stone-300 text-xs font-mono">Cancelar</button>
              <button type="button" onclick="window.farmProfileManager.submitNewFarm()" class="px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-mono text-xs font-bold transition-all shadow flex items-center gap-1.5">
                <span>Inicializar Gemelo</span> <span>➔</span>
              </button>
            </div>
          </div>

          <!-- Pie: Atajo de teclado -->
          <div class="pt-2 text-[10px] font-mono text-stone-400 flex items-center justify-between border-t border-amber-600/20">
            <span>Presiona <kbd class="px-1.5 py-0.5 rounded bg-black/50 border border-stone-700 text-amber-300">Esc</kbd> o <kbd class="px-1.5 py-0.5 rounded bg-black/50 border border-stone-700 text-amber-300">Espacio</kbd> para acceso rápido</span>
            <span class="text-amber-500/80">6 Ramas &middot; Sincronización P2P</span>
          </div>
        </div>
      `;
    }


    renderSatelliteConsole() {
      const container = document.getElementById('splashProfileConsoleContainer');
      if (!container) return;
      const active = this.getActiveSatAccount();
      const ids = Object.keys(this.satAccounts);
      const fmtHa = (n) => n ? Number(n).toLocaleString('es-CL') + ' ha' : 'Área por definir';
      const gemName = (gid) => (this.profiles[gid] ? this.profiles[gid].farmName : gid);

      const cards = ids.map(id => {
        const a = this.satAccounts[id];
        const isSel = id === active.id;
        const complete = a.methodology === 'complete';
        const badge = complete
          ? '<span class="text-[9px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">Metodología completa</span>'
          : '<span class="text-[9px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-200 border border-amber-500/40">Metodología en construcción</span>';
        const linked = (a.gemeloIds || []).map(gemName).join(' · ') || 'Sin gemelo vinculado todavía';
        return `
          <div onclick="window.farmProfileManager.selectAndEnterSatAccount('${a.id}')" class="p-3.5 rounded-2xl ${isSel ? 'bg-sky-900/40 border-sky-400' : 'bg-stone-900/60 border-stone-700 hover:border-sky-500/50'} border transition-all cursor-pointer flex flex-col gap-2 text-left">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xl">🏔️</span>${badge}
            </div>
            <div>
              <div class="text-sm font-bold text-sky-200 font-serif">${a.basinName}</div>
              <div class="text-[10px] text-stone-400 font-mono mt-0.5">${a.river || ''} • ${fmtHa(a.areaHa)} • ${a.region || ''}</div>
              <div class="text-[10px] text-stone-300 mt-1">Titular: ${a.ownerName}</div>
              <div class="text-[10px] text-stone-400 mt-0.5">Predios en esta cuenca: ${linked}</div>
            </div>
            <div class="mt-auto flex items-center justify-between gap-2">
              <span class="text-xs font-mono font-bold text-sky-300">${isSel ? 'Cuenta activa · ' : ''}Entrar ➔</span>
              ${!a.isReference ? `<button type="button" onclick="event.stopPropagation(); window.farmProfileManager.deleteSatAccount('${a.id}')" class="px-1.5 py-0.5 rounded bg-rose-500/15 hover:bg-rose-500/35 border border-rose-500/40 text-rose-300 text-[10px] font-mono cursor-pointer" title="Eliminar esta cuenta">🗑️</button>` : ''}
            </div>
          </div>`;
      }).join('');

      const gemOptions = Object.values(this.profiles).map(g => `<option value="${g.id}">${g.farmName} (${g.areaHa} ha)</option>`).join('');

      container.innerHTML = `
        <div class="w-full max-w-3xl mx-auto bg-[#0b1520]/92 backdrop-blur-xl p-5 sm:p-6 rounded-3xl border border-sky-600/40 shadow-2xl text-center space-y-4">
          <div>
            <div class="text-[10px] font-mono font-bold text-sky-400/90 tracking-widest uppercase flex items-center justify-center gap-2">
              <span>🛰️</span><span>ACCESO A 5E QUINTO ELEMENTO</span><span>🛰️</span>
            </div>
            <h2 class="text-lg sm:text-xl font-bold text-stone-100 font-serif mt-1">Acceder o Crear Cuenta Satelital</h2>
            <p class="text-[11px] text-stone-300 font-sans max-w-lg mx-auto mt-0.5">
              Una cuenta satelital es la cuenca que quieres vigilar. Puedes crear una nueva aunque su metodología todavía no esté lista: aparecerá aquí igualmente y se irá completando.
            </p>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-64 overflow-y-auto pr-1">
            ${cards}
            <div onclick="window.farmProfileManager.openSatCreateForm()" class="p-3.5 rounded-2xl bg-stone-900/60 hover:bg-stone-900/80 border border-stone-700 hover:border-teal-400/60 transition-all cursor-pointer flex flex-col justify-between text-left">
              <div class="flex items-center justify-between"><span class="text-xl">🌱</span>
                <span class="text-[9px] font-mono font-bold px-2 py-0.5 rounded-full bg-teal-500/20 text-teal-300 border border-teal-500/40">Nueva</span></div>
              <div>
                <div class="text-sm font-bold text-teal-200 font-serif mt-2">+ Nueva Cuenta Satelital</div>
                <div class="text-[10px] text-stone-300 mt-1">Registra una cuenca nueva y, si quieres, vincúlala a un gemelo digital existente.</div>
              </div>
              <div class="mt-3 text-xs font-mono font-bold text-teal-300">+ Registrar</div>
            </div>
          </div>

          <div id="splashCreateSatForm" class="hidden text-left bg-stone-950/80 p-4 rounded-2xl border border-teal-500/40 space-y-3">
            <div class="flex items-center justify-between border-b border-stone-800 pb-2">
              <span class="text-xs font-bold text-teal-300 font-serif">🌱 Nueva cuenta satelital</span>
              <button type="button" onclick="window.farmProfileManager.closeSatCreateForm()" class="text-stone-400 hover:text-white text-xs font-mono">✕ Cerrar</button>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono">
              <div><label class="block text-[10px] text-stone-400">Titular de la cuenta:</label>
                <input id="newSatOwner" type="text" placeholder="Ej. Comunidad de Regantes Retiro" class="w-full px-2.5 py-1.5 rounded-lg bg-stone-900 border border-stone-700 text-white text-xs focus:border-teal-400 focus:outline-none"></div>
              <div><label class="block text-[10px] text-stone-400">Nombre de la cuenca:</label>
                <input id="newSatBasin" type="text" placeholder="Ej. Cuenca Río Perquilauquén" class="w-full px-2.5 py-1.5 rounded-lg bg-stone-900 border border-stone-700 text-white text-xs focus:border-teal-400 focus:outline-none"></div>
              <div><label class="block text-[10px] text-stone-400">Río principal:</label>
                <input id="newSatRiver" type="text" placeholder="Ej. Río Perquilauquén" class="w-full px-2.5 py-1.5 rounded-lg bg-stone-900 border border-stone-700 text-white text-xs focus:border-teal-400 focus:outline-none"></div>
              <div><label class="block text-[10px] text-stone-400">Región / comunas:</label>
                <input id="newSatRegion" type="text" placeholder="Ej. San Carlos, Ñuble" class="w-full px-2.5 py-1.5 rounded-lg bg-stone-900 border border-stone-700 text-white text-xs focus:border-teal-400 focus:outline-none"></div>
              <div><label class="block text-[10px] text-stone-400">Superficie estimada (ha):</label>
                <input id="newSatArea" type="number" step="1" placeholder="Ej. 80000" class="w-full px-2.5 py-1.5 rounded-lg bg-stone-900 border border-stone-700 text-white text-xs focus:border-teal-400 focus:outline-none"></div>
              <div><label class="block text-[10px] text-stone-400">Ubicación de cuenca (preset o Lat/Lng):</label>
                <select id="newSatPreset" onchange="(function(v){if(!v)return;const[la,lo,rg]=v.split('|');const a=document.getElementById('newSatLat'),b=document.getElementById('newSatLng'),r=document.getElementById('newSatRegion');if(a)a.value=la;if(b)b.value=lo;if(r&&!r.value)r.value=rg;})(this.value)" class="w-full px-2.5 py-1.5 rounded-lg bg-stone-900 border border-stone-700 text-white text-xs focus:border-teal-400 focus:outline-none">
                  <option value="">— Coordenadas manuales —</option>
                  <option value="-36.42|-71.95|San Carlos, Ñuble">Cuenca Río Perquilauquén (Ñuble)</option>
                  <option value="-34.58|-71.00|San Fernando, O'Higgins">Cuenca Río Tinguiririca (Colchagua)</option>
                  <option value="-32.79|-70.72|San Felipe, Valparaíso">Cuenca Río Aconcagua (Valparaíso)</option>
                  <option value="-37.47|-72.35|Los Ángeles, Biobío">Cuenca Río Laja / Biobío</option>
                  <option value="-40.57|-73.13|Osorno, Los Lagos">Cuenca Río Rahue (Los Lagos)</option>
                </select></div>
              <div class="grid grid-cols-2 gap-1.5">
                <div><label class="block text-[10px] text-stone-400">Latitud:</label>
                  <input id="newSatLat" type="number" step="0.001" placeholder="-36.42" class="w-full px-2 py-1.5 rounded-lg bg-stone-900 border border-stone-700 text-white text-xs focus:border-teal-400 focus:outline-none"></div>
                <div><label class="block text-[10px] text-stone-400">Longitud:</label>
                  <input id="newSatLng" type="number" step="0.001" placeholder="-71.95" class="w-full px-2 py-1.5 rounded-lg bg-stone-900 border border-stone-700 text-white text-xs focus:border-teal-400 focus:outline-none"></div>
              </div>
              <div><label class="block text-[10px] text-stone-400">Vincular a un gemelo digital (opcional):</label>
                <select id="newSatGemelo" class="w-full px-2.5 py-1.5 rounded-lg bg-stone-900 border border-stone-700 text-white text-xs focus:border-teal-400 focus:outline-none"><option value="">— Sin vincular —</option>${gemOptions}</select></div>
            </div>
            <div class="flex items-center justify-end gap-2 pt-2">
              <button type="button" onclick="window.farmProfileManager.closeSatCreateForm()" class="px-3 py-1.5 rounded-xl bg-stone-800 text-stone-300 text-xs font-mono">Cancelar</button>
              <button type="button" onclick="window.farmProfileManager.submitNewSatAccount()" class="px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-mono text-xs font-bold transition-all shadow">Crear cuenta ➔</button>
            </div>
          </div>

          <div class="pt-2 text-[10px] font-mono text-stone-400 flex items-center justify-between border-t border-sky-600/20">
            <span>Esc o Espacio para entrar con la cuenta activa</span>
            <a href="http://localhost:7777/gemelo/" class="text-amber-400 hover:text-amber-300 no-underline">Ir a xGemeloDigital ↗</a>
          </div>
        </div>`;
    }

    openSatCreateForm() {
      const f = document.getElementById('splashCreateSatForm');
      if (f) { f.classList.remove('hidden'); document.getElementById('newSatOwner')?.focus(); }
    }
    closeSatCreateForm() {
      const f = document.getElementById('splashCreateSatForm');
      if (f) f.classList.add('hidden');
    }
    submitNewSatAccount() {
      const val = (id) => document.getElementById(id)?.value?.trim() || '';
      const acc = this.createSatAccount({
        ownerName: val('newSatOwner') || 'Nuevo Titular',
        basinName: val('newSatBasin') || 'Nueva Cuenca',
        river: val('newSatRiver'),
        region: val('newSatRegion'),
        areaHa: val('newSatArea'),
        lat: val('newSatLat'),
        lng: val('newSatLng'),
        gemeloId: val('newSatGemelo')
      });
      this.selectAndEnterSatAccount(acc.id);
    }

    openCreateForm() {
      const f = document.getElementById('splashCreateFarmForm');
      if (f) {
        f.classList.remove('hidden');
        document.getElementById('newFarmUserName')?.focus();
      }
    }

    closeCreateForm() {
      const f = document.getElementById('splashCreateFarmForm');
      if (f) f.classList.add('hidden');
    }

    submitNewFarm() {
      const userName = document.getElementById('newFarmUserName')?.value?.trim() || 'Nuevo Agricultor';
      const farmName = document.getElementById('newFarmName')?.value?.trim() || 'Nuevo Predio';
      const location = document.getElementById('newFarmLocation')?.value?.trim() || 'Maule, Chile';
      const areaHa = document.getElementById('newFarmAreaHa')?.value || 10;

      const profile = this.createProfile({ userName, farmName, location, areaHa });
      this.selectAndEnterProfile(profile.id);
    }

    selectAndEnterProfile(profileId) {
      this.setActiveProfile(profileId);
      if (typeof window.dismissAlchemicalSplash === 'function') {
        window.dismissAlchemicalSplash();
      }
    }

    openProfileSelectorDirect() {
      if (typeof window.openAlchemicalSplash === 'function') window.openAlchemicalSplash();
    }
  }

  window.FarmProfileManager = FarmProfileManager;
  window.farmProfileManager = new FarmProfileManager();

  // Inicializador del Portal de Acceso Alquímico & Deep-Linking por URL del Hub
  window.initAlchemicalSplashAndRouting = function() {
    let splashOpen = false;
    const splashEl = document.getElementById('alchemicalAppSplash');
    if (!splashEl) return;

    if (window.farmProfileManager) {
      window.farmProfileManager.renderSplashConsole();
      window.farmProfileManager.updateHeaderUI(window.farmProfileManager.getActiveProfile());
    }

    // Cierre/apertura reutilizables (sin cerrojo de un solo uso: el splash puede reabrirse sin quedar pegado)
    function dismissSplash() {
      if (!splashEl) return;
      document.documentElement.classList.add('skip-splash');
      splashEl.style.opacity = '0';
      splashEl.style.pointerEvents = 'none';
      splashEl.style.display = 'none';
      splashOpen = false;
    }

    function openSplash() {
      if (!splashEl) return;
      document.documentElement.classList.remove('skip-splash');
      if (window.farmProfileManager) window.farmProfileManager.renderSplashConsole();
      splashEl.style.display = 'flex';
      splashEl.style.pointerEvents = 'auto';
      splashEl.style.opacity = '1';
      splashOpen = true;
    }

    window.dismissAlchemicalSplash = dismissSplash;
    window.openAlchemicalSplash = openSplash;

    window.openCuencaDirectFromSplash = function() {
      dismissSplash();
      setTimeout(() => {
        if (typeof openCerroMap === 'function') {
          openCerroMap();
        } else if (typeof switchMasterView === 'function') {
          switchMasterView('territory', 'cerro');
        }
      }, 100);
    };

    const urlParams = new URLSearchParams(window.location.search);
    const rawHash = window.location.hash.replace('#', '');
    const cleanHash = rawHash.split('?')[0].toLowerCase();
    const targetMode = urlParams.get('mode') || urlParams.get('view') || (urlParams.get('hindcast') ? 'territory' : null);

    if (urlParams.get('hindcast')) {
      window.__bootPhase = false;
      dismissSplash();
    }

    if (!rawHash && !targetMode) {
      // Arranque en frío: el Árbol Alquímico es la consola de carga/selección de predio.
      // Durante el arranque, las navegaciones internas automáticas no deben cerrarlo.
      window.__bootPhase = true;
      setTimeout(function() { window.__bootPhase = false; }, 1500);
      openSplash();
    } else if (rawHash) {
      dismissSplash();
      setTimeout(() => {
        if (typeof handleRouteHash === 'function') {
          handleRouteHash();
        }
      }, 60);
    } else if (targetMode) {
      dismissSplash();
      setTimeout(() => {
        if (targetMode === 'map' || targetMode === 'cuenca' || targetMode === 'cuenca_map' || targetMode === 'cuenca-gis' || targetMode === 'territory') {
          if (typeof openCerroMap === 'function') openCerroMap();
          else if (typeof switchMasterView === 'function') switchMasterView('territory', 'cerro');
        } else if (targetMode === 'sim' || targetMode === 'cuenca-sim' || targetMode === 'cerro-sim') {
          if (typeof switchMasterView === 'function') switchMasterView('territory', 'cerro');
          if (typeof setCerroSubView === 'function') setCerroSubView('sim');
        } else if (targetMode === 'cerro') {
          if (typeof openCerroMap === 'function') openCerroMap();
        } else if (typeof switchMasterView === 'function' && ['landing', 'dashboard', 'panal', 'telemetry', 'docs', 'cuaderno', 'juegos', 'galpon', 'invernadero', 'establo', 'incursion', 'cerro', 'mesa', 'territory'].includes(targetMode)) {
          switchMasterView(targetMode);
        }
      }, 150);
    }

    window.addEventListener('hashchange', function() {
      const h = window.location.hash.replace('#', '');
      if (h) dismissSplash();
    });

    window.addEventListener('keydown', function(e) {
      if (e.key === 'Escape' || e.key === ' ' || e.code === 'Space') {
        if (splashOpen) {
          dismissSplash();
        }
      }
    });
  };

  window.openComparativeStatusModal = function() {
    if (typeof switchMasterView === 'function') switchMasterView('docs');
    if (typeof switchDocsTab === 'function') switchDocsTab('docs-dossier');
    setTimeout(() => {
      const iframe = document.getElementById('iframeDossier');
      if (iframe && iframe.contentWindow) {
        iframe.contentWindow.postMessage({ action: 'openComparativeModal' }, '*');
      }
      const modalIframe = document.getElementById('iframeDossierModal');
      if (modalIframe && modalIframe.contentWindow) {
        modalIframe.contentWindow.postMessage({ action: 'openComparativeModal' }, '*');
      }
    }, 150);
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', window.initAlchemicalSplashAndRouting);
  } else {
    window.initAlchemicalSplashAndRouting();
  }

})(window);
