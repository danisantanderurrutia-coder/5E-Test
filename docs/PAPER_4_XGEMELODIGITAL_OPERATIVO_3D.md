# xGemeloDigital: Gemelo Digital Operativo 3D Intrapredial, Asimilación Federada y Control Biofísico en Tiempo Real

**Paper 4 — Compendio Técnico en Elaboración (`🚧 Borrador Vivo v0.1`) • Arquitectura Operativa Predial (`:7777`)**

> **Estado Editorial:** Documento en elaboración activa (`v0.1`). Formaliza la arquitectura, contratos y protocolos experimentales del gemelo operativo intrapredial **`xGemeloDigital` (`agritwin/`, puerto `:7777`)**, separado del visor satelital multiamenaza de cuenca **`5°E · Quinto Elemento` (`quinto-elemento/`, `:7778`, Paper 1)**.

---

* **Autor Principal & Investigador Responsable:** Daniel Santander Urrutia (AgroTech Lab Chile)
* **Correspondencia:** daniel@agritwin.cl • Región del Maule / Santiago, Chile
* **Producto & Puerto:** **`xGemeloDigital`** (`agritwin/predio/`, `:7777`) — Predio Ancla: **Fundo Meniel ($24.8\,\text{ha}$)** / **Living Lab Parral**
* **Deslinde con Paper 1:** La modelación satelital de cuenca ($122.070\,\text{ha}$, 4 Elementos, H3, D8, Piro-Vórtice WUI, Clausius-Clapeyron y núcleo MONICA de cuenca) reside en **Paper 1 (`5°E`, `:7778`)**; Papers 2 y 3 cubren hindcasts ciegos de megaincendios y megainundaciones.

---

## Estructura IMRAD (Borrador Vivo v0.1)

1. **Parte I: Introducción & Fundamento de la Separación `5°E (:7778)` ↔ `xGemeloDigital (:7777)`**
2. **Parte II: Arquitectura 3D PBR, Subsuelo `0–150 cm`, Sombra Digital, Contratos Tipados y `FedAvg`**
3. **Parte III: Módulos Operativos en Terreno y Hoja de Ruta Experimental TRL 7/8 *(En Elaboración)***
4. **Parte IV: Protocolo de Auditoría Continua (`VSD :7799` + Contratos `:7777 ↔ :7778`)**
5. **Parte V: Estado de Avance y Secciones Pendientes de Cierre Empírico**

---

## Parte I: Introducción y Principio Rector de Desacople

La plataforma original monolítica mezclaba en una sola interfaz la inteligencia satelital macro-meso de cuenca ($122.070\,\text{ha}$) con la administración cotidiana de un campo ($24.8\,\text{ha}$). La separación en dos mundos resuelve tres conflictos operacionales y epistemológicos críticos:

1. **Separación de Responsabilidades (`ADR-001` — Aislamiento de Sensores de Predio):** El agricultor consulta el contexto climático externo mirando hacia la cuenca (`5°E`, `:7778`), pero su gemelo operativo (`xGemeloDigital`, `:7777`) modela únicamente infraestructura física propia (`Predio → Satélite`, nunca contaminando la escena 3D con capas regionales crudas).
2. **Privacidad de Datos Productivos (Tenant vs. Common Core):** Los datos internos de rendimiento, fertilización, manejo animal PRV y consumo eléctrico pertenecen al propietario del fundo y no se exponen hacia nodos comunitarios o públicos (`5E-Test`).
3. **Resiliencia Rural Sin Dependencia de Nube:** `xGemeloDigital` opera en red local o estación de campo, sincronizándose asíncronamente con sensores IoT de borde (`SPIFFS/LittleFS WAL`) y consumiendo únicamente condiciones de borde desde `:7778` mediante contratos auditados (`scripts/audit_contracts_5e_7777_7778.py`).

---

## Parte II: Arquitectura y Metodología Intrapredial

### 2.1. Escena 3D PBR (`Three.js WebGL`), Reconfiguración 1–18 y Subsuelo `0–150 cm`
* **Embudo de Navegación Limpio:** `predio/acceso.html` → `predio/landing.html` → `predio/index.html` (visor 3D principal con materiales PBR, iluminación atmosférica y relieve predial).
* **Reconfiguración Espacial Fundo Meniel (`1–18`):** Mapeo de sectores productivos, invernadero, establo, zona agrovoltaica, incursión de restauración (`Zona 5`) y obras de agua (`tranque 18.500 m³` y trazados Keyline).
* **Estaciones Frontales + Corte Estratigráfico (`0–150 cm`):** Vinculación con la celda H3 más cercana y el solver **MONICA / Richards 1D** compartido para desplegar perfiles verticales de humedad ($\theta$), potencial mátrico ($\psi$) y temperatura de suelo sin poblar el espacio 3D con geometrías artificiales (`ADR-001`).
* **Modo Edición 2D (`✏️ Editar`) & Sincronización `AgriBus`:** Trazado y ajuste de polígonos, válvulas, cercos y zanjas sobre vista cenital con propagación controlada hacia el gemelo 3D y galería independiente en `agritwin/recursos.html`.

