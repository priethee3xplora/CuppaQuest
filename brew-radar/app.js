let map;
const markers = [];

// Fallback location (Johannesburg) if GPS is denied
const defaultLocation = [-26.2041, 28.0473];

// 1. Initialize Leaflet Map
function initMap() {
  map = L.map("map").setView(defaultLocation, 15);

  // Load free map tiles (CartoDB Positron gives a clean, warm-friendly look)
  L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", {
    attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
    maxZoom: 19,
  }).addTo(map);

  // 2. Get User's Real-Time Location
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;

        map.setView([lat, lng], 15);

        // Burgundy circle marker for the user
        L.circleMarker([lat, lng], {
          radius: 8,
          fillColor: "#800020",
          color: "#F5F5DC",
          weight: 2,
          fillOpacity: 1,
        })
          .addTo(map)
          .bindPopup("<strong>You are here</strong>")
          .openPopup();

        findNearbyCafes(lat, lng);
      },
      () => {
        document.getElementById("status-text").textContent =
          "Location denied. Showing default area.";
        findNearbyCafes(defaultLocation[0], defaultLocation[1]);
      }
    );
  } else {
    document.getElementById("status-text").textContent =
      "Geolocation not supported.";
    findNearbyCafes(defaultLocation[0], defaultLocation[1]);
  }
}

// 3. Fetch Real Cafes from OpenStreetMap (Overpass API) - 100% Free
async function findNearbyCafes(lat, lng) {
  document.getElementById("status-text").textContent = "Brewing nearby results...";

  // Overpass QL query: find nodes/ways tagged as amenity=cafe within 1500m
  const query = `
    [out:json];
    (
      node["amenity"="cafe"](around:1500,${lat},${lng});
      way["amenity"="cafe"](around:1500,${lat},${lng});
    );
    out center;
  `;

  const url = `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(query)}`;

  try {
    const response = await fetch(url);
    const data = await response.json();
    const cafes = data.elements;

    if (cafes.length > 0) {
      document.getElementById("status-text").textContent =
        `Found ${cafes.length} cafes nearby`;
      renderCafes(cafes);
    } else {
      document.getElementById("status-text").textContent = "No cafes found nearby.";
    }
  } catch (error) {
    console.error("Error fetching cafes:", error);
    document.getElementById("status-text").textContent =
      "Error loading cafes. Try refreshing.";
  }
}

// 4. Render Pins & Sidebar Cards
function renderCafes(cafes) {
  const cafeList = document.getElementById("cafe-list");
  cafeList.innerHTML = "";

  cafes.forEach((cafe) => {
    // Handle both 'node' (lat/lon) and 'way' (center.lat/center.lon)
    const cafeLat = cafe.lat || cafe.center?.lat;
    const cafeLng = cafe.lon || cafe.center?.lon;
    if (!cafeLat || !cafeLng) return;

    const tags = cafe.tags || {};
    const name = tags.name || "Unnamed Local Cafe";
    const street = tags["addr:street"] || "Address not listed";
    const hours = tags.opening_hours || "";

    // Custom Burgundy Pin Icon
    const cafeIcon = L.divIcon({
      className: "custom-pin",
      html: `<div style="
        background-color: #800020;
        color: #F5F5DC;
        width: 28px;
        height: 28px;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        border: 2px solid #3B2A25;
        font-size: 14px;
        box-shadow: 0 2px 5px rgba(0,0,0,0.3);
      ">☕</div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });

    const marker = L.marker([cafeLat, cafeLng], { icon: cafeIcon }).addTo(map);

    const popupContent = `
      <div style="color: #3B2A25; font-family: sans-serif;">
        <strong style="color: #800020; font-size: 14px;">${name}</strong><br>
        <small>${street}</small>
        ${hours ? `<br><small style="color: #A52A2A;">Hours: ${hours}</small>` : ""}
      </div>
    `;
    marker.bindPopup(popupContent);

    // Create Sidebar Card
    const li = document.createElement("li");
    li.className = "cafe-card";
    li.innerHTML = `
      <h3>${name}</h3>
      <div class="cafe-meta">📍 ${street}</div>
      ${hours ? `<div class="cafe-meta"><span class="badge-open">${hours}</span></div>` : ""}
    `;

    // Click card -> fly to cafe & open popup
    li.addEventListener("click", () => {
      map.flyTo([cafeLat, cafeLng], 17);
      marker.openPopup();
    });

    cafeList.appendChild(li);
  });
}

// Start the app
initMap();