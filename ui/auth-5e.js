/**
 * 5E-Test — Control de Acceso Demo Estático (auth-5e.js)
 * -----------------------------------------------------------------------------
 * Reemplaza scrypt/usuarios reales con un acceso de demostración sin credenciales.
 * Bloquea cualquier creación de nuevas cuencas y habilita solo la Cuenca Base.
 */
(function () {
  'use strict';
  if (window.AGRITWIN_PRODUCT !== 'satelite') return;

  const DEMO_KEY = 'e5_test_entered_v1';
  const DEMO_USER = {
    id: 'usr_demo_5e_test',
    email: 'demo@5e-test.local',
    name: 'Visitante 5E-Test',
    role: 'cliente',
    basinId: 'cuenca-maule-sur'
  };

  function showDemoGate(onEnter) {
    document.documentElement.setAttribute('data-5e-stage', 'auth');
    let ov = document.getElementById('e5AuthOverlay');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'e5AuthOverlay';
      ov.style.cssText = 'position:fixed;inset:0;z-index:20000;background:var(--e5-bg,#0c0c0e);color:var(--e5-text,#f8fafc);display:flex;align-items:center;justify-content:center;padding:20px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;';
      document.body.appendChild(ov);
    }
    ov.innerHTML = `
      <div style="width:100%;max-width:460px;background:var(--e5-panel,#141519);border:1px solid var(--e5-border,rgba(255,255,255,0.12));border-radius:12px;padding:26px;display:flex;flex-direction:column;gap:16px;">
        <div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span style="font-size:18px;">🛰️</span>
            <b style="font-size:15.5px;letter-spacing:0.4px;">5E-TEST · QUINTO ELEMENTO</b>
            <span class="e5-pill e5-mono" style="color:var(--e5-accent);">DEMO ESTÁTICO</span>
          </div>
          <p style="margin:8px 0 0;font-size:12.5px;color:var(--e5-muted,#a1a1aa);line-height:1.55;">
            Cascarón interactivo de exhibición pública sobre la <b>Cuenca Base Maule Sur (122.070 ha · Fundo Meniel)</b>.
          </p>
        </div>
        <div style="padding:12px;border-radius:8px;border:1px solid var(--e5-border);background:var(--e5-bg,#0c0c0e);font-size:11.5px;color:var(--e5-muted);line-height:1.5;">
          <div>✅ <b>Habilitado:</b> UI completa, Visor Satelital Leaflet + 60 FPS, escenarios precalculados, hindcasts dNBR/SAR, calicatas base y los 3 Papers Científicos.</div>
          <div style="margin-top:6px;">🔒 <b>Deshabilitado en 5E-Test:</b> motores matemáticos privados, creación de nuevos predios/cuencas, pipelines Python y Gemelo 3D.</div>
        </div>
        <button type="button" id="e5TestEnterBtn" class="e5-btn e5-btn-primary" style="justify-content:center;padding:10px 14px;font-size:13px;">
          Entrar al Cascarón 5E-Test →
        </button>
      </div>`;
    document.getElementById('e5TestEnterBtn')?.addEventListener('click', () => {
      try { sessionStorage.setItem(DEMO_KEY, '1'); } catch (e) {}
      ov.remove();
      onEnter(DEMO_USER);
    });
  }

  window.E5Auth = {
    getUser: () => DEMO_USER,
    isAdmin: () => false,
    canAccessSoil: (acc) => Boolean(acc && (acc.id === 'cuenca-maule-sur' || acc.isReference)),
    requireAuth(cb) {
      let entered = true;
      try { entered = sessionStorage.getItem(DEMO_KEY) !== '0'; } catch (e) {}
      if (entered) {
        document.documentElement.setAttribute('data-5e-stage', 'app');
        cb(DEMO_USER);
      } else {
        showDemoGate((u) => {
          document.documentElement.setAttribute('data-5e-stage', 'app');
          cb(u);
        });
      }
    },
    logout() {
      try { sessionStorage.setItem(DEMO_KEY, '0'); } catch (e) {}
      window.location.reload();
    }
  };
})();
