# Mapa de Calor de Seguridad — Nuevo León

Mapa interactivo de incidencia delictiva **por municipio** en Nuevo León (México), con datos oficiales del SESNSP.

**URL en vivo (GitHub Pages):** https://remasterzerouvm.github.io/mapa-seguridad-nl/

## Qué incluye

- Mapa de calor y vista coroplética (verde → rojo) de los **51 municipios**
- Periodos: **últimos 12 meses (dic 2025 – nov 2026)** y **año 2025**
- Filtro por tipo de delito (carpetas de investigación del fuero común)
- Ranking buscable de más seguro a más inseguro (o al revés)
- Zoom rápido a todo Nuevo León y a la Zona Metropolitana de Monterrey
- Panel de detalle con comparación entre periodos
- UI en español mexicano, usable en móvil y escritorio

## Datos

| Archivo | Contenido |
|---|---|
| `data/municipios_nl_incidencia.json` | Conteos absolutos SESNSP por municipio, dos periodos, desglose por tipo de delito, coordenadas interiores, percentil y ranking |
| `data/municipios_nl.geojson` | Polígonos municipales (datamx.io), emparejados 51/51 por `clave_municipio` / `CVEGEO` |

### Fuentes

- **SESNSP** — Datos abiertos de incidencia delictiva (corte noviembre 2026):  
  https://www.gob.mx/sesnsp/acciones-y-programas/datos-abiertos-de-incidencia-delictiva
- **Geometría municipal** — Mapas de Nuevo León (Optimizados), datamx.io:  
  https://www.datamx.io/dataset/mapas-de-nuevo-leon-optimizados

### Metodología (resumen)

- Se filtró la entidad Nuevo León (`Clave_Ent == 19`) y se sumaron carpetas de investigación del fuero común.
- **2025:** enero–diciembre 2025 → **76,585** carpetas en 51 municipios.
- **Últimos 12 meses:** diciembre 2025 + enero–noviembre 2026 → **80,930** carpetas.
- Las cifras son **conteos absolutos**, no tasas por habitante.
- El nivel público descargable oficial es **municipal**, no por colonia. Este proyecto **no inventa** datos por colonia.

## Cómo publicarlo en GitHub Pages

1. Activa **Settings → Pages**.
2. Fuente: **GitHub Actions** (el workflow `.github/workflows/pages.yml` despliega el sitio estático desde la raíz), **o** rama `main` / carpeta `/ (root)`.
3. La app usa rutas relativas (`css/`, `js/`, `data/`), válidas bajo  
   `https://remasterzerouvm.github.io/mapa-seguridad-nl/`.

## Desarrollo local

```bash
# Desde la raíz del repositorio
python3 -m http.server 8080
# Abrir http://127.0.0.1:8080/
```

No requiere build ni dependencias de Node: HTML, CSS y JavaScript estáticos + Leaflet / Leaflet.heat por CDN.

## Limitaciones

- No hay ranking oficial público por colonia en los archivos abiertos usados.
- Solo se cuentan delitos denunciados (carpetas).
- Municipios con más población o actividad pueden concentrar más carpetas sin implicar una tasa per cápita más alta.