### 2.2. Puente Ecológico `xEcosystemMonitor` y Condiciones de Borde (`:7778 → :7777`)
El intercambio entre el simulador satelital de cuenca (`5°E`, `:7778`) y el gemelo operativo (`xGemeloDigital`, `:7777`) opera exclusivamente vía condiciones de contorno externas ($\partial\Omega$):
* **Entrada desde `5°E`:** Flujo esperado aguas arriba ($Q_{\text{cuenca}}$), ventana de helada katabática (`T_skin`), viento Puelche y amenaza de corredor pirogénico WUI para disparar protocolos preventivos (microaspersión antihelada, aspersión húmeda perimetral o corte de riego por anoxia).
* **Salida agregada (opcional / anónima):** Estado de reserva hidráulica de defensa comunitaria y disponibilidad de servidumbres cortafuego, preservando confidencialidad comercial.

### 2.3. Resiliencia IoT Rural (`SPIFFS WAL + EKF + drift_flag`) y Contratos Tipados Anti-Deriva
Para blindar el funcionamiento frente a cortes de conectividad celular/LoRaWAN y evitar corrupción silenciosa de esquemas (`schema drift`):
1. **Buffer Circular Flash (`SPIFFS/LittleFS WAL`):** Los nodos microcontrolados almacenan tramas cada $15\,\text{min}$ durante apagones rurales (probado hasta $48\,\text{h}$) y ejecutan replay en ráfaga sobre `spiffs-wal-shadow.cjs` reconciliando el estado con **Kalman Extendido (EKF)**:
   $$\hat{\mathbf{x}}_{k|k} = \hat{\mathbf{x}}_{k|k-1} + \mathbf{K}_k \left(\mathbf{z}_k - \mathbf{H}\hat{\mathbf{x}}_{k|k-1}\right)$$
2. **Detección de Fallas Mecánicas (`drift_flag`):** Cuando el residuo de innovación $|y_k| = |z_k - \mathbf{H}\hat{x}_k|$ supera el umbral físico ($\pm 12\%\,\text{VWC}$ por desprendimiento o bolsa de aire en la sonda), el monitor rechaza la observación manteniendo la sombra física continua.
3. **Contratos Tipados (`Sensor` / `HealthAlert`, patrón `NemoClaw-dairy`):** Todo paquete telemétrico o alerta productiva (riego, estrés o sanidad animal PRV) exige `schemaVersion`, rango físico válido, nivel de confianza (`confidenceScore`) y origen epistémico declarado (`Ley 10`).

### 2.4. Aprendizaje Federado Privado entre Predios (`FedAvg`) y Optimización con PPO Subrogado
Cuando cooperativas o asociaciones de canalistas desean mejorar sus modelos locales de prescripción (riego deficitario controlado o fertilización nitrogenada) sin entregar historiales privados de rendimiento ni costos a terceros, `xGemeloDigital` contempla la agregación mediante **Federated Averaging (`FedAvg`)**:
$$W_{t+1} = \sum_{k=1}^K \frac{n_k}{n} \left( W_t - \eta \sum_{b \in \mathcal{B}_k} \nabla \ell(W_t; b) \right)$$
Cada fundo entrena localmente sus parámetros sobre su propio servidor o nodo edge y comparte únicamente gradientes/pesos agregados ($W_{t+1}^k$), mientras la optimización en el navegador usa el agente **PPO** sobre el aproximador subrogado XGBoost de **MONICA** ($18\,\mu\text{s}$).

---

## Parte III: Módulos Operativos en Terreno *(En Elaboración)*

Los siguientes módulos conforman la frontera activa de desarrollo y experimentación en `xGemeloDigital`:
* **[En curso] Gestión Pecuaria & Pastoreo Racional Voisin (PRV):** Trazabilidad de lotes, rotación de potreros, peso y sanidad animal tipada (`HealthAlert`).
* **[En curso] Balance Agrovoltaico & Energía Off-Grid:** Seguimiento de generación solar ($2.4\,\text{kW}$ Living Lab), estado de bancos LiFePO4 reciclados y programación tarifaria de bombeo.
* **[Planificado] Integración de Cámaras & Dron (`xVisionyVuelo`):** Acoplamiento de vuelos fotogramétricos DEM submétricos y monitoreo visual perimetral en tiempo real.

---

## Parte IV: Gobernanza Visual (`VSD :7799`) y Sentinel de Contratos

Todo cambio sobre `agritwin/` y sus puentes hacia `quinto-elemento/` se audita en dos capas antes de cerrar cualquier iteración:
1. **AgriTwin VSD Standalone (`:7799`):** Verificación del puzle UI en los 5 Slots Canónicos (`Triaje L4`: `0 px / 80% 3D / 20% control mínimo`) y bus `AgriBus` con `0 bytes` en el bundle de producción.
2. **Sentinel Extremo-a-Extremo (`scripts/audit_contracts_5e_7777_7778.py`):** Comprobación automatizada de `0` desconexiones silenciosas y `0` *snapshot drift* entre `:7777` y `:7778`.

---

## Parte V: Hoja de Ruta Experimental TRL 7/8 *(Pendiente de Cierre en Paper 4 Final)*

1. Campaña de validación gravimétrica y dataloggers multinivel (`0–150 cm`) en **Fundo Meniel / Living Lab Parral (Rudi)**.
2. Contrastación empírica en vivo de ahorro energético (`kWh` bombeo valle) y turnos de riego con **PPO subrogado** frente a calendario fijo.
3. Piloto multi-predio de agregación federada **`FedAvg`** entre productores vecinos de la cooperativa sin exposición de datos crudos.

---
*Borrador Vivo v0.1 (En Elaboración) — Paper 4: `xGemeloDigital (:7777)` • Ecosistema AgroTech Chile (2026)*
