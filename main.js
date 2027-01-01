import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { initInput, InputState } from './core/input.js';
import { getSave, writeSave, updateSave, addCredits, spendCredits, unlockVehicle, isUnlocked, getCustomization, setCustomization, markDiscovered, isDiscovered, recordStat } from './core/saveSystem.js';
import { getSettings, saveSettings, setSetting, applyQualityPreset, resetSettings, QUALITY_PRESETS } from './core/settings.js';
import { audio } from './systems/audio.js';
import { createSky } from './systems/sky.js';
import { DayNightSystem } from './systems/dayNight.js';
import { WeatherSystem } from './systems/weather.js';
import { CameraRig } from './systems/cameraRig.js';
import { Navigation } from './systems/navigation.js';
import { MissionRunner } from './systems/career.js';
import { World } from './worlds/world.js';
import { UI } from './ui/ui.js';
import { HUD } from './ui/hud.js';
import { createWorldSelectScreen } from './screens/worldSelect.js';
import { createGameplayScreen } from './screens/gameplay.js';
import { VEHICLE_SPECS, VEHICLE_BY_ID } from './vehicles/vehicleSpecs.js';
import { WORLD_SIZE, HALF_SIZE, MAPS, MAP_BY_ID, getMap } from './worlds/maps.js';
import { Vehicle } from './vehicles/vehicle.js';

// ———————————————————————————————————————————————————————————————————————————————————————————————————————
// SCREEN ENUMS
// ———————————————————————————————————————————————————————————————————————————————————————————————————————
const SCREEN = {
    SPLASH: 'splash',
    MAIN_MENU: 'mainMenu',
    WORLD_SELECT: 'worldSelect',
    GAMEPLAY: 'gameplay',
    GARAGE: 'garage',
    CAR_SELECT: 'carSelect',
    CUSTOMIZE: 'customize',
    SETTINGS: 'settings',
    PAUSE: 'pause',
    CAREER: 'career',
    CHALLENGE_RESULTS: 'challengeResults'
};

