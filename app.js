let map;
let markersLayer;
let tileLayer;
let userMarker = null;

// Default center: Johannesburg
const DEFAULT_COORDS = { lat: -26.2041, lng: 28.0473 };

const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];

function isMobileView() {
  return window.innerWidth <= 768;
}

function setMobileMode(mode) {
  document.body.classList.remove("view-list", "view-map");
  document.body.classList.add(mode === "map" ? "view-map" : "view-list");

  const listBtn = document.getElementById("show-list-btn");
  const mapBtn = document.getElementById("show-map-btn");
  if (listBtn && mapBtn) {
    listBtn.classList.toggle("active", mode !== "map");
    mapBtn.classList.toggle("active", mode === "map");
  }

  if (map && mode === "map") {
    setTimeout(() => map.invalidateSize(), 60);
  }
}

function initApp() {
  map = L.map("map", { zoomControl: false }).setView(
    [DEFAULT_COORDS.lat, DEFAULT_COORDS.lng],
    14
  );

  L.control.zoom({ position: "topright" }).addTo(map);
  markersLayer = L.layerGroup().addTo(map);

  const fallbackTileUrl =
    "data:image/svg+xml;utf8," +
    encodeURIComponent(`
      <svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
        <rect width="256" height="256" fill="#F5F5DC"/>
        <path d="M 128 0 V 256 M 0 128 H 256" stroke="#FFE4C4" stroke-width="2"/>
        <rect x="16" y="16" width="96" height="96" fill="#fffdf7" stroke="#3B2A25" stroke-opacity="0.15"/>
        <rect x="144" y="144" width="96" height="96" fill="#fffdf7" stroke="#3B2A25" stroke-opacity="0.15"/>
      </svg>
    `);

  tileLayer = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap contributors",
    maxZoom: 19,
    errorTileUrl: fallbackTileUrl,
  });

  let swappedToHot = false;
  tileLayer.on("tileerror", () => {
    if (!swappedToHot && map) {
      swappedToHot = true;
      map.removeLayer(tileLayer);
      L.tileLayer("https://tile.openstreetmap.fr/hot/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors, HOT",
        maxZoom: 19,
        errorTileUrl: fallbackTileUrl,
      }).addTo(map);
    }
  });

  tileLayer.addTo(map);

  setupControls();
  locateUser();
}

function setupControls() {
  document.getElementById("search-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const query = document.getElementById("area-input").value.trim();
    if (!query) return;
    await searchLocationByName(query);
  });

  document.getElementById("locate-btn").addEventListener("click", () => {
    locateUser();
  });

  document.getElementById("scan-area-btn").addEventListener("click", () => {
    const center = map.getCenter();
    loadNearbyCafes(center.lat, center.lng);
  });

  document.getElementById("show-list-btn").addEventListener("click", () => {
    setMobileMode("list");
  });

  document.getElementById("show-map-btn").addEventListener("click", () => {
    setMobileMode("map");
  });

  window.addEventListener("resize", () => {
    if (map) {
      map.invalidateSize();
    }
  });
}

function setStatus(text) {
  document.getElementById("status-text").textContent = text;
}

function locateUser() {
  setStatus("Checking GPS (4s limit)...");

  if (!navigator.geolocation) {
    setStatus("GPS unavailable. Showing Johannesburg.");
    loadNearbyCafes(DEFAULT_COORDS.lat, DEFAULT_COORDS.lng);
    return;
  }

  let settled = false;

  const fallbackTimer = setTimeout(() => {
    if (settled) return;
    settled = true;
    setStatus("GPS timed out. Showing Johannesburg cafes.");
    map.setView([DEFAULT_COORDS.lat, DEFAULT_COORDS.lng], 14);
    loadNearbyCafes(DEFAULT_COORDS.lat, DEFAULT_COORDS.lng);
  }, 4000);

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      if (settled) return;
      settled = true;
      clearTimeout(fallbackTimer);

      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;

      map.setView([lat, lng], 14);

      if (userMarker) map.removeLayer(userMarker);
      userMarker = L.circleMarker([lat, lng], {
        radius: 9,
        fillColor: "#800020",
        color: "#F5F5DC",
        weight: 2.5,
        fillOpacity: 1,
      })
        .addTo(map)
        .bindPopup("<div class='popup-title'>You are here</div>");

      loadNearbyCafes(lat, lng);
    },
    () => {
      if (settled) return;
      settled = true;
      clearTimeout(fallbackTimer);
      setStatus("Location blocked. Showing Johannesburg.");
      map.setView([DEFAULT_COORDS.lat, DEFAULT_COORDS.lng], 14);
      loadNearbyCafes(DEFAULT_COORDS.lat, DEFAULT_COORDS.lng);
    },
    { enableHighAccuracy: false, timeout: 3800, maximumAge: 60000 }
  );
}

