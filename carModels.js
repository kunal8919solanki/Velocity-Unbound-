// ============================================================
//  VELOCITY UNBOUND — vehicles/carModels.js
//  Procedural 3D vehicle construction (no external assets)
// ============================================================

import * as THREE from 'three';

// ---------- Shared materials (created once) ----------
let MATS = null;
function mats() {
  if (MATS) return MATS;
  MATS = {
    rubber: new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.94, metalness: 0.02 }),
    rubberSoft: new THREE.MeshStandardMaterial({ color: 0x1b1e23, roughness: 0.86, metalness: 0.02 }),
    rim: new THREE.MeshStandardMaterial({ color: 0xc8ccd4, roughness: 0.24, metalness: 0.95 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xe6ebf2, roughness: 0.08, metalness: 1.0 }),
    darkTrim: new THREE.MeshStandardMaterial({ color: 0x0d1014, roughness: 0.62, metalness: 0.35 }),
    carbon: new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.35, metalness: 0.6 }),
    brakeDisc: new THREE.MeshStandardMaterial({ color: 0x555b66, roughness: 0.4, metalness: 0.9 }),
    caliper: new THREE.MeshStandardMaterial({ color: 0xd42a2a, roughness: 0.45, metalness: 0.5 }),
    interior: new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.9, metalness: 0.05 }),
    seat: new THREE.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.85, metalness: 0.05 })
  };
  return MATS;
}

export function makePaintMaterial(color, finish = 'gloss') {
  const c = new THREE.Color(color);
  const base = {
    color: c,
    metalness: finish === 'metallic' ? 0.85 : finish === 'matte' ? 0.12 : 0.45,
    roughness: finish === 'metallic' ? 0.22 : finish === 'matte' ? 0.72 : 0.16,
    clearcoat: finish === 'matte' ? 0.05 : 1.0,
    clearcoatRoughness: finish === 'metallic' ? 0.12 : finish === 'matte' ? 0.6 : 0.05,
    envMapIntensity: 1.35
  };
  return new THREE.MeshPhysicalMaterial(base);
}

export function makeGlassMaterial(tint = 0.55) {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color().setHSL(0.58, 0.35, 0.10 + (1 - tint) * 0.22),
    metalness: 0.0,
    roughness: 0.06,
    transmission: 0.0,
    transparent: true,
    opacity: 0.42 + (1 - tint) * 0.45,
    envMapIntensity: 1.8,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    side: THREE.DoubleSide
  });
}

// ---------- Shape helpers ----------
function shapeFrom(points) {
  const s = new THREE.Shape();
  s.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) s.lineTo(points[i][0], points[i][1]);
  s.closePath();
  return s;
}

