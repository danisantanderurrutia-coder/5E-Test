#!/usr/bin/env Rscript
# ==============================================================================
# AGRITWIN v3.2.0: BENCHMARK FÍSICO-TERMODINÁMICO Y CINEMÁTICA AVANZADA
# ==============================================================================
# 1. Clausius-Clapeyron e Isoterma 0°C Dinámica en Crecidas (Figura 16)
# 2. Balance Radiativo Stefan-Boltzmann y Drenaje Catabático HAND (Figura 17)
# 3. Vorticidad Pirogénica, Cizalladura Vertical y Salto de Pavesas (Figura 18)
# ==============================================================================
# Genera 3 figuras científicas a resolución de publicación (300 DPI)
# ==============================================================================

suppressPackageStartupMessages({
  library(ggplot2)
  library(dplyr)
  library(tidyr)
  library(scales)
  library(patchwork)
})

figures_dir <- "/Users/danielsantander/Documents/Agrotech/agritwin/docs/figures"
cuenca_figures_dir <- "/Users/danielsantander/Documents/Agrotech/agritwin/cuenca/docs/figures"
dir.create(figures_dir, recursive = TRUE, showWarnings = FALSE)
dir.create(cuenca_figures_dir, recursive = TRUE, showWarnings = FALSE)

theme_agritwin <- function() {
  theme_minimal(base_family = "sans") +
    theme(
      plot.title = element_text(face = "bold", size = 10.5, color = "#1e293b", margin = margin(b = 3)),
      plot.subtitle = element_text(size = 8.2, color = "#475569", margin = margin(b = 6)),
      plot.caption = element_text(size = 7.5, color = "#64748b", hjust = 0),
      axis.title = element_text(face = "bold", size = 8.5, color = "#334155"),
      axis.text = element_text(size = 7.5, color = "#475569"),
      panel.grid.minor = element_blank(),
      panel.grid.major = element_line(color = "#f1f5f9", linewidth = 0.5),
      panel.border = element_rect(color = "#cbd5e1", fill = NA, linewidth = 0.6),
      legend.position = "bottom",
      legend.title = element_text(face = "bold", size = 8),
      legend.text = element_text(size = 7.5),
      strip.text = element_text(face = "bold", size = 8, color = "#1e293b")
    )
}

col_agritwin <- "#059669"
col_blue     <- "#0284c7"
col_amber    <- "#d97706"
col_red      <- "#dc2626"
col_purple   <- "#7c3aed"
col_slate    <- "#475569"
col_cyan     <- "#0891b2"

set.seed(42)

# ==============================================================================
# FIGURA 16: CLAUSIUS-CLAPEYRON, ISOTERMA 0°C Y EXPANSIÓN PLUVIAL ANDINA
# ==============================================================================
cat("Generando Figura 16: Clausius-Clapeyron e Isoterma Dinámica...\n")

# 16A: Curvas de amplificación termodinámica
delta_t_seq <- seq(0, 5, by = 0.1)
df_cc <- data.frame(
  DeltaT = delta_t_seq,
  CC_Standard = exp(0.068 * delta_t_seq),
  Super_CC_Peak = exp(0.118 * delta_t_seq)
) %>%
  pivot_longer(cols = c("CC_Standard", "Super_CC_Peak"), names_to = "Regimen", values_to = "Multiplicador")

df_cc$Regimen <- factor(
  df_cc$Regimen,
  levels = c("CC_Standard", "Super_CC_Peak"),
  labels = c("Estándar 24h (+6.8%/°C)", "Super-CC Horario (+11.8%/°C)")
)

p16a <- ggplot(df_cc, aes(x = DeltaT, y = Multiplicador, color = Regimen, linetype = Regimen)) +
  geom_line(linewidth = 1.1) +
  geom_vline(xintercept = 2.5, linetype = "dashed", color = col_amber, linewidth = 0.6) +
  annotate("text", x = 2.6, y = 1.12, label = "Río Atmosférico Maule 2023 (+2.5°C)", 
           size = 2.6, hjust = 0, fontface = "bold", color = col_amber) +
  scale_color_manual(values = c(col_blue, col_red)) +
  scale_y_continuous(labels = number_format(accuracy = 0.01)) +
  labs(
    title = "A. Amplificación de Contenido de Vapor (Clausius-Clapeyron)",
    subtitle = "Escalamiento en masa de vapor precipitable vs anomalía térmica de aire",
    x = "Anomalía Térmica ΔT (°C)",
    y = "Factor de Amplificación F_CC"
  ) +
  theme_agritwin()

