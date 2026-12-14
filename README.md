# 5E-Test · Cascarón Interactivo de Exhibición (Quinto Elemento)

> **Modo Demo Estático (Sin Infraestructura Privada):** Esta versión está pensada para mostrar en **GitHub Pages** la experiencia visual, flujos de navegación, visor satelital 2D (Leaflet + Canvas 60 FPS), hindcasts y documentación científica de **5E Quinto Elemento** sobre la **Cuenca Base Maule Sur (122.070 ha · Fundo Meniel)**.

## Qué incluye 5E-Test
- Interfaz completa de 2 Niveles (Dashboard SaaS + Visor Satelital).
- Mapas y capas precalculadas (Rothermel 2D, Saint-Venant 2D, D8, H3, Corredores Theobald, Hindcasts Santa Juana / Viña del Mar / Licantén / Longaví / Ancoa).
- Simulador de escenarios con **tablas precalculadas** (`fixtures/`).
- Trilogía de Papers Científicos (HTML imprimibles con KaTeX), Atlas Científico (25 figuras a 300 DPI) y Laboratorio R.

## Qué NO está incluido por protección de Propiedad Intelectual
- Motores biofísicos propietarios (`js/engines/`).
- Servidor backend (`server.cjs`), autenticación real o creación de nuevas cuencas/predios.
- Pipelines Python de ingesta satélite/DEM ni Gemelo Digital 3D (`xGemeloDigital`).

## Publicar en GitHub Pages
1. Crea un repositorio en GitHub llamado `5E-Test`.
2. Sube el contenido de esta carpeta (`git init && git add . && git commit -m "feat: 5E-Test static shell" && git push`).
3. En GitHub: **Settings → Pages → Source: Deploy from a branch → `main` / `/(root)`**.
