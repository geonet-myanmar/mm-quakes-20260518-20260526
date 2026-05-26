# Myanmar Seismic Analytics Dashboard (May 18 - 26, 2026)

An interactive, responsive dashboard for visualizing and analyzing seismic events occurring within Myanmar between May 18, 2026, and May 26, 2026. 

## 🌍 Overview
This project maps out earthquake events within Myanmar using the official data recorded by the **Thai Meteorological Department (TMD)**. The dashboard provides a comprehensive view of recent seismicity alongside a tectonic lineament overlay to help visualize the correlation between seismic activity and active fault lines in the region.

## 🚀 Features
- **Interactive Seismotectonic Map**: Built with Leaflet.js, featuring color-coded and size-scaled markers based on earthquake magnitude.
- **Tectonic Lineaments**: Overlay of the 2011 Myanmar Tectonic Map, showing regional faults and geological boundaries.
- **Live Filtering**: Filter earthquakes dynamically by region name, date range, magnitude range, and depth range.
- **Analytical Insights**:
  - Key Performance Indicators (Total Events, Max Magnitude, Avg Depth).
  - Magnitude Distribution Bar Chart.
  - Daily Seismic Frequency Timeline.
  - Depth vs. Magnitude Correlation Scatter Plot.
- **Responsive Data Feed**: An interactive event table that syncs with all current map filters.
- **Serverless Architecture**: All data is statically baked into `data.js`, meaning the app can be run completely offline with no backend server required.

## 💻 Tech Stack
- **Structure**: HTML5
- **Styling**: Vanilla CSS3 (Custom Glassmorphism & Dark UI)
- **Logic**: Vanilla JavaScript (ES6)
- **Mapping**: [Leaflet.js](https://leafletjs.com/) (v1.9.4)
- **Charts**: [Chart.js](https://www.chartjs.org/) (v4+)

## 📡 Data Sources
- **Earthquake Data**: Scraped from the official [Thai Meteorological Department (TMD)](https://earthquake.tmd.go.th/) database.
- **Tectonic Data**: Sourced from the Myanmar Tectonic Map (2011).

## 🛠️ Local Development
To run this dashboard locally on your machine:
1. Clone the repository:
   ```bash
   git clone https://github.com/geonet-myanmar/mm-quakes-20260518-20260526.git
   ```
2. Navigate to the project directory:
   ```bash
   cd mm-quakes-20260518-20260526
   ```
3. Open `index.html` in your web browser. Because the data is loaded via a local static JS file (`data.js`), you do not need to start a local web server (unless preferred).

## 📜 License
This project is for educational and analytical purposes. Earthquake data belongs to the Thai Meteorological Department.