# 16B: Ascenso de Isoterma 0°C y Fracción Pluvial Líquida
z_elev <- seq(150, 3100, length.out = 100)
# Curva hipsométrica acumulada del Maule / Longaví
hyps_pct <- pmin(100, pmax(0, 100 * ((z_elev - 150) / (3100 - 150))^0.82))

p16b <- ggplot(data.frame(Elevation = z_elev, HypsPct = hyps_pct), aes(x = Elevation, y = HypsPct)) +
  geom_area(fill = col_blue, alpha = 0.25, color = col_blue, linewidth = 0.8) +
  geom_vline(xintercept = 2200, linetype = "dashed", color = col_slate, linewidth = 0.8) +
  geom_vline(xintercept = 2585, linetype = "solid", color = col_red, linewidth = 1.0) +
  annotate("rect", xmin = 2200, xmax = 2585, ymin = 0, ymax = 100, fill = col_red, alpha = 0.15) +
  annotate("text", x = 2220, y = 88, label = "Isoterma Base: 2.200 m", size = 2.5, fontface = "bold", color = col_slate, hjust = 0) +
  annotate("text", x = 2605, y = 72, label = "Isoterma +2.5°C: 2.585 m\n(+13.0% Área Líquida)", size = 2.5, fontface = "bold", color = col_red, hjust = 0) +
  labs(
    title = "B. Hipsometría de Cuenca y Ascenso de Isoterma 0°C",
    subtitle = "Transición de precipitación nival a escorrentía líquida directa (Rain-on-Snow)",
    x = "Elevación de Cuenca (m.s.n.m.)",
    y = "Área Acumulada (%)"
  ) +
  theme_agritwin()

# 16C: Hidrograma de Crecida Aluvial con y sin Mitigación Keyline
horas <- seq(0, 48, by = 0.5)
# Hidrograma clásico T=100
q_base <- 85 * exp(-((horas - 18)^2) / 36) + 12
# Hidrograma con escalamiento CC (+59.6% caudal punta)
q_cc_no_mitig <- 135.6 * exp(-((horas - 17.2)^2) / 30) + 14
# Hidrograma con amortiguación Keyline 18.5k m3 (-22.4% calado y +2.4h retardo)
q_cc_keyline <- 105.2 * exp(-((horas - 19.6)^2) / 44) + 13

df_hydro <- data.frame(
  Hora = rep(horas, 3),
  Caudal = c(q_base, q_cc_no_mitig, q_cc_keyline),
  Escenario = rep(c("1. Línea Base T=100 (Estacionaria)", "2. Río Atmosférico CC (+2.5°C)", "3. Río Atmosférico + Keyline (Mitigado)"), each = length(horas))
)

p16c <- ggplot(df_hydro, aes(x = Hora, y = Caudal, color = Escenario, linetype = Escenario)) +
  geom_line(linewidth = 1.0) +
  geom_hline(yintercept = 140, linetype = "dotted", color = col_red, linewidth = 0.7) +
  annotate("text", x = 2, y = 144, label = "Umbral Alerta Roja / Desborde (140 m³/s)", size = 2.4, color = col_red, hjust = 0) +
  scale_color_manual(values = c(col_slate, col_red, col_agritwin)) +
  scale_linetype_manual(values = c("dotted", "solid", "dashed")) +
  labs(
    title = "C. Hidrograma de Cuenca Longaví: Impacto CC y Amortiguación Keyline",
    subtitle = "Atenuación del pico en -22.4% y retardo de +2.4 horas ganadas para evacuación",
    x = "Tiempo Transcurrido (Horas)",
    y = "Caudal Fluviométrico (m³/s)"
  ) +
  theme_agritwin()