/** Extrude a side profile along X (car width). Shape x -> car -Z (front). */
function extrudeProfile(points, width, bevel = 0.05, bevelSegments = 2) {
  const shape = shapeFrom(points);
  const depth = Math.max(0.05, width - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments,
    curveSegments: 4,
    steps: 1
  });
  geo.rotateY(Math.PI / 2);
  geo.translate(-width / 2 + bevel, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

// ---------- Per-style body profiles (heights measured from ground) ----------
function getProfiles(style, spec) {
  const L = spec.length, W = spec.width, H = spec.height;
  const hl = L / 2;
  const belt = H * 0.66; // beltline height

  switch (style) {
    case 'super':
    case 'hyper': {
      const low = style === 'hyper' ? 0.10 : 0.12;
      return {
        lower: [
          [-hl, low + 0.10], [-hl, belt * 0.86], [-hl * 0.82, belt * 1.02],
          [-hl * 0.30, belt * 1.04], [hl * 0.18, belt * 0.98],
          [hl * 0.70, belt * 0.74], [hl, belt * 0.56], [hl, low + 0.08]
        ],
        upper: [
          [-hl * 0.74, belt * 1.0], [-hl * 0.42, H * 0.99],
          [hl * 0.02, H * 1.0], [hl * 0.32, belt * 0.98]
        ],
        roof: { x0: -hl * 0.42, x1: hl * 0.02, y: H * 0.995, w: W * 0.80 },
        glassW: W * 0.80
      };
    }
    case 'muscle': {
      return {
        lower: [
          [-hl, 0.24], [-hl, belt * 0.94], [-hl * 0.86, belt * 1.0],
          [-hl * 0.18, belt * 1.02], [hl * 0.30, belt * 0.98],
          [hl * 0.82, belt * 0.86], [hl, belt * 0.78], [hl, 0.24]
        ],
        upper: [
          [-hl * 0.80, belt * 0.99], [-hl * 0.58, H * 0.99],
          [-hl * 0.06, H * 1.0], [hl * 0.22, belt * 0.98]
        ],
        roof: { x0: -hl * 0.58, x1: -hl * 0.06, y: H * 0.995, w: W * 0.86 },
        glassW: W * 0.86
      };
    }
    case 'suv':
    case 'pickup': {
      const isPickup = style === 'pickup';
      return {
        lower: [
          [-hl, 0.34], [-hl, belt * 0.98], [-hl * 0.92, belt * 1.0],
          [hl * 0.34, belt * 1.0], [hl * 0.80, belt * 0.92],
          [hl, belt * 0.82], [hl, 0.34]
        ],
        upper: isPickup
          ? [[-hl * 0.30, belt * 0.99], [-hl * 0.26, H * 0.99], [hl * 0.06, H * 1.0], [hl * 0.28, belt * 0.99]]
          : [[-hl * 0.88, belt * 0.99], [-hl * 0.78, H * 0.99], [hl * 0.10, H * 1.0], [hl * 0.32, belt * 0.99]],
        roof: isPickup
          ? { x0: -hl * 0.26, x1: hl * 0.06, y: H * 0.995, w: W * 0.88 }
          : { x0: -hl * 0.78, x1: hl * 0.10, y: H * 0.995, w: W * 0.88 },
        glassW: W * 0.88,
        bed: isPickup ? { x0: -hl * 0.98, x1: -hl * 0.34, y: belt * 1.0, w: W * 0.94 } : null
      };
    }
    case 'offroad': {
      return {
        lower: [
          [-hl, 0.44], [-hl, belt * 0.96], [-hl * 0.90, belt * 1.0],
          [hl * 0.42, belt * 1.0], [hl * 0.84, belt * 0.90],
          [hl, belt * 0.80], [hl, 0.44]
        ],
        upper: [
          [-hl * 0.84, belt * 0.99], [-hl * 0.74, H * 0.98],
          [hl * 0.12, H * 1.0], [hl * 0.38, belt * 0.99]
        ],
        roof: { x0: -hl * 0.74, x1: hl * 0.12, y: H * 0.99, w: W * 0.88 },
        glassW: W * 0.88
      };
    }
    case 'rally': {
      return {
        lower: [
          [-hl, 0.22], [-hl, belt * 0.92], [-hl * 0.88, belt * 1.0],
          [-hl * 0.10, belt * 1.02], [hl * 0.34, belt * 0.96],
          [hl * 0.82, belt * 0.82], [hl, belt * 0.70], [hl, 0.22]
        ],
        upper: [
          [-hl * 0.86, belt * 0.99], [-hl * 0.70, H * 0.98],
          [hl * 0.04, H * 1.0], [hl * 0.34, belt * 0.98]
        ],
        roof: { x0: -hl * 0.70, x1: hl * 0.04, y: H * 0.995, w: W * 0.86 },
        glassW: W * 0.86
      };
    }
    case 'classic': {
      return {
        lower: [
          [-hl, 0.26], [-hl * 0.98, belt * 0.94], [-hl * 0.80, belt * 1.0],
          [-hl * 0.20, belt * 1.02], [hl * 0.26, belt * 0.98],
          [hl * 0.80, belt * 0.84], [hl, belt * 0.66], [hl, 0.26]
        ],
        upper: [
          [-hl * 0.74, belt * 0.99], [-hl * 0.52, H * 0.98],
          [-hl * 0.04, H * 1.0], [hl * 0.26, belt * 0.98]
        ],
        roof: { x0: -hl * 0.52, x1: -hl * 0.04, y: H * 0.995, w: W * 0.82 },
        glassW: W * 0.82
      };
    }
    case 'coupe':
    default: {
      return {
        lower: [
          [-hl, 0.20], [-hl, belt * 0.90], [-hl * 0.88, belt * 1.0],
          [-hl * 0.30, belt * 1.02], [hl * 0.22, belt * 0.98],
          [hl * 0.80, belt * 0.80], [hl, belt * 0.62], [hl, 0.20]
        ],
        upper: [
          [-hl * 0.76, belt * 0.99], [-hl * 0.52, H * 0.98],
          [hl * 0.04, H * 1.0], [hl * 0.30, belt * 0.98]
        ],
        roof: { x0: -hl * 0.52, x1: hl * 0.04, y: H * 0.995, w: W * 0.84 },
        glassW: W * 0.84
      };
    }
  }
}

// ---------- Wheel construction ----------
const WHEEL_STYLES = ['sport5', 'mesh', 'dish', 'offroad', 'aero'];

function buildWheel(spec, cfg, isFront) {
  const M = mats();
  const r = spec.wheelRadius;
  const w = spec.wheelWidth;
  const g = new THREE.Group();

  const tireMat = cfg.tire === 'slick'
    ? new THREE.MeshStandardMaterial({ color: 0x0f1114, roughness: 0.72, metalness: 0.02 })
    : cfg.tire === 'offroad'
      ? new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.98, metalness: 0.0 })
      : M.rubber;

  // Tire: cylinder with rounded shoulders
  const tireGeo = new THREE.CylinderGeometry(r, r, w, 22, 1, false);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  g.add(tire);

  // Sidewall shoulders (slightly smaller radius rings) for a rounded look
  const shGeo = new THREE.TorusGeometry(r * 0.90, w * 0.16, 6, 20);
  shGeo.rotateY(Math.PI / 2);
  const sh1 = new THREE.Mesh(shGeo, tireMat); sh1.position.x = w * 0.36;
  const sh2 = new THREE.Mesh(shGeo, tireMat); sh2.position.x = -w * 0.36;
  g.add(sh1, sh2);

  // Rim
  const rimColor = new THREE.Color(cfg.rimColor || '#c8ccd4');
  const rimMat = new THREE.MeshStandardMaterial({ color: rimColor, roughness: 0.22, metalness: 0.95, envMapIntensity: 1.5 });
  const rimR = r * 0.66;
  const rimGeo = new THREE.CylinderGeometry(rimR, rimR, w * 0.86, 20, 1, true);
  rimGeo.rotateZ(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, rimMat);
  g.add(rim);

  // Rim face disc
  const faceGeo = new THREE.CircleGeometry(rimR, 20);
  faceGeo.rotateY(Math.PI / 2);
  const faceOut = new THREE.Mesh(faceGeo, rimMat);
  faceOut.position.x = w * 0.44;
  const faceIn = new THREE.Mesh(faceGeo, rimMat);
  faceIn.position.x = -w * 0.44;
  faceIn.rotation.y = Math.PI;
  g.add(faceOut, faceIn);

  // Spokes
  const style = cfg.wheel || 'sport5';
  const spokeCount = style === 'sport5' ? 5 : style === 'mesh' ? 10 : style === 'dish' ? 0 : style === 'aero' ? 0 : 6;
  if (spokeCount > 0) {
    const spokeGeo = new THREE.BoxGeometry(w * 0.10, rimR * 1.72, rimR * 0.20);
    for (let i = 0; i < spokeCount; i++) {
      const a = (i / spokeCount) * Math.PI * 2;
      const sp = new THREE.Mesh(spokeGeo, rimMat);
      sp.rotation.x = a;
      sp.position.x = w * 0.30;
      g.add(sp);
    }
  }
  if (style === 'dish') {
    const dishGeo = new THREE.CylinderGeometry(rimR * 0.98, rimR * 0.62, w * 0.5, 18);
    dishGeo.rotateZ(Math.PI / 2);
    const dish = new THREE.Mesh(dishGeo, rimMat);
    dish.position.x = w * 0.18;
    g.add(dish);
  }
  if (style === 'aero') {
    const capGeo = new THREE.CylinderGeometry(rimR * 1.0, rimR * 1.0, w * 0.12, 20);
    capGeo.rotateZ(Math.PI / 2);
    const cap = new THREE.Mesh(capGeo, rimMat);
    cap.position.x = w * 0.40;
    g.add(cap);
  }
  if (style === 'offroad') {
    const beadGeo = new THREE.TorusGeometry(rimR * 1.02, rimR * 0.09, 5, 18);
    beadGeo.rotateY(Math.PI / 2);
    const bead = new THREE.Mesh(beadGeo, rimMat);
    bead.position.x = w * 0.44;
    g.add(bead);
  }

  // Brake disc + caliper
  const discGeo = new THREE.CylinderGeometry(rimR * 0.82, rimR * 0.82, w * 0.10, 16);
  discGeo.rotateZ(Math.PI / 2);
  const disc = new THREE.Mesh(discGeo, M.brakeDisc);
  disc.position.x = w * 0.12;
  g.add(disc);
  const calGeo = new THREE.BoxGeometry(w * 0.16, rimR * 0.55, rimR * 0.34);
  const cal = new THREE.Mesh(calGeo, M.caliper);
  cal.position.set(w * 0.16, rimR * 0.42, 0);
  g.add(cal);

  g.userData.tire = tire;
  g.userData.rim = rim;
  return g;
}

