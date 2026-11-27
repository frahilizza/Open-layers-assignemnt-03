/* ------------------------------------------------------------------
   Mini Environmental Monitoring Web GIS
   Library : OpenLayers (bundled locally in /lib)
   Data    : Open-Meteo Forecast API (current weather, no API key needed)
   ------------------------------------------------------------------ */

// 1. Three locations (edit the names / coordinates to use your own hometown)
const LOCATIONS = [
  { name: "Faisal Mosque",     lat: 33.7295, lon: 73.0372 },
  { name: "Centaurus Mall",    lat: 33.7077, lon: 73.0500 },
  { name: "Pakistan Monument", lat: 33.6931, lon: 73.0653 }
];

// 2. Open-Meteo API request (one request, three locations, comma-separated)
const API_URL =
  "https://api.open-meteo.com/v1/forecast" +
  "?latitude="  + LOCATIONS.map(l => l.lat).join(",") +
  "&longitude=" + LOCATIONS.map(l => l.lon).join(",") +
  "&current=temperature_2m,relative_humidity_2m,wind_speed_10m" +
  "&timezone=auto";

console.log("API request URL:", API_URL);

// 3. Temperature classes -> colours
const CLASSES = [
  { max: 15,       name: "Cold", colour: "#3b82f6", dark: "#1e40af" },
  { max: 25,       name: "Mild", colour: "#22c55e", dark: "#15803d" },
  { max: 35,       name: "Warm", colour: "#f59e0b", dark: "#b45309" },
  { max: Infinity, name: "Hot",  colour: "#ef4444", dark: "#b91c1c" }
];
const classify = t => CLASSES.find(c => t < c.max);

function markerStyle(t) {
  const c = classify(t);
  return [
    // soft halo
    new ol.style.Style({
      image: new ol.style.Circle({ radius: 22, fill: new ol.style.Fill({ color: c.colour + "40" }) })
    }),
    // solid dot + temperature pill
    new ol.style.Style({
      image: new ol.style.Circle({
        radius: 11,
        fill: new ol.style.Fill({ color: c.colour }),
        stroke: new ol.style.Stroke({ color: "#ffffff", width: 3.5 })
      }),
      text: new ol.style.Text({
        text: Math.round(t) + "°C",
        offsetY: -30,
        font: "700 13px 'Segoe UI', Arial, sans-serif",
        fill: new ol.style.Fill({ color: "#ffffff" }),
        backgroundFill: new ol.style.Fill({ color: c.dark }),
        backgroundStroke: new ol.style.Stroke({ color: "#ffffff", width: 2 }),
        padding: [3, 7, 3, 7]
      })
    })
  ];
}

// 4. Base maps (no API key needed)
const ESRI_ATTR  = "Tiles © Esri";

function xyz(url, attributions, maxZoom) {
  return new ol.layer.Tile({
    visible: false,
    source: new ol.source.XYZ({ url, attributions, maxZoom: maxZoom || 19, crossOrigin: "anonymous" })
  });
}

const BASEMAPS = [
  { id: "sat",     label: "Satellite", swatch: "linear-gradient(135deg,#2f4f2f,#6b8e4e 50%,#8a7a5a)",
    layers: [
      xyz("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", ESRI_ATTR),
      xyz("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}", ESRI_ATTR)
    ] },
  { id: "topo",    label: "Topographic", swatch: "linear-gradient(135deg,#e8e0c8,#b7d3a8 50%,#d4b98c)",
    layers: [xyz("https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}", ESRI_ATTR)] }
];

// 5. Map
const vectorSource = new ol.source.Vector();
const allBaseLayers = BASEMAPS.flatMap(b => b.layers);

const map = new ol.Map({
  target: "map",
  layers: [
    ...allBaseLayers,
    new ol.layer.Vector({ source: vectorSource, zIndex: 10 })
  ],
  controls: ol.control.defaults.defaults({ rotate: false }),
  view: new ol.View({ center: ol.proj.fromLonLat([73.055, 33.72]), zoom: 12 })
});

// Base map switcher
const btnWrap = document.getElementById("layer-buttons");
function selectBasemap(id) {
  BASEMAPS.forEach(b => b.layers.forEach(l => l.setVisible(b.id === id)));
  btnWrap.querySelectorAll(".layer-btn").forEach(btn => btn.classList.toggle("active", btn.dataset.id === id));
}
BASEMAPS.forEach(b => {
  const btn = document.createElement("button");
  btn.className = "layer-btn";
  btn.dataset.id = b.id;
  btn.innerHTML = '<span class="layer-swatch" style="background:' + b.swatch + '"></span>' + b.label;
  btn.onclick = () => selectBasemap(b.id);
  btnWrap.appendChild(btn);
});
selectBasemap("sat");