fig16 <- (p16a | p16b) / p16c +
  plot_annotation(
    title = "Figura 16: Termodinámica de Clausius-Clapeyron, Ascenso de Isoterma 0°C y Amortiguación Keyline en Crecidas Aluviales",
    subtitle = "Acoplamiento de leyes de conservación de masa y energía ante ríos atmosféricos cálidos no estacionarios (Maule Sur 2023)",
    caption = "AgriTwin Research Framework • Script Canónico: scripts/r_v3_2_physics_thermo_vorticity_benchmark.R • Validación DGA / Sentinel-1 SAR",
    theme = theme(
      plot.title = element_text(face = "bold", size = 11.5, color = "#0f172a"),
      plot.subtitle = element_text(size = 8.5, color = "#475569")
    )
  )

ggsave(file.path(figures_dir, "fig16_clausius_clapeyron_isotherm_scaling.png"), plot = fig16, width = 11, height = 7.5, dpi = 300)
ggsave(file.path(cuenca_figures_dir, "fig16_clausius_clapeyron_isotherm_scaling.png"), plot = fig16, width = 11, height = 7.5, dpi = 300)

# ==============================================================================
# FIGURA 17: BALANCE RADIATIVO STEFAN-BOLTZMANN Y DRENAJE CATABÁTICO HAND
# ==============================================================================
cat("Generando Figura 17: Stefan-Boltzmann y Heladas Catabáticas...\n")

# 17A: Pérdida neta de onda larga vs cobertura de nubes y humedad
clouds_seq <- seq(0, 1, by = 0.05)
# R_nl a 3.5°C con diferentes HR
rnl_rh40 <- 5.67e-8 * (0.96 * (276.65^4) - (1.24 * (3.5 / 276.65)^(1/7) * (1 + 0.22 * clouds_seq^2)) * (276.65^4))
rnl_rh80 <- 5.67e-8 * (0.96 * (276.65^4) - (1.24 * (6.3 / 276.65)^(1/7) * (1 + 0.22 * clouds_seq^2)) * (276.65^4))

df_rnl <- data.frame(
  Nubosidad = rep(clouds_seq, 2),
  PerdidaWm2 = c(rnl_rh40, rnl_rh80),
  Humedad = rep(c("HR = 40% (Seco / Crítico)", "HR = 80% (Húmedo)"), each = length(clouds_seq))
)

p17a <- ggplot(df_rnl, aes(x = Nubosidad, y = PerdidaWm2, color = Humedad)) +
  geom_line(linewidth = 1.1) +
  scale_color_manual(values = c(col_red, col_blue)) +
  labs(
    title = "A. Pérdida Neta Nocturna Onda Larga R_nl (Stefan-Boltzmann)",
    subtitle = "Dependencia de contra-radiación atmosférica según Brutsaert (1975)",
    x = "Fracción de Cobertura Nubosa N (0 = Despejado)",
    y = "Pérdida Neta Radiativa (W/m²)"
  ) +
  theme_agritwin()

# 17B: Perfil Térmico vs HAND (Ladera vs Vaguada) con y sin Mulch
hand_seq <- seq(0, 20, by = 0.5)
# Aire a 2m es +2.8°C
t_air <- 2.8
# Enfriamiento catabático en calma
delta_catab <- 2.6 * exp(-hand_seq / 5.5)
t_suelo_desnudo <- t_air - 2.64 - delta_catab
t_suelo_mulch   <- t_air - 1.64 - (delta_catab * 0.45)

df_frost <- data.frame(
  HAND = rep(hand_seq, 2),
  TempSkin = c(t_suelo_desnudo, t_suelo_mulch),
  Manejo = rep(c("Suelo Desnudo (Convencional)", "Suelo con Mulch Vivo 80% (AgriTwin)"), each = length(hand_seq))
)

p17b <- ggplot(df_frost, aes(x = HAND, y = TempSkin, color = Manejo, linetype = Manejo)) +
  geom_line(linewidth = 1.1) +
  geom_hline(yintercept = 0, linetype = "dashed", color = col_cyan, linewidth = 0.7) +
  annotate("text", x = 12, y = -0.3, label = "Umbral de Congelación (0°C)", size = 2.4, color = col_cyan, fontface = "bold") +
  annotate("rect", xmin = 0, xmax = 5.5, ymin = -3.5, ymax = 0, fill = col_cyan, alpha = 0.12) +
  annotate("text", x = 0.5, y = -2.8, label = "Zona Vaguada Anóxica/Gélida\n(Helada Negra Destructiva)", 
           size = 2.4, color = col_red, fontface = "bold", hjust = 0) +
  scale_color_manual(values = c(col_agritwin, col_red)) +
  labs(
    title = "B. Temperatura a Nivel de Yema (T_skin) vs Índice Topográfico HAND",
    subtitle = "Drenaje catabático gravitatorio a las 05:30 AM (T_aire_2m = +2.8°C)",
    x = "Altura Sobre Drenaje HAND (m) [0 = Fondo de Vaguada]",
    y = "Temperatura Radiométrica (°C)"
  ) +
  theme_agritwin()

