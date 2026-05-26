/* ==========================================================================
   MYANMAR SEISMIC ANALYTICS DASHBOARD - JAVASCRIPT LOGIC
   ========================================================================== */

document.addEventListener("DOMContentLoaded", () => {
    // State variables
    let originalEarthquakes = [];
    let filteredEarthquakes = [];
    let originalTectonics = null;
    
    let map = null;
    let earthquakesLayer = null;
    let tectonicsLayer = null;
    let markerMap = {}; // Maps event ID to leaflet marker instance
    
    // Chart instances
    let magnitudeChart = null;
    let timelineChart = null;
    let scatterChart = null;
    
    // Active sorting
    let currentSortColumn = "local_time";
    let currentSortDirection = "desc";

    // DOM Elements
    const searchInput = document.getElementById("search_input");
    const clearSearchBtn = document.getElementById("clear_search");
    
    const minMagInput = document.getElementById("min_mag_input");
    const maxMagInput = document.getElementById("max_mag_input");
    const magRangeLabel = document.getElementById("mag_range_label");
    
    const minDepthInput = document.getElementById("min_depth_input");
    const maxDepthInput = document.getElementById("max_depth_input");
    const depthRangeLabel = document.getElementById("depth_range_label");
    
    const startDateInput = document.getElementById("start_date_input");
    const endDateInput = document.getElementById("end_date_input");
    
    const resetFiltersBtn = document.getElementById("reset_filters_btn");
    const eventsTableBody = document.getElementById("events_table_body");
    const visibleCountBadge = document.getElementById("visible_count_badge");
    const mapStatusText = document.getElementById("map_status_text");
    
    // KPI elements
    const statTotal = document.getElementById("stat_total");
    const statMaxMag = document.getElementById("stat_max_mag");
    const statMaxMagLoc = document.getElementById("stat_max_mag_loc");
    const statAvgDepth = document.getElementById("stat_avg_depth");
    const statDepthRange = document.getElementById("stat_depth_range");

    // Initialize the Dashboard
    function init() {
        showLoadingState();
        initMap();
        
        try {
            // Check if spatial datasets are loaded globally via data.js
            if (typeof EARTHQUAKES_DATA === "undefined" || typeof TECTONICS_DATA === "undefined") {
                throw new Error("Spatial datasets (EARTHQUAKES_DATA/TECTONICS_DATA) are not loaded. Make sure data.js is included in index.html.");
            }
            
            const eqData = EARTHQUAKES_DATA;
            originalTectonics = TECTONICS_DATA;
            
            // Standardize earthquake data features
            originalEarthquakes = eqData.features.map(f => ({
                id: f.properties.id,
                coordinates: f.geometry.coordinates, // [lon, lat]
                local_time: f.properties.local_time,
                utc_time: f.properties.utc_time,
                magnitude: parseFloat(f.properties.magnitude),
                depth_km: parseFloat(f.properties.depth_km),
                phases: f.properties.phases,
                region_th: f.properties.region_th,
                region_en: f.properties.region_en,
                region_raw: f.properties.region_raw,
                direction_th: f.properties.direction_th,
                publish_time: f.properties.publish_time,
                map_image_url: f.properties.map_image_url,
                detail_url: f.properties.detail_url
            }));
            
            filteredEarthquakes = [...originalEarthquakes];
            
            // Set dynamic slider boundaries based on loaded data
            setupFiltersBoundaries();
            
            // Render Tectonic Map Lineaments
            renderTectonics();
            
            // Apply filtering (initial state)
            applyFilters();
            
            // Setup sorting handlers
            setupTableSorting();
            
            // Setup event listeners
            setupEventListeners();
            
        } catch (error) {
            console.error("Dashboard initialization failed:", error);
            alert(`Error: ${error.message}\n\nFailed to load static datasets.`);
        }
    }

    // 1. Initialize Leaflet Map
    function initMap() {
        // Center on Myanmar region
        map = L.map("map_container", {
            center: [20.0, 96.2],
            zoom: 6,
            minZoom: 4,
            maxZoom: 12
        });
        
        // Define basemaps
        const darkBasemap = L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
            subdomains: 'abcd',
            maxZoom: 20
        });
        
        const streetBasemap = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
            attribution: '&copy; OpenStreetMap contributors'
        });
        
        const satelliteBasemap = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
            attribution: 'Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community'
        });
        
        // Default to dark basemap (premium aesthetic)
        darkBasemap.addTo(map);
        
        // Create Layer Groups
        earthquakesLayer = L.layerGroup().addTo(map);
        tectonicsLayer = L.layerGroup().addTo(map);
        
        // Add layer control
        const baseMaps = {
            "Dark Theme Map": darkBasemap,
            "Satellite Imagery": satelliteBasemap,
            "Standard Street Map": streetBasemap
        };
        
        const overlayMaps = {
            "Tectonic Fault Lines": tectonicsLayer,
            "Earthquake Epicenters": earthquakesLayer
        };
        
        L.control.layers(baseMaps, overlayMaps, { collapsed: false, position: "topright" }).addTo(map);
    }

    // 2. Render unclassified Tectonic Lineaments
    function renderTectonics() {
        if (!originalTectonics) return;
        
        L.geoJSON(originalTectonics, {
            style: function(feature) {
                return {
                    color: "#ff7043", // Salmon / light coral fault line
                    weight: 1.5,
                    opacity: 0.6,
                    dashArray: "3, 5" // Dashed style for visual elegance
                };
            }
        }).addTo(tectonicsLayer);
    }

    // 3. Dynamic colored / sized markers for earthquakes
    function getMarkerColor(mag) {
        if (mag >= 4.5) return "#ff1744"; // Strong
        if (mag >= 3.0) return "#ff9100"; // Moderate
        return "#00b0ff"; // Minor
    }

    function getMarkerRadius(mag) {
        // Maps magnitude range [1.0, 6.0] to radius range [5, 20]
        return Math.max(5, Math.min(25, (mag - 1.0) * 4 + 6));
    }

    function renderEarthquakeMarkers() {
        // Clear previous layer
        earthquakesLayer.clearLayers();
        markerMap = {};
        
        filteredEarthquakes.forEach(eq => {
            const [lon, lat] = eq.coordinates;
            
            const marker = L.circleMarker([lat, lon], {
                radius: getMarkerRadius(eq.magnitude),
                fillColor: getMarkerColor(eq.magnitude),
                color: "#ffffff",
                weight: 1,
                opacity: 0.8,
                fillOpacity: 0.65,
                className: "pulse-marker"
            });
            
            // Add popup card
            const popupContent = `
                <div class="map-popup-card">
                    <div class="map-popup-header">
                        <span class="map-popup-title">${eq.region_en}</span>
                        <span class="map-popup-mag-badge ${
                            eq.magnitude >= 4.5 ? 'badge-strong' : (eq.magnitude >= 3.0 ? 'badge-moderate' : 'badge-minor')
                        }">M ${eq.magnitude.toFixed(1)}</span>
                    </div>
                    <img class="map-popup-image" src="${eq.map_image_url}" alt="TMD Epicenter Map" onerror="this.src='https://placehold.co/240x120/1e293b/94a3b8?text=Map+Unavailable'">
                    <div class="map-popup-details">
                        <div class="map-popup-row"><span class="popup-label">Local Time:</span><span class="popup-val">${eq.local_time}</span></div>
                        <div class="map-popup-row"><span class="popup-label">UTC Time:</span><span class="popup-val">${eq.utc_time}</span></div>
                        <div class="map-popup-row"><span class="popup-label">Depth:</span><span class="popup-val">${eq.depth_km} km</span></div>
                        <div class="map-popup-row"><span class="popup-label">Phases:</span><span class="popup-val">${eq.phases || 'N/A'}</span></div>
                        <div class="map-popup-row"><span class="popup-label">Coordinates:</span><span class="popup-val">${lat.toFixed(3)}°N, ${lon.toFixed(3)}°E</span></div>
                    </div>
                    ${eq.direction_th ? `<div class="map-popup-direction"><i class="fa-solid fa-compass"></i> ${eq.direction_th}</div>` : ''}
                    <a class="map-popup-link" href="${eq.detail_url}" target="_blank">View details on TMD website <i class="fa-solid fa-arrow-up-right-from-square"></i></a>
                </div>
            `;
            
            marker.bindPopup(popupContent, { maxWidth: 300, minWidth: 260 });
            
            // Bind map focus on popup open
            marker.on("popupopen", () => {
                highlightTableRow(eq.id);
            });
            
            marker.addTo(earthquakesLayer);
            markerMap[eq.id] = marker;
        });
    }

    // 4. Setup search filters boundaries based on loaded events
    function setupFiltersBoundaries() {
        if (originalEarthquakes.length === 0) return;
        
        const magnitudes = originalEarthquakes.map(eq => eq.magnitude);
        const depths = originalEarthquakes.map(eq => eq.depth_km);
        
        const minM = Math.floor(Math.min(...magnitudes));
        const maxM = Math.ceil(Math.max(...magnitudes));
        const minD = Math.floor(Math.min(...depths));
        const maxD = Math.ceil(Math.max(...depths));
        
        // Magnitude inputs
        minMagInput.min = minM;
        minMagInput.max = maxM;
        minMagInput.value = minM;
        
        maxMagInput.min = minM;
        maxMagInput.max = maxM;
        maxMagInput.value = maxM;
        
        magRangeLabel.textContent = `${minM.toFixed(1)} – ${maxM.toFixed(1)}`;
        
        // Depth inputs
        minDepthInput.min = minD;
        minDepthInput.max = maxD;
        minDepthInput.value = minD;
        
        maxDepthInput.min = minD;
        maxDepthInput.max = maxD;
        maxDepthInput.value = maxD;
        
        depthRangeLabel.textContent = `${minD} – ${maxD} km`;
    }

    // 5. Apply interactive filtering logic
    function applyFilters() {
        const query = searchInput.value.trim().toLowerCase();
        const minMag = parseFloat(minMagInput.value);
        const maxMag = parseFloat(maxMagInput.value);
        const minDepth = parseFloat(minDepthInput.value);
        const maxDepth = parseFloat(maxDepthInput.value);
        const startDate = startDateInput.value;
        const endDate = endDateInput.value;
        
        // Sync search button visibility
        if (query) {
            clearSearchBtn.style.display = "block";
        } else {
            clearSearchBtn.style.display = "none";
        }
        
        filteredEarthquakes = originalEarthquakes.filter(eq => {
            // Text Search filter (Region English or Thai)
            const matchesQuery = !query || 
                eq.region_en.toLowerCase().includes(query) || 
                eq.region_th.toLowerCase().includes(query) || 
                eq.region_raw.toLowerCase().includes(query);
                
            // Magnitude filter
            const matchesMag = eq.magnitude >= minMag && eq.magnitude <= maxMag;
            
            // Depth filter
            const matchesDepth = eq.depth_km >= minDepth && eq.depth_km <= maxDepth;
            
            // Date filter (based on local date YYYY-MM-DD)
            const eqDate = eq.local_time.split(" ")[0]; // Get YYYY-MM-DD
            const matchesDate = eqDate >= startDate && eqDate <= endDate;
            
            return matchesQuery && matchesMag && matchesDepth && matchesDate;
        });
        
        // Re-sort data
        sortFilteredData();
        
        // Refresh markers
        renderEarthquakeMarkers();
        
        // Update stats
        updateKPIStats();
        
        // Refresh charts
        renderCharts();
        
        // Refresh table
        renderTable();
        
        // Update badges
        visibleCountBadge.textContent = `${filteredEarthquakes.length}/${originalEarthquakes.length}`;
        mapStatusText.textContent = `Showing ${filteredEarthquakes.length} filtered events`;
    }

    // 6. Update KPI Analytics Cards
    function updateKPIStats() {
        if (filteredEarthquakes.length === 0) {
            statTotal.textContent = "0";
            statMaxMag.textContent = "0.0";
            statMaxMagLoc.textContent = "No data in filters";
            statAvgDepth.textContent = "0.0 km";
            statDepthRange.textContent = "Range: - to - km";
            return;
        }
        
        // Total count
        statTotal.textContent = filteredEarthquakes.length;
        
        // Maximum magnitude
        let maxEvent = filteredEarthquakes[0];
        filteredEarthquakes.forEach(eq => {
            if (eq.magnitude > maxEvent.magnitude) {
                maxEvent = eq;
            }
        });
        statMaxMag.textContent = maxEvent.magnitude.toFixed(1);
        statMaxMagLoc.textContent = maxEvent.region_en;
        statMaxMagLoc.title = `${maxEvent.local_time} | ${maxEvent.region_th}`;
        
        // Average depth & range
        const depths = filteredEarthquakes.map(eq => eq.depth_km);
        const sum = depths.reduce((a, b) => a + b, 0);
        const avg = sum / depths.length;
        statAvgDepth.textContent = `${avg.toFixed(1)} km`;
        
        const minD = Math.min(...depths);
        const maxD = Math.max(...depths);
        statDepthRange.textContent = `Range: ${minD} to ${maxD} km`;
    }

    // 7. Render Charts utilizing Chart.js
    function renderCharts() {
        // Prepare data for Magnitude distribution
        // Categories: Minor (<3.0), Moderate (3.0-4.4), Strong (>=4.5)
        const categories = { minor: 0, moderate: 0, strong: 0 };
        filteredEarthquakes.forEach(eq => {
            if (eq.magnitude >= 4.5) categories.strong++;
            else if (eq.magnitude >= 3.0) categories.moderate++;
            else categories.minor++;
        });
        
        if (magnitudeChart) magnitudeChart.destroy();
        
        const ctxMag = document.getElementById("magnitude_chart").getContext("2d");
        magnitudeChart = new Chart(ctxMag, {
            type: "bar",
            data: {
                labels: ["Minor (<3.0)", "Moderate (3.0-4.4)", "Strong (≥4.5)"],
                datasets: [{
                    label: "Event Count",
                    data: [categories.minor, categories.moderate, categories.strong],
                    backgroundColor: ["rgba(0, 176, 255, 0.45)", "rgba(255, 145, 0, 0.45)", "rgba(255, 23, 68, 0.45)"],
                    borderColor: ["#00b0ff", "#ff9100", "#ff1744"],
                    borderWidth: 1.5,
                    borderRadius: 6
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: "rgba(10, 17, 34, 0.95)",
                        titleColor: "#fff",
                        bodyColor: "#cfd8dc",
                        borderColor: "rgba(255, 255, 255, 0.08)",
                        borderWidth: 1
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        grid: { color: "rgba(255, 255, 255, 0.04)" },
                        ticks: { color: "#94a3b8", stepSize: 1 }
                    },
                    x: {
                        grid: { display: false },
                        ticks: { color: "#94a3b8" }
                    }
                }
            }
        });
        
        // Daily timeline chart (May 18 to May 26)
        const dateCounts = {};
        // Initialize all dates in range
        const currentDate = new Date("2026-05-18");
        const endDate = new Date("2026-05-26");
        while (currentDate <= endDate) {
            const dateStr = currentDate.toISOString().split("T")[0];
            dateCounts[dateStr] = 0;
            currentDate.setDate(currentDate.getDate() + 1);
        }
        
        filteredEarthquakes.forEach(eq => {
            const dateStr = eq.local_time.split(" ")[0];
            if (dateCounts[dateStr] !== undefined) {
                dateCounts[dateStr]++;
            }
        });
        
        const sortedDates = Object.keys(dateCounts);
        const dailyCounts = sortedDates.map(d => dateCounts[d]);
        
        if (timelineChart) timelineChart.destroy();
        
        const ctxTime = document.getElementById("timeline_chart").getContext("2d");
        timelineChart = new Chart(ctxTime, {
            type: "line",
            data: {
                labels: sortedDates.map(d => d.substring(5)), // display as MM-DD
                datasets: [{
                    label: "Frequency",
                    data: dailyCounts,
                    fill: true,
                    backgroundColor: "rgba(20, 184, 166, 0.12)",
                    borderColor: "#14b8a6",
                    borderWidth: 2,
                    tension: 0.35,
                    pointBackgroundColor: "#14b8a6",
                    pointRadius: 4,
                    pointHoverRadius: 6
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: "rgba(10, 17, 34, 0.95)",
                        borderColor: "rgba(255, 255, 255, 0.08)",
                        borderWidth: 1
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        grid: { color: "rgba(255, 255, 255, 0.04)" },
                        ticks: { color: "#94a3b8", stepSize: 1 }
                    },
                    x: {
                        grid: { display: false },
                        ticks: { color: "#94a3b8" }
                    }
                }
            }
        });
        
        // Scatter Plot of Magnitude vs. Depth (Reversed Depth)
        const scatterData = filteredEarthquakes.map(eq => ({
            x: eq.magnitude,
            y: eq.depth_km,
            label: eq.region_en,
            mag: eq.magnitude
        }));
        
        if (scatterChart) scatterChart.destroy();
        const ctxScatter = document.getElementById("scatter_chart").getContext("2d");
        scatterChart = new Chart(ctxScatter, {
            type: "scatter",
            data: {
                datasets: [{
                    label: "Earthquakes",
                    data: scatterData,
                    pointBackgroundColor: scatterData.map(d => getMarkerColor(d.mag)),
                    pointBorderColor: "#ffffff",
                    pointBorderWidth: 0.8,
                    pointRadius: 5,
                    pointHoverRadius: 7
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: "rgba(10, 17, 34, 0.95)",
                        borderColor: "rgba(255, 255, 255, 0.08)",
                        borderWidth: 1,
                        callbacks: {
                            label: function(context) {
                                const pt = context.raw;
                                return `Mag: ${pt.x.toFixed(1)} | Depth: ${pt.y} km | ${pt.label}`;
                            }
                        }
                    }
                },
                scales: {
                    y: {
                        reverse: true, // GEOPHYSICALLY CORRECT: deeper is lower on graph!
                        grid: { color: "rgba(255, 255, 255, 0.04)" },
                        title: { display: true, text: "Depth (km)", color: "#64748b", font: { size: 10 } },
                        ticks: { color: "#94a3b8" }
                    },
                    x: {
                        grid: { color: "rgba(255, 255, 255, 0.04)" },
                        title: { display: true, text: "Magnitude", color: "#64748b", font: { size: 10 } },
                        ticks: { color: "#94a3b8" }
                    }
                }
            }
        });
    }

    // 8. Render interactive list table
    function renderTable() {
        eventsTableBody.innerHTML = "";
        
        if (filteredEarthquakes.length === 0) {
            eventsTableBody.innerHTML = `
                <tr>
                    <td colspan="4" style="text-align: center; color: var(--text-muted); padding: 30px;">
                        <i class="fa-solid fa-triangle-exclamation" style="font-size: 20px; margin-bottom: 8px; display: block;"></i>
                        No events match current filter conditions.
                    </td>
                </tr>
            `;
            return;
        }
        
        filteredEarthquakes.forEach(eq => {
            const tr = document.createElement("tr");
            tr.id = `table_row_${eq.id}`;
            tr.dataset.id = eq.id;
            
            // Magnitude Badge styling
            let magClass = "mag-minor";
            if (eq.magnitude >= 4.5) magClass = "mag-strong";
            else if (eq.magnitude >= 3.0) magClass = "mag-moderate";
            
            // Format Time
            const [datePart, timePart] = eq.local_time.split(" ");
            const shortTime = timePart.substring(0, 5); // HH:MM
            
            tr.innerHTML = `
                <td>
                    <span class="mag-indicator ${magClass}">${eq.magnitude.toFixed(1)}</span>
                </td>
                <td class="time-cell">
                    <span class="date">${datePart.substring(5)}</span>
                    <span class="hour">${shortTime}</span>
                </td>
                <td class="depth-cell">${eq.depth_km} km</td>
                <td class="region-cell">
                    <span class="th-title">${eq.region_th}</span>
                    <span class="en-title">${eq.region_en}</span>
                </td>
            `;
            
            // Row Click listener: Fly to point and open popup!
            tr.addEventListener("click", () => {
                const marker = markerMap[eq.id];
                if (marker) {
                    map.setView(marker.getLatLng(), 8, { animate: true, duration: 1.0 });
                    marker.openPopup();
                }
                highlightTableRow(eq.id);
            });
            
            eventsTableBody.appendChild(tr);
        });
    }

    // Highlight row on selection
    function highlightTableRow(id) {
        document.querySelectorAll("#events_table_body tr").forEach(row => {
            row.classList.remove("active-row");
        });
        const selectedRow = document.getElementById(`table_row_${id}`);
        if (selectedRow) {
            selectedRow.classList.add("active-row");
            // Scroll table to active row
            selectedRow.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
    }

    // 9. Sorting Table Logic
    function setupTableSorting() {
        document.querySelectorAll("#events_table th.sortable").forEach(th => {
            th.addEventListener("click", () => {
                const col = th.getAttribute("data-sort");
                
                // Toggle direction if clicking same column
                if (currentSortColumn === col) {
                    currentSortDirection = currentSortDirection === "asc" ? "desc" : "asc";
                } else {
                    currentSortColumn = col;
                    currentSortDirection = "desc"; // Default to descending
                }
                
                // Refresh sort icons
                document.querySelectorAll("#events_table th.sortable i").forEach(i => {
                    i.className = "fa-solid fa-sort";
                });
                
                const icon = th.querySelector("i");
                if (currentSortDirection === "asc") {
                    icon.className = "fa-solid fa-sort-up";
                } else {
                    icon.className = "fa-solid fa-sort-down";
                }
                
                applyFilters();
            });
        });
    }

    function sortFilteredData() {
        filteredEarthquakes.sort((a, b) => {
            let valA = a[currentSortColumn];
            let valB = b[currentSortColumn];
            
            // Normalize strings vs floats
            if (typeof valA === "string") {
                return currentSortDirection === "asc" 
                    ? valA.localeCompare(valB)
                    : valB.localeCompare(valA);
            } else {
                return currentSortDirection === "asc"
                    ? valA - valB
                    : valB - valA;
            }
        });
    }

    // 10. Event listeners & sync
    function setupEventListeners() {
        // Search filter
        searchInput.addEventListener("input", applyFilters);
        clearSearchBtn.addEventListener("click", () => {
            searchInput.value = "";
            applyFilters();
        });
        
        // Magnitude Range sliders sync
        minMagInput.addEventListener("input", () => {
            let minVal = parseFloat(minMagInput.value);
            let maxVal = parseFloat(maxMagInput.value);
            if (minVal > maxVal) {
                minMagInput.value = maxVal;
                minVal = maxVal;
            }
            magRangeLabel.textContent = `${minVal.toFixed(1)} – ${maxVal.toFixed(1)}`;
            applyFilters();
        });
        
        maxMagInput.addEventListener("input", () => {
            let minVal = parseFloat(minMagInput.value);
            let maxVal = parseFloat(maxMagInput.value);
            if (maxVal < minVal) {
                maxMagInput.value = minVal;
                maxVal = minVal;
            }
            magRangeLabel.textContent = `${minVal.toFixed(1)} – ${maxVal.toFixed(1)}`;
            applyFilters();
        });
        
        // Depth Range sliders sync
        minDepthInput.addEventListener("input", () => {
            let minVal = parseInt(minDepthInput.value);
            let maxVal = parseInt(maxDepthInput.value);
            if (minVal > maxVal) {
                minDepthInput.value = maxVal;
                minVal = maxVal;
            }
            depthRangeLabel.textContent = `${minVal} – ${maxVal} km`;
            applyFilters();
        });
        
        maxDepthInput.addEventListener("input", () => {
            let minVal = parseInt(minDepthInput.value);
            let maxVal = parseInt(maxDepthInput.value);
            if (maxVal < minVal) {
                maxDepthInput.value = minVal;
                maxVal = minVal;
            }
            depthRangeLabel.textContent = `${minVal} – ${maxVal} km`;
            applyFilters();
        });
        
        // Date Inputs
        startDateInput.addEventListener("change", () => {
            if (startDateInput.value > endDateInput.value) {
                endDateInput.value = startDateInput.value;
            }
            applyFilters();
        });
        
        endDateInput.addEventListener("change", () => {
            if (endDateInput.value < startDateInput.value) {
                startDateInput.value = endDateInput.value;
            }
            applyFilters();
        });
        
        // Reset Filters Button
        resetFiltersBtn.addEventListener("click", () => {
            searchInput.value = "";
            startDateInput.value = "2026-05-18";
            endDateInput.value = "2026-05-26";
            
            // Recalculate original bounds
            setupFiltersBoundaries();
            
            // Sort state reset
            currentSortColumn = "local_time";
            currentSortDirection = "desc";
            document.querySelectorAll("#events_table th.sortable i").forEach(i => {
                i.className = "fa-solid fa-sort";
            });
            
            applyFilters();
        });
    }

    // Auxiliary loading states
    function showLoadingState() {
        eventsTableBody.innerHTML = `
            <tr>
                <td colspan="4" style="text-align: center; color: var(--text-muted); padding: 40px;">
                    <i class="fa-solid fa-spinner fa-spin-pulse" style="font-size: 24px; margin-bottom: 12px; display: block; color: var(--color-blue)"></i>
                    Compiling Seismic Records...
                </td>
            </tr>
        `;
        statMaxMagLoc.textContent = "Computing...";
    }

    // Launch!
    init();
});