// ---------- Main builder ----------
/**
 * @param {object} spec vehicle spec
 * @param {object} cfg customization config
 * @returns {{group: THREE.Group, parts: object}}
 */
export function buildCarModel(spec, cfg = {}) {
  const M = mats();
  const style = spec.bodyStyle;
  const L = spec.length, W = spec.width, H = spec.height;
  const hl = L / 2;

  const config = {
    paint: cfg.paint || spec.color,
    finish: cfg.finish || 'gloss',
    wheel: cfg.wheel || 'sport5',
    rimColor: cfg.rimColor || '#c8ccd4',
    tire: cfg.tire || 'sport',
    spoiler: cfg.spoiler || 'none',
    kit: cfg.kit || 'stock',
    tint: cfg.tint !== undefined ? cfg.tint : 0.55,
    headlight: cfg.headlight || '#ffffff',
    ...cfg
  };

  const root = new THREE.Group();
  const model = new THREE.Group();
  root.add(model);

  const paintMat = makePaintMaterial(config.paint, config.finish);
  const glassMat = makeGlassMaterial(config.tint);

  const parts = { paintMat, glassMat, wheels: [], headlights: [], taillights: [] };

  // ---- Body ----
  const prof = getProfiles(style, spec);
  let bodyMesh;
  if (style === 'buggy') {
    bodyMesh = buildBuggyBody(spec, config, paintMat);
  } else {
    const bodyGeo = extrudeProfile(prof.lower, W, 0.055, 2);
    bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
  }
  model.add(bodyMesh);
  parts.body = bodyMesh;

  // ---- Greenhouse (glass) ----
  if (style !== 'buggy') {
    const glassGeo = extrudeProfile(prof.upper, prof.glassW, 0.035, 1);
    const glass = new THREE.Mesh(glassGeo, glassMat);
    glass.castShadow = false;
    model.add(glass);
    parts.glass = glass;

    // Roof panel
    const roofLen = Math.abs(prof.roof.x1 - prof.roof.x0);
    const roofGeo = new THREE.BoxGeometry(prof.roof.w, 0.055, roofLen);
    const roof = new THREE.Mesh(roofGeo, paintMat);
    roof.position.set(0, prof.roof.y + 0.015, -(prof.roof.x0 + prof.roof.x1) / 2);
    roof.castShadow = true;
    model.add(roof);
    parts.roof = roof;

    // Pillars
    const pillarMat = paintMat;
    const pillarGeo = new THREE.BoxGeometry(0.055, H * 0.30, 0.075);
    for (const sx of [-1, 1]) {
      const px = sx * prof.glassW * 0.5;
      const p1 = new THREE.Mesh(pillarGeo, pillarMat);
      p1.position.set(px, (H * 0.82), -(prof.roof.x1 + 0.02));
      p1.rotation.x = -0.62;
      model.add(p1);
      const p2 = new THREE.Mesh(pillarGeo, pillarMat);
      p2.position.set(px, (H * 0.82), -(prof.roof.x0 - 0.02));
      p2.rotation.x = 0.55;
      model.add(p2);
    }
  }

  // ---- Pickup bed ----
  if (prof.bed) {
    const bedLen = Math.abs(prof.bed.x1 - prof.bed.x0);
    const bedGeo = new THREE.BoxGeometry(prof.bed.w, 0.09, bedLen);
    const bed = new THREE.Mesh(bedGeo, M.darkTrim);
    bed.position.set(0, prof.bed.y - 0.02, -(prof.bed.x0 + prof.bed.x1) / 2);
    model.add(bed);
    // bed walls
    for (const sx of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.34, bedLen), paintMat);
      wall.position.set(sx * prof.bed.w * 0.5, prof.bed.y + 0.14, -(prof.bed.x0 + prof.bed.x1) / 2);
      wall.castShadow = true;
      model.add(wall);
    }
  }

  // ---- Front / rear bumpers (kit variants) ----
  const kit = config.kit;
  const bumperMat = kit === 'carbon' ? M.carbon : paintMat;
  const frontBumpLen = kit === 'aero' ? 0.22 : 0.14;
  const frontBumper = new THREE.Mesh(
    new THREE.BoxGeometry(W * (kit === 'wide' ? 1.02 : 0.94), 0.20, frontBumpLen), bumperMat);
  frontBumper.position.set(0, 0.30, -hl - frontBumpLen * 0.3);
  frontBumper.castShadow = true;
  model.add(frontBumper);
  parts.frontBumper = frontBumper;

  const rearBumper = new THREE.Mesh(
    new THREE.BoxGeometry(W * (kit === 'wide' ? 1.02 : 0.94), 0.22, 0.16), bumperMat);
  rearBumper.position.set(0, 0.32, hl + 0.02);
  rearBumper.castShadow = true;
  model.add(rearBumper);
  parts.rearBumper = rearBumper;

  if (kit === 'aero' || kit === 'carbon') {
    // Front splitter
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(W * 1.0, 0.045, 0.42), M.carbon);
    splitter.position.set(0, 0.16, -hl - 0.16);
    model.add(splitter);
    // Side skirts
    for (const sx of [-1, 1]) {
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.11, L * 0.52), M.carbon);
      skirt.position.set(sx * (W / 2 + 0.02), 0.17, 0);
      model.add(skirt);
    }
    // Rear diffuser
    const diff = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.14, 0.34), M.carbon);
    diff.position.set(0, 0.20, hl + 0.12);
    model.add(diff);
  }
  if (kit === 'wide') {
    // Fender flares
    const flareGeo = new THREE.BoxGeometry(0.10, 0.22, 0.86);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const f = new THREE.Mesh(flareGeo, paintMat);
        f.position.set(sx * (W / 2 + 0.04), 0.52, sz * spec.wheelbase * 0.5);
        model.add(f);
      }
    }
  }

  // ---- Headlights ----
  const hlColor = new THREE.Color(config.headlight);
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, emissive: hlColor, emissiveIntensity: 1.6, roughness: 0.2, metalness: 0.1
  });
  parts.headMat = headMat;
  const headGeo = new THREE.BoxGeometry(W * 0.20, 0.11, 0.07);
  for (const sx of [-1, 1]) {
    const h = new THREE.Mesh(headGeo, headMat);
    h.position.set(sx * W * 0.32, 0.62, -hl - 0.02);
    model.add(h);
    parts.headlights.push(h);
  }

  // ---- Taillights ----
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0x330000, emissive: 0xff1a1a, emissiveIntensity: 1.4, roughness: 0.3, metalness: 0.1
  });
  parts.tailMat = tailMat;
  const tailGeo = new THREE.BoxGeometry(W * 0.24, 0.09, 0.06);
  for (const sx of [-1, 1]) {
    const t = new THREE.Mesh(tailGeo, tailMat);
    t.position.set(sx * W * 0.30, 0.66, hl + 0.02);
    model.add(t);
    parts.taillights.push(t);
  }

  // ---- Grille ----
  const grille = new THREE.Mesh(new THREE.BoxGeometry(W * 0.46, 0.16, 0.05), M.darkTrim);
  grille.position.set(0, 0.42, -hl - 0.01);
  model.add(grille);

  // ---- Mirrors ----
  const mirrorGeo = new THREE.BoxGeometry(0.13, 0.08, 0.19);
  for (const sx of [-1, 1]) {
    const m = new THREE.Mesh(mirrorGeo, paintMat);
    m.position.set(sx * (W / 2 + 0.09), H * 0.62, -hl * 0.30);
    model.add(m);
  }

  // ---- Exhaust ----
  const exMat = M.chrome;
  const exCount = spec.audio && spec.audio.timbre === 'electric' ? 0 : 2;
  for (let i = 0; i < exCount; i++) {
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.16, 10), exMat);
    ex.rotation.x = Math.PI / 2;
    ex.position.set((i === 0 ? -1 : 1) * W * 0.22, 0.24, hl + 0.06);
    model.add(ex);
  }

  // ---- Spoiler ----
  const spoiler = buildSpoiler(config.spoiler, W, hl, H, paintMat, M);
  if (spoiler) { model.add(spoiler); parts.spoiler = spoiler; }

  // ---- Interior (visible in cockpit camera) ----
  const interior = new THREE.Group();
  const dash = new THREE.Mesh(new THREE.BoxGeometry(W * 0.78, 0.16, 0.34), M.interior);
  dash.position.set(0, H * 0.60, -hl * 0.24);
  interior.add(dash);
  const wheelRing = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.022, 6, 18), M.darkTrim);
  wheelRing.position.set(-W * 0.22, H * 0.60, -hl * 0.10);
  wheelRing.rotation.x = 0.42;
  interior.add(wheelRing);
  for (const sx of [-1, 1]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.16), M.seat);
    seat.position.set(sx * W * 0.22, H * 0.56, hl * 0.10);
    seat.rotation.x = -0.12;
    interior.add(seat);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.46), M.seat);
    base.position.set(sx * W * 0.22, H * 0.42, hl * 0.16);
    interior.add(base);
  }
  model.add(interior);
  parts.interior = interior;

  // ---- Wheels ----
  const rideHeight = spec.suspRest + spec.wheelRadius - 0.06;
  const wb = spec.wheelbase, tr = spec.track;
  const wheelPositions = [
    { x: -tr / 2, z: -wb / 2, front: true },
    { x: tr / 2, z: -wb / 2, front: true },
    { x: -tr / 2, z: wb / 2, front: false },
    { x: tr / 2, z: wb / 2, front: false }
  ];
  for (const wp of wheelPositions) {
    const w = buildWheel(spec, config, wp.front);
    w.position.set(wp.x, spec.wheelRadius, wp.z);
    model.add(w);
    parts.wheels.push(w);
  }

  // ---- Offset so model origin sits at chassis centre ----
  model.position.y = -rideHeight;

  root.userData.spec = spec;
  root.userData.parts = parts;
  root.userData.rideHeight = rideHeight;
  root.userData.wheelPositions = wheelPositions;
  return { group: root, parts, rideHeight };
}

