
import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { color, mx_fractal_noise_float, mx_noise_float, positionWorld, vec3, smoothstep, mix, float, positionLocal, fract, step } from 'three/tsl';
import type { Updatable } from '../SceneManager';
import { visualTokens } from '../../../design/visualTokens';
import { 
  createExcavator, 
  createTowerCrane, 
  createDumpTruck, 
  createWorker,
  createChainlinkFence,
  createFoundationPit,
  createMaterialStacks
} from "./constructionProps";

export interface BuildingResult {
  group: THREE.Group;
  updatable?: Updatable;
}

// Easing function
function easeOutElastic(x: number): number {
  const c4 = (2 * Math.PI) / 3;
  return x === 0 ? 0 : x === 1 ? 1 : Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * c4) + 1;
}

function tagReveal(obj: THREE.Object3D, start: number, end: number) {
  obj.userData.revealStart = start;
  obj.userData.revealEnd = end;
  obj.userData.baseScale = obj.scale.clone();
  obj.scale.set(0, 0, 0); // Initially hidden
}

function tagTempProp(obj: THREE.Object3D, start: number, end: number) {
  obj.userData.isTempProp = true;
  obj.userData.revealStart = start;
  obj.userData.revealEnd = end;
  obj.userData.baseScale = obj.scale.clone();
  obj.scale.set(0, 0, 0); // Initially hidden
}

