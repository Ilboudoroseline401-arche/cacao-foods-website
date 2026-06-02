// Weather Dashboard API Configuration
const API_BASE = 'https://api.open-meteo.com/v1';
const GEOCODING_API = 'https://geocoding-api.open-meteo.com/v1/search';

// Default location (can be changed)
let currentLat = 5.3536;
let currentLon = -4.0369;
let currentCity = 'Abidjan, Côte d\'Ivoire';

// DOM Elements
const cityInput = document.getElementById('cityInput');
const searchBtn = document.getElementById('searchBtn');
const locationBtn = document.getElementById('locationBtn');
const loadingSpinner = document.getElementById('loadingSpinner');
const errorMessage = document.getElementById('errorMessage');
const currentWeather = document.getElementById('currentWeather');
const forecastGrid = document.getElementById('forecastGrid');
const hourlyScroll = document.getElementById('hourlyScroll');
const alertsContainer = document.getElementById('alertsContainer');

// Event Listeners
searchBtn.addEventListener('click', searchWeather);
cityInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') searchWeather();
});
locationBtn.addEventListener('click', getLocation);

// Initialize
window.addEventListener('load', () => {
    fetchWeather(currentLat, currentLon);
});

/**
 * Search for weather by city name
 */
async function searchWeather() {
    const city = cityInput.value.trim();
    if (!city) {
        showError('Veuillez entrer un nom de ville');
        return;
    }

    showLoading(true);
    hideError();

    try {
        // Geocode the city name
        const response = await fetch(
            `${GEOCODING_API}?name=${encodeURIComponent(city)}&count=1&language=fr&format=json`
        );

        if (!response.ok) throw new Error('Erreur de géocodage');

        const data = await response.json();

        if (!data.results || data.results.length === 0) {
            showError(`Ville non trouvée: ${city}`);
            showLoading(false);
            return;
        }

        const location = data.results[0];
        currentLat = location.latitude;
        currentLon = location.longitude;
        currentCity = `${location.name}${location.admin1 ? ', ' + location.admin1 : ''}${location.country ? ', ' + location.country : ''}`;

        await fetchWeather(currentLat, currentLon);
    } catch (error) {
        console.error('Erreur:', error);
        showError('Erreur lors de la recherche. Veuillez réessayer.');
    } finally {
        showLoading(false);
    }
}

/**
 * Get user's current location
 */
async function getLocation() {
    showLoading(true);
    hideError();

    if (!navigator.geolocation) {
        showError('La géolocalisation n\'est pas supportée par votre navigateur');
        showLoading(false);
        return;
    }

    navigator.geolocation.getCurrentPosition(
        async (position) => {
            currentLat = position.coords.latitude;
            currentLon = position.coords.longitude;
            
            // Try to get city name from coordinates
            try {
                const response = await fetch(
                    `${GEOCODING_API}?latitude=${currentLat}&longitude=${currentLon}&format=json`
                );
                const data = await response.json();
                if (data.results && data.results.length > 0) {
                    const location = data.results[0];
                    currentCity = `${location.name}${location.admin1 ? ', ' + location.admin1 : ''}`;
                }
            } catch (e) {
                console.warn('Could not get city name:', e);
            }

            await fetchWeather(currentLat, currentLon);
        },
        (error) => {
            showError('Impossible d\'accéder à votre localisation. ' + error.message);
            showLoading(false);
        }
    );
}

/**
 * Fetch weather data from Open-Meteo API
 */
async function fetchWeather(lat, lon) {
    showLoading(true);
    hideError();

    try {
        const url = `${API_BASE}/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,pressure_msl,surface_pressure,visibility,evapotranspiration&hourly=temperature_2m,weather_code,precipitation_probability,precipitation,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,sunrise,sunset,uv_index_max&timezone=auto&forecast_days=16`;

        const response = await fetch(url);

        if (!response.ok) throw new Error('Erreur API');

        const data = await response.json();

        // Update UI with weather data
        updateCurrentWeather(data);
        updateForecast(data);
        updateHourlyForecast(data);
        generateAlerts(data);

        cityInput.value = '';
    } catch (error) {
        console.error('Erreur:', error);
        showError('Erreur lors du chargement des données météo');
    } finally {
        showLoading(false);
    }
}

/**
 * Update current weather display
 */