async function searchLocationByName(placeName) {
  setStatus(`Searching for "${placeName}"...`);
  const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
    placeName
  )}&limit=1`;

  try {
    const res = await fetchWithTimeout(url, {}, 6000);
    const data = await res.json();

    if (data && data.length > 0) {
      const lat = parseFloat(data[0].lat);
      const lng = parseFloat(data[0].lon);
      map.flyTo([lat, lng], 14);
      loadNearbyCafes(lat, lng);
    } else {
      setStatus(`Could not find "${placeName}". Try another suburb.`);
    }
  } catch (err) {
    setStatus("Search timed out. Try scanning the map view.");
  }
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// 1. Primary: Strict OpenStreetMap POI query (ONLY actual cafes & coffee shops)
async function fetchFromOverpass(lat, lng) {
  const query = `
    [out:json][timeout:12];
    (
      node["amenity"="cafe"](around:6000,${lat},${lng});
      way["amenity"="cafe"](around:6000,${lat},${lng});
      node["shop"="coffee"](around:6000,${lat},${lng});
      way["shop"="coffee"](around:6000,${lat},${lng});
    );
    out center;
  `;

  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const response = await fetchWithTimeout(
        endpoint,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
          },
          body: `data=${encodeURIComponent(query)}`,
        },
        8000
      );

      if (!response.ok) continue;

      const data = await response.json();
      if (Array.isArray(data.elements) && data.elements.length > 0) {
        return data.elements
          .map((item) => {
            const itemLat = item.lat || item.center?.lat;
            const itemLng = item.lon || item.center?.lon;
            if (!itemLat || !itemLng) return null;

            const tags = item.tags || {};
            if (!tags.name) return null;

            return {
              name: tags.name,
              lat: itemLat,
              lng: itemLng,
              street:
                tags["addr:street"] ||
                tags["addr:suburb"] ||
                tags.cuisine ||
                "Verified Cafe",
              hours: tags.opening_hours || "",
            };
          })
          .filter(Boolean);
      }
    } catch (err) {
      // Try next Overpass mirror
    }
  }

  return [];
}

// 2. Backup: Nominatim filtered STRICTLY to OSM amenity=cafe / shop=coffee POIs
async function fetchStrictNominatimCafes(lat, lng) {
  const delta = 0.06;
  const viewbox = `${lng - delta},${lat + delta},${lng + delta},${lat - delta}`;
  const url = `https://nominatim.openstreetmap.org/search?format=json&amenity=cafe&viewbox=${encodeURIComponent(
    viewbox
  )}&bounded=1&limit=30&addressdetails=1`;

  try {
    const response = await fetchWithTimeout(url, {}, 8000);
    if (!response.ok) return [];

    const results = await response.json();
    return results
      .filter(
        (place) =>
          (place.class === "amenity" && place.type === "cafe") ||
          (place.class === "shop" && place.type === "coffee")
      )
      .map((place) => {
        const addr = place.address || {};
        const name =
          place.name ||
          addr.cafe ||
          addr.amenity ||
          place.display_name.split(",")[0];
        return {
          name,
          lat: parseFloat(place.lat),
          lng: parseFloat(place.lon),
          street: addr.road || addr.suburb || "Verified Cafe",
          hours: "",
        };
      })
      .filter((c) => c.name);
  } catch (err) {
    return [];
  }
}

function getDistanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function loadNearbyCafes(lat, lng) {
  setStatus("Searching verified cafes...");

  let cafes = await fetchFromOverpass(lat, lng);

  if (cafes.length === 0) {
    cafes = await fetchStrictNominatimCafes(lat, lng);
  }

  // Deduplicate by cafe name + approximate coordinate
  const seen = new Set();
  cafes = cafes
    .filter((cafe) => {
      const key = `${cafe.name.toLowerCase().trim()}-${cafe.lat.toFixed(3)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((cafe) => ({
      ...cafe,
      distance: getDistanceKm(lat, lng, cafe.lat, cafe.lng),
    }))
    .sort((a, b) => a.distance - b.distance);

  if (cafes.length === 0) {
    setStatus("0 cafes mapped here. Try Rosebank, Sandton, or Melville.");
    renderEmptyState();
    return;
  }

  setStatus(`Found ${cafes.length} verified cafes nearby`);
  renderCafes(cafes);
}

