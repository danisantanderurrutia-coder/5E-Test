# Registro de Decisiones de Arquitectura (ADR) — AgriTwin

> Documento vivo. Cada decisión lleva número, fecha, estado y consecuencias, para poder revisarla o revertirla a futuro.

---

## ADR-001 · Aislamiento de Sensores de Predio (ASP)

- **Fecha:** 2026-11-22
- **Estado:** Aceptada (validada en AgriTwin VSD; pendiente de promoción a producción)
- **Origen:** Decisión del dueño del producto durante el cierre de la migración visual (Paso 2).

### Contexto
Conviven tres clases de "sensor" con alcance muy distinto, y mezclarlas en un mismo panel confunde qué es una medición del predio y qué es información de contexto:

1. Sondas del predio (KioT: `FDR-01…04`, `PIEZO-TQ`), físicas o simuladas como si fuesen reales.
2. Estaciones públicas (`INIA-RETIRO`, `DGA-LONGAVI`, `DMC-PARRAL`, `DGA-BULLILEO`).
3. Sensores virtuales de modelo (malla ZALF + MONICA, celdas N3 con perfil de 5 estratos).

### Decisión
El **dueño del predio entiende lo que está fuera de sus herramientas mirando el Visor Satelital**. El Gemelo 3D solo conoce lo que es suyo.

| Clase | Visor Satelital | Gemelo 3D |
| :--- | :--- | :--- |
| Sensores de predio | **Sí**, agrupados en un solo espacio ("Sensores de Predio · Fundo Meniel") | **Sí**, con gráfico de Calicata al clic |
| Estaciones públicas | Sí | **No** |
| Sensores virtuales (ZALF + MONICA) | Sí, como capa (módulo 3) | **No** |

**Regla de dirección:** la información fluye *predio → visor satelital*, nunca *cuenca → predio*.

### Reglas de implementación
- En el visor satelital los sensores de predio se muestran como **un único marcador agrupado** a zoom de cuenca y se expanden en sondas individuales al acercarse (zoom ≥ 14).
- Cada clase conserva su etiqueta de origen sin jerga (🟢 Red / Feed Real · 🧮 Simulación Física).
- Los sensores virtuales no se presentan como sondas: son capa informativa.
- Una sonda nueva que se agregue al backend en `sentinel_network.kiot_mesh` aparece automáticamente en ambos visores. Una estación pública nueva (`sentinel_network.public`) aparece solo en el satelital.

### Consecuencias
- Se retiraron del Gemelo 3D los botones sin efecto (Calicata, D8/Sol): la malla no se conecta al predio.
- La **Calicata** en el 3D es un gráfico, no una escena 3D. Varía según la sonda elegida porque se toma la celda N3 más cercana a cada sonda.
- Futuro: más sensores se incorporan en `kiot_mesh` (predio) o `public` (contexto) sin tocar la interfaz.

### Pendientes abiertos
- **Profundidades de los 5 estratos MONICA (Resuelto):** verificadas en `js/engines/richards-monica-engine.cjs` (`DEFAULT_LAYERS`): `0–10 cm`, `10–25 cm`, `25–50 cm`, `50–75 cm` y `75–100 cm`. Aplicadas tanto en el Visor Satelital (`m3`) como en el gráfico de Calicata del Gemelo 3D (`m1`).
- **`is_inside_meniel`:** las 187 celdas N3 salen marcadas como dentro del predio, pero 187 × 0,58 ha ≈ 108 ha, mucho más que las 24,8 ha del Fundo Meniel. El indicador no discrimina; hay que revisarlo en `tactical-surface-engine.cjs` antes de usarlo como filtro.
- **D8 / Insolación DEM:** no hay cálculo dinámico en el backend; solo existe su representación en el visor satelital.

---

## ADR-002 · Pestaña `📐 Keyline & Terreno` y Reorganización del Panel Derecho (Grid 2×3)

- **Fecha:** 2026-11-22
- **Estado:** Aceptada (implementada en AgriTwin VSD y sincronizada en `agritwin-app`)
- **Contexto:** La pestaña `#tab-sig` mezclaba tres dominios distintos (capas satelitales, topografía/suelo/Keyline y sensores), mientras que herramientas de terreno como CutSheetRX y Ficha de Suelo vivían escondidas en el flyout superior (`#cuencaHerramientasFlyout`).
- **Decisión:**
  1. Organizar la barra de pestañas de `#territorialSidebar` en un **grid de 2 columnas × 3 filas (6 pestañas sin scroll horizontal)**:
     - `🌦️ Tiempo & Hídrico` (`#tab-tiempo` — nombre original conservado)
     - `🛰️ Capas SIG & Satélite` (`#tab-sig` — cartografía base, 8 bandas Sentinel-1/2, cobertura LULC, catastro vecinal y Corredores Theobald)
     - `⚡ Riesgos Climáticos` (`#tab-riesgos` — 5 amenazas C2 + `m5` Helada HAND/Mulch, `m6` Piro-Vórtice WUI, `m7` Clausius-Clapeyron)
     - `💧 Agua & Tranques` (`#tab-recursos` — 18 tranques vecinales y gobernanza hídrica)
     - `📐 Keyline & Terreno` (`#tab-terreno` — nueva 5ª pestaña)
     - `📡 Sensores & Red` (`#tab-sensores` — 6ª pestaña de `m1` bajo ADR-001)
  2. **Extracción desde `#tab-sig` hacia `📐 Keyline & Terreno` (`#tab-terreno`):**
     - Tarjeta *Carbono Orgánico en Suelo (ISRIC SoilGrids 250m)*.
     - Bloque *Topografía & Relieve DEM* (Hipsometría, Curvas Keyline 2m, Sonda de Elevación/Napa e Ingesta DEM/Dron `.tif`).
     - Bloque *Herramientas de Geomorfología* (Transecto X-Y, Sedimentos, Pendiente 2.5D).
  3. **Redirección de módulos VSD hacia `📐 Keyline & Terreno` (`#terreno-staging-stack`):**
     - `m4` **CutSheetRX & Cubicación Keyline** (con selectores de pendiente `0.5–1.5%` y profundidad de zanja `35–65 cm`, cálculo real `POST /api/zalf/hexgrid` y sincronización `AgriBus` con el Gemelo 3D).
     - `m3` **Malla Hexagonal AMR (N2/N3) + Calicata 1D (`0–100 cm`)**.
     - `m8` **Landscope: Red de Flujo D8 & Insolación DEM**.
     - `m9a` **Ficha Edafológica 1-Clic (Akshay)** (mientras `m9b` Corredores Ecológicos permanece en `🛰️ Capas SIG & Satélite`).

---

## Plantilla para nuevas decisiones

```
## ADR-00N · Título
- Fecha:
- Estado: (Propuesta | Aceptada | Reemplazada por ADR-00X)
- Contexto:
- Decisión:
- Consecuencias:
- Pendientes abiertos:
```