export function buildTower(config: {
  name: string;
  accent: string;
  status: string;
  stage: string;
}): BuildingResult {
  const group = new THREE.Group();
  
  // 1. Materials
  const p = visualTokens.palette;
  
  const concreteMat = new MeshStandardNodeMaterial({ flatShading: true });
  const cBase = color(0xcccccc);
  const cSoot = color(0x555555);
  const cTone = mx_fractal_noise_float( positionWorld.mul( 0.05 ), 2 ).mul( 0.15 );
  const cStreak = mx_fractal_noise_float( vec3( positionWorld.x.mul( 1.5 ), positionWorld.y.mul( 0.1 ), positionWorld.z.mul( 1.5 ) ), 2 );
  const cDirt = smoothstep( -0.1, 0.45, cStreak ).mul(0.4);
  concreteMat.colorNode = mix(cBase, cSoot, cDirt).add(cTone);
  concreteMat.roughnessNode = float(0.9);

  const steelMat = new MeshStandardNodeMaterial({ flatShading: true });
  const sBase = color(0x444455);
  const sRust = color(0x332211);
  const sNoise = mx_noise_float( positionWorld.mul( 0.5 ) );
  steelMat.colorNode = mix(sBase, sRust, sNoise.mul(0.3));
  steelMat.roughnessNode = float(0.4);
  steelMat.metalnessNode = float(0.8);

  const accentColor = parseInt(config.accent.replace('#', '0x'), 16) || p.nexus;
  const glassMat = new MeshStandardNodeMaterial({ 
    transparent: true, 
    opacity: 0.9, 
    flatShading: true
  });
  
  const gridX = step(0.1, fract(positionLocal.x.mul(3.0)));
  const gridY = step(0.1, fract(positionLocal.y.mul(3.0)));
  const gridZ = step(0.1, fract(positionLocal.z.mul(3.0)));
  const isWindow = gridX.mul(gridY).mul(gridZ);
  
  glassMat.colorNode = mix(color(0x112233), color(accentColor), isWindow.mul(0.3));
  glassMat.emissiveNode = mix(color(0x000000), color(accentColor).mul(0.5), isWindow);
  glassMat.roughnessNode = float(0.1);
  glassMat.metalnessNode = float(0.9);
  
  const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, flatShading: true, emissive: accentColor, emissiveIntensity: 0.5 });
  const plantMat = new THREE.MeshStandardMaterial({ color: 0x2d4c1e, flatShading: true });
  
  // Base constants
  const plazaSize = 8;
  const foundationSize = 6;
  const numFloors = 9;
  const floorHeight = 1.3;

  const rotatingElements: THREE.Object3D[] = [];
  const animatableProps: THREE.Object3D[] = [];
  const elevators: { car: THREE.Object3D, maxH: number }[] = [];

  // --- STAGE 0.0 - 0.2: PLAZA & FOUNDATION ---
  const plazaGroup = new THREE.Group();
  
  const plaza1 = new THREE.Mesh(new THREE.BoxGeometry(plazaSize, 0.1, plazaSize), concreteMat);
  plaza1.position.y = 0.05;
  plaza1.receiveShadow = true;
  tagReveal(plaza1, 0.0, 0.05);
  plazaGroup.add(plaza1);
  
  const plaza2 = new THREE.Mesh(new THREE.BoxGeometry(plazaSize - 1, 0.1, plazaSize - 1), concreteMat);
  plaza2.position.y = 0.15;
  plaza2.receiveShadow = true;
  tagReveal(plaza2, 0.05, 0.1);
  plazaGroup.add(plaza2);

  // Planters and foliage in plaza
  for(let x of [-1, 1]) {
    for(let z of [-1, 1]) {
      const planter = new THREE.Mesh(new THREE.BoxGeometry(1, 0.3, 1), concreteMat);
      planter.position.set(x * 3, 0.2, z * 3);
      planter.castShadow = true;
      tagReveal(planter, 0.08, 0.12);
      plazaGroup.add(planter);

      const bush = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), plantMat);
      bush.position.set(x * 3, 0.5, z * 3);
      bush.castShadow = true;
      tagReveal(bush, 0.8, 0.9);
      plazaGroup.add(bush);
    }
  }

  const foundation = new THREE.Mesh(new THREE.BoxGeometry(foundationSize, 0.4, foundationSize), concreteMat);
  foundation.position.y = 0.4; 
  foundation.castShadow = true; foundation.receiveShadow = true;
  tagReveal(foundation, 0.1, 0.15);
  plazaGroup.add(foundation);
  
  group.add(plazaGroup);

  // --- STAGE 0.0 - 0.2: CONSTRUCTION PROPS ---
  const constructionGroup = new THREE.Group();
  
  const pit = createFoundationPit(plazaSize, plazaSize);
  tagTempProp(pit, 0.0, 0.2); 
  constructionGroup.add(pit);

  const fence = createChainlinkFence(plazaSize + 0.2, plazaSize + 0.2);
  tagTempProp(fence, 0.0, 0.7);
  constructionGroup.add(fence);

  const truck = createDumpTruck();
  truck.position.set(3, 0, 3);
  tagTempProp(truck, 0.05, 0.5);
  constructionGroup.add(truck);
  
  const stacks = createMaterialStacks();
  stacks.position.set(-3.5, 0, 3.5); 
  tagTempProp(stacks, 0.0, 0.8); 
  constructionGroup.add(stacks);
  
  group.add(constructionGroup);

  // --- STAGE 0.2 - 0.5: SKELETAL FRAME ---
  // --- STAGE 0.4 - 0.7: GLASS SKIN & DETAILS ---
  const frameGroup = new THREE.Group();
  const skinGroup = new THREE.Group();
  let currentY = 0.6;
  
  for (let f = 0; f < numFloors; f++) {
    // Tapering
    const tier = Math.floor(f / 3);
    const floorSize = foundationSize - (tier * 1.5);
    
    // Core
    const core = new THREE.Mesh(new THREE.BoxGeometry(floorSize * 0.5, floorHeight, floorSize * 0.5), concreteMat);
    core.position.y = currentY + floorHeight / 2;
    core.castShadow = true;
    tagReveal(core, 0.2 + (f * 0.02), 0.3 + (f * 0.02));
    frameGroup.add(core);

    // Columns
    for (let x of [-1, 1]) {
      for (let z of [-1, 1]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.2, floorHeight, 0.2), steelMat);
        col.position.set(x * (floorSize/2 - 0.2), currentY + floorHeight / 2, z * (floorSize/2 - 0.2));
        col.castShadow = true;
        tagReveal(col, 0.22 + (f * 0.02), 0.32 + (f * 0.02));
        frameGroup.add(col);
      }
    }
    
    // Glass Skin
    const glassFloor = new THREE.Mesh(new THREE.BoxGeometry(floorSize, floorHeight - 0.2, floorSize), glassMat);
    glassFloor.position.y = currentY + floorHeight / 2;
    glassFloor.castShadow = true;
    tagReveal(glassFloor, 0.4 + (f * 0.02), 0.5 + (f * 0.02));
    skinGroup.add(glassFloor);

    // Floor plate separator
    const plate = new THREE.Mesh(new THREE.BoxGeometry(floorSize + 0.2, 0.2, floorSize + 0.2), steelMat);
    plate.position.y = currentY;
    plate.castShadow = true;
    tagReveal(plate, 0.4 + (f * 0.02), 0.48 + (f * 0.02));
    skinGroup.add(plate);
    
    // Neon trim
    const trim = new THREE.Mesh(new THREE.BoxGeometry(floorSize + 0.25, 0.05, floorSize + 0.25), accentMat);
    trim.position.y = currentY + 0.1;
    tagReveal(trim, 0.6 + (f * 0.02), 0.7 + (f * 0.02));
    skinGroup.add(trim);
    
    // Balconies on specific floors
    if (f % 3 === 2 && f < numFloors - 1) {
      const balcony = new THREE.Mesh(new THREE.BoxGeometry(2, 0.1, 1), concreteMat);
      balcony.position.set(0, currentY, floorSize/2 + 0.5);
      balcony.castShadow = true;
      tagReveal(balcony, 0.5 + (f * 0.02), 0.6 + (f * 0.02));
      skinGroup.add(balcony);
      
      const bGlass = new THREE.Mesh(new THREE.BoxGeometry(2, 0.5, 1), glassMat);
      bGlass.position.set(0, currentY + 0.25, floorSize/2 + 0.5);
      tagReveal(bGlass, 0.55 + (f * 0.02), 0.65 + (f * 0.02));
      skinGroup.add(bGlass);
    }

    currentY += floorHeight;
  }
  
  // Top floor plate
  const topTier = Math.floor((numFloors - 1) / 3);
  const roofSize = foundationSize - (topTier * 1.5);
  const roofPlate = new THREE.Mesh(new THREE.BoxGeometry(roofSize + 0.2, 0.2, roofSize + 0.2), steelMat);
  roofPlate.position.y = currentY;
  tagReveal(roofPlate, 0.4 + (numFloors * 0.02), 0.5 + (numFloors * 0.02));
  skinGroup.add(roofPlate);
  
  group.add(frameGroup);
  group.add(skinGroup);

  // --- STAGE 0.7 - 0.9: ROOFTOP CLUTTER & HELIPAD ---
  const roofGroup = new THREE.Group();
  roofGroup.position.y = currentY + 0.1;

  // Helipad
  const helipadBase = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.2, 16), concreteMat);
  helipadBase.position.set(0, 0.1, 0);
  tagReveal(helipadBase, 0.7, 0.75);
  roofGroup.add(helipadBase);
  
  // Helipad 'H'
  const hGroup = new THREE.Group();
  const hMat = new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true });
  const hLeg1 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 1.2), hMat);
  hLeg1.position.set(-0.4, 0.22, 0);
  const hLeg2 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 1.2), hMat);
  hLeg2.position.set(0.4, 0.22, 0);
  const hCross = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.05, 0.2), hMat);
  hCross.position.set(0, 0.22, 0);
  hGroup.add(hLeg1, hLeg2, hCross);
  tagReveal(hGroup, 0.75, 0.8);
  roofGroup.add(hGroup);

  // Communications Array
  const antennaGroup = new THREE.Group();
  antennaGroup.position.set(roofSize/2 - 0.5, 0, -roofSize/2 + 0.5);
  tagReveal(antennaGroup, 0.8, 0.9);
  
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.1, 2.5), steelMat);
  mast.position.y = 1.25;
  mast.castShadow = true;
  antennaGroup.add(mast);

  const dish = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8, 0, Math.PI * 2, 0, Math.PI / 2), concreteMat);
  dish.rotation.x = -Math.PI / 4;
  dish.position.y = 0.8;
  dish.position.z = 0.15;
  dish.castShadow = true;
  antennaGroup.add(dish);
  rotatingElements.push(dish);

  roofGroup.add(antennaGroup);
  group.add(roofGroup);

  // --- GLASS ELEVATOR ---
  const elevatorGroup = new THREE.Group();
  
  const shaftGeo = new THREE.BoxGeometry(0.8, currentY - 0.6, 0.8);
  const shaft = new THREE.Mesh(shaftGeo, glassMat);
  // Move elevator to +X side (right side in iso view)
  shaft.position.set(foundationSize/2 + 0.4, (currentY - 0.6) / 2 + 0.6, 0);
  tagReveal(shaft, 0.45, 0.65);
  elevatorGroup.add(shaft);

  const car = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.8, 0.6), accentMat);
  car.position.set(foundationSize/2 + 0.4, 1, 0);
  tagReveal(car, 0.6, 0.7);
  elevatorGroup.add(car);
  elevators.push({ car, maxH: currentY - 0.8 });

  group.add(elevatorGroup);

  // --- SIDE TOWER & SKYBRIDGE ---
  // Move side tower to +Z side (front-left in iso view)
  const sideTowerGroup = new THREE.Group();
  const sideFloors = 4;
  let sideY = 0.6;
  const sideSize = 2.5;
  
  for(let f=0; f<sideFloors; f++) {
    const core = new THREE.Mesh(new THREE.BoxGeometry(sideSize * 0.5, floorHeight, sideSize * 0.5), concreteMat);
    core.position.set(0, sideY + floorHeight/2, foundationSize/2 + 1.5);
    tagReveal(core, 0.3 + (f * 0.05), 0.4 + (f * 0.05));
    sideTowerGroup.add(core);

    const gFloor = new THREE.Mesh(new THREE.BoxGeometry(sideSize, floorHeight - 0.2, sideSize), glassMat);
    gFloor.position.set(0, sideY + floorHeight/2, foundationSize/2 + 1.5);
    tagReveal(gFloor, 0.45 + (f * 0.05), 0.55 + (f * 0.05));
    sideTowerGroup.add(gFloor);

    const plate = new THREE.Mesh(new THREE.BoxGeometry(sideSize + 0.2, 0.2, sideSize + 0.2), steelMat);
    plate.position.set(0, sideY, foundationSize/2 + 1.5);
    tagReveal(plate, 0.45 + (f * 0.05), 0.5 + (f * 0.05));
    sideTowerGroup.add(plate);

    sideY += floorHeight;
  }
  group.add(sideTowerGroup);

  const bridgeHeight = 0.6 + floorHeight * 2; 
  // Bridge on Z axis
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.8, 2), glassMat);
  bridge.position.set(0, bridgeHeight + 0.4, foundationSize/2);
  tagReveal(bridge, 0.6, 0.7);
  group.add(bridge);

  const bridgeTrim = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 2.1), accentMat);
  bridgeTrim.position.set(0, bridgeHeight, foundationSize/2);
  tagReveal(bridgeTrim, 0.65, 0.75);
  group.add(bridgeTrim);
  
  const bridgeTrimTop = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 2.1), accentMat);
  bridgeTrimTop.position.set(0, bridgeHeight + 0.8, foundationSize/2);
  tagReveal(bridgeTrimTop, 0.65, 0.75);
  group.add(bridgeTrimTop);

  // --- STAGE 0.9 - 1.0: LIFE & ACCENTS ---
  const lifeGroup = new THREE.Group();
  
  const sculpture = new THREE.Mesh(new THREE.OctahedronGeometry(0.5), accentMat);
  sculpture.position.set(-2.5, 1.2, 2.5);
  sculpture.castShadow = true;
  tagReveal(sculpture, 0.9, 1.0);
  lifeGroup.add(sculpture);
  rotatingElements.push(sculpture);
  animatableProps.push(sculpture);

  group.add(lifeGroup);


  // --- ANIMATOR ENGINE ---
  const stageMap: Record<string, number> = {
    idea: 0.2,       
    prototype: 0.45, 
    shipped: 1.0,    
    landmark: 1.0    
  };
  
  let targetProgress = stageMap[config.stage] || 0.2;
  let currentProgress = targetProgress; 

  const updatable: Updatable & { setStage?: (stage: string) => void, setProgress?: (p: number) => void } = {
    setStage: (stage: string) => {
      targetProgress = stageMap[stage] || 0.2;
    },
    setProgress: (progress: number) => {
      targetProgress = progress;
      currentProgress = progress; 
    },
    update: (delta, time) => {
      // Linear scrub for smooth elastic playback
      const speed = 0.15; // Slower transition
      if (currentProgress < targetProgress) {
         currentProgress = Math.min(targetProgress, currentProgress + delta * speed);
      } else if (currentProgress > targetProgress) {
         currentProgress = Math.max(targetProgress, currentProgress - delta * speed);
      }

      // 1. Reveal/Hide logic
      group.traverse((child) => {
        if (child.userData.revealStart !== undefined) {
          const { revealStart, revealEnd, baseScale, isTempProp } = child.userData;
          
          if (isTempProp) {
            if (currentProgress < revealStart) {
              child.scale.setScalar(0);
            } else if (currentProgress >= revealStart && currentProgress <= revealEnd) {
              const t = Math.min(1.0, (currentProgress - revealStart) / 0.05);
              const scale = easeOutElastic(t);
              child.scale.copy(baseScale).multiplyScalar(scale);
            } else {
              const t = 1.0 - Math.min(1.0, (currentProgress - revealEnd) / 0.05);
              child.scale.copy(baseScale).multiplyScalar(Math.max(0, t));
            }
          } else {
            if (currentProgress < revealStart) {
              child.scale.setScalar(0);
            } else if (currentProgress > revealEnd) {
              child.scale.copy(baseScale);
            } else {
              const t = (currentProgress - revealStart) / (revealEnd - revealStart);
              const scale = easeOutElastic(t);
              child.scale.copy(baseScale).multiplyScalar(scale);
            }
          }
        }
      });

      // 2. Ambient Animations
      rotatingElements.forEach(el => {
        el.rotation.y += delta * 0.5;
      });

      animatableProps.forEach(el => {
        el.position.y = 1.2 + Math.sin((time || 0) * 2) * 0.1;
      });

      // 3. Elevators
      elevators.forEach(el => {
        // Only move elevator if fully revealed
        if (currentProgress > 0.7) {
            el.car.position.y = 1 + (Math.sin((time || 0) * 0.8) * 0.5 + 0.5) * (el.maxH - 1);
        } else {
            el.car.position.y = 1;
        }
      });
    }
  };

  if (config.status === 'building') {
    const craneData = createTowerCrane(14.0);
    const crane = craneData.group;
    crane.position.set(3, 0, -3);
    crane.scale.set(1.4, 1.4, 1.4);
    constructionGroup.add(crane);
    
    const originalUpdate = updatable.update;
    updatable.update = (delta: number, time?: number) => {
      originalUpdate.call(updatable, delta, time);
      craneData.updatable.update(delta, time);
    };
  }

  return { group, updatable };
}