function buildBuggyBody(spec, config, paintMat) {
  const M = mats();
  const g = new THREE.Group();
  const L = spec.length, W = spec.width;
  const hl = L / 2;
  // Central tub
  const tub = new THREE.Mesh(new THREE.BoxGeometry(W * 0.62, 0.42, L * 0.72), paintMat);
  tub.position.set(0, 0.62, 0);
  tub.castShadow = true;
  g.add(tub);
  // Nose cone
  const nose = new THREE.Mesh(new THREE.ConeGeometry(W * 0.34, L * 0.34, 4), paintMat);
  nose.rotation.x = -Math.PI / 2;
  nose.rotation.z = Math.PI / 4;
  nose.position.set(0, 0.62, -hl * 0.86);
  nose.scale.set(1, 1, 0.62);
  g.add(nose);
  // Roll cage tubes
  const tubeMat = M.darkTrim;
  const tube = (len, x, y, z, rx, rz) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, len, 8), tubeMat);
    m.position.set(x, y, z);
    m.rotation.set(rx || 0, 0, rz || 0);
    g.add(m);
    return m;
  };
  for (const sx of [-1, 1]) {
    tube(0.85, sx * W * 0.34, 1.10, -hl * 0.10, 0, 0);
    tube(0.85, sx * W * 0.34, 1.10, hl * 0.42, 0, 0);
    tube(0.75, sx * W * 0.34, 1.30, -hl * 0.10, Math.PI / 2, 0);
    tube(0.75, sx * W * 0.34, 1.30, hl * 0.42, Math.PI / 2, 0);
    tube(1.0, sx * W * 0.34, 1.30, hl * 0.16, Math.PI / 2, 0);
    tube(1.55, sx * W * 0.34, 1.30, -hl * 0.10, 0, 0);
    tube(1.55, sx * W * 0.34, 1.30, hl * 0.42, 0, 0);
  }
  // Roof panel
  const roof = new THREE.Mesh(new THREE.BoxGeometry(W * 0.70, 0.05, 1.05), paintMat);
  roof.position.set(0, 1.32, hl * 0.16);
  g.add(roof);
  // Rear engine cover
  const eng = new THREE.Mesh(new THREE.BoxGeometry(W * 0.56, 0.30, 0.72), M.darkTrim);
  eng.position.set(0, 0.88, hl * 0.62);
  g.add(eng);
  return g;
}