// ———————————————————————————————————————————————————————————————————————————————————————————————————————
// SCREEN MANAGER — creates/removes DOM overlays and tells each screen to activate/deactivate
// ———————————————————————————————————————————————————————————————————————————————————————————————————————
class ScreenManager {
    constructor() {
        this.overlays = {};
        this.active = null;
        this.container = document.getElementById('ui-root');
    }
    show(screenKey) {
        // hide current
        if (this.active && this.overlays[this.active]) {
            this.overlays[this.active].forEach(el => el.style.display = 'none');
        }
        // create screen on first show if overlay not registered yet
        if (!this.overlays[screenKey]) {
            // create the screen HTML based on screen key
            const screenDiv = document.createElement('div');
            screenDiv.className = 'screen';
            screenDiv.id = screenKey;
            switch (screenKey) {
                case SCREEN.WORLD_SELECT:
                    createWorldSelectScreen(() => { initGame(currentMapId); }, () => { screenManager.show(SCREEN.MAIN_MENU); });
                    break;
                case SCREEN.GAMEPLAY:
                    createGameplayScreen(() => { togglePause(); }, currentMapId, currentVehicleId);
                    break;
                case SCREEN.MAIN_MENU:
                    createMainMenuScreen();
                    break;
                case SCREEN.SPLASH:
                    createSplashScreen();
                    break;
                case SCREEN.GARAGE:
                    createGarageScreen(() => { screenManager.show(SCREEN.MAIN_MENU); }, () => { screenManager.show(SCREEN.CUSTOMIZE); });
                    break;
                case SCREEN.SETTINGS:
                    // settings creation would go here
                    break;
                case SCREEN.PAUSE:
                    // pause creation would go here
                    break;
                case SCREEN.CAR_SELECT:
                    const carSelectOverlay = document.createElement('div');
                    carSelectOverlay.id = SCREEN.CAR_SELECT;
                    carSelectOverlay.className = 'screen';
                    carSelectOverlay.innerHTML = `
            <div class="car-select-panel">
                <div class="car-select-header">
                    <span class="eyebrow">CAR SELECT</span>
                    <h1>Select Vehicle</h1>
                    <button class="btn btn-secondary" id="carSelectBack">Back</button>
                </div>
                <div class="car-select-grid">
                    <div class="car-select-card vortex_gt" data-vehicle="vortex_gt">
                        <div class="car-select-image"></div>
                        <div class="car-select-name">Vortex GT</div>
                        <div class="car-select-price">Free</div>
                    </div>
                    <div class="car-select-card velox_s" data-vehicle="velox_s">
                        <div class="car-select-image"></div>
                        <div class="car-select-name">Velox S</div>
                        <div class="car-select-price">16,000</div>
                    </div>
                    <div class="car-select-card apex_r9" data-vehicle="apex_r9">
                        <div class="car-select-image"></div>
                        <div class="car-select-name">Apex R9</div>
                        <div class="car-select-price">42,000</div>
                    </div>
                    <div class="car-select-card phantom_zr" data-vehicle="phantom_zr">
                        <div class="car-select-image"></div>
                        <div class="car-select-name">Phantom ZR</div>
                        <div class="car-select-price">68,000</div>
                    </div>
                    <div class="car-select-card nova_hyperion" data-vehicle="nova_hyperion">
                        <div class="car-select-image"></div>
                        <div class="car-select-name">Nova Hyperion</div>
                        <div class="car-select-price">180,000</div>
                    </div>
                    <div class="car-select-card thunderbolt_440" data-vehicle="thunderbolt_440">
                        <div class="car-select-image"></div>
                        <div class="car-select-name">Thunderbolt 440</div>
                        <div class="car-select-price">28,000</div>
                    </div>
                    <div class="car-select-card sierra_x7" data-vehicle="sierra_x7">
                        <div class="car-select-image"></div>
                        <div class="car-select-name">Sierra X7</div>
                        <div class="car-select-price">24,000</div>
                    </div>
                    <div class="car-select-card trail_blazer" data-vehicle="trail_blazer">
                        <div class="car-select-image"></div>
                        <div class="car-select-name">Trail Blazer</div>
                        <div class="car-select-price">Free</div>
                    </div>
                    <div class="car-select-card dune_ranger" data-vehicle="dune_ranger">
                        <div class="car-select-image"></div>
                        <div class="car-select-name">Dune Ranger</div>
                        <div class="car-select-price">Free</div>
                    </div>
                    <div class="car-select-card rally_storm" data-vehicle="rally_storm">
                        <div class="car-select-image"></div>
                        <div class="car-select-name">Rally Storm</div>
                        <div class="car-select-price">32,000</div>
                    </div>
                    <div class="car-select-card classic_roadster" data-vehicle="classic_roadster">
                        <div class="car-select-image"></div>
                        <div class="car-select-name">Classic Roadster</div>
                        <div class="car-select-price">Free</div>
                    </div>
                </div>
                <div class="car-select-footer">
                    <p>Earn credits to unlock more vehicles</p>
                </div>
            </div>
        `;
                    document.body.appendChild(carSelectOverlay);
                    const carSelectBack = carSelectOverlay.querySelector('#carSelectBack');
                    const carSelectCards = carSelectOverlay.querySelectorAll('.car-select-card');
                    carSelectBack.addEventListener('click', () => { screenManager.show(SCREEN.MAIN_MENU); });
                    carSelectCards.forEach(card => {
                        card.addEventListener('click', () => {
                            const vehicleId = card.getAttribute('data-vehicle');
                            // Check if vehicle is unlocked
                            const save = getSave();
                            const unlocked = isUnlocked(vehicleId);
                            if (!unlocked) {
                                alert('This vehicle is locked. Earn more credits to unlock!');
                                return;
                            }
                            // Unlock vehicle and start game
                            screenManager.show(SCREEN.MAIN_MENU);
                            // Store selected vehicle and start
                            save.selectedVehicle = vehicleId;
                            writeSave(save);
                            initGame('alpine');
                        });
                    });
                    break;
                case SCREEN.CUSTOMIZE:
                    const customizeOverlay = document.createElement('div');
                    customizeOverlay.id = SCREEN.CUSTOMIZE;
                    customizeOverlay.className = 'screen';
                    customizeOverlay.innerHTML = `
            <div class="customize-panel">
                <div class="customize-header">
                    <span class="eyebrow">CUSTOMIZE</span>
                    <h1>Vehicle Customization</h1>
                    <button class="btn btn-secondary" id="customizeBack">Back</button>
                </div>
                <div class="customize-content">
                    <p>Coming soon in the full version!</p>
                    <p>Select your vehicle from the garage to customize paint, wheels, and performance.</p>
                </div>
                <div class="customize-footer">
                    <button class="btn btn-primary" id="resetCustomize">Reset</button>
                </div>
            </div>
        `;
                    document.body.appendChild(customizeOverlay);
                    const customizeBack = customizeOverlay.querySelector('#customizeBack');
                    const resetCustomize = customizeOverlay.querySelector('#resetCustomize');
                    customizeBack.addEventListener('click', () => { screenManager.show(SCREEN.MAIN_MENU); });
                    resetCustomize.addEventListener('click', () => {
                            const save = getSave();
                            save.customization = {};
                            writeSave(save);
                            alert('Customization reset!');
                        });
                    break;
            }
            this.overlays[screenKey] = [screenDiv];
            document.body.appendChild(screenDiv);
        }
        this.active = screenKey;
        const overlay = this.overlays[screenKey];
        if (overlay) overlay.forEach(el => el.style.display = 'block');
        // notify screens
        document.querySelectorAll('.screen').forEach(el => el.classList.toggle('active', el.id === screenKey));
    }
    register(key, domIds) {
        this.overlays[key] = domIds.map(id => document.getElementById(id));
    }
    hide(key) {
        if (this.overlays[key]) this.overlays[key].forEach(el => el.style.display = 'none');
    }
}