function updateCurrentWeather(data) {
    const current = data.current;
    const daily = data.daily;

    // Location
    document.getElementById('cityName').textContent = currentCity;
    document.getElementById('lastUpdate').textContent = 
        `Dernière mise à jour: ${new Date(current.time).toLocaleTimeString('fr-FR')}`;

    // Temperature
    document.getElementById('temperature').textContent = 
        `${Math.round(current.temperature_2m)}°C`;

    // Weather description
    const weatherDesc = getWeatherDescription(current.weather_code);
    document.getElementById('weatherDesc').textContent = weatherDesc;
    document.getElementById('weatherIcon').src = 
        getWeatherIcon(current.weather_code, current.is_day);

    // Details
    document.getElementById('humidity').textContent = `${current.relative_humidity_2m}%`;
    document.getElementById('windSpeed').textContent = 
        `${Math.round(current.wind_speed_10m || 0)} km/h`;
    document.getElementById('pressure').textContent = 
        `${Math.round(current.pressure_msl || current.surface_pressure)} hPa`;
    document.getElementById('visibility').textContent = 
        `${(current.visibility / 1000).toFixed(1)} km`;
    document.getElementById('uvIndex').textContent = 
        `${daily.uv_index_max[0].toFixed(1)}`;
    document.getElementById('precipitation').textContent = 
        `${(current.precipitation || 0).toFixed(1)} mm`;

    // Sunrise/Sunset
    const sunrise = new Date(daily.sunrise[0]);
    const sunset = new Date(daily.sunset[0]);
    document.getElementById('sunrise').textContent = 
        sunrise.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    document.getElementById('sunset').textContent = 
        sunset.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

/**
 * Update 5-day forecast
 */
function updateForecast(data) {
    const daily = data.daily;
    forecastGrid.innerHTML = '';

    // Show 5 days
    for (let i = 1; i < 6; i++) {
        const date = new Date(daily.time[i]);
        const card = document.createElement('div');
        card.className = 'forecast-card';
        card.innerHTML = `
            <div class="forecast-day">${getDay(date)}</div>
            <div class="forecast-date">${date.toLocaleDateString('fr-FR', { month: 'short', day: 'numeric' })}</div>
            <img src="${getWeatherIcon(daily.weather_code[i], true)}" alt="Icône" class="forecast-icon">
            <div class="forecast-temp">
                <span class="forecast-max">${Math.round(daily.temperature_2m_max[i])}°</span>
                <span class="forecast-min">${Math.round(daily.temperature_2m_min[i])}°</span>
            </div>
            <div class="forecast-desc">${getWeatherDescription(daily.weather_code[i])}</div>
            <div style="font-size: 0.8em; color: #666; margin-top: 5px;">
                🌧️ ${Math.round(daily.precipitation_sum[i] || 0)}mm
            </div>
        `;
        forecastGrid.appendChild(card);
    }
}

/**
 * Update hourly forecast
 */
function updateHourlyForecast(data) {
    const hourly = data.hourly;
    const now = new Date();
    hourlyScroll.innerHTML = '';

    // Show next 24 hours
    for (let i = 0; i < 24; i++) {
        const hourDate = new Date(now.getTime() + i * 3600 * 1000);
        const hourIndex = Math.floor(i);

        const card = document.createElement('div');
        card.className = 'hourly-card';
        card.innerHTML = `
            <div class="hourly-time">${hourDate.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</div>
            <img src="${getWeatherIcon(hourly.weather_code[hourIndex], true)}" alt="Icône" class="hourly-icon">
            <div class="hourly-temp">${Math.round(hourly.temperature_2m[hourIndex])}°C</div>
            <div style="font-size: 0.75em; opacity: 0.8;">
                💧 ${hourly.precipitation_probability[hourIndex]}%
            </div>
        `;
        hourlyScroll.appendChild(card);
    }
}

/**
 * Generate agricultural alerts
 */
function generateAlerts(data) {
    const current = data.current;
    const daily = data.daily;
    alertsContainer.innerHTML = '';
    const alerts = [];

    // Temperature alerts
    const temp = current.temperature_2m;
    if (temp > 35) {
        alerts.push({
            type: 'danger',
            icon: 'fa-thermometer-full',
            title: '⚠️ Température très élevée',
            message: `${temp}°C - Risque de stress hydrique pour les plants de cacao. Arrosage recommandé.`
        });
    } else if (temp < 15) {
        alerts.push({
            type: 'warning',
            icon: 'fa-snowflake',
            title: '⚠️ Température basse',
            message: `${temp}°C - Croissance ralentie possible. Vérifiez les plantules.`
        });
    }

    // Humidity alerts
    const humidity = current.relative_humidity_2m;
    if (humidity > 85) {
        alerts.push({
            type: 'warning',
            icon: 'fa-droplets',
            title: '💧 Humidité très élevée',
            message: 'Risque accru de maladies fongiques. Améliorez la ventilation.'
        });
    } else if (humidity < 30) {
        alerts.push({
            type: 'warning',
            icon: 'fa-wind',
            title: '🌬️ Humidité très basse',
            message: 'Risque de dessiccation. Arrosage recommandé.'
        });
    }

    // Wind alerts
    const wind = current.wind_speed_10m || 0;
    if (wind > 30) {
        alerts.push({
            type: 'danger',
            icon: 'fa-wind',
            title: '💨 Vent très fort',
            message: `${wind} km/h - Risque de dommages aux feuilles. Prenez des mesures de protection.`
        });
    }

    // Precipitation alerts
    const precip = daily.precipitation_sum[0] || 0;
    if (precip > 50) {
        alerts.push({
            type: 'info',
            icon: 'fa-cloud-rain',
            title: '☔ Pluies importantes prévues',
            message: `${precip}mm attendus - Bonne irrigation naturelle pour vos plants.`
        });
    }

    // UV Index alerts
    const uv = daily.uv_index_max[0];
    if (uv > 8) {
        alerts.push({
            type: 'warning',
            icon: 'fa-sun',
            title: '☀️ Indice UV très élevé',
            message: `Indice ${uv.toFixed(1)} - Risque de brûlure des feuilles exposées. Ombrage recommandé.`
        });
    }

    // Display alerts
    if (alerts.length === 0) {
        const noAlert = document.createElement('div');
        noAlert.className = 'alert-item info';
        noAlert.innerHTML = `
            <i class="fas fa-check-circle"></i>
            <div class="alert-text">
                <div class="alert-title">✅ Bonnes conditions</div>
                <div class="alert-message">Les conditions météorologiques sont favorables pour vos cultures.</div>
            </div>
        `;
        alertsContainer.appendChild(noAlert);
    } else {
        alerts.forEach(alert => {
            const alertDiv = document.createElement('div');
            alertDiv.className = `alert-item ${alert.type}`;
            alertDiv.innerHTML = `
                <i class="fas ${alert.icon}"></i>
                <div class="alert-text">
                    <div class="alert-title">${alert.title}</div>
                    <div class="alert-message">${alert.message}</div>
                </div>
            `;
            alertsContainer.appendChild(alertDiv);
        });
    }
}

/**
 * Get weather description from WMO code
 */
function getWeatherDescription(code) {
    const descriptions = {
        0: 'Ciel dégagé',
        1: 'Partiellement nuageux',
        2: 'Partiellement nuageux',
        3: 'Couvert',
        45: 'Brouillard',
        48: 'Brouillard givrant',
        51: 'Bruine légère',
        53: 'Bruine modérée',
        55: 'Bruine dense',
        61: 'Pluie légère',
        63: 'Pluie modérée',
        65: 'Pluie dense',
        71: 'Neige légère',
        73: 'Neige modérée',
        75: 'Neige dense',
        80: 'Averses légères',
        81: 'Averses modérées',
        82: 'Averses violentes',
        85: 'Averses de neige légères',
        86: 'Averses de neige denses',
        95: 'Orage',
        96: 'Orage avec grêle légère',
        99: 'Orage avec grêle dense'
    };
    return descriptions[code] || 'Temps variable';
}

/**
 * Get weather icon URL
 */
function getWeatherIcon(code, isDay) {
    const baseUrl = 'https://cdn.weatherapi.com/weather/';
    
    const icons = {
        0: `${baseUrl}${isDay ? '128x128/day' : '128x128/night'}/113.png`, // Clear
        1: `${baseUrl}128x128/day/116.png`, // Partly cloudy
        2: `${baseUrl}128x128/day/119.png`, // Partly cloudy
        3: `${baseUrl}128x128/day/122.png`, // Overcast
        45: `${baseUrl}128x128/day/143.png`, // Fog
        48: `${baseUrl}128x128/day/260.png`, // Fog rime
        51: `${baseUrl}128x128/day/266.png`, // Light drizzle
        53: `${baseUrl}128x128/day/263.png`, // Moderate drizzle
        55: `${baseUrl}128x128/day/263.png`, // Dense drizzle
        61: `${baseUrl}128x128/day/293.png`, // Light rain
        63: `${baseUrl}128x128/day/296.png`, // Moderate rain
        65: `${baseUrl}128x128/day/299.png`, // Heavy rain
        71: `${baseUrl}128x128/day/320.png`, // Light snow
        73: `${baseUrl}128x128/day/323.png`, // Moderate snow
        75: `${baseUrl}128x128/day/326.png`, // Heavy snow
        80: `${baseUrl}128x128/day/356.png`, // Light showers
        81: `${baseUrl}128x128/day/359.png`, // Moderate showers
        82: `${baseUrl}128x128/day/362.png`, // Heavy showers
        85: `${baseUrl}128x128/day/329.png`, // Light snow showers
        86: `${baseUrl}128x128/day/332.png`, // Heavy snow showers
        95: `${baseUrl}128x128/day/386.png`, // Thunderstorm
        96: `${baseUrl}128x128/day/389.png`, // Thunderstorm with hail
        99: `${baseUrl}128x128/day/392.png` // Thunderstorm with heavy hail
    };

    return icons[code] || `${baseUrl}128x128/day/113.png`;
}

/**
 * Get day name
 */
function getDay(date) {
    const days = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
    return days[date.getDay()];
}

/**
 * UI Helper Functions
 */
function showLoading(show) {
    if (show) {
        loadingSpinner.classList.remove('hidden');
    } else {
        loadingSpinner.classList.add('hidden');
    }
}

function showError(message) {
    errorMessage.textContent = message;
    errorMessage.classList.remove('hidden');
}

function hideError() {
    errorMessage.classList.add('hidden');
}
