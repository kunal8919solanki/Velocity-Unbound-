export function createGarageScreen(onBack, onCustomize) {
    const overlay = document.createElement('div');
    overlay.id = 'screen-garage';
    overlay.className = 'screen';
    overlay.innerHTML = `
      <div class="garage-top">
        <div>
          <div class="g-cat">VEHICLE</div>
          <div class="g-name" id="garageCarName">Sports Car</div>
          <div class="g-desc" id="garageCarDesc">A high-performance sports car</div>
        </div>
        <div class="garage-actions">
          <button class="btn" id="customizeBtn">CUSTOMIZE</button>
          <button class="btn" id="resetBtn">RESET</button>
        </div>
      </div>
      <div class="garage-bottom">
        <button class="btn" id="closeBtn">CLOSE</button>
        <span class="garage-hint">Select a vehicle from your collection</span>
      </div>
    `;

    // Wire buttons
    const customizeBtn = overlay.querySelector('#customizeBtn');
    const resetBtn = overlay.querySelector('#resetBtn');
    const closeBtn = overlay.querySelector('#closeBtn');

    customizeBtn.addEventListener('click', () => {
        onCustomize();
    });

    resetBtn.addEventListener('click', () => {
        // Reset customization to defaults
        if (onBack) onBack();
    });

    closeBtn.addEventListener('click', () => {
        onBack();
    });

    return overlay;
}