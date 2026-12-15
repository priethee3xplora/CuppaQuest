# CuppaQuest (v1.3)

CuppaQuest is a lightweight, real-time cafe finder web application built with vanilla JavaScript. It detects a user's current location, searches neighborhoods by name, and fetches real coffee shops from OpenStreetMap using free, open-source mapping tools with no API keys or billing accounts required.

---

## Features (Version 1.3)
* Real-Time Geolocation with Timeout Protection: Automatically detects GPS coordinates via the browser's Geolocation API and falls back cleanly within 4 seconds if permissions are blocked or delayed.
* Suburb and City Search: Search any neighborhood or city using OpenStreetMap Nominatim geocoding, or pan the map and click Scan Map View.
* Real Cafe Discovery: Queries multiple OpenStreetMap Overpass mirrors and Nominatim in real time, deduplicates entries, calculates Haversine distances in kilometers, and sorts cafes closest-first.
* Mobile Responsive View Switcher: Includes a floating List and Map switcher on mobile viewports alongside a full side-by-side layout on desktop.
* Vintage Cafe UI: Styled with a custom burgundy, cream, bisque, auburn, and dark espresso palette.

---

## Tech Stack and APIs
* Frontend: HTML5, CSS3 (Flexbox, Dynamic Viewport Units, Custom Properties), Vanilla JavaScript (ES6+)
* Mapping Library: [Leaflet.js](https://leafletjs.com/)
* Map Tiles: [OpenStreetMap](https://www.openstreetmap.org/) Standard and HOT Tile Servers
* Places and Geocoding Data: [Overpass API](https://overpass-api.de/) and [Nominatim](https://nominatim.org/)

---

## Color Palette
| Role | Color | Hex |
| :--- | :--- | :--- |
| Primary Header and Pins | Burgundy | `#800020` |
| Sidebar Background | Cream / Beige | `#F5F5DC` |
| Hover Highlights | Warm Bisque | `#FFE4C4` |
| Secondary Accents | Warm Auburn | `#A52A2A` |
| Text and Borders | Dark Espresso | `#3B2A25` |

---

## Folder Structure
```text
cuppa-quest/
├── index.html      # App layout, search controls, mobile switcher, and Leaflet CDN links
├── style.css       # Vintage cafe theme, responsive mobile layout, and map styling
├── app.js          # Geolocation timeout logic, multi-mirror Overpass fetch, and map rendering
└── README.md       # Project documentation