(() => {
  "use strict";

  const PERIOD_KEYS = {
    ultimos12: "últimos 12 meses (dic 2025 - nov 2026)",
    "2025": "2025 (enero-diciembre)",
  };

  const ZMM_CLAVES = new Set([
    19006, // Apodaca
    19009, // Cadereyta Jiménez
    19010, // El Carmen
    19012, // Ciénega de Flores
    19018, // García
    19019, // San Pedro Garza García
    19021, // General Escobedo
    19025, // General Zuazua
    19026, // Guadalupe
    19031, // Juárez
    19039, // Monterrey
    19041, // Pesquería
    19045, // Salinas Victoria
    19046, // San Nicolás de los Garza
    19047, // Hidalgo
    19048, // Santa Catarina
    19049, // Santiago
  ]);

  const NL_BOUNDS = [
    [23.1, -101.3],
    [27.85, -98.3],
  ];

  const state = {
    periodo: "ultimos12",
    modo: "heat",
    delito: "todos",
    ordenSeguroPrimero: true,
    selectedClave: null,
    theme: null,
  };

  const els = {
    delito: document.getElementById("delito"),
    ranking: document.getElementById("ranking"),
    buscar: document.getElementById("buscar"),
    rankingCaption: document.getElementById("ranking-caption"),
    detail: document.getElementById("detail"),
    detailBody: document.getElementById("detail-body"),
    detailClose: document.getElementById("detail-close"),
    sidebar: document.getElementById("sidebar"),
    drawerBackdrop: document.getElementById("drawer-backdrop"),
    btnDrawer: document.getElementById("btn-drawer"),
    btnTheme: document.getElementById("btn-theme"),
    btnOrden: document.getElementById("btn-orden"),
    btnMetodologia: document.getElementById("btn-metodologia"),
    modal: document.getElementById("modal-metodologia"),
    toast: document.getElementById("toast"),
    zoomNl: document.getElementById("zoom-nl"),
    zoomZmm: document.getElementById("zoom-zmm"),
  };

  let map;
  let geoLayer;
  let heatLayer;
  let incidencia;
  let geojson;
  let byPeriod = new Map();
  let layerByClave = new Map();

  function showToast(msg) {
    els.toast.hidden = false;
    els.toast.textContent = msg;
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => {
      els.toast.hidden = true;
    }, 2800);
  }

  function formatNumber(n) {
    return new Intl.NumberFormat("es-MX").format(n ?? 0);
  }

  function valueFor(row) {
    if (state.delito === "todos") return row.total_delitos || 0;
    return row.delitos?.[state.delito] || 0;
  }

  function colorScale(t) {
    const stops = [
      [0, [31, 138, 91]],
      [0.33, [212, 160, 23]],
      [0.66, [224, 122, 47]],
      [1, [192, 57, 43]],
    ];
    const x = Math.max(0, Math.min(1, t));
    let i = 0;
    while (i < stops.length - 2 && x > stops[i + 1][0]) i += 1;
    const [t0, c0] = stops[i];
    const [t1, c1] = stops[i + 1];
    const u = t1 === t0 ? 0 : (x - t0) / (t1 - t0);
    const rgb = c0.map((v, idx) => Math.round(v + (c1[idx] - v) * u));
    return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
  }

  function normalizedValues(rows) {
    const values = rows.map((r) => valueFor(r));
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;
    return { values, min, max, span };
  }

  function currentRows() {
    return byPeriod.get(PERIOD_KEYS[state.periodo]) || [];
  }

  function rowByClave(clave) {
    return currentRows().find((r) => r.clave_municipio === clave) || null;
  }

  function otherPeriodKey() {
    return state.periodo === "ultimos12" ? PERIOD_KEYS["2025"] : PERIOD_KEYS.ultimos12;
  }

  function otherPeriodLabel() {
    return state.periodo === "ultimos12" ? "Año 2025" : "Últimos 12 meses";
  }

  function rankedRows(query = "") {
    const q = query.trim().toLowerCase();
    let rows = currentRows().slice();
    if (q) {
      rows = rows.filter((r) => r.municipio.toLowerCase().includes(q));
    }
    rows.sort((a, b) => {
      const va = valueFor(a);
      const vb = valueFor(b);
      if (va !== vb) return state.ordenSeguroPrimero ? va - vb : vb - va;
      return a.municipio.localeCompare(b.municipio, "es");
    });
    return rows;
  }

  function styleFeature(feature) {
    const clave = feature.properties.clave_municipio;
    const row = rowByClave(clave);
    const rows = currentRows();
    const { min, span } = normalizedValues(rows);
    const v = row ? valueFor(row) : 0;
    const t = (v - min) / span;
    const isSelected = state.selectedClave === clave;

    if (state.modo === "heat") {
      return {
        color: isSelected ? "#0f5c56" : "rgba(20,35,38,0.35)",
        weight: isSelected ? 2.5 : 1,
        opacity: 1,
        fillColor: "#94a8a4",
        fillOpacity: isSelected ? 0.18 : 0.04,
      };
    }

    return {
      color: isSelected ? "#142326" : "rgba(20,35,38,0.45)",
      weight: isSelected ? 2.5 : 1,
      opacity: 1,
      fillColor: colorScale(t),
      fillOpacity: isSelected ? 0.88 : 0.72,
    };
  }

  function updateHeat() {
    if (heatLayer) {
      map.removeLayer(heatLayer);
      heatLayer = null;
    }
    if (state.modo !== "heat") return;

    const rows = currentRows();
    const { max } = normalizedValues(rows);
    const points = rows
      .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng))
      .map((r) => {
        const v = valueFor(r);
        const intensity = max > 0 ? Math.max(0.08, v / max) : 0.08;
        return [r.lat, r.lng, intensity];
      });

    heatLayer = L.heatLayer(points, {
      radius: 38,
      blur: 28,
      maxZoom: 11,
      max: 1,
      gradient: {
        0.2: "#1f8a5b",
        0.45: "#d4a017",
        0.7: "#e07a2f",
        1.0: "#c0392b",
      },
    }).addTo(map);
  }

  function refreshLayers() {
    if (geoLayer) geoLayer.setStyle((f) => styleFeature(f));
    updateHeat();
    renderRanking();
    if (state.selectedClave != null) {
      renderDetail(state.selectedClave);
    }
  }

  function topCrimes(row, n = 5) {
    return Object.entries(row.delitos || {})
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, n);
  }

  function rankPosition(clave) {
    const rows = rankedRows();
    // ranking for display always as "más delitos" position among 51 for current filter
    const byInseguro = currentRows()
      .slice()
      .sort((a, b) => {
        const va = valueFor(a);
        const vb = valueFor(b);
        if (va !== vb) return vb - va;
        return a.municipio.localeCompare(b.municipio, "es");
      });
    const idx = byInseguro.findIndex((r) => r.clave_municipio === clave);
    return idx >= 0 ? idx + 1 : null;
  }

  function renderRanking() {
    const rows = rankedRows(els.buscar.value);
    els.rankingCaption.textContent = state.ordenSeguroPrimero
      ? "De más seguro a más inseguro · 51 municipios"
      : "De más inseguro a más seguro · 51 municipios";

    els.ranking.innerHTML = "";
    const frag = document.createDocumentFragment();
    const { min, span } = normalizedValues(currentRows());

    rows.forEach((row, i) => {
      const v = valueFor(row);
      const t = (v - min) / span;
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "rank-item" + (state.selectedClave === row.clave_municipio ? " is-active" : "");
      btn.innerHTML = `
        <span class="rank-num">${i + 1}</span>
        <span>
          <span class="rank-name">${escapeHtml(row.municipio)}</span>
          <div class="rank-meta">
            <span class="rank-dot" style="background:${colorScale(t)}"></span>
            ${state.delito === "todos" ? "Total" : "Filtro"} · rank #${rankPosition(row.clave_municipio)}/51
          </div>
        </span>
        <span class="rank-value">${formatNumber(v)}</span>
      `;
      btn.addEventListener("click", () => {
        selectMunicipio(row.clave_municipio, true);
        closeDrawer();
      });
      li.appendChild(btn);
      frag.appendChild(li);
    });
    els.ranking.appendChild(frag);
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderDetail(clave) {
    const row = rowByClave(clave);
    if (!row) {
      els.detail.hidden = true;
      return;
    }

    const otherRows = byPeriod.get(otherPeriodKey()) || [];
    const other = otherRows.find((r) => r.clave_municipio === clave);
    const currentVal = valueFor(row);
    const otherVal = other
      ? state.delito === "todos"
        ? other.total_delitos
        : other.delitos?.[state.delito] || 0
      : null;
    const delta = otherVal == null ? null : currentVal - otherVal;
    const top = topCrimes(row, 6);
    const maxTop = top.length ? top[0][1] : 1;
    const rank = rankPosition(clave);
    const periodoLabel =
      state.periodo === "ultimos12" ? "Últimos 12 meses" : "Año 2025";

    els.detailBody.innerHTML = `
      <h3>${escapeHtml(row.municipio)}</h3>
      <div class="detail-rank">
        <span class="material-symbols-outlined" aria-hidden="true">leaderboard</span>
        Lugar ${rank} de 51 (más delitos primero) · ${periodoLabel}
      </div>
      <div class="stat-row">
        <div class="stat">
          <span class="label">${state.delito === "todos" ? "Total de carpetas" : escapeHtml(state.delito)}</span>
          <span class="value">${formatNumber(currentVal)}</span>
        </div>
        <div class="stat">
          <span class="label">vs ${otherPeriodLabel()}</span>
          <span class="value">${
            delta == null
              ? "—"
              : (delta > 0 ? "+" : "") + formatNumber(delta)
          }</span>
        </div>
      </div>
      <p class="detail-section-title">Principales delitos</p>
      <div class="crime-bars">
        ${
          top.length
            ? top
                .map(
                  ([name, count]) => `
          <div class="crime-bar">
            <span>${escapeHtml(name)}</span>
            <strong>${formatNumber(count)}</strong>
            <div class="bar-track"><div class="bar-fill" style="width:${(count / maxTop) * 100}%"></div></div>
          </div>`
                )
                .join("")
            : `<p class="muted">Sin carpetas en este filtro.</p>`
        }
      </div>
      <div class="compare">
        Comparación de periodos
        (${state.delito === "todos" ? "todos los delitos" : escapeHtml(state.delito)}):
        <strong>${formatNumber(currentVal)}</strong> ahora vs
        <strong>${otherVal == null ? "—" : formatNumber(otherVal)}</strong> en ${otherPeriodLabel()}.
      </div>
    `;
    els.detail.hidden = false;
  }

  function selectMunicipio(clave, fly) {
    state.selectedClave = clave;
    if (geoLayer) geoLayer.setStyle((f) => styleFeature(f));
    renderRanking();
    renderDetail(clave);

    const layer = layerByClave.get(clave);
    const row = rowByClave(clave);
    if (fly && layer) {
      const bounds = layer.getBounds();
      if (bounds.isValid()) {
        map.flyToBounds(bounds, { padding: [40, 40], maxZoom: 11, duration: 0.8 });
      } else if (row) {
        map.flyTo([row.lat, row.lng], 11, { duration: 0.8 });
      }
    }
  }

  function clearSelection() {
    state.selectedClave = null;
    els.detail.hidden = true;
    if (geoLayer) geoLayer.setStyle((f) => styleFeature(f));
    renderRanking();
  }

  function fillCrimeSelect() {
    const cats = incidencia.categorias.slice().sort((a, b) => a.localeCompare(b, "es"));
    els.delito.innerHTML =
      `<option value="todos">Todos los delitos</option>` +
      cats.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
  }

  function bindUI() {
    document.querySelectorAll("[data-periodo]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.periodo = btn.dataset.periodo;
        document.querySelectorAll("[data-periodo]").forEach((b) => {
          b.classList.toggle("is-active", b === btn);
        });
        refreshLayers();
      });
    });

    document.querySelectorAll("[data-modo]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.modo = btn.dataset.modo;
        document.querySelectorAll("[data-modo]").forEach((b) => {
          b.classList.toggle("is-active", b === btn);
        });
        refreshLayers();
      });
    });

    els.delito.addEventListener("change", () => {
      state.delito = els.delito.value;
      refreshLayers();
    });

    els.buscar.addEventListener("input", () => renderRanking());

    els.btnOrden.addEventListener("click", () => {
      state.ordenSeguroPrimero = !state.ordenSeguroPrimero;
      renderRanking();
    });

    els.detailClose.addEventListener("click", () => clearSelection());

    els.zoomNl.addEventListener("click", () => {
      map.flyToBounds(NL_BOUNDS, { padding: [20, 20], duration: 0.7 });
    });

    els.zoomZmm.addEventListener("click", () => {
      const layers = [];
      layerByClave.forEach((layer, clave) => {
        if (ZMM_CLAVES.has(clave)) layers.push(layer);
      });
      if (!layers.length) return;
      const group = L.featureGroup(layers);
      map.flyToBounds(group.getBounds(), { padding: [30, 30], maxZoom: 11, duration: 0.7 });
    });

    els.btnMetodologia.addEventListener("click", () => {
      if (typeof els.modal.showModal === "function") els.modal.showModal();
    });

    els.btnTheme.addEventListener("click", toggleTheme);

    els.btnDrawer.addEventListener("click", () => {
      const open = !els.sidebar.classList.contains("is-open");
      if (open) openDrawer();
      else closeDrawer();
    });
    els.drawerBackdrop.addEventListener("click", closeDrawer);

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeDrawer();
        clearSelection();
      }
    });
  }

  function openDrawer() {
    els.sidebar.classList.add("is-open");
    els.drawerBackdrop.hidden = false;
    els.btnDrawer.setAttribute("aria-expanded", "true");
  }

  function closeDrawer() {
    els.sidebar.classList.remove("is-open");
    els.drawerBackdrop.hidden = true;
    els.btnDrawer.setAttribute("aria-expanded", "false");
  }

  function applyTheme(theme) {
    state.theme = theme;
    document.documentElement.setAttribute("data-theme", theme);
    const icon = els.btnTheme.querySelector(".material-symbols-outlined");
    icon.textContent = theme === "dark" ? "light_mode" : "dark_mode";
    localStorage.setItem("mapa-nl-theme", theme);
  }

  function toggleTheme() {
    applyTheme(state.theme === "dark" ? "light" : "dark");
  }

  function initTheme() {
    const saved = localStorage.getItem("mapa-nl-theme");
    if (saved === "dark" || saved === "light") {
      applyTheme(saved);
      return;
    }
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    applyTheme(prefersDark ? "dark" : "light");
  }

  function initMap() {
    map = L.map("mapa", {
      zoomControl: true,
      attributionControl: true,
      minZoom: 6,
      maxZoom: 14,
    });

    L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}",
      {
        attribution:
          "Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ",
        maxZoom: 16,
      }
    ).addTo(map);

    geoLayer = L.geoJSON(geojson, {
      style: (f) => styleFeature(f),
      onEachFeature: (feature, layer) => {
        const clave = feature.properties.clave_municipio;
        layerByClave.set(clave, layer);

        layer.bindTooltip("", {
          sticky: true,
          className: "muni-tip",
          direction: "top",
          opacity: 0.95,
        });

        layer.on("mouseover", () => {
          const row = rowByClave(clave);
          if (!row) return;
          const v = valueFor(row);
          layer.setTooltipContent(
            `<strong>${escapeHtml(row.municipio)}</strong><br>${formatNumber(v)} carpetas`
          );
          if (!L.Browser.ie && !L.Browser.opera && !L.Browser.edge) {
            layer.bringToFront();
          }
          layer.setStyle({ weight: 2.5 });
        });

        layer.on("mouseout", () => {
          geoLayer.resetStyle(layer);
          if (state.selectedClave === clave) {
            layer.setStyle(styleFeature(feature));
          }
        });

        layer.on("click", () => selectMunicipio(clave, false));
      },
    }).addTo(map);

    map.fitBounds(NL_BOUNDS, { padding: [20, 20] });
  }

  function indexData() {
    byPeriod = new Map();
    for (const row of incidencia.municipios) {
      if (!byPeriod.has(row.periodo)) byPeriod.set(row.periodo, []);
      byPeriod.get(row.periodo).push(row);
    }
  }

  function verifyMatch() {
    const clavesGeo = new Set(geojson.features.map((f) => f.properties.clave_municipio));
    const rows = byPeriod.get(PERIOD_KEYS.ultimos12) || [];
    const clavesInc = new Set(rows.map((r) => r.clave_municipio));
    const missing = [...clavesInc].filter((c) => !clavesGeo.has(c));
    const extra = [...clavesGeo].filter((c) => !clavesInc.has(c));
    if (clavesGeo.size !== 51 || clavesInc.size !== 51 || missing.length || extra.length) {
      console.error("Emparejamiento incompleto", { missing, extra, geo: clavesGeo.size, inc: clavesInc.size });
      showToast("Advertencia: no se emparejaron los 51 municipios");
      return false;
    }
    console.info("OK: 51/51 municipios emparejados por clave_municipio");
    return true;
  }

  async function boot() {
    initTheme();
    bindUI();

    try {
      const [incRes, geoRes] = await Promise.all([
        fetch("data/municipios_nl_incidencia.json"),
        fetch("data/municipios_nl.geojson"),
      ]);
      if (!incRes.ok || !geoRes.ok) {
        throw new Error(`HTTP ${incRes.status}/${geoRes.status}`);
      }
      incidencia = await incRes.json();
      geojson = await geoRes.json();
    } catch (err) {
      console.error(err);
      showToast("No se pudieron cargar los datos");
      return;
    }

    indexData();
    fillCrimeSelect();
    initMap();
    verifyMatch();
    refreshLayers();

    // Ensure Leaflet sizes correctly after layout
    requestAnimationFrame(() => map.invalidateSize());
    window.addEventListener("resize", () => map.invalidateSize());
  }

  boot();
})();