function renderEmptyState() {
  const cafeList = document.getElementById("cafe-list");
  markersLayer.clearLayers();
  cafeList.innerHTML = `
    <li class="empty-state">
      <strong>No cafes mapped in OpenStreetMap for this exact spot.</strong><br>
      OpenStreetMap relies on community tags—residential areas often have zero tagged cafes. Try searching <strong>Rosebank</strong>, <strong>Melville</strong>, <strong>Sandton</strong>, or <strong>Glenvista</strong> to see real cafes.
    </li>
  `;
}

function renderCafes(cafes) {
  const cafeList = document.getElementById("cafe-list");
  cafeList.innerHTML = "";
  markersLayer.clearLayers();

  cafes.forEach((cafe) => {
    const cafeIcon = L.divIcon({
      className: "custom-pin",
      html: `<div style="
        background-color: #800020;
        color: #F5F5DC;
        width: 30px;
        height: 30px;
        border-radius: 50% 50% 50% 0;
        transform: rotate(-45deg);
        display: flex;
        align-items: center;
        justify-content: center;
        border: 2px solid #3B2A25;
        box-shadow: 0 3px 8px rgba(59, 42, 37, 0.4);
      "><span style="transform: rotate(45deg); font-weight: 700; font-size: 12px;">C</span></div>`,
      iconSize: [30, 30],
      iconAnchor: [15, 30],
      popupAnchor: [0, -28],
    });

    const marker = L.marker([cafe.lat, cafe.lng], { icon: cafeIcon }).addTo(
      markersLayer
    );

    marker.bindPopup(`
      <div class="popup-title">${cafe.name}</div>
      <div class="popup-meta">${cafe.street} (${cafe.distance.toFixed(1)} km away)</div>
      ${cafe.hours ? `<div class="popup-meta"><strong>Hours:</strong> ${cafe.hours}</div>` : ""}
    `);

    const li = document.createElement("li");
    li.className = "cafe-card";
    li.innerHTML = `
      <div class="card-header">
        <h3>${cafe.name}</h3>
        <span class="distance-tag">${cafe.distance.toFixed(1)} km</span>
      </div>
      <div class="cafe-street">${cafe.street}</div>
      ${cafe.hours ? `<span class="badge-hours">${cafe.hours}</span>` : ""}
    `;

    li.addEventListener("click", () => {
      document
        .querySelectorAll(".cafe-card")
        .forEach((c) => c.classList.remove("active"));
      li.classList.add("active");

      if (isMobileView()) {
        setMobileMode("map");
        setTimeout(() => {
          map.flyTo([cafe.lat, cafe.lng], 16);
          marker.openPopup();
        }, 100);
      } else {
        map.flyTo([cafe.lat, cafe.lng], 16);
        marker.openPopup();
      }
    });

    cafeList.appendChild(li);
  });
}

initApp();