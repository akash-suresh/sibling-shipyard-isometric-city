import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { color, mx_noise_float, mx_fractal_noise_float, positionWorld, mix, float, uniform } from 'three/tsl';
import type { Updatable } from '../SceneManager';
import { FontLoader, Font } from 'three/examples/jsm/loaders/FontLoader.js';
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';
import { CELL_SIZE } from '../TerrainBuilder';
import { createTowerCrane, createExcavator, createChainlinkFence, createDumpTruck, createMaterialStacks, createFoundationPit } from './constructionProps';

let cachedFont: Font | null = null;
const loader = new FontLoader();
function loadFont(callback: (font: Font) => void) {
  if (cachedFont) {
    callback(cachedFont);
    return;
  }
  loader.load('/fonts/helvetiker_bold.typeface.json', (font) => {
    cachedFont = font;
    callback(font);
  });
}

export interface BuildingResult {
  group: THREE.Group;
  updatable?: Updatable;
}

function easeOutElastic(x: number): number {
  const c4 = (2 * Math.PI) / 3;
  return x === 0 ? 0 : x === 1 ? 1 : Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * c4) + 1;
}

function easeOutBack(x: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function tagReveal(obj: THREE.Object3D, start: number, end: number, easeType: 'elastic' | 'back' = 'elastic') {
  obj.userData.revealStart = start;
  obj.userData.revealEnd = end;
  obj.userData.baseScale = obj.scale.clone();
  obj.userData.easeType = easeType;
  obj.scale.setScalar(0);
}

function tagTempProp(obj: THREE.Object3D, start: number, end: number) {
  obj.userData.isTempProp = true;
  obj.userData.revealStart = start;
  obj.userData.revealEnd = end;
  obj.userData.baseScale = obj.scale.clone();
  obj.scale.setScalar(0);
}

export function buildShipyard(config: { stage?: string } = {}): BuildingResult {
  const group = new THREE.Group();
  const globalTime = uniform(0);

  // --- Materials ---
  const brickMat = new MeshStandardNodeMaterial({ flatShading: true });
  brickMat.colorNode = mix(color(0x7A3B2B), color(0x4A241A), mx_fractal_noise_float(positionWorld.mul(1.5), 2).mul(0.6));
  brickMat.roughnessNode = float(0.9);

  const darkBrickMat = new MeshStandardNodeMaterial({ flatShading: true });
  darkBrickMat.colorNode = mix(color(0x3d1c13), color(0x24110b), mx_noise_float(positionWorld.mul(2.0)).mul(0.5));
  darkBrickMat.roughnessNode = float(0.95);

  const roofMat = new MeshStandardNodeMaterial({ flatShading: true });
  roofMat.colorNode = mix(color(0x283033), color(0x181d1f), mx_noise_float(positionWorld.mul(3.0)).mul(0.5));
  roofMat.roughnessNode = float(0.7);
  roofMat.metalnessNode = float(0.2);

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x99ddff, transparent: true, opacity: 0.5, roughness: 0.1, metalness: 0.9, flatShading: true
  });

  const steelMat = new MeshStandardNodeMaterial({ flatShading: true });
  steelMat.colorNode = mix(color(0x353b40), color(0x222629), mx_noise_float(positionWorld.mul(2.5)).mul(0.6));
  steelMat.roughnessNode = float(0.6);
  steelMat.metalnessNode = float(0.7);

  const rustedSteelMat = new MeshStandardNodeMaterial({ flatShading: true });
  rustedSteelMat.colorNode = mix(color(0x5c3a21), color(0x382212), mx_noise_float(positionWorld.mul(2.0)));
  rustedSteelMat.roughnessNode = float(0.8);
  rustedSteelMat.metalnessNode = float(0.6);

  const stoneMat = new MeshStandardNodeMaterial({ flatShading: true });
  stoneMat.colorNode = mix(color(0xd9d3c5), color(0xbab4a3), mx_noise_float(positionWorld.mul(2.5)));
  stoneMat.roughnessNode = float(0.9);

  const woodMat = new MeshStandardNodeMaterial({ flatShading: true });
  woodMat.colorNode = mix(color(0x5c4033), color(0x3d2920), mx_noise_float(positionWorld.mul(3.0)));
  woodMat.roughnessNode = float(0.9);

  const monumentGroup = new THREE.Group();

  // --- STAGE 0.0 - 0.2: FOUNDATION ---
  const foundationGroup = new THREE.Group();
  
  const mainFence = createChainlinkFence(30, 30);
  mainFence.position.set(0, 0, 0);
  tagTempProp(mainFence, 0.05, 0.95);
  foundationGroup.add(mainFence);
  
  const truck = createDumpTruck();
  truck.position.set(-6, 0.1, 6);
  tagTempProp(truck, 0.1, 0.5);
  foundationGroup.add(truck);
  
  monumentGroup.add(foundationGroup);

  // Stepped slipway inner ramps
  const slipwayGroup = new THREE.Group();
  for (let step = 0; step < 4; step++) {
      const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(9 - step*0.5, 0.3, 28), stoneMat);
      stepMesh.position.set(0, 1.05 - step*0.3, 2);
      tagReveal(stepMesh, 0.1 + step*0.02, 0.25, 'back');
      slipwayGroup.add(stepMesh);
  }
  foundationGroup.add(slipwayGroup);

  const fence = createChainlinkFence(32, 32);
  tagTempProp(fence, 0.0, 0.85);
  foundationGroup.add(fence);
  
  const excavator = createExcavator();
  excavator.position.set(10, 1.2, -10);
  tagTempProp(excavator, 0.05, 0.35);
  foundationGroup.add(excavator);
  
  monumentGroup.add(foundationGroup);

  // --- STAGE 0.2 - 0.6: MAIN STRUCTURE ---
  const structureGroup = new THREE.Group();

  // 1. Central Hangar (Industrial Truss Monitor Design)
  const hangarGroup = new THREE.Group();
  
  const hangarDepth = 22;
  const hangarWidth = 14;
  const hX = hangarWidth / 2;
  const hZOffset = -4;

  // Hangar Iron Frame
  const frameGroup = new THREE.Group();
  for (let z = -hangarDepth/2; z <= hangarDepth/2; z += 3.14) {
      // Main vertical columns
      for (let x of [-hX, hX]) {
          const col = new THREE.Mesh(new THREE.BoxGeometry(0.6, 9, 0.6), steelMat);
          col.position.set(x, 5.7, z + hZOffset);
          frameGroup.add(col);
      }
      // Roof trusses (Gabled with central flat monitor)
      const trussGroup = new THREE.Group();
      
      // Angled beams
      const lBeam = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.3, 0.3), steelMat);
      lBeam.rotation.z = Math.PI / 6;
      lBeam.position.set(-4.8, 11.2, 0);
      
      const rBeam = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.3, 0.3), steelMat);
      rBeam.rotation.z = -Math.PI / 6;
      rBeam.position.set(4.8, 11.2, 0);

      // Center flat beam
      const cBeam = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.3, 0.3), steelMat);
      cBeam.position.set(0, 12.3, 0);

      // Vertical struts for monitor clerestory
      const lStrut = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.0, 0.3), steelMat);
      lStrut.position.set(-3.1, 11.3, 0);
      const rStrut = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.0, 0.3), steelMat);
      rStrut.position.set(3.1, 11.3, 0);

      // Internal cross-bracing
      const braceShape = new THREE.BoxGeometry(6, 0.15, 0.15);
      const brace = new THREE.Mesh(braceShape, steelMat);
      brace.position.set(0, 9.8, 0);
      const mStrut = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.5, 0.2), steelMat);
      mStrut.position.set(0, 11.0, 0);

      trussGroup.add(lBeam, rBeam, cBeam, lStrut, rStrut, brace, mStrut);
      trussGroup.position.set(0, 0, z + hZOffset);
      frameGroup.add(trussGroup);
  }
  tagReveal(frameGroup, 0.2, 0.45, 'back');
  hangarGroup.add(frameGroup);

  // Hangar Roof Plating & Clerestory Glass
  const roofGroup = new THREE.Group();
  
  // Side gabled roofs
  const roofSideGeo = new THREE.BoxGeometry(4.8, 0.2, hangarDepth + 0.5);
  const lRoof = new THREE.Mesh(roofSideGeo, roofMat);
  lRoof.rotation.z = Math.PI / 6;
  lRoof.position.set(-5.0, 11.5, hZOffset);
  
  const rRoof = new THREE.Mesh(roofSideGeo, roofMat);
  rRoof.rotation.z = -Math.PI / 6;
  rRoof.position.set(5.0, 11.5, hZOffset);
  
  // Central flat roof
  const cRoof = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.2, hangarDepth + 0.5), roofMat);
  cRoof.position.set(0, 12.4, hZOffset);
  
  // Clerestory Windows
  const clerestoryGeo = new THREE.PlaneGeometry(hangarDepth, 2.0);
  const lClerestory = new THREE.Mesh(clerestoryGeo, glassMat);
  lClerestory.rotation.y = -Math.PI / 2;
  lClerestory.position.set(-3.2, 11.3, hZOffset);
  
  const rClerestory = new THREE.Mesh(clerestoryGeo, glassMat);
  rClerestory.rotation.y = Math.PI / 2;
  rClerestory.position.set(3.2, 11.3, hZOffset);

  // Ventilators on central roof
  const vensGroup = new THREE.Group();
  for (let vz = -hangarDepth/2 + 2; vz < hangarDepth/2; vz += 4) {
      const vent = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.8), steelMat);
      const spinner = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.6, 12), rustedSteelMat);
      spinner.position.set(0, 0.5, 0);
      vent.add(base, spinner);
      vent.position.set(0, 12.6, vz + hZOffset);
      
      const updateRef = vent;
      (updateRef.userData as any).isVent = true; // Mark for animation
      vensGroup.add(vent);
  }

  roofGroup.add(lRoof, rRoof, cRoof, lClerestory, rClerestory, vensGroup);
  tagReveal(roofGroup, 0.25, 0.5, 'back');
  hangarGroup.add(roofGroup);

  // Front Facade (Intricate brick and glass)
  const facadeGroup = new THREE.Group();
  const fZ = hangarDepth/2 + hZOffset;

  // Brick corners
  for (let x of [-hX, hX]) {
      const corner = new THREE.Mesh(new THREE.BoxGeometry(1.6, 10, 1.2), brickMat);
      corner.position.set(x, 6.2, fZ);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.4, 1.4), stoneMat);
      cap.position.set(x, 11.2, fZ);
      facadeGroup.add(corner, cap);
  }
  
  // --- FRONT FACADE ---
  // Solid brick front wall with a huge arched opening
  const frontWallShape = new THREE.Shape();
  frontWallShape.moveTo(-7.8, 0);
  frontWallShape.lineTo(7.8, 0);
  frontWallShape.lineTo(7.8, 11.2);
  frontWallShape.lineTo(0, 14.5);
  frontWallShape.lineTo(-7.8, 11.2);
  frontWallShape.lineTo(-7.8, 0);

  // Arched opening
  const archHole = new THREE.Path();
  archHole.moveTo(-5.5, 0);
  archHole.lineTo(5.5, 0);
  archHole.lineTo(5.5, 6);
  archHole.absarc(0, 6, 5.5, 0, Math.PI, false);
  archHole.lineTo(-5.5, 0);
  frontWallShape.holes.push(archHole);

  const frontWallGeo = new THREE.ExtrudeGeometry(frontWallShape, {depth: 1.0, bevelEnabled: false});
  const frontWall = new THREE.Mesh(frontWallGeo, brickMat);
  frontWall.position.set(0, 0, fZ - 0.5);
  facadeGroup.add(frontWall);

  // Stone trim along the pediment roofline
  const trimGeo = new THREE.BoxGeometry(8.5, 0.4, 1.2);
  const lTrim = new THREE.Mesh(trimGeo, stoneMat);
  lTrim.rotation.z = 0.4;
  lTrim.position.set(-3.9, 13.0, fZ);
  const rTrim = new THREE.Mesh(trimGeo, stoneMat);
  rTrim.rotation.z = -0.4;
  rTrim.position.set(3.9, 13.0, fZ);
  facadeGroup.add(lTrim, rTrim);

  // Glass Facade inside the arch
  const glassShape = new THREE.Shape();
  glassShape.moveTo(-5.5, 0);
  glassShape.lineTo(5.5, 0);
  glassShape.lineTo(5.5, 6);
  glassShape.absarc(0, 6, 5.5, 0, Math.PI, false);
  glassShape.lineTo(-5.5, 0);
  const fGlassGeo = new THREE.ExtrudeGeometry(glassShape, {depth: 0.1, bevelEnabled: false});
  const fGlass = new THREE.Mesh(fGlassGeo, glassMat);
  fGlass.position.set(0, 0, fZ - 0.4);
  facadeGroup.add(fGlass);

  // Vertical and radial mullions
  for (let x = -5; x <= 5; x += 2.5) {
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.15, 6, 0.15), steelMat);
      mullion.position.set(x, 3.0, fZ - 0.35);
      facadeGroup.add(mullion);
  }
  for(let angle = 0; angle <= Math.PI; angle += Math.PI/4) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.15, 5.5, 0.15), steelMat);
      m.rotation.z = angle;
      m.position.set(Math.cos(angle)*2.75, 6 + Math.sin(angle)*2.75, fZ - 0.35);
      facadeGroup.add(m);
  }

  tagReveal(facadeGroup, 0.3, 0.55, 'back');
  hangarGroup.add(facadeGroup);

  // Back wall
  const bZ = -hangarDepth/2 + hZOffset;
  const backWallGroup = new THREE.Group();
  
  const backWall = frontWall.clone();
  backWall.position.set(0, 0, bZ - 0.5);
  backWallGroup.add(backWall);
  
  // Fill the arch hole in the back wall with solid brick instead of glass
  const backFillGeo = new THREE.PlaneGeometry(12, 12);
  const backFill = new THREE.Mesh(backFillGeo, brickMat);
  backFill.position.set(0, 6, bZ);
  backWallGroup.add(backFill);
  tagReveal(backWallGroup, 0.3, 0.55, 'back');
  hangarGroup.add(backWallGroup);

  structureGroup.add(hangarGroup);

  // 2. Flanking Workshops (Sawtooth Roofs & Brick Arcades)
  for (let side of [-1, 1]) {
    const wsGroup = new THREE.Group();
    const wsWidth = 6;
    const wsDepth = 20;
    const wsX = side * (hangarWidth/2 + wsWidth/2 + 0.2); // Small gap or flush
    const wsZOffset = -3;

    // Base workshop block (Hollowed out via arcades)
    const wsCore = new THREE.Mesh(new THREE.BoxGeometry(wsWidth, 7, wsDepth), darkBrickMat);
    wsCore.position.set(wsX, 4.7, wsZOffset);
    wsGroup.add(wsCore);

    // Brick Arcade on outer wall
    const arcadeGroup = new THREE.Group();
    const outerX = wsX + (side * (wsWidth/2 + 0.1));
    const pilasterWidth = 0.6;
    
    // Bottom stone sill
    const wsSill = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.8, wsDepth + 0.4), stoneMat);
    wsSill.position.set(outerX, 1.6, wsZOffset);
    arcadeGroup.add(wsSill);

    // Top stone cornice
    const wsCornice = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.6, wsDepth + 0.4), stoneMat);
    wsCornice.position.set(outerX, 8.0, wsZOffset);
    arcadeGroup.add(wsCornice);

    for (let z = -wsDepth/2 + 2; z <= wsDepth/2 - 2; z += 4) {
        // Pilasters
        const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6.4, pilasterWidth), brickMat);
        pilaster.position.set(outerX, 4.8, z + wsZOffset + 2);
        arcadeGroup.add(pilaster);

        // Arched Window insets
        const archShape = new THREE.Shape();
        archShape.moveTo(-1.2, 0);
        archShape.lineTo(1.2, 0);
        archShape.lineTo(1.2, 3);
        archShape.absarc(0, 3, 1.2, 0, Math.PI, false);
        archShape.lineTo(-1.2, 0);
        const wGeo = new THREE.ExtrudeGeometry(archShape, { depth: 0.1, bevelEnabled: false });
        const wMesh = new THREE.Mesh(wGeo, glassMat);
        wMesh.rotation.y = side * Math.PI / 2;
        wMesh.position.set(outerX - (side * 0.2), 3.0, z + wsZOffset);
        arcadeGroup.add(wMesh);

        // Brick arch outline (layered detail)
        const outlineGeo = new THREE.TorusGeometry(1.4, 0.15, 8, 16, Math.PI);
        const outline = new THREE.Mesh(outlineGeo, brickMat);
        outline.rotation.y = side * Math.PI / 2;
        outline.position.set(outerX, 6.0, z + wsZOffset);
        arcadeGroup.add(outline);
    }
    // End pilaster
    const endPilaster = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6.4, pilasterWidth), brickMat);
    endPilaster.position.set(outerX, 4.8, -wsDepth/2 + wsZOffset);
    arcadeGroup.add(endPilaster);

    wsGroup.add(arcadeGroup);

    // Sawtooth Roofs
    const stGroup = new THREE.Group();
    const stWidth = wsWidth + 0.4;
    const numTeeth = 5;
    const toothLength = wsDepth / numTeeth;
    
    const toothShape = new THREE.Shape();
    toothShape.moveTo(0, 0);
    toothShape.lineTo(0, 2);
    toothShape.lineTo(toothLength, 0);
    toothShape.lineTo(0, 0);
    
    const toothGeo = new THREE.ExtrudeGeometry(toothShape, { depth: stWidth, bevelEnabled: false });
    
    for (let i = 0; i < numTeeth; i++) {
        const tMesh = new THREE.Mesh(toothGeo, roofMat);
        tMesh.rotation.y = -Math.PI / 2;
        // Position correctly
        tMesh.position.set(wsX + stWidth/2, 8.2, wsZOffset - wsDepth/2 + (i * toothLength));
        
        // Glass on the vertical part of the sawtooth
        const tGlass = new THREE.Mesh(new THREE.PlaneGeometry(stWidth - 0.4, 1.8), glassMat);
        tGlass.position.set(wsX, 9.1, wsZOffset - wsDepth/2 + (i * toothLength) + 0.05);
        
        stGroup.add(tMesh, tGlass);
    }
    wsGroup.add(stGroup);

    // Tall industrial chimney per wing
    const chimGroup = new THREE.Group();
    const chimBase = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3, 1.6), darkBrickMat);
    chimBase.position.set(wsX, 9.5, wsZOffset + wsDepth/2 - 2);
    
    const chimStack = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 12, 8), brickMat);
    chimStack.position.set(wsX, 16.5, wsZOffset + wsDepth/2 - 2);
    
    const chimCap = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.6, 8), stoneMat);
    chimCap.position.set(wsX, 22.8, wsZOffset + wsDepth/2 - 2);
    
    chimGroup.add(chimBase, chimStack, chimCap);
    wsGroup.add(chimGroup);

    tagReveal(wsGroup, 0.35 + (side===1?0.05:0), 0.65, 'back');
    structureGroup.add(wsGroup);
  }

  // 3. Dry Dock & Detailed Ship
  const dockGroup = new THREE.Group();
  
  // Detailed Ship Construction
  const shipGroup = new THREE.Group();
  
  // Keel
  const keel = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.5, 18), woodMat);
  keel.position.set(0, 2.0, 3);
  shipGroup.add(keel);

  // Hull Planking (Partial to show construction)
  const hullGroup = new THREE.Group();
  const hGeo = new THREE.CylinderGeometry(2.5, 3.5, 14, 16, 1, true, 0, Math.PI);
  const hullPlanks = new THREE.Mesh(hGeo, woodMat);
  hullPlanks.rotation.z = Math.PI / 2;
  hullPlanks.rotation.y = -Math.PI / 2;
  hullPlanks.scale.set(1, 0.8, 1.2);
  hullPlanks.position.set(0, 5, 2);
  hullGroup.add(hullPlanks);
  
  // Ship Ribs (Exposed in the front)
  for (let z = -3; z <= 9; z += 1.2) {
      const ribScale = 1.0 - Math.pow(Math.abs(z - 2) / 8, 2) * 0.4;
      const rib = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.15, 8, 16, Math.PI), woodMat);
      rib.rotation.x = -Math.PI / 2;
      rib.scale.set(ribScale, ribScale * 0.8, 1);
      rib.position.set(0, 5.0, z);
      shipGroup.add(rib);
      
      // Crossbeams inside ribs
      if (z > 3) {
          const cross = new THREE.Mesh(new THREE.BoxGeometry(5 * ribScale, 0.2, 0.2), woodMat);
          cross.position.set(0, 4.5, z);
          shipGroup.add(cross);
      }
  }
  
  shipGroup.add(hullGroup);
  tagReveal(shipGroup, 0.45, 0.75, 'elastic');
  dockGroup.add(shipGroup);

  // Scaffolding around ship
  const scaffoldGroup = new THREE.Group();
  const scaffoldMat = new MeshStandardNodeMaterial({ flatShading: true });
  scaffoldMat.colorNode = color(0xddaa77);
  scaffoldMat.roughnessNode = float(1.0);

  for (let z = -4; z <= 10; z += 2.5) {
      for (let x of [-4.5, 4.5]) {
          const pole = new THREE.Mesh(new THREE.BoxGeometry(0.15, 9, 0.15), scaffoldMat);
          pole.position.set(x, 5.5, z);
          scaffoldGroup.add(pole);
          for(let y = 3; y <= 8; y += 2) {
             const board = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.1, 0.4), scaffoldMat);
             board.position.set(x > 0 ? x - 1.0 : x + 1.0, y, z);
             scaffoldGroup.add(board);
             
             // Cross bracing
             if (z < 10) {
                 const brace = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.5, 0.1), scaffoldMat);
                 brace.rotation.x = Math.PI / 4;
                 brace.position.set(x, y + 1, z + 1.25);
                 scaffoldGroup.add(brace);
             }
          }
      }
  }
  tagTempProp(scaffoldGroup, 0.4, 0.85);
  dockGroup.add(scaffoldGroup);
  
  structureGroup.add(dockGroup);
  monumentGroup.add(structureGroup);

  // --- STAGE 0.6 - 1.0: DETAILS & POLISH ---
  const detailsGroup = new THREE.Group();
  
  // Industrial Clutter & Props
  const clutterGroup = new THREE.Group();
  
  // Timber stacks
  for (let i = 0; i < 3; i++) {
      const stack = new THREE.Group();
      for(let y=0; y<4; y++) {
          for(let x=0; x<3; x++) {
              const timber = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 4), woodMat);
              timber.position.set(x*0.25 - 0.25, y*0.22, 0);
              stack.add(timber);
          }
      }
      stack.position.set(-11 + i*3, 1.4, 11 + Math.random()*2);
      stack.rotation.y = Math.random() * 0.5;
      clutterGroup.add(stack);
  }

  // Steel beams stack
  const beamStack = new THREE.Group();
  for(let i=0; i<5; i++) {
      const iBeam = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 5), rustedSteelMat);
      iBeam.position.set(i*0.35, 0, 0);
      beamStack.add(iBeam);
  }
  beamStack.position.set(12, 1.4, 8);
  beamStack.rotation.y = -0.3;
  clutterGroup.add(beamStack);

  tagReveal(clutterGroup, 0.65, 0.9, 'elastic');
  detailsGroup.add(clutterGroup);

  // Gantry crane removed as per user feedback

  // Signage "SIBLING SHIPYARD"
  const signGroup = new THREE.Group();
  tagReveal(signGroup, 0.75, 0.95, 'elastic');
  
  loadFont((font) => {
    const text = "SIBLING SHIPYARD";
    const tGeo = new TextGeometry(text, { font, size: 0.8, depth: 0.2, curveSegments: 2, bevelEnabled: false });
    tGeo.computeBoundingBox();
    const tMesh = new THREE.Mesh(tGeo, steelMat);
    tMesh.position.set(- (tGeo.boundingBox!.max.x - tGeo.boundingBox!.min.x)/2, 0, 0);
    
    const textWrapper = new THREE.Group();
    textWrapper.add(tMesh);
    textWrapper.position.set(0, 14.8, hZOffset + hangarDepth/2); // Top of pediment
    
    signGroup.add(textWrapper);
  });
  monumentGroup.add(signGroup);

  monumentGroup.add(detailsGroup);

  // Scale and Position
  monumentGroup.scale.setScalar(0.7);
  const plazaCenterX = 8.0 * CELL_SIZE; 
  const plazaCenterZ = 4.0 * CELL_SIZE;
  monumentGroup.position.set(plazaCenterX, 0, plazaCenterZ);
  
  group.add(monumentGroup);

  // Animation Engine
  const stageMap: Record<string, number> = { idea: 0.2, prototype: 0.45, shipped: 0.75, landmark: 1.0 };
  let targetProgress = stageMap[config.stage || 'landmark'] || 0.2;
  let currentProgress = targetProgress;

  const updatable: Updatable & { setStage?: (stage: string) => void, setProgress?: (p: number) => void } = {
    setStage: (stage: string) => { targetProgress = stageMap[stage] || 0.2; },
    setProgress: (progress: number) => { targetProgress = progress; currentProgress = progress; },
    update: (delta, time) => {
      globalTime.value = time || 0;
      const speed = 0.4;
      if (currentProgress < targetProgress) currentProgress = Math.min(targetProgress, currentProgress + delta * speed);
      else if (currentProgress > targetProgress) currentProgress = Math.max(targetProgress, currentProgress - delta * speed);

      group.traverse((child) => {
        if (child.userData.revealStart !== undefined) {
          const { revealStart, revealEnd, baseScale, isTempProp, easeType } = child.userData;
          
          let t = 0;
          if (isTempProp) {
            if (currentProgress < revealStart) { t = 0; }
            else if (currentProgress >= revealStart && currentProgress <= revealEnd) {
              t = Math.min(1.0, (currentProgress - revealStart) / 0.05);
            } else {
              t = 1.0 - Math.min(1.0, (currentProgress - revealEnd) / 0.05);
            }
          } else {
            if (currentProgress < revealStart) { t = 0; }
            else if (currentProgress > revealEnd) { t = 1; }
            else {
              t = (currentProgress - revealStart) / (revealEnd - revealStart);
            }
          }

          let scaleFactor = 0;
          if (t > 0) {
              if (easeType === 'back') scaleFactor = easeOutBack(t);
              else scaleFactor = easeOutElastic(t);
          }
          if (t === 0) scaleFactor = 0;
          if (t === 1 && !isTempProp) scaleFactor = 1; // Clamp final

          child.scale.copy(baseScale).multiplyScalar(Math.max(0, scaleFactor));
        }

        // Custom continuous animations
        if ((child.userData as any).isVent) {
            child.children[1].rotation.y += delta * 2.0; // Spin ventilator
        }
        if ((child.userData as any).isGantry) {
            // Slide gantry back and forth
            child.position.z = 3 + Math.sin(time * 0.5) * 6;
        }
      });
    }
  };

  updatable.update(0.01, 0);
  return { group, updatable };
}