// ———————————————————————————————————————————————————————————————————————————————————————————————————————
// GLOBALS (mutated during init)
// ———————————————————————————————————————————————————————————————————————————————————————————————————————
let renderer, scene, camera, physicsWorld;
let engineSystem, dayNightSystem, weatherSystem, cameraRig, navigation;
let worldSystem = null; // set when a world is loaded
let currentScreen = 'splash';
let mapId = 'alpine'; // default map
let activeVehicleSpec = null;
let vehicleCustomization = {};
let vehicle = null; // the active vehicle instance
let playerVehicle = null; // NEW: player vehicle instance
let hud = null;
let ui = null;
let screenManager = null;
let isGamePaused = false;
let currentVehicleId = 'sports_01'; // default vehicle
let throttle = 0;
let brake = 0;
let steer = 0;
let handbrake = false;

// ———————————————————————————————————————————————————————————————————————————————————————————————————————
// SCREEN DEFINITIONS

function createSplashScreen() {
    const overlay = document.createElement('div');
    overlay.id = SCREEN.SPLASH;
    overlay.className = 'screen';
    overlay.innerHTML = `
      <div style="position:absolute; inset:0; display:flex; align-items:center; justify-content:center; background:#05070c">
        <div style="text-align:center; color:#e8e8e8;">
          <h1 style="font-size:3rem; margin-bottom:0.5rem; background:linear-gradient(135deg,#1fffd4,#00d4aa);-webkit-background-clip:text;-webkit-text-fill-color:transparent;">VELOCITY UNBOUND</h1>
          <p style="font-size:1.2rem; opacity:0.7;">Open-world car driving simulator</p>
          <p style="margin-top:1rem; font-size:0.7rem; color:#666;">Use Arrow keys or WASD to drive</p>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    return overlay;
}

// ———————————————————————————————————————————————————————————————————————————————————————————————————————
// MAIN MENU SCREEN
// ———————————————————————————————————————————————————————————————————————————————————————————————————————
function createMainMenuScreen() {
    const overlay = document.createElement('div');
    overlay.id = 'mainMenu';
    overlay.className = 'screen';
    overlay.innerHTML = `
      <div class="menu-vignette"></div>
      <div class="menu-brand">
        <div class="logo">V</div>
        <h1>VELOCITY UNBOUND</h1>
      </div>
      <div class="menu-body">
        <div class="menu-item primary-item" id="playBtn">PLAY</div>
        <div class="menu-item" id="worldSelectBtn">WORLD SELECT</div>
        <div class="menu-item" id="garageBtn">GARAGE</div>
        <div class="menu-item" id="carsBtn">CARS</div>
        <div class="menu-item" id="careerBtn">CAREER</div>
        <div class="menu-item" id="challengesBtn">CHALLENGES</div>
        <div class="menu-item" id="settingsBtn">SETTINGS</div>
        <div class="menu-item" id="aboutBtn">ABOUT</div>
      </div>
      <div class="menu-footer">
        <p>Use Arrow keys or WASD to drive</p>
      </div>
    `;

    // Wire buttons
    const playBtn = overlay.querySelector('#playBtn');
    const worldSelectBtn = overlay.querySelector('#worldSelectBtn');
    const garageBtn = overlay.querySelector('#garageBtn');
    const careerBtn = overlay.querySelector('#careerBtn');
    const settingsBtn = overlay.querySelector('#settingsBtn');

    let currentMapId = mapId; // use the mapId from initGame

    playBtn.addEventListener('click', () => {
        screenManager.show(SCREEN.WORLD_SELECT);
    });

    // World select callback - called when a map is chosen
    const onWorldSelect = (mapId) => {
        currentMapId = mapId;
        screenManager.show(SCREEN.GAMEPLAY);
        initGame(mapId);
    };

    worldSelectBtn.addEventListener('click', () => {
        screenManager.show(SCREEN.WORLD_SELECT);
    });

    garageBtn.addEventListener('click', () => {
        screenManager.show(SCREEN.GARAGE);
    });

    careerBtn.addEventListener('click', () => {
        screenManager.show(SCREEN.CAREER);
    });

    settingsBtn.addEventListener('click', () => {
        screenManager.show(SCREEN.SETTINGS);
    });

    return overlay;
}

// ———————————————————————————————————————————————————————————————————————————————————————————————————————
// GAME LOOP
// ———————————————————————————————————————————————————————————————————————————————————————————————————————
const FIXED_DT = 1 / 60;
let accumulator = 0;
let lastTime = 0;

function gameLoop(time) {
    const dt = (time - lastTime) / 1000;
    lastTime = time;
    accumulator += dt;

    while (accumulator >= FIXED_DT) {
        // update physics at fixed rate
        if (physicsWorld) {
            physicsWorld.step(FIXED_DT);
            // vehicle physics update
            if (playerVehicle) {
                playerVehicle.step(FIXED_DT, {
                    throttle,
                    brake,
                    steer,
                    handbrake
                });
                // sync visual model to physics body
                playerVehicle.model.position.copy(playerVehicle.body.position);
                playerVehicle.model.quaternion.copy(playerVehicle.body.quaternion);
            }
        }
        // update systems
        if (dayNightSystem) dayNightSystem.update(FIXED_DT);
        if (weatherSystem) weatherSystem.update(FIXED_DT);
        if (cameraRig) cameraRig.update(FIXED_DT);
        accumulator -= FIXED_DT;
}

// update audio
    if (audio && playerVehicle) {
        audio.updateEngine(
            playerVehicle.rpm / 6000, // normalize RPM (assuming max 6000)
            throttle,
            playerVehicle.speedKmh
        );
    }

// render
    // frustum culling - only render visible objects
    if (renderer && scene) {
        // update HUD values
        if (hud && playerVehicle) {
            hud.setSpeed(playerVehicle.speedKmh);
            hud.setRPM(playerVehicle.rpm);
            hud.setGear(playerVehicle.gear);
        }
        // enable frustum culling on vehicle
        if (playerVehicle && playerVehicle.model) {
            playerVehicle.model.frustumCulled = true;
        }
        renderer.render(scene, camera);
    }

    requestAnimationFrame(gameLoop);
}

// ———————————————————————————————————————————————————————————————————————————————————————————————————————
// SPAWN PLAYER VEHICLE — called after world builds and gameplay starts
// ———————————————————————————————————————————————————————————————————————————————————————————————————————
function spawnPlayerVehicle(mapId, vehicleId) {
    if (!physicsWorld || !scene) {
        console.error('Cannot spawn vehicle: world not ready');
        return;
    }
    const spec = VEHICLE_BY_ID[vehicleId] || VEHICLE_BY_ID['sports_01'] || VEHICLE_SPECS[0];
    const customization = vehicleCustomization || {};
    playerVehicle = new Vehicle(spec, worldSystem, physicsWorld, customization);
    playerVehicle.addToPhysics();
    playerVehicle.addToScene(scene);
    // spawn at a safe position above ground
    playerVehicle.spawn(0, 20, 0, 0);
    console.log('Vehicle spawned:', spec.name);
}

// ———————————————————————————————————————————————————————————————————————————————————————————————————————
// TOGGLE PAUSE
// ———————————————————————————————————————————————————————————————————————————————————————————————————————
function togglePause() {
    isGamePaused = !isGamePaused;
    if (isGamePaused) screenManager.show(SCREEN.PAUSE);
    else screenManager.show(currentScreen);
}

// ———————————————————————————————————————————————————————————————————————————————————————————————————————
// INITIALISATION
// ———————————————————————————————————————————————————————————————————————————————————————————————————————
function initGame(mapId = 'alpine') {
    // --- render ---
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.autoClear = false;
    document.getElementById('gl').appendChild(renderer.domElement);

    // --- scene ---
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x05070c);

    // --- camera ---
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 2000);
    camera.position.set(0, 20, 40);

    // --- physics ---
    physicsWorld = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.81, 0) });
    physicsWorld.broadphase = new CANNON.NaiveBroadphase();
    physicsWorld.solver.iterations = 10;

    // --- create sky ---
    const sky = createSky({ skyTop: '#1462b8', skyBottom: '#cfe8f8', ground: '#3a4a3a', cloudColor: '#ffffff' });
    scene.add(sky.mesh);

    // --- build world ---
    worldSystem = new World(MAP_BY_ID[mapId], scene, physicsWorld);
    worldSystem.build().then(() => {
      navigation = new Navigation(scene, worldSystem);
      if (hud) hud.setMap(worldSystem.map.name);

      // spawn player vehicle after world is ready
      const spec = VEHICLE_BY_ID[currentVehicleId] || VEHICLE_SPECS[0];
      playerVehicle = new Vehicle(spec, worldSystem, physicsWorld, {});
      playerVehicle.addToPhysics();
      playerVehicle.addToScene(scene);
      playerVehicle.spawn(0, 10, 0, 0);
    }).catch(err => {
      console.error('World build error:', err);
      navigation = new Navigation(scene, { network: { roads: [] } });
    });

    dayNightSystem = new DayNightSystem(scene, sky, { autoCycle: true });
    weatherSystem = new WeatherSystem(scene, dayNightSystem);
    cameraRig = new CameraRig(camera, scene);

    // --- audio ---
    audio.init();

    // --- input handling ---
    // wire keyboard
    window.addEventListener('keydown', e => {
        if (e.code === 'Space') handbrake = true;
        if (e.code === 'KeyC') input.switchCamera();
        if (e.code === 'KeyR') {
            if (playerVehicle) {
                playerVehicle.spawn(0, 10, 0, 0);
            }
        }
        if (e.code === 'Escape') togglePause();
        if (e.code === 'w' || e.code === 'ArrowUp') {
            throttle = 1; input.setTouch('gas', true);
        }
        if (e.code === 's' || e.code === 'ArrowDown') {
            brake = 1; input.setTouch('brake', true);
        }
        if (e.code === 'a' || e.code === 'ArrowLeft') {
            steer = -1; input.setTouch('left', true);
        }
        if (e.code === 'd' || e.code === 'ArrowRight') {
            steer = 1; input.setTouch('right', true);
        }
        // Update InputState for touch+keyboard combo
        if (input.updateInputState) input.updateInputState();
    });
    window.addEventListener('keyup', e => {
        if (e.code === 'Space') handbrake = false;
        if (e.code === 'w' || e.code === 'ArrowUp') {
            throttle = 0; input.setTouch('gas', false);
        }
        if (e.code === 's' || e.code === 'ArrowDown') {
            brake = 0; input.setTouch('brake', false);
        }
        if (e.code === 'a' || e.code === 'ArrowLeft') {
            steer = 0; input.setTouch('left', false);
        }
        if (e.code === 'd' || e.code === 'ArrowRight') {
            steer = 0; input.setTouch('right', false);
        }
        // Update InputState for touch+keyboard combo
        if (input.updateInputState) input.updateInputState();
    });

    // --- screen manager ---
    ui = UI;
    ui.init(document.getElementById('ui-root'));
    screenManager = new ScreenManager();
    screenManager.register(SCREEN.SPLASH, [SCREEN.SPLASH]);
    screenManager.register(SCREEN.MAIN_MENU, [SCREEN.MAIN_MENU]);
    screenManager.register(SCREEN.WORLD_SELECT, ['worldSelect']);
    screenManager.register(SCREEN.GAMEPLAY, ['gameplay']);
    screenManager.register(SCREEN.GARAGE, ['garage']);
    screenManager.register(SCREEN.CAR_SELECT, ['carSelect']);
    screenManager.register(SCREEN.CUSTOMIZE, ['customize']);
    screenManager.register(SCREEN.SETTINGS, ['settings']);
    screenManager.register(SCREEN.PAUSE, ['pause']);
    screenManager.show(SCREEN.SPLASH);
}

// ———————————————————————————————————————————————————————————————————————————————————————————————————————
// SCREEN CREATION
// ———————————————————————————————————————————————————————————————————————————————————————————————————————
// Create world select screen with onSelect callback
const worldSelect = createWorldSelectScreen(
    (mapId) => {
        currentMapId = mapId;
        screenManager.show(SCREEN.GAMEPLAY);
        initGame(mapId);
    },
    () => {
        screenManager.show(SCREEN.MAIN_MENU);
    }
);
screenManager.overlays[SCREEN.WORLD_SELECT].push(worldSelect);

// Create gameplay screen (will be populated by createGameplayScreen)
const gameplay = createGameplayScreen(
    () => {
        screenManager.show(SCREEN.PAUSE);
    },
    currentMapId,
    currentVehicleId
);
screenManager.overlays[SCREEN.GAMEPLAY].push(gameplay);

const mainMenu = createMainMenuScreen();
    screenManager.register(SCREEN.MAIN_MENU, [SCREEN.MAIN_MENU]);

window.togglePause = togglePause;
window.initGame = initGame;
window.spawnPlayerVehicle = spawnPlayerVehicle;