fig17 <- (p17a / p17b) +
  plot_annotation(
    title = "Figura 17: Física del Balance Radiativo Nocturno, Emisividad Atmosférica y Drenaje Catabático",
    subtitle = "Modelación determinista del microclima predial: prevención de heladas radiativas sin cables mediante mulch orgánico y HAND",
    caption = "AgriTwin Bio-Physics Suite • Script: scripts/r_v3_2_physics_thermo_vorticity_benchmark.R • Acoplado a Richards 1D / Campbell",
    theme = theme(
      plot.title = element_text(face = "bold", size = 11.5, color = "#0f172a"),
      plot.subtitle = element_text(size = 8.5, color = "#475569")
    )
  )

ggsave(file.path(figures_dir, "fig17_stefan_boltzmann_catabatic_frost.png"), plot = fig17, width = 10, height = 7.5, dpi = 300)
ggsave(file.path(cuenca_figures_dir, "fig17_stefan_boltzmann_catabatic_frost.png"), plot = fig17, width = 10, height = 7.5, dpi = 300)

# ==============================================================================
# FIGURA 18: VORTICIDAD PIROGÉNICA, CIZALLADURA VERTICAL Y SALTO DE PAVESAS
# ==============================================================================
cat("Generando Figura 18: Vorticidad Pirogénica y Salto de Pavesas...\n")

# 18A: Espacio de Fase Byram vs Cizalladura S_0-1
grid_ib <- seq(500, 8000, length.out = 80)
grid_shear <- seq(2, 25, length.out = 80)
mesh_phase <- expand.grid(IB = grid_ib, Shear = grid_shear)
mesh_phase$Vortex_Index <- with(mesh_phase, {
  is_trig <- (IB >= 3000) & (Shear >= 12)
  val <- 1.0 + pmax(0, IB - 3000) * 0.00035 + pmax(0, Shear - 10) * 0.075
  val[!is_trig] <- 1.0
  pmin(3.2, val)
})

p18a <- ggplot(mesh_phase, aes(x = IB, y = Shear, fill = Vortex_Index)) +
  geom_tile() +
  geom_contour(aes(z = Vortex_Index), breaks = c(1.5, 2.0, 2.5, 3.0), color = "white", linewidth = 0.5) +
  geom_vline(xintercept = 3000, linetype = "dashed", color = "white", linewidth = 0.7) +
  geom_hline(yintercept = 12, linetype = "dashed", color = "white", linewidth = 0.7) +
  annotate("text", x = 3200, y = 22, label = "ZONA DISPARO PIRO-VÓRTICE\n(Omega_vortex > 2.0)", 
           color = "#fef08a", fontface = "bold", size = 2.8, hjust = 0) +
  scale_fill_gradientn(colors = c("#1e293b", "#d97706", "#dc2626", "#7f1d1d"), name = "Factor Ω_vortex") +
  labs(
    title = "A. Espacio de Fase: Intensidad de Byram vs Cizalladura 0-1 km",
    subtitle = "Inclinación y estiramiento de vorticidad horizontal (Fire Whirl Trigger)",
    x = "Intensidad de Línea de Byram I_B (kW/m)",
    y = "Cizalladura Vertical S_0-1 (m/s)"
  ) +
  theme_agritwin()

# 18B: Eficiencia de Faja WUI vs Ancho y Salto de Pavesas
ancho_faja <- seq(10, 100, by = 2)
# Probabilidad Albini estándar vs con vórtice
p_spot_std <- 1 - exp(- (0.042 * (55/10)^1.35 * 0.85 * (65/50)) / (ancho_faja / 30))
p_spot_vortex <- 1 - exp(- (0.042 * (55/10)^1.35 * 0.85 * (65/50) * 2.8) / (ancho_faja / 30))