// Tell the user if tiles are blocked by their network
let tileErrors = 0;
allBaseLayers.forEach(l => l.getSource().on("tileloaderror", () => {
  if (++tileErrors === 6) {
    setStatus("error", "Map tiles blocked – try another base map");
  }
}));

// 6. Popup
const popupEl = document.getElementById("popup");
const popupContent = document.getElementById("popup-content");
const overlay = new ol.Overlay({
  element: popupEl, positioning: "bottom-center", offset: [0, -42],
  autoPan: { animation: { duration: 250 }, margin: 90 }
});
map.addOverlay(overlay);

function closePopup() { popupEl.style.display = "none"; overlay.setPosition(undefined); }
document.getElementById("popup-close").onclick = closePopup;

const ICON_HUM  = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.7s7 7.1 7 12a7 7 0 0 1-14 0c0-4.9 7-12 7-12z"/></svg>';
const ICON_WIND = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.6 4.6A2 2 0 1 1 11 8H2m10.6 11.4A2 2 0 1 0 14 16H2m15.7-8.3A2.5 2.5 0 1 1 19.5 12H2"/></svg>';

function showPopup(f) {
  const p = f.getProperties();
  const c = classify(p.temp);
  const windPct = Math.min(100, (p.wind / 60) * 100);   // 60 km/h = full bar

  popupContent.innerHTML =
    '<div class="pop-head" style="background:linear-gradient(135deg,' + c.colour + ',' + c.dark + ')">' +
      '<div class="pop-name">' + p.name + '</div>' +
      '<div class="pop-class">' + c.name + ' conditions</div>' +
      '<div class="pop-temp"><b>' + p.temp + '</b><span>' + p.tempUnit + '</span></div>' +
    '</div>' +
    '<div class="pop-body">' +
      '<div class="metric"><div class="metric-top">' + ICON_HUM + 'Relative humidity<strong>' + p.humidity + ' ' + p.humUnit + '</strong></div>' +
        '<div class="bar"><div style="width:' + p.humidity + '%;background:#38bdf8"></div></div></div>' +
      '<div class="metric"><div class="metric-top">' + ICON_WIND + 'Wind speed<strong>' + p.wind + ' ' + p.windUnit + '</strong></div>' +
        '<div class="bar"><div style="width:' + windPct + '%;background:#818cf8"></div></div></div>' +
    '</div>' +
    '<div class="pop-foot"><span>' + p.lat.toFixed(4) + '°N, ' + p.lon.toFixed(4) + '°E</span><span>' + p.time + '</span></div>';

  popupEl.style.display = "block";
  // restart the pop-in animation
  popupEl.style.animation = "none"; popupEl.offsetHeight; popupEl.style.animation = "";
  overlay.setPosition(f.getGeometry().getCoordinates());
}

map.on("singleclick", evt => {
  const f = map.forEachFeatureAtPixel(evt.pixel, feat => feat, { layerFilter: l => l.getSource() === vectorSource });
  f ? showPopup(f) : closePopup();
});
map.on("pointermove", evt => {
  map.getTargetElement().style.cursor = map.hasFeatureAtPixel(evt.pixel, { layerFilter: l => l.getSource() === vectorSource }) ? "pointer" : "";
});

// 7. Status pill
function setStatus(kind, text) {
  const el = document.getElementById("status");
  el.className = "status " + kind;
  document.getElementById("status-text").textContent = text;
}

// 8. Fetch weather and create features
fetch(API_URL)
  .then(r => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
  .then(data => {
    const results = Array.isArray(data) ? data : [data];   // one object per location

    results.forEach((res, i) => {
      const loc = LOCATIONS[i], cur = res.current, u = res.current_units;
      const f = new ol.Feature({
        geometry: new ol.geom.Point(ol.proj.fromLonLat([loc.lon, loc.lat])),
        name: loc.name, lat: loc.lat, lon: loc.lon,
        temp: cur.temperature_2m,           tempUnit: u.temperature_2m,
        humidity: cur.relative_humidity_2m, humUnit: u.relative_humidity_2m,
        wind: cur.wind_speed_10m,           windUnit: u.wind_speed_10m,
        time: cur.time.replace("T", " ")
      });
      f.setStyle(markerStyle(cur.temperature_2m));
      vectorSource.addFeature(f);
    });

    map.getView().fit(vectorSource.getExtent(), { padding: [120, 120, 120, 260], maxZoom: 13 });
    setStatus("ok", "Updated " + results[0].current.time.replace("T", " "));
  })
  .catch(err => {
    console.error(err);
    setStatus("error", "Weather API failed: " + err.message);
  });
