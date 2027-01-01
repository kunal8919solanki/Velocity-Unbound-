import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { initInput, InputState } from '../core/input.js';
import { VEHICLE_SPECS, VEHICLE_BY_ID } from '../vehicles/vehicleSpecs.js';
import { World } from '../worlds/world.js';
import { CameraRig } from '../systems/cameraRig.js';
import { DayNightSystem } from '../systems/dayNight.js';
import { WeatherSystem } from '../systems/weather.js';
import { HUD } from '../ui/hud.js';
import { audio } from '../systems/audio.js';
import { MissionRunner } from '../systems/career.js';
import { h, UI, clear } from '../ui/ui.js';
import { WORLD_SIZE, HALF_SIZE } from '../worlds/maps.js';

export function createGameplayScreen(onBack, mapId, vehicleId) {
    // --- THREE.js setup ---
    const overlay = document.createElement('div');
    overlay.id = 'gameplay';
    overlay.className = 'screen';
    overlay.innerHTML = `
      <div class="screen-overlay"></div>
      <div class="gameplay-wrapper">
        <canvas id="game-canvas"></canvas>
        <div class="hud-overlay"></div>
      </div>
    `;

    const canvas = overlay.querySelector('#game-canvas');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    // --- Renderer ---
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // --- Scene ---
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x05070c);

    // --- Camera ---
    const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 2000);
    camera.position.set(0, 20, 40);

    // --- Physics ---
    const physicsWorld = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.81, 0) });
    physicsWorld.broadphase = new CANNON.NaiveBroadphase();
    physicsWorld.solver.iterations = 10;

    // --- Load map ---
    const map = MAP_BY_ID[mapId];
    if (!map) {
        console.error('Map not found:', mapId);
        return overlay;
    }

    // Create world
    const world = new World(map, scene, physicsWorld);
    worldSystem = world; // for navigation

    // --- Systems ---
    const dayNightSystem = new DayNightSystem(camera, scene);
    const weatherSystem = new WeatherSystem(scene, dayNightSystem);
    const cameraRig = new CameraRig(camera, scene);
    const navigation = new Navigation(scene, world);

    // --- Audio ---
    audio.init();

    // --- Input ---
    const input = initInput();
    window.addEventListener('keydown', e => {
        if (e.code === 'Space') input.setHandbrake(true);
        if (e.code === 'KeyC') input.switchCamera();
        if (e.code === 'KeyR') input.resetVehicle();
        if (e.code === 'Escape') togglePause();
    });
    window.addEventListener('keyup', e => {
        if (e.code === 'Space') input.setHandbrake(false);
    });

    // --- Vehicle ---
    const spec = VEHICLE_BY_ID[vehicleId] || VEHICLE_SPECS[0];
    let vehicle = null;

    // Create vehicle model and physics
    function createVehicle() {
        // Remove old vehicle if exists
        if (vehicle?.mesh) {
            scene.remove(vehicle.mesh);
            if (vehicle.body) physicsWorld.removeBody(vehicle.body);
        }

        // Build the 3D car model
        vehicle = new (class {
            constructor(spec, cfg = {}) {
                this.spec = spec;
                this.cfg = cfg;
                this.wheels = [];
                this.steerVisual = 0;
                this.handbrake = false;
                this.rpm = 0;
                this.gear = 1;
                this.speed = 0;
                this.gearRatios = spec.finalDrive / spec.gearRatios.map(g => g);
                this.currentGear = 1;

                // Create chassis body
                const chassisShape = new CANNON.Box(new CANNON.Vec3(spec.length/2, spec.width/2, spec.height/2));
                this.body = new CANNON.Body({ mass: spec.mass, shape: chassisShape });
                this.body.position.set(0, spec.height/2 + 1, 0);
                this.body.angularDamping = 0.9;
                physicsWorld.addBody(this.body);

                // Build visual mesh
                this.mesh = new THREE.Group();
                scene.add(this.mesh);

                // Add wheels
                const wheelRadius = spec.wheelRadius;
                const wheelWidth = spec.wheelWidth;

                for (let i = 0; i < 4; i++) {
                    // Create wheel body
                    const wheelShape = new CANNON.Cylinder(wheelRadius, wheelRadius, wheelWidth, 16);
                    const suspensionLength = spec.suspTravel;
                    const wheelBody = new CANNON.Body({ mass: spec.mass * 0.1 });
                    wheelBody.addShape(wheelShape);
                    wheelBody.position.set(
                        i < 2 ? spec.length/2 : -spec.length/2, // front/rear
                        0, // will be updated
                        i % 2 === 0 ? spec.width/2 : -spec.width/2 // left/right
                    );
                    wheelBody.angularDamping = 0.5;
                    physicsWorld.addBody(wheelBody);

                    // Create visual wheel
                    const wheelGroup = new THREE.Group();
                    const wheelMesh = new THREE.Mesh(
                        new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelWidth, 32),
                        new THREE.MeshStandardMaterial({ color: 0x222222 })
                    );
                    wheelMesh.rotation.x = -Math.PI / 2;
                    wheelGroup.add(wheelMesh);
                    // Hubcap
                    const hubMesh = new THREE.Mesh(
                        new THREE.CylinderGeometry(wheelRadius * 0.6, wheelRadius * 0.6, wheelWidth * 0.3, 16),
                        new THREE.MeshStandardMaterial({ color: 0x333333 })
                    );
                    hubMesh.rotation.x = -Math.PI / 2;
                    wheelGroup.add(hubMesh);
                    wheelGroup.position.set(
                        i < 2 ? spec.length/2 : -spec.length/2,
                        0,
                        i % 2 === 0 ? spec.width/2 : -spec.width/2
                    );
                    this.mesh.add(wheelGroup);
                    this.wheels.push({ body: wheelBody, mesh: wheelGroup, spinAngle: 0, front: i < 2 });
                }

                // Update visual position from physics
                this.updateVisuals = () => {
                    // Chassis position/rotation
                    this.mesh.position.copy(this.body.position);
                    this.mesh.quaternion.copy(this.body.quaternion);

                    // Wheels
                    this.wheels.forEach((w, i) => {
                        // Suspension raycast
                        const axle = new CANNON.Vec3(
                            this.spec.length/2 * (i < 2 ? 1 : -1),
                            0,
                            this.spec.width/2 * (i % 2 === 0 ? 1 : -1)
                        );
                        const wheelDirection = new CANNON.Vec3(0, -1, 0);
                        const wheelOrigin = this.body.position.clone().vadd(axle);

                        const ray = new CANNON.Ray(wheelOrigin, wheelDirection);
                        const result = new CANNON.RaycastResult();
                        ray.intersectWorld(physicsWorld, { collisionFilterMask: -1, skipBackfaces: true });

                        let compression = 0;
                        if (result.hasHit) {
                            const hitPoint = result.point.clone();
                            const relY = hitPoint.y - this.body.position.y;
                            compression = spec.suspTravel - relY;
                            compression = Math.max(0, Math.min(spec.suspTravel, compression));
                        } else {
                            compression = 0;
                        }

                        // Update wheel position
                        const wheel = this.wheels[i];
                        const spin = wheel.front ? this.steerVisual : 0;
                        wheel.mesh.rotation.set(0, spin, 0);

                        // Wheel world position
                        const wheelWorldPos = new THREE.Vector3();
                        w.body.position.getWheelsPoint(wheelWorldPos);
                        w.mesh.position.copy(wheelWorldPos);

                        // Wheel rotation from rotation
                        const axleVelocity = this.body.velocity.vcross(axle).scale(i % 2 === 0 ? -1 : 1);
                        w.spinAngle += (axleVelocity.y || 0) * 0.016;
                        w.mesh.rotation.z = w.spinAngle;
                    });
                };
            }
        })(spec);

        // Set up control references
        vehicle.controls = { steer: 0, accel: 0, brake: 0, handbrake: false };
    }

    createVehicle();

    // --- HUD ---
    const hud = new HUD();
    hud.setSpeed = (v) => {
        // update speedometer
    };
    hud.setGear = (g) => {
        // update gear indicator
    };
    hud.setRPM = (r) => {
        // update RPM meter
    };
    hud.setWeather = (w) => {
        // update weather display
    };
    hud.setTime = (t) => {
        // update time display
    };
    hud.setMap = (name) => {
        // update map name
    };

    // --- Game loop ---
    const FIXED_DT = 1 / 60;
    let accumulator = 0;
    let lastTime = performance.now();

    function gameLoop() {
        const now = performance.now();
        const dt = (now - lastTime) / 1000;
        lastTime = now;
        accumulator += dt;

        // Handle input
        if (!isGamePaused) {
            // Acceleration/braking
            if (input.accel > 0) {
                // Apply engine force
                const engineForce = spec.enginePower / 1000;
                vehicle.body.applyForce(new CANNON.Vec3(0, 0, engineForce), vehicle.body.position);
            }
            if (input.brake > 0) {
                // Apply braking force
                vehicle.body.velocity.x *= 0.95;
                vehicle.body.velocity.z *= 0.95;
            }

            // Steering
            vehicle.steerVisual += input.steer * spec.steering * dt;

            // Update vehicle visuals
            vehicle.updateVisuals();

            // Fixed-step physics
            while (accumulator >= FIXED_DT) {
                physicsWorld.step(FIXED_DT);
                accumulator -= FIXED_DT;
            }
        }

        // Update systems
        dayNightSystem.update(FIXED_DT || dt);
        weatherSystem.update(FIXED_DT || dt);
        cameraRig.update(FIXED_DT || dt);

        // Render
        renderer.render(scene, camera);

        requestAnimationFrame(gameLoop);
    }

    requestAnimationFrame(gameLoop);

    // --- Pause ---
    function togglePause() {
        isGamePaused = !isGamePaused;
        if (isGamePaused) {
            overlay.querySelector('.screen-overlay').style.display = 'block';
        } else {
            overlay.querySelector('.screen-overlay').style.display = 'none';
        }
    }

    // --- Resize ---
    window.addEventListener('resize', () => {
        renderer.setSize(window.innerWidth, window.innerHeight);
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
    });

    // --- Back button ---
    const backBtn = overlay.querySelector('.back-btn');
    if (backBtn) {
        backBtn.addEventListener('click', onBack);
    }

    return overlay;
}