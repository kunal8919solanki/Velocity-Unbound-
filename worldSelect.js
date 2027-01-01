import { MAPS, MAP_BY_ID, getMap, WORLD_SIZE } from '../worlds/maps.js';
import { WeatherSystem } from '../systems/weather.js';
import { DayNightSystem } from '../systems/dayNight.js';
import { VEHICLE_SPECS, VEHICLE_BY_ID } from '../vehicles/vehicleSpecs.js';
import { h, UI, clear } from '../ui/ui.js';

export function createWorldSelectScreen(onSelect, onBack) {
    const overlay = document.createElement('div');
    overlay.id = 'worldSelect';
    overlay.className = 'screen';
    overlay.innerHTML = `
      <div class="screen-overlay"></div>
      <div class="world-select-container">
        <div class="page-header">
          <h2>SELECT WORLD</h2>
          <p class="page-subtitle">Choose your open-world environment</p>
        </div>
        <div class="world-grid">
          ${MAPS.map((map, i) => `
            <div class="world-card" data-id="${map.id}" style="
              background: linear-gradient(135deg, ${map.colors.background} 0%, ${map.colors.primary} 100%);
              border: 2px solid ${map.colors.border};
            ">
              <div class="world-card-inner">
                <div class="world-preview" style="height: 180px; background: ${map.colors.surface}; position: relative; overflow: hidden;">
                  <div class="world-atmosphere"></div>
                  <canvas class="world-preview-canvas" width="300" height="180" style="position:absolute; inset:0;"></canvas>
                </div>
                <div class="world-info">
                  <h3 class="world-name">${map.name}</h3>
                  <p class="world-desc">${map.description}</p>
                  <p class="world-weather">${map.weather}</p>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
        <div class="world-select-footer">
          <button class="btn primary-btn" id="startBtn">START DRIVING</button>
          <button class="btn secondary-btn" id="backBtn">BACK</button>
        </div>
      </div>
    `;

    // Initialize canvas previews for each world
    const worldCanvases = overlay.querySelectorAll('.world-preview-canvas');
    worldCanvases.forEach((canvas, i) => {
        const map = MAPS[i];
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        // Draw a simple procedural preview
        ctx.fillStyle = map.colors.surface;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        // Draw some simple terrain features
        ctx.fillStyle = map.colors.accent;
        for (let j = 0; j < 5; j++) {
            const x = (Math.random() * canvas.width);
            const y = (Math.random() * canvas.height);
            ctx.beginPath();
            ctx.arc(x, y, 30 + Math.random() * 40, 0, Math.PI * 2);
            ctx.fill();
        }
    });

    // Wire buttons
    const startBtn = overlay.querySelector('#startBtn');
    const backBtn = overlay.querySelector('#backBtn');

    startBtn.addEventListener('click', () => {
        const selectedMapId = document.querySelector('.world-card.selected')?.dataset.id;
        if (selectedMapId) {
            onSelect(selectedMapId);
        } else {
            // Default to first map
            onSelect(MAPS[0].id);
        }
    });

    backBtn.addEventListener('click', () => {
        onBack();
    });

    // Card selection
    const worldCards = overlay.querySelectorAll('.world-card');
    worldCards.forEach(card => {
        card.addEventListener('click', () => {
            worldCards.forEach(c => c.classList.remove('selected'));
            card.classList.add('selected');
        });
    });

    // Initial selection
    worldCards[0]?.classList.add('selected');

    return overlay;
}