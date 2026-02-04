// API Configuration
const CONFIG = {
    API_KEY: "055cbfae88e5e2792c8646abd8734c45",
    BASE_URL: "https://api.openweathermap.org/data/2.5",
    GEO_URL: "https://api.openweathermap.org/geo/1.0",
    UNITS: "metric"
};

// State Management
const state = {
    currentCity: null,
    currentData: null,
    hourlyData: null,
    forecastData: null,
    recentSearches: JSON.parse(localStorage.getItem('recentSearches')) || [],
    theme: localStorage.getItem('theme') || 'dark'
};

// DOM Elements
const elements = {
    cityInput: document.getElementById('cityInput'),
    searchBtn: document.getElementById('searchBtn'),
    locationBtn: document.getElementById('locationBtn'),
    themeToggle: document.getElementById('themeToggle'),
    suggestions: document.getElementById('suggestions'),
    notification: document.getElementById('notification'),
    loader: document.getElementById('loader'),
    tabs: document.querySelectorAll('.tab'),
    tabContents: document.querySelectorAll('.tab-content'),
    recentList: document.getElementById('recentList')
};

// Utility Functions
const utils = {
    debounce: (func, delay) => {
        let timeoutId;
        return (...args) => {
            clearTimeout(timeoutId);
            timeoutId = setTimeout(() => func.apply(null, args), delay);
        };
    },

    formatTime: (timestamp, timezone = 0) => {
        const date = new Date((timestamp + timezone) * 1000);
        return date.toLocaleTimeString('en-US', { 
            hour: '2-digit', 
            minute: '2-digit',
            timeZone: 'UTC'
        });
    },

    formatDate: (timestamp) => {
        const date = new Date(timestamp * 1000);
        return date.toLocaleDateString('en-US', { 
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        });
    },

    formatDay: (timestamp) => {
        const date = new Date(timestamp * 1000);
        return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    },

    getCurrentDateTime: () => {
        const now = new Date();
        return now.toLocaleDateString('en-US', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    },

    kelvinToCelsius: (kelvin) => Math.round(kelvin - 273.15),

    metersToKm: (meters) => (meters / 1000).toFixed(1),

    getWindDirection: (degree) => {
        const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
        return directions[Math.round(degree / 45) % 8];
    },

    capitalize: (str) => str.charAt(0).toUpperCase() + str.slice(1)
};

// Notification System
const notification = {
    show: (message, type = 'info') => {
        elements.notification.textContent = message;
        elements.notification.className = `notification show ${type}`;
        setTimeout(() => {
            elements.notification.classList.remove('show');
        }, 3000);
    },

    error: (message) => notification.show(message, 'error'),
    success: (message) => notification.show(message, 'success')
};

// Loader
const loader = {
    show: () => elements.loader.classList.add('show'),
    hide: () => elements.loader.classList.remove('show')
};

// API Service
const api = {
    fetchWeather: async (city) => {
        try {
            const url = `${CONFIG.BASE_URL}/weather?q=${city}&appid=${CONFIG.API_KEY}&units=${CONFIG.UNITS}`;
            const response = await fetch(url);
            
            if (!response.ok) {
                throw new Error(response.status === 404 ? 'City not found' : 'Failed to fetch weather data');
            }
            
            return await response.json();
        } catch (error) {
            throw error;
        }
    },

    fetchWeatherByCoords: async (lat, lon) => {
        try {
            const url = `${CONFIG.BASE_URL}/weather?lat=${lat}&lon=${lon}&appid=${CONFIG.API_KEY}&units=${CONFIG.UNITS}`;
            const response = await fetch(url);
            
            if (!response.ok) {
                throw new Error('Failed to fetch weather data');
            }
            
            return await response.json();
        } catch (error) {
            throw error;
        }
    },

    fetchHourlyForecast: async (lat, lon) => {
        try {
            const url = `${CONFIG.BASE_URL}/forecast?lat=${lat}&lon=${lon}&appid=${CONFIG.API_KEY}&units=${CONFIG.UNITS}`;
            const response = await fetch(url);
            
            if (!response.ok) {
                throw new Error('Failed to fetch forecast data');
            }
            
            const data = await response.json();
            // Get next 24 hours (8 entries, 3-hour intervals)
            return data.list.slice(0, 8);
        } catch (error) {
            throw error;
        }
    },

    fetchFiveDayForecast: async (lat, lon) => {
        try {
            const url = `${CONFIG.BASE_URL}/forecast?lat=${lat}&lon=${lon}&appid=${CONFIG.API_KEY}&units=${CONFIG.UNITS}`;
            const response = await fetch(url);
            
            if (!response.ok) {
                throw new Error('Failed to fetch forecast data');
            }
            
            const data = await response.json();
            
            // Group by day and get one forecast per day (around noon)
            const dailyData = [];
            const processedDates = new Set();
            
            data.list.forEach(item => {
                const date = new Date(item.dt * 1000);
                const dateString = date.toDateString();
                
                if (!processedDates.has(dateString) && dailyData.length < 5) {
                    // Try to get the forecast closest to noon
                    const hour = date.getHours();
                    if (hour >= 11 && hour <= 14) {
                        dailyData.push(item);
                        processedDates.add(dateString);
                    }
                }
            });
            
            // If we don't have enough, fill with whatever we have
            if (dailyData.length < 5) {
                const remainingDates = new Set();
                data.list.forEach(item => {
                    const dateString = new Date(item.dt * 1000).toDateString();
                    if (!processedDates.has(dateString) && dailyData.length < 5) {
                        dailyData.push(item);
                        processedDates.add(dateString);
                    }
                });
            }
            
            return dailyData;
        } catch (error) {
            throw error;
        }
    },

    searchCities: async (query) => {
        try {
            const url = `${CONFIG.GEO_URL}/direct?q=${query}&limit=5&appid=${CONFIG.API_KEY}`;
            const response = await fetch(url);
            
            if (!response.ok) {
                throw new Error('Failed to search cities');
            }
            
            return await response.json();
        } catch (error) {
            console.error('City search error:', error);
            return [];
        }
    }
};

// UI Rendering
const ui = {
    renderCurrentWeather: (data) => {
        document.getElementById('cityName').textContent = `${data.name}, ${data.sys.country}`;
        document.getElementById('dateTime').textContent = utils.getCurrentDateTime();
        document.getElementById('temperature').textContent = `${Math.round(data.main.temp)}°`;
        document.getElementById('feelsLike').textContent = `Feels like ${Math.round(data.main.feels_like)}°`;
        document.getElementById('description').textContent = utils.capitalize(data.weather[0].description);
        document.getElementById('wind').textContent = `${data.wind.speed} m/s ${utils.getWindDirection(data.wind.deg)}`;
        document.getElementById('humidity').textContent = `${data.main.humidity}%`;
        document.getElementById('pressure').textContent = `${data.main.pressure} hPa`;
        document.getElementById('visibility').textContent = `${utils.metersToKm(data.visibility)} km`;
        document.getElementById('sunrise').textContent = utils.formatTime(data.sys.sunrise, data.timezone);
        document.getElementById('sunset').textContent = utils.formatTime(data.sys.sunset, data.timezone);
        
        const iconUrl = `https://openweathermap.org/img/wn/${data.weather[0].icon}@4x.png`;
        document.getElementById('weatherIcon').src = iconUrl;
    },

    renderHourlyForecast: (data) => {
        const container = document.getElementById('hourlyContainer');
        container.innerHTML = '';
        
        data.forEach((item, index) => {
            const time = new Date(item.dt * 1000);
            const hourlyItem = document.createElement('div');
            hourlyItem.className = 'hourly-item';
            hourlyItem.style.animationDelay = `${index * 0.1}s`;
            
            hourlyItem.innerHTML = `
                <div class="hourly-time">${time.getHours()}:00</div>
                <img class="hourly-icon" src="https://openweathermap.org/img/wn/${item.weather[0].icon}@2x.png" alt="">
                <div class="hourly-temp">${Math.round(item.main.temp)}°</div>
                <div class="hourly-desc">${utils.capitalize(item.weather[0].description)}</div>
            `;
            
            container.appendChild(hourlyItem);
        });
    },

    renderFiveDayForecast: (data) => {
        const container = document.getElementById('forecastContainer');
        container.innerHTML = '';
        
        data.forEach((item, index) => {
            const forecastItem = document.createElement('div');
            forecastItem.className = 'forecast-item';
            forecastItem.style.animationDelay = `${index * 0.1}s`;
            
            forecastItem.innerHTML = `
                <div class="forecast-day">${utils.formatDay(item.dt)}</div>
                <img class="forecast-icon" src="https://openweathermap.org/img/wn/${item.weather[0].icon}@2x.png" alt="">
                <div class="forecast-desc">${utils.capitalize(item.weather[0].description)}</div>
                <div class="forecast-temps">
                    <div class="forecast-high">${Math.round(item.main.temp_max)}°</div>
                    <div class="forecast-low">${Math.round(item.main.temp_min)}°</div>
                </div>
            `;
            
            container.appendChild(forecastItem);
        });
    },

    renderRecentSearches: () => {
        elements.recentList.innerHTML = '';
        
        state.recentSearches.slice(0, 5).forEach(city => {
            const item = document.createElement('div');
            item.className = 'recent-item';
            item.textContent = city;
            item.addEventListener('click', () => {
                elements.cityInput.value = city;
                searchWeather();
            });
            elements.recentList.appendChild(item);
        });
    },

    showSuggestions: (cities) => {
        elements.suggestions.innerHTML = '';
        
        if (cities.length === 0) {
            elements.suggestions.classList.remove('show');
            return;
        }
        
        cities.forEach(city => {
            const item = document.createElement('div');
            item.className = 'suggestion-item';
            item.textContent = `${city.name}, ${city.state ? city.state + ', ' : ''}${city.country}`;
            item.addEventListener('click', () => {
                elements.cityInput.value = city.name;
                searchWeather();
                elements.suggestions.classList.remove('show');
            });
            elements.suggestions.appendChild(item);
        });
        
        elements.suggestions.classList.add('show');
    },

    hideSuggestions: () => {
        setTimeout(() => {
            elements.suggestions.classList.remove('show');
        }, 200);
    }
};

// Recent Searches Management
const recentSearches = {
    add: (city) => {
        // Remove if already exists
        state.recentSearches = state.recentSearches.filter(c => c.toLowerCase() !== city.toLowerCase());
        // Add to beginning
        state.recentSearches.unshift(city);
        // Keep only 5 most recent
        state.recentSearches = state.recentSearches.slice(0, 5);
        // Save to localStorage
        localStorage.setItem('recentSearches', JSON.stringify(state.recentSearches));
        // Update UI
        ui.renderRecentSearches();
    }
};

// Theme Management
const theme = {
    toggle: () => {
        state.theme = state.theme === 'dark' ? 'light' : 'dark';
        theme.apply();
    },

    apply: () => {
        document.body.setAttribute('data-theme', state.theme);
        elements.themeToggle.querySelector('.theme-icon').textContent = 
            state.theme === 'dark' ? '🌙' : '☀️';
        localStorage.setItem('theme', state.theme);
    }
};

// Tab Management
const tabs = {
    switch: (tabName) => {
        elements.tabs.forEach(tab => {
            tab.classList.toggle('active', tab.dataset.tab === tabName);
        });
        
        elements.tabContents.forEach(content => {
            content.classList.toggle('active', content.id === tabName + 'Weather' || content.id === tabName);
        });
    }
};

// Main Weather Search Function
const searchWeather = async () => {
    const city = elements.cityInput.value.trim();
    
    if (!city) {
        notification.error('Please enter a city name');
        return;
    }
    
    loader.show();
    
    try {
        // Fetch current weather
        const weatherData = await api.fetchWeather(city);
        state.currentData = weatherData;
        state.currentCity = city;
        
        // Render current weather
        ui.renderCurrentWeather(weatherData);
        
        // Fetch and render hourly forecast
        const hourlyData = await api.fetchHourlyForecast(weatherData.coord.lat, weatherData.coord.lon);
        state.hourlyData = hourlyData;
        ui.renderHourlyForecast(hourlyData);
        
        // Fetch and render 5-day forecast
        const forecastData = await api.fetchFiveDayForecast(weatherData.coord.lat, weatherData.coord.lon);
        state.forecastData = forecastData;
        ui.renderFiveDayForecast(forecastData);
        
        // Add to recent searches
        recentSearches.add(weatherData.name);
        
        // Switch to current weather tab
        tabs.switch('current');
        
        notification.success('Weather data loaded successfully!');
    } catch (error) {
        notification.error(error.message || 'Failed to fetch weather data');
        console.error('Weather fetch error:', error);
    } finally {
        loader.hide();
    }
};

// Geolocation
const getLocationWeather = () => {
    if (!navigator.geolocation) {
        notification.error('Geolocation is not supported by your browser');
        return;
    }
    
    loader.show();
    
    navigator.geolocation.getCurrentPosition(
        async (position) => {
            try {
                const { latitude, longitude } = position.coords;
                
                // Fetch current weather
                const weatherData = await api.fetchWeatherByCoords(latitude, longitude);
                state.currentData = weatherData;
                state.currentCity = weatherData.name;
                
                // Update input
                elements.cityInput.value = weatherData.name;
                
                // Render current weather
                ui.renderCurrentWeather(weatherData);
                
                // Fetch and render hourly forecast
                const hourlyData = await api.fetchHourlyForecast(latitude, longitude);
                state.hourlyData = hourlyData;
                ui.renderHourlyForecast(hourlyData);
                
                // Fetch and render 5-day forecast
                const forecastData = await api.fetchFiveDayForecast(latitude, longitude);
                state.forecastData = forecastData;
                ui.renderFiveDayForecast(forecastData);
                
                // Add to recent searches
                recentSearches.add(weatherData.name);
                
                // Switch to current weather tab
                tabs.switch('current');
                
                notification.success('Location weather loaded!');
            } catch (error) {
                notification.error('Failed to fetch weather for your location');
                console.error('Location weather error:', error);
            } finally {
                loader.hide();
            }
        },
        (error) => {
            loader.hide();
            notification.error('Unable to retrieve your location');
            console.error('Geolocation error:', error);
        }
    );
};

// City search with debounce
const handleCitySearch = utils.debounce(async (query) => {
    if (query.length < 2) {
        ui.hideSuggestions();
        return;
    }
    
    try {
        const cities = await api.searchCities(query);
        ui.showSuggestions(cities);
    } catch (error) {
        console.error('City search error:', error);
    }
}, 300);

// Event Listeners
const initEventListeners = () => {
    // Search button
    elements.searchBtn.addEventListener('click', searchWeather);
    
    // Enter key on input
    elements.cityInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            searchWeather();
            ui.hideSuggestions();
        }
    });
    
    // City input for suggestions
    elements.cityInput.addEventListener('input', (e) => {
        handleCitySearch(e.target.value);
    });
    
    // Hide suggestions on blur
    elements.cityInput.addEventListener('blur', ui.hideSuggestions);
    
    // Location button
    elements.locationBtn.addEventListener('click', getLocationWeather);
    
    // Theme toggle
    elements.themeToggle.addEventListener('click', theme.toggle);
    
    // Tab switching
    elements.tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            tabs.switch(tab.dataset.tab);
        });
    });
    
    // Click outside to close suggestions
    document.addEventListener('click', (e) => {
        if (!elements.cityInput.contains(e.target) && !elements.suggestions.contains(e.target)) {
            ui.hideSuggestions();
        }
    });
};

// Initialize App
const init = () => {
    // Apply saved theme
    theme.apply();
    
    // Render recent searches
    ui.renderRecentSearches();
    
    // Initialize event listeners
    initEventListeners();
    
    // Load last searched city if available
    if (state.recentSearches.length > 0) {
        elements.cityInput.value = state.recentSearches[0];
        // Auto-load weather for last searched city
        searchWeather();
    } else {
        // Try to get user's location weather
        notification.show('Getting your location weather...', 'info');
        getLocationWeather();
    }
};

// Start the application
init();