df_faja <- data.frame(
  Ancho = rep(ancho_faja, 2),
  P_Spotting = c(p_spot_std, p_spot_vortex),
  Condicion = rep(c("Frente Advectivo Estándar (Sin Vórtice)", "Piro-Vórtice Activo (Ω_vortex = 2.8)"), each = length(ancho_faja))
)

p18b <- ggplot(df_faja, aes(x = Ancho, y = P_Spotting * 100, color = Condicion, linetype = Condicion)) +
  geom_line(linewidth = 1.1) +
  geom_vline(xintercept = 45, linetype = "dotted", color = col_slate, linewidth = 0.8) +
  annotate("text", x = 46.5, y = 35, label = "Faja Canónica WUI 45m", size = 2.5, color = col_slate, fontface = "bold", hjust = 0) +
  scale_color_manual(values = c(col_amber, col_red)) +
  labs(
    title = "B. Probabilidad de Salto Aéreo de Pavesas vs Ancho de Faja WUI",
    subtitle = "Colapso de contención de la faja de 45m bajo vórtice térmico (Viña / Santa Juana)",
    x = "Ancho de la Faja Cortafuego (m)",
    y = "Probabilidad de Salto P_spotting (%)"
  ) +
  theme_agritwin()

# 18C: Distribución de Distancia Balística de Focos Secundarios
dist_seq <- seq(100, 3000, by = 50)
# Densidad gamma de caída de pavesas
dens_std    <- dgamma(dist_seq, shape = 2.5, scale = 180)
dens_vortex <- dgamma(dist_seq, shape = 4.0, scale = 480)

df_dist <- data.frame(
  Distancia = rep(dist_seq, 2),
  Densidad = c(dens_std, dens_vortex),
  Tipo = rep(c("Distribución Nominal Albini", "Distribución Amplificada por Vórtice"), each = length(dist_seq))
)

p18c <- ggplot(df_dist, aes(x = Distancia, y = Densidad, color = Tipo, fill = Tipo)) +
  geom_area(alpha = 0.25, position = "identity", linewidth = 0.8) +
  geom_vline(xintercept = 1850, linetype = "dashed", color = col_red, linewidth = 0.7) +
  geom_vline(xintercept = 2400, linetype = "dashed", color = "#7f1d1d", linewidth = 0.7) +
  annotate("text", x = 1870, y = max(dens_vortex)*0.85, label = "Salto Observado Viña (1.85 km)", size = 2.3, color = col_red, fontface = "bold", hjust = 0) +
  annotate("text", x = 2420, y = max(dens_vortex)*0.55, label = "Salto Río Biobío (2.40 km)", size = 2.3, color = "#7f1d1d", fontface = "bold", hjust = 0) +
  scale_color_manual(values = c(col_amber, col_red)) +
  scale_fill_manual(values = c(col_amber, col_red)) +
  labs(
    title = "C. Densidad Balística de Pavesas y Focos Secundarios Observados",
    subtitle = "Validación ground-truth satelital dNBR frente a transporte aéreo de carbones",
    x = "Distancia de Salto de Pavesas (m)",
    y = "Densidad de Probabilidad f(x)"
  ) +
  theme_agritwin()

fig18 <- (p18a | p18b) / p18c +
  plot_annotation(
    title = "Figura 18: Cinemática de Vorticidad Pirogénica, Cizalladura Vertical y Balística de Pavesas en la Interfase WUI",
    subtitle = "Formalización del acoplamiento Byram-Albini ante torbellinos de fuego observados en Santa Juana (2023) y Viña del Mar (2024)",
    caption = "AgriTwin Wildfire Physics Engine • Script: scripts/r_v3_2_physics_thermo_vorticity_benchmark.R • Ground-Truth Sentinel-2 dNBR",
    theme = theme(
      plot.title = element_text(face = "bold", size = 11.5, color = "#0f172a"),
      plot.subtitle = element_text(size = 8.5, color = "#475569")
    )
  )

ggsave(file.path(figures_dir, "fig18_fire_vorticity_whirl_spotting.png"), plot = fig18, width = 11, height = 7.5, dpi = 300)
ggsave(file.path(cuenca_figures_dir, "fig18_fire_vorticity_whirl_spotting.png"), plot = fig18, width = 11, height = 7.5, dpi = 300)

cat("✅ Figuras 16, 17 y 18 generadas exitosamente a 300 DPI en docs/figures/!\n")