function buildSpoiler(type, W, hl, H, paintMat, M) {
  if (!type || type === 'none') return null;
  const g = new THREE.Group();
  if (type === 'lip') {
    const lip = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.06, 0.20), paintMat);
    lip.position.set(0, H * 0.78, hl * 0.86);
    lip.rotation.x = -0.18;
    g.add(lip);
  } else if (type === 'wing') {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(W * 0.92, 0.055, 0.30), paintMat);
    wing.position.set(0, H * 0.94, hl * 0.90);
    wing.rotation.x = -0.10;
    g.add(wing);
    for (const sx of [-1, 1]) {
      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.055, H * 0.22, 0.14), M.carbon);
      stand.position.set(sx * W * 0.32, H * 0.84, hl * 0.90);
      g.add(stand);
    }
  } else if (type === 'gt') {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(W * 1.0, 0.06, 0.40), M.carbon);
    wing.position.set(0, H * 1.02, hl * 0.92);
    wing.rotation.x = -0.14;
    g.add(wing);
    for (const sx of [-1, 1]) {
      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.06, H * 0.30, 0.16), M.carbon);
      stand.position.set(sx * W * 0.34, H * 0.88, hl * 0.92);
      g.add(stand);
      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.42), M.carbon);
      endplate.position.set(sx * W * 0.50, H * 1.02, hl * 0.92);
      g.add(endplate);
    }
  } else if (type === 'ducktail') {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(W * 0.90, 0.14, 0.26), paintMat);
    tail.position.set(0, H * 0.80, hl * 0.88);
    tail.rotation.x = -0.35;
    g.add(tail);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

/** Re-apply paint/finish to an existing model without rebuilding */
export function applyPaint(group, color, finish) {
  const parts = group.userData.parts;
  if (!parts) return;
  const old = parts.paintMat;
  const next = makePaintMaterial(color, finish);
  group.traverse((o) => {
    if (o.isMesh && o.material === old) o.material = next;
  });
  if (old && old.dispose) old.dispose();
  parts.paintMat = next;
}

export function applyGlassTint(group, tint) {
  const parts = group.userData.parts;
  if (!parts || !parts.glassMat) return;
  const old = parts.glassMat;
  const next = makeGlassMaterial(tint);
  group.traverse((o) => { if (o.isMesh && o.material === old) o.material = next; });
  if (old && old.dispose) old.dispose();
  parts.glassMat = next;
}

export function applyHeadlightColor(group, hex) {
  const parts = group.userData.parts;
  if (!parts || !parts.headMat) return;
  parts.headMat.emissive = new THREE.Color(hex);
}

export function disposeCarModel(group) {
  if (!group) return;
  group.traverse((o) => {
    if (o.isMesh) {
      if (o.geometry) o.geometry.dispose();
    }
  });
}

export { WHEEL_STYLES };
