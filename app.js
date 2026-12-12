import * as THREE from 'three';
import JSZip from 'jszip';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ThreeMFLoader } from 'three/addons/loaders/3MFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { USDZLoader } from 'three/addons/loaders/USDZLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { FACTORY_MATERIALS, MATERIAL_CATEGORIES, MATERIAL_RULES } from './material-library.js';

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const stage = $('#stage');
const canvas = $('#viewport');

const state = {
  background: 'transparent',
  cameraType: 'perspective',
  baseScale: 1,
  padding: 12,
  ratioLocked: true,
  ratio: 1,
  files: [],
  objectName: 'studio-demo',
  objectBounds: null,
  angleBaseline: null,
  modelScale: 1,
  centerline: { x: 0, y: 0, z: 0 },
  explodeAmount: 0,
  technicalMode: false,
  technicalPalette: 'patent',
  technicalLineWeight: 1.25,
  technicalEdgeAngle: 5,
  baseObjectPosition: new THREE.Vector3(),
  basePivotPosition: new THREE.Vector3(),
  pivotReferenceSize: new THREE.Vector3(1, 1, 1),
};

const CAMERA_PRESET_KEY = 'product-shot-studio.camera-presets.v1';
let cameraPresets = readCameraPresets();
const EXPLODED_PRESET_KEY = 'renderererer.exploded-view-presets.v1';
let explodedViewPresets = readExplodedViewPresets();

const MATERIAL_LIBRARY_DB = 'renderererer-material-library-v1';
const MATERIAL_LIBRARY_STORE = 'library';
const MATERIAL_LIBRARY_RECORD = 'presets';
let materialLibrary = structuredClone(FACTORY_MATERIALS);
let activeMaterialPresetId = null;
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const originalMaterials = new Map();
const meshPathIndex = new Map();
let selectedMesh = null;
let selectedLabel = null;
let selectionHelper = null;
let pointerDown = null;
let pendingLabel = null;
let productLabels = [];
let explodeUnits = [];
let explodeDistance = 1;
let technicalOutlines = [];
let technicalPreviousPresentation = null;
let technicalOutlineTimer = null;
const technicalColorMaterials = new WeakMap();
const technicalMonochromeMaterials = new WeakMap();
const technicalPatentMaterials = new WeakMap();

const scene = new THREE.Scene();
const pivotRoot = new THREE.Group();
const modelPivot = new THREE.Group();
const orientationPivot = new THREE.Group();
modelPivot.add(orientationPivot);
pivotRoot.add(modelPivot);
scene.add(pivotRoot);

const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setClearColor(0x000000, 0);

const perspectiveCamera = new THREE.PerspectiveCamera(34, 1, 0.01, 1000);
perspectiveCamera.setFocalLength(70);
perspectiveCamera.position.set(5.2, 3.6, 6.2);
const orthographicCamera = new THREE.OrthographicCamera(-3, 3, 3, -3, 0.01, 1000);
orthographicCamera.position.copy(perspectiveCamera.position);
let activeCamera = perspectiveCamera;

const controls = new OrbitControls(activeCamera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.075;
controls.screenSpacePanning = true;
controls.minDistance = 0.1;
controls.maxDistance = 100;
controls.target.set(0, 1, 0);

const pmrem = new THREE.PMREMGenerator(renderer);
const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = environment;

const hemi = new THREE.HemisphereLight(0xf6fbff, 0x15180f, 1.15);
scene.add(hemi);
const keyLight = makeStudioLight(0xffffff, 8.5, [4, 6, 5], [4.2, 4.2]);
const fillLight = makeStudioLight(0xc8dcff, 4.2, [-4, 2.6, 3], [3.2, 3.2]);
const rimLight = makeStudioLight(0x7dc244, 5.5, [2, 4, -5], [2.5, 4]);

function makeStudioLight(color, intensity, position, size) {
  const light = new THREE.RectAreaLight(color, intensity, size[0], size[1]);
  light.position.set(...position);
  light.lookAt(0, 1, 0);
  scene.add(light);
  return light;
}

const shadowLight = new THREE.DirectionalLight(0xffffff, 2.2);
shadowLight.position.set(4, 7, 5);
shadowLight.castShadow = true;
shadowLight.shadow.mapSize.set(2048, 2048);
shadowLight.shadow.camera.near = 0.1;
shadowLight.shadow.camera.far = 30;
shadowLight.shadow.camera.left = -6;
shadowLight.shadow.camera.right = 6;
shadowLight.shadow.camera.top = 6;
shadowLight.shadow.camera.bottom = -6;
shadowLight.shadow.bias = -0.00025;
scene.add(shadowLight);

const floorMaterial = new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.35, transparent: true });
const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), floorMaterial);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.004;
floor.receiveShadow = true;
floor.visible = false;
scene.add(floor);

const grid = new THREE.GridHelper(20, 40, 0x67706d, 0x3f4745);
grid.material.opacity = 0.22;
grid.material.transparent = true;
grid.position.y = 0.002;
grid.visible = false;
scene.add(grid);

let currentObject = createDemoProduct();
orientationPivot.add(currentObject);
prepareObject(currentObject, false);
initializeAppearanceWorkspace(currentObject);

function createDemoProduct() {
  const root = new THREE.Group();
  root.name = 'Studio demo';
  const bodyMaterial = new THREE.MeshPhysicalMaterial({ color: 0x252b29, roughness: 0.29, metalness: 0.45, clearcoat: 0.55, clearcoatRoughness: 0.25 });
  const insetMaterial = new THREE.MeshStandardMaterial({ color: 0x111514, roughness: 0.42, metalness: 0.58 });
  const greenMaterial = new THREE.MeshPhysicalMaterial({ color: 0x7dc244, roughness: 0.28, metalness: 0.05, clearcoat: 0.65 });
  const glassMaterial = new THREE.MeshPhysicalMaterial({ color: 0x263635, roughness: 0.08, metalness: 0.15, transmission: 0.2, transparent: true, opacity: 0.9 });
  const rubberMaterial = new THREE.MeshStandardMaterial({ color: 0x090b0a, roughness: 0.8, metalness: 0 });

  const body = new THREE.Mesh(new RoundedBoxGeometry(3.5, 2.25, 1.7, 8, 0.18), bodyMaterial);
  body.name = 'Outer case';
  body.position.y = 1.2;
  root.add(body);

  const front = new THREE.Mesh(new RoundedBoxGeometry(2.75, 1.35, 0.08, 6, 0.09), insetMaterial);
  front.name = 'Front panel';
  front.position.set(0, 1.25, 0.88);
  root.add(front);

  const screen = new THREE.Mesh(new RoundedBoxGeometry(1.05, 0.5, 0.045, 5, 0.05), glassMaterial);
  screen.name = 'Display';
  screen.position.set(-0.55, 1.47, 0.935);
  root.add(screen);

  const charge = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.1), new THREE.MeshBasicMaterial({ color: 0x7dc244, toneMapped: false }));
  charge.name = 'Charge indicator';
  charge.position.set(-0.67, 1.44, 0.961);
  root.add(charge);

  for (let i = 0; i < 3; i++) {
    const port = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.04, 32), rubberMaterial);
    port.name = `Front port ${i + 1}`;
    port.rotation.x = Math.PI / 2;
    port.position.set(0.5 + i * 0.42, 1.45, 0.955);
    root.add(port);
  }

  const accent = new THREE.Mesh(new RoundedBoxGeometry(2.8, 0.11, 0.055, 4, 0.035), greenMaterial);
  accent.name = 'Green accent';
  accent.position.set(0, 0.76, 0.955);
  root.add(accent);

  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.77, 0.12, 20, 64, Math.PI), bodyMaterial);
  handle.name = 'Handle';
  handle.rotation.z = Math.PI;
  handle.scale.y = 0.72;
  handle.position.set(0, 2.45, 0);
  root.add(handle);
  const grip = new THREE.Mesh(new RoundedBoxGeometry(1.45, 0.23, 0.3, 5, 0.08), rubberMaterial);
  grip.name = 'Handle grip';
  grip.position.set(0, 2.46, 0);
  root.add(grip);

  [-1, 1].forEach((x) => {
    [-.55, .55].forEach((z) => {
      const foot = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.13, 0.38, 4, 0.04), rubberMaterial);
      foot.name = `Rubber foot ${x < 0 ? 'left' : 'right'} ${z < 0 ? 'rear' : 'front'}`;
      foot.position.set(x * 1.25, 0.08, z);
      root.add(foot);
    });
  });
  return root;
}

function prepareObject(object, reframe = true) {
  object.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      if (child.material) {
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        materials.forEach((material) => {
          if ('envMapIntensity' in material) material.envMapIntensity = 1.05;
          material.needsUpdate = true;
        });
      }
    }
  });
  normalizeObject(object);
  if (reframe) fitCameraToObject();
}

function normalizeObject(object) {
  object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  if (!Number.isFinite(size.length()) || size.length() === 0) return;
  const maxDimension = Math.max(size.x, size.y, size.z);
  const normalizationScale = 3.6 / maxDimension;
  object.scale.multiplyScalar(normalizationScale);
  object.updateMatrixWorld(true);
  const normalizedBox = new THREE.Box3().setFromObject(object);
  const normalizedCenter = normalizedBox.getCenter(new THREE.Vector3());
  const normalizedSize = normalizedBox.getSize(new THREE.Vector3());
  object.position.sub(normalizedCenter);
  state.basePivotPosition.set(0, normalizedSize.y / 2, 0);
  pivotRoot.position.copy(state.basePivotPosition);
  pivotRoot.updateMatrixWorld(true);
  state.objectBounds = new THREE.Box3().setFromObject(object);
  state.baseObjectPosition.copy(object.position);
  state.objectBounds.getSize(state.pivotReferenceSize);
  state.baseScale = object.scale.x;
  state.modelScale = 1;
  state.centerline = { x: 0, y: 0, z: 0 };
  pivotRoot.position.copy(state.basePivotPosition);
  setRangePair('modelScale', 'scaleValue', 1, 100);
  setRangePair('centerlineX', 'centerlineXValue', 0);
  setRangePair('centerlineY', 'centerlineYValue', 0);
  setRangePair('centerlineZ', 'centerlineZValue', 0);
}

function applyCenterline() {
  if (!currentObject) return;
  const scale = state.modelScale || 1;
  const offset = new THREE.Vector3(
    state.pivotReferenceSize.x * scale * state.centerline.x / 100,
    state.pivotReferenceSize.y * scale * state.centerline.y / 100,
    state.pivotReferenceSize.z * scale * state.centerline.z / 100,
  );
  pivotRoot.position.copy(state.basePivotPosition).add(offset);
  currentObject.position.copy(state.baseObjectPosition).sub(offset);
  scene.updateMatrixWorld(true);
}

function setCenterline(axis, value) {
  state.centerline[axis] = value;
  applyCenterline();
  $$('.angle-grid button').forEach((button) => button.classList.remove('active'));
}

function resetCenterline(showMessage = true) {
  state.centerline = { x: 0, y: 0, z: 0 };
  setRangePair('centerlineX', 'centerlineXValue', 0);
  setRangePair('centerlineY', 'centerlineYValue', 0);
  setRangePair('centerlineZ', 'centerlineZValue', 0);
  applyCenterline();
  $$('.angle-grid button').forEach((button) => button.classList.remove('active'));
  if (showMessage) showToast('Automatic pivot restored');
}

function setObjectFrontOrientation() {
  modelPivot.rotation.y = 0;
  setRangePair('rotation', 'rotationValue', 0);
  resetAngleBaseline(false);
  fitCameraToObject('front');
  showToast('Current model orientation set as front');
}

function getBounds() {
  if (!currentObject) return new THREE.Box3(new THREE.Vector3(-1), new THREE.Vector3(1));
  scene.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(orientationPivot);
}

function fitCameraToObject(view = 'iso') {
  const box = getBounds();
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const center = sphere.center.clone();
  const radius = Math.max(sphere.radius, 0.35);
  const paddingFactor = 1 + state.padding / 100;
  const vFov = THREE.MathUtils.degToRad(perspectiveCamera.fov);
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * perspectiveCamera.aspect);
  const distance = (radius * paddingFactor) / Math.sin(Math.min(vFov, hFov) / 2);
  const direction = view === 'front' ? new THREE.Vector3(0, 0.04, 1) : new THREE.Vector3(0.72, 0.48, 1);
  direction.normalize();

  perspectiveCamera.up.set(0, 1, 0);
  orthographicCamera.up.set(0, 1, 0);

  perspectiveCamera.position.copy(center).addScaledVector(direction, distance);
  perspectiveCamera.near = Math.max(distance / 200, 0.005);
  perspectiveCamera.far = distance * 40;
  perspectiveCamera.updateProjectionMatrix();

  const aspect = orthographicCamera.aspect || 1;
  const half = radius * paddingFactor;
  orthographicCamera.left = -half * aspect;
  orthographicCamera.right = half * aspect;
  orthographicCamera.top = half;
  orthographicCamera.bottom = -half;
  if (aspect < 1) {
    orthographicCamera.left = -half;
    orthographicCamera.right = half;
    orthographicCamera.top = half / aspect;
    orthographicCamera.bottom = -half / aspect;
  }
  orthographicCamera.position.copy(center).addScaledVector(direction, distance);
  orthographicCamera.near = Math.max(distance / 200, 0.005);
  orthographicCamera.far = distance * 40;
  orthographicCamera.zoom = 1;
  orthographicCamera.updateProjectionMatrix();

  controls.target.copy(center);
  controls.update();
}

function resizeRenderer() {
  const rect = stage.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const width = Math.round(rect.width);
  const height = Math.round(rect.height);
  renderer.setSize(width, height, false);
  perspectiveCamera.aspect = width / height;
  perspectiveCamera.updateProjectionMatrix();
  updateOrthoAspect(width / height);
  updateTechnicalOutlineResolution();
}

function updateOrthoAspect(aspect) {
  orthographicCamera.aspect = aspect;
  const box = getBounds();
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const half = Math.max(sphere.radius, .35) * (1 + state.padding / 100);
  if (aspect >= 1) {
    orthographicCamera.left = -half * aspect;
    orthographicCamera.right = half * aspect;
    orthographicCamera.top = half;
    orthographicCamera.bottom = -half;
  } else {
    orthographicCamera.left = -half;
    orthographicCamera.right = half;
    orthographicCamera.top = half / aspect;
    orthographicCamera.bottom = -half / aspect;
  }
  orthographicCamera.updateProjectionMatrix();
}

new ResizeObserver(resizeRenderer).observe(stage);

function renderLoop() {
  requestAnimationFrame(renderLoop);
  controls.update();
  selectionHelper?.update();
  renderStudioScene(activeCamera);
}
renderLoop();
fitCameraToObject();

function setActiveCamera(type) {
  state.cameraType = type;
  const oldCamera = activeCamera;
  activeCamera = type === 'orthographic' ? orthographicCamera : perspectiveCamera;
  activeCamera.position.copy(oldCamera.position);
  activeCamera.quaternion.copy(oldCamera.quaternion);
  activeCamera.up.copy(oldCamera.up);
  controls.object = activeCamera;
  controls.update();
  $('#focalRow').style.display = type === 'perspective' ? '' : 'none';
  $$('#cameraType button').forEach((button) => button.classList.toggle('active', button.dataset.camera === type));
}

function technicalMaterialFor(source) {
  const patent = state.technicalPalette === 'patent';
  const monochrome = state.technicalPalette === 'monochrome';
  const cache = patent ? technicalPatentMaterials : (monochrome ? technicalMonochromeMaterials : technicalColorMaterials);
  let material = cache.get(source);
  if (!material) {
    material = new THREE.MeshBasicMaterial();
    cache.set(source, material);
  }
  const sourceColor = source?.color?.isColor ? source.color : new THREE.Color(0xd8ddda);
  if (patent) material.color.set(0xffffff);
  else material.color.copy(monochrome ? new THREE.Color(0xcbd1ce) : sourceColor).lerp(new THREE.Color(0xffffff), monochrome ? .04 : .12);
  material.map = patent || monochrome ? null : (source?.map || null);
  material.alphaMap = patent ? null : (source?.alphaMap || null);
  material.opacity = patent ? 1 : Number(source?.opacity ?? 1);
  material.transparent = patent ? false : Boolean(source?.transparent || material.opacity < 1);
  material.alphaTest = patent ? 0 : Number(source?.alphaTest ?? 0);
  material.side = source?.side ?? THREE.FrontSide;
  material.vertexColors = patent ? false : Boolean(source?.vertexColors);
  material.depthTest = source?.depthTest !== false;
  material.depthWrite = source?.depthWrite !== false;
  material.toneMapped = false;
  material.needsUpdate = true;
  return material;
}

function beginTechnicalMaterialPass() {
  if (!state.technicalMode || !currentObject) return [];
  const swaps = [];
  currentObject.traverse((node) => {
    if (!node.isMesh || node.userData.isTechnicalOutline || !node.material) return;
    if (node.userData.isProductLabel) {
      if (state.technicalPalette === 'patent') {
        swaps.push({ node, visible: node.visible });
        node.visible = false;
      }
      return;
    }
    const original = node.material;
    node.material = Array.isArray(original)
      ? original.map((material) => technicalMaterialFor(material))
      : technicalMaterialFor(original);
    swaps.push({ node, original });
  });
  return swaps;
}

function restoreTechnicalMaterialPass(swaps) {
  swaps.forEach(({ node, original, visible }) => {
    if (typeof visible === 'boolean') node.visible = visible;
    else node.material = original;
  });
}

function updateTechnicalOutlineResolution() {
  if (!technicalOutlines.length) return;
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const displayWidth = Math.max(canvas.getBoundingClientRect().width, 1);
  const outputScale = THREE.MathUtils.clamp(size.x / displayWidth, 1, 8);
  technicalOutlines.forEach((outline) => {
    if (outline.material.resolution) {
      outline.material.resolution.copy(size);
      outline.material.linewidth = state.technicalLineWeight * outputScale;
    }
    if (outline.material.uniforms?.offset && outline.userData.baseOutlineOffset) {
      outline.material.uniforms.offset.value = outline.userData.baseOutlineOffset * state.technicalLineWeight / 1.5;
    }
  });
}

function renderStudioScene(camera) {
  const swaps = beginTechnicalMaterialPass();
  updateTechnicalOutlineResolution();
  try { renderer.render(scene, camera); }
  finally { restoreTechnicalMaterialPass(swaps); }
}

function clearTechnicalOutlines() {
  clearTimeout(technicalOutlineTimer);
  technicalOutlines.forEach((outline) => {
    outline.removeFromParent();
    if (!outline.userData.sharedTechnicalGeometry) outline.geometry?.dispose?.();
    outline.material?.dispose?.();
  });
  technicalOutlines = [];
}

function rebuildTechnicalOutlines() {
  clearTechnicalOutlines();
  if (!state.technicalMode || !currentObject) return;
  const meshes = [];
  currentObject.traverse((node) => {
    if (node.isMesh && !node.userData.isProductLabel && node.geometry?.attributes?.position) meshes.push(node);
  });
  meshes.forEach((mesh) => {
    const thinEdges = new THREE.EdgesGeometry(mesh.geometry, state.technicalEdgeAngle);
    if (!thinEdges.attributes.position?.count) {
      thinEdges.dispose();
      return;
    }
    const geometry = new LineSegmentsGeometry().fromEdgesGeometry(thinEdges);
    thinEdges.dispose();
    const material = new LineMaterial({
      color: 0x000000,
      linewidth: state.technicalLineWeight,
      transparent: false,
      opacity: 1,
      depthTest: true,
      depthWrite: false,
      worldUnits: false,
    });
    const outline = new LineSegments2(geometry, material);
    outline.name = 'Marketing illustration outline';
    outline.userData.isTechnicalOutline = true;
    outline.frustumCulled = false;
    outline.renderOrder = 12;
    mesh.add(outline);
    technicalOutlines.push(outline);

    if (mesh.geometry.attributes.normal) {
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
      const baseOutlineOffset = Math.max((mesh.geometry.boundingSphere?.radius || 1) * .0075, .0015);
      const silhouetteMaterial = new THREE.ShaderMaterial({
        uniforms: {
          color: { value: new THREE.Color(0x000000) },
          offset: { value: baseOutlineOffset * state.technicalLineWeight / 1.5 },
        },
        vertexShader: `
          uniform float offset;
          void main() {
            vec3 expanded = position + normal * offset;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(expanded, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 color;
          void main() { gl_FragColor = vec4(color, 1.0); }
        `,
        side: THREE.BackSide,
        transparent: false,
        depthTest: true,
        depthWrite: false,
      });
      const silhouette = new THREE.Mesh(mesh.geometry, silhouetteMaterial);
      silhouette.name = 'Marketing illustration silhouette';
      silhouette.userData.isTechnicalOutline = true;
      silhouette.userData.sharedTechnicalGeometry = true;
      silhouette.userData.baseOutlineOffset = baseOutlineOffset;
      silhouette.frustumCulled = false;
      silhouette.renderOrder = 11;
      mesh.add(silhouette);
      technicalOutlines.push(silhouette);
    }
  });
  updateTechnicalOutlineResolution();
}

function queueTechnicalOutlineRebuild() {
  clearTimeout(technicalOutlineTimer);
  technicalOutlineTimer = setTimeout(rebuildTechnicalOutlines, 120);
}

function updateTechnicalControls() {
  const inactive = !state.technicalMode;
  $('#technicalControls').classList.toggle('inactive', inactive);
  ['technicalPalette', 'technicalLineWeight', 'technicalLineWeightValue', 'technicalEdgeAngle', 'technicalEdgeAngleValue']
    .forEach((id) => { $(`#${id}`).disabled = inactive; });
}

function setTechnicalMode(enabled, { restore = true, notify = true } = {}) {
  enabled = Boolean(enabled);
  if (enabled === state.technicalMode) {
    updateTechnicalControls();
    return;
  }
  if (enabled) {
    technicalPreviousPresentation = {
      cameraType: state.cameraType,
      background: state.background,
      ground: floor.visible,
      grid: grid.visible,
      lightingPreset: $('#environmentPreset').value,
      exposure: renderer.toneMappingExposure,
    };
    state.technicalMode = true;
    setActiveCamera('orthographic');
    setBackdrop('white');
    floor.visible = false;
    grid.visible = false;
    $('#groundToggle').checked = false;
    $('#gridToggle').checked = false;
    $('#environmentPreset').value = 'catalog';
    applyLightingPreset('catalog');
    fitCameraToObject();
    rebuildTechnicalOutlines();
  } else {
    state.technicalMode = false;
    clearTechnicalOutlines();
    if (restore && technicalPreviousPresentation) {
      const previous = technicalPreviousPresentation;
      $('#environmentPreset').value = previous.lightingPreset;
      applyLightingPreset(previous.lightingPreset);
      renderer.toneMappingExposure = previous.exposure;
      setRangePair('exposure', 'exposureValue', previous.exposure);
      setBackdrop(previous.background);
      floor.visible = previous.ground;
      grid.visible = previous.grid;
      $('#groundToggle').checked = previous.ground;
      $('#gridToggle').checked = previous.grid;
      setActiveCamera(previous.cameraType);
      fitCameraToObject();
    }
    technicalPreviousPresentation = null;
  }
  $('#technicalMode').checked = state.technicalMode;
  updateTechnicalControls();
  if (notify) showToast(state.technicalMode ? 'Technical illustration mode on' : 'Technical illustration mode off');
}

function perpendicularUp(front, candidate = new THREE.Vector3(0, 1, 0)) {
  const up = candidate.clone().projectOnPlane(front);
  if (up.lengthSq() < 1e-6) up.copy(Math.abs(front.y) < .95 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, -1)).projectOnPlane(front);
  return up.normalize();
}

function defaultAngleDistance(radius) {
  const vFov = THREE.MathUtils.degToRad(perspectiveCamera.fov);
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * perspectiveCamera.aspect);
  return (radius * (1 + state.padding / 100)) / Math.sin(Math.min(vFov, hFov) / 2);
}

function getAngleFrame(sphere) {
  if (!state.angleBaseline) {
    return {
      front: new THREE.Vector3(0, 0, 1),
      up: new THREE.Vector3(0, 1, 0),
      target: sphere.center.clone(),
      distance: defaultAngleDistance(Math.max(sphere.radius, .35)),
      orthoZoom: 1,
    };
  }
  const radius = Math.max(sphere.radius, .001);
  const front = new THREE.Vector3().fromArray(state.angleBaseline.front).normalize();
  return {
    front,
    up: perpendicularUp(front, new THREE.Vector3().fromArray(state.angleBaseline.up)),
    target: sphere.center.clone().add(new THREE.Vector3().fromArray(state.angleBaseline.targetOffset).multiplyScalar(radius)),
    distance: radius * state.angleBaseline.distanceRatio,
    orthoZoom: state.angleBaseline.orthoZoom || 1,
  };
}

function setAngleBaseline() {
  const sphere = getBounds().getBoundingSphere(new THREE.Sphere());
  const radius = Math.max(sphere.radius, .001);
  const target = controls.target.clone();
  const cameraOffset = activeCamera.position.clone().sub(target);
  if (cameraOffset.lengthSq() < 1e-8) return showToast('Move the camera before setting a baseline');
  const front = cameraOffset.normalize();
  const up = perpendicularUp(front, activeCamera.up);
  state.angleBaseline = {
    front: front.toArray(),
    up: up.toArray(),
    targetOffset: target.sub(sphere.center).divideScalar(radius).toArray(),
    distanceRatio: activeCamera.position.distanceTo(controls.target) / radius,
    orthoZoom: activeCamera.isOrthographicCamera ? activeCamera.zoom : 1,
  };
  updateAngleBaselineUi();
  $$('.angle-grid button').forEach((button) => button.classList.remove('active'));
  showToast('Current view set as the angle baseline');
}

function resetAngleBaseline(showMessage = true) {
  state.angleBaseline = null;
  updateAngleBaselineUi();
  $$('.angle-grid button').forEach((button) => button.classList.remove('active'));
  if (showMessage) showToast('Angle baseline reset');
}

function updateAngleBaselineUi() {
  const status = $('#angleBaselineStatus');
  const reset = $('#resetAngleBaseline');
  if (!status || !reset) return;
  status.textContent = state.angleBaseline ? 'Custom baseline ready. Presets orbit from this view.' : 'Using the default front view.';
  status.classList.toggle('custom', Boolean(state.angleBaseline));
  reset.disabled = !state.angleBaseline;
}

function setViewAngle(name) {
  const sphere = getBounds().getBoundingSphere(new THREE.Sphere());
  const frame = getAngleFrame(sphere);
  const radius = Math.max(sphere.radius, .35);
  const yaw = THREE.MathUtils.degToRad(38);
  let direction;
  let cameraUp = frame.up.clone();
  if (name === 'front') direction = frame.front.clone();
  else if (name === 'back') direction = frame.front.clone().negate();
  else if (name === 'left') direction = frame.front.clone().applyAxisAngle(frame.up, -Math.PI / 2);
  else if (name === 'right') direction = frame.front.clone().applyAxisAngle(frame.up, Math.PI / 2);
  else if (name === 'three-quarter-left') direction = frame.front.clone().applyAxisAngle(frame.up, -yaw);
  else if (name === 'three-quarter-right') direction = frame.front.clone().applyAxisAngle(frame.up, yaw);
  else if (name === 'front-elevated') {
    const elevation = THREE.MathUtils.degToRad(20);
    direction = frame.front.clone().multiplyScalar(Math.cos(elevation)).addScaledVector(frame.up, Math.sin(elevation)).normalize();
    cameraUp = perpendicularUp(direction, frame.up);
  }
  else if (name === 'top') {
    direction = frame.up.clone();
    cameraUp = frame.front.clone().negate();
  } else if (name === 'bottom') {
    direction = frame.up.clone().negate();
    cameraUp = frame.front.clone();
  } else return;
  direction.normalize();
  const distance = state.angleBaseline ? frame.distance : defaultAngleDistance(radius);
  activeCamera.position.copy(frame.target).addScaledVector(direction, distance);
  activeCamera.up.copy(cameraUp.normalize());
  activeCamera.near = Math.max(distance / 200, .005);
  activeCamera.far = distance * 40;
  if (activeCamera.isOrthographicCamera) {
    updateOrthoAspect(activeCamera.aspect || perspectiveCamera.aspect);
    activeCamera.zoom = state.angleBaseline ? frame.orthoZoom : 1;
  }
  activeCamera.lookAt(frame.target);
  activeCamera.updateProjectionMatrix();
  controls.target.copy(frame.target);
  controls.update();
  $$('.angle-grid button').forEach((button) => button.classList.toggle('active', button.dataset.angle === name));
}

function readCameraPresets() {
  try {
    const parsed = JSON.parse(localStorage.getItem(CAMERA_PRESET_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistCameraPresets() {
  try { localStorage.setItem(CAMERA_PRESET_KEY, JSON.stringify(cameraPresets)); }
  catch { showToast('Camera presets could not be saved in this browser'); }
}

function captureCameraPreset(name) {
  const sphere = getBounds().getBoundingSphere(new THREE.Sphere());
  const radius = Math.max(sphere.radius, .001);
  const cameraOffset = activeCamera.position.clone().sub(sphere.center);
  const distanceRatio = cameraOffset.length() / radius;
  const targetOffset = controls.target.clone().sub(sphere.center).divideScalar(radius);
  return {
    id: crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    name,
    cameraType: state.cameraType,
    direction: cameraOffset.normalize().toArray(),
    distanceRatio,
    targetOffset: targetOffset.toArray(),
    up: activeCamera.up.toArray(),
    focalLength: perspectiveCamera.getFocalLength(),
    orthoZoom: orthographicCamera.zoom,
    objectRotationY: modelPivot.rotation.y,
    objectRotationX: orientationPivot.rotation.x,
    objectOrientationY: orientationPivot.rotation.y,
    centerline: { ...state.centerline },
    modelScale: Number($('#modelScale').value),
    padding: state.padding,
    angleBaseline: state.angleBaseline ? {
      front: [...state.angleBaseline.front],
      up: [...state.angleBaseline.up],
      targetOffset: [...state.angleBaseline.targetOffset],
      distanceRatio: state.angleBaseline.distanceRatio,
      orthoZoom: state.angleBaseline.orthoZoom,
    } : null,
    createdAt: Date.now(),
  };
}

function saveCurrentCamera() {
  const input = $('#presetName');
  const name = input.value.trim();
  if (!name) {
    input.focus();
    showToast('Name this camera preset first');
    return;
  }
  const preset = captureCameraPreset(name);
  const existingIndex = cameraPresets.findIndex((item) => item.name.toLowerCase() === name.toLowerCase());
  if (existingIndex >= 0) {
    preset.id = cameraPresets[existingIndex].id;
    cameraPresets.splice(existingIndex, 1, preset);
  } else {
    cameraPresets.unshift(preset);
  }
  persistCameraPresets();
  renderCameraPresets();
  input.value = '';
  showToast(existingIndex >= 0 ? `Updated “${name}”` : `Saved “${name}”`);
}

function applyCameraPreset(preset) {
  modelPivot.rotation.y = preset.objectRotationY || 0;
  orientationPivot.rotation.x = preset.objectRotationX ?? preset.objectRotationZ ?? 0;
  orientationPivot.rotation.y = preset.objectOrientationY || 0;
  const turntableDegrees = Math.round(THREE.MathUtils.radToDeg(modelPivot.rotation.y));
  const rotateXDegrees = Math.round(THREE.MathUtils.radToDeg(orientationPivot.rotation.x));
  const rotateYDegrees = Math.round(THREE.MathUtils.radToDeg(orientationPivot.rotation.y));
  setRangePair('rotation', 'rotationValue', turntableDegrees);
  setRangePair('rotateX', 'rotateXValue', rotateXDegrees);
  setRangePair('rotateY', 'rotateYValue', rotateYDegrees);

  const modelScale = THREE.MathUtils.clamp(Number(preset.modelScale) || 1, .25, 2);
  state.modelScale = modelScale;
  currentObject.scale.setScalar(state.baseScale * modelScale);
  setRangePair('modelScale', 'scaleValue', modelScale, modelScale * 100);

  state.centerline = {
    x: THREE.MathUtils.clamp(Number(preset.centerline?.x) || 0, -100, 100),
    y: THREE.MathUtils.clamp(Number(preset.centerline?.y) || 0, -100, 100),
    z: THREE.MathUtils.clamp(Number(preset.centerline?.z) || 0, -100, 100),
  };
  setRangePair('centerlineX', 'centerlineXValue', state.centerline.x);
  setRangePair('centerlineY', 'centerlineYValue', state.centerline.y);
  setRangePair('centerlineZ', 'centerlineZValue', state.centerline.z);
  applyCenterline();

  state.padding = THREE.MathUtils.clamp(Number(preset.padding) || 12, 2, 30);
  setRangePair('padding', 'paddingValue', state.padding);

  state.angleBaseline = preset.angleBaseline?.front && preset.angleBaseline?.up && preset.angleBaseline?.targetOffset
    ? {
      front: [...preset.angleBaseline.front],
      up: [...preset.angleBaseline.up],
      targetOffset: [...preset.angleBaseline.targetOffset],
      distanceRatio: Number(preset.angleBaseline.distanceRatio) || 5,
      orthoZoom: Number(preset.angleBaseline.orthoZoom) || 1,
    }
    : null;
  updateAngleBaselineUi();

  setActiveCamera(preset.cameraType === 'orthographic' ? 'orthographic' : 'perspective');
  perspectiveCamera.setFocalLength(THREE.MathUtils.clamp(Number(preset.focalLength) || 70, 24, 150));
  setRangePair('focalLength', 'focalValue', Math.round(perspectiveCamera.getFocalLength()));

  const sphere = getBounds().getBoundingSphere(new THREE.Sphere());
  const radius = Math.max(sphere.radius, .001);
  const direction = new THREE.Vector3().fromArray(preset.direction || [0.72, .48, 1]).normalize();
  const target = sphere.center.clone().add(new THREE.Vector3().fromArray(preset.targetOffset || [0, 0, 0]).multiplyScalar(radius));
  const distance = radius * (Number(preset.distanceRatio) || 5);
  activeCamera.position.copy(sphere.center).addScaledVector(direction, distance);
  activeCamera.up.fromArray(preset.up || [0, 1, 0]);
  activeCamera.near = Math.max(distance / 200, .005);
  activeCamera.far = distance * 40;
  if (activeCamera.isOrthographicCamera) {
    updateOrthoAspect(activeCamera.aspect || perspectiveCamera.aspect);
    activeCamera.zoom = Number(preset.orthoZoom) || 1;
  }
  activeCamera.lookAt(target);
  activeCamera.updateProjectionMatrix();
  controls.target.copy(target);
  controls.update();
  $$('.angle-grid button').forEach((button) => button.classList.remove('active'));
  showToast(`Applied “${preset.name}”`);
}

function renderCameraPresets() {
  const list = $('#presetList');
  list.replaceChildren();
  $('#presetCount').textContent = `${cameraPresets.length} saved`;
  if (!cameraPresets.length) {
    const empty = document.createElement('div');
    empty.className = 'preset-empty';
    empty.textContent = 'No camera presets yet';
    list.append(empty);
    return;
  }
  cameraPresets.forEach((preset) => {
    const row = document.createElement('div');
    row.className = 'preset-item';
    const apply = document.createElement('button');
    apply.type = 'button';
    apply.className = 'preset-apply';
    const title = document.createElement('strong');
    title.textContent = preset.name;
    const detail = document.createElement('small');
    detail.textContent = `${preset.cameraType} · ${Math.round(preset.focalLength || 70)} mm`;
    apply.append(title, detail);
    apply.addEventListener('click', () => applyCameraPreset(preset));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'preset-delete';
    remove.title = `Delete ${preset.name}`;
    remove.setAttribute('aria-label', `Delete ${preset.name}`);
    remove.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 8l8 8M16 8l-8 8"/></svg>';
    remove.addEventListener('click', () => {
      cameraPresets = cameraPresets.filter((item) => item.id !== preset.id);
      persistCameraPresets();
      renderCameraPresets();
      showToast(`Deleted “${preset.name}”`);
    });
    row.append(apply, remove);
    list.append(row);
  });
}

function readExplodedViewPresets() {
  try {
    const parsed = JSON.parse(localStorage.getItem(EXPLODED_PRESET_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistExplodedViewPresets() {
  try { localStorage.setItem(EXPLODED_PRESET_KEY, JSON.stringify(explodedViewPresets)); }
  catch { showToast('Exploded view presets could not be saved in this browser'); }
}

function deterministicExplodeDirection(key) {
  let hash = 2166136261;
  for (const character of key) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  const angle = ((hash >>> 0) % 360) * Math.PI / 180;
  const elevation = ((((hash >>> 9) % 120) - 60) / 180) * Math.PI;
  return new THREE.Vector3(
    Math.cos(angle) * Math.cos(elevation),
    Math.sin(elevation),
    Math.sin(angle) * Math.cos(elevation),
  ).normalize();
}

function buildExplodeUnits(root) {
  explodeUnits = [];
  state.explodeAmount = 0;
  setRangePair('explodeAmount', 'explodeAmountValue', 0);
  root.updateMatrixWorld(true);

  const modelBox = new THREE.Box3().setFromObject(root);
  const modelCenterLocal = root.worldToLocal(modelBox.getCenter(new THREE.Vector3()));
  const worldSize = modelBox.getSize(new THREE.Vector3());
  const worldScale = root.getWorldScale(new THREE.Vector3());
  const localSize = new THREE.Vector3(
    worldSize.x / Math.max(Math.abs(worldScale.x), 1e-6),
    worldSize.y / Math.max(Math.abs(worldScale.y), 1e-6),
    worldSize.z / Math.max(Math.abs(worldScale.z), 1e-6),
  );
  explodeDistance = Math.max(localSize.x, localSize.y, localSize.z, 1) * .55;

  root.traverse((node) => {
    if (!node.isMesh || node.userData.isProductLabel) return;
    let ancestor = node.parent;
    while (ancestor && ancestor !== root) {
      if (ancestor.isMesh && !ancestor.userData.isProductLabel) return;
      ancestor = ancestor.parent;
    }
    const path = node.userData.rendererPath || `part-${explodeUnits.length + 1}`;
    const centerWorld = new THREE.Box3().setFromObject(node).getCenter(new THREE.Vector3());
    const centerLocal = root.worldToLocal(centerWorld.clone());
    const direction = centerLocal.sub(modelCenterLocal);
    if (direction.lengthSq() < 1e-8) direction.copy(deterministicExplodeDirection(path));
    else direction.normalize();
    const originLocal = root.worldToLocal(node.getWorldPosition(new THREE.Vector3()));
    explodeUnits.push({
      id: path,
      node,
      name: node.name?.trim() || `Part ${explodeUnits.length + 1}`,
      enabled: true,
      originalPosition: node.position.clone(),
      originLocal,
      direction,
    });
  });

  explodeUnits.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  renderExplodePartList();
  renderExplodedViewPresets();
}

function applyExplodedView() {
  if (!currentObject || !explodeUnits.length) return;
  explodeUnits.forEach((unit) => unit.node.position.copy(unit.originalPosition));
  currentObject.updateMatrixWorld(true);
  const distance = explodeDistance * state.explodeAmount / 100;

  explodeUnits.forEach((unit) => {
    if (!unit.enabled || distance === 0 || !unit.node.parent) return;
    const desiredLocal = unit.originLocal.clone().addScaledVector(unit.direction, distance);
    const desiredWorld = currentObject.localToWorld(desiredLocal);
    unit.node.position.copy(unit.node.parent.worldToLocal(desiredWorld));
    unit.node.updateMatrixWorld(true);
  });
  currentObject.updateMatrixWorld(true);
  selectionHelper?.update();
}

function setExplodeAmount(value) {
  state.explodeAmount = THREE.MathUtils.clamp(Number(value) || 0, 0, 150);
  applyExplodedView();
}

function renderExplodePartList() {
  const list = $('#explodePartList');
  if (!list) return;
  list.replaceChildren();
  const included = explodeUnits.filter((unit) => unit.enabled).length;
  $('#explodePartCount').textContent = explodeUnits.length ? `${included}/${explodeUnits.length} moving` : '0 parts';
  const canExplode = explodeUnits.length > 1;
  $('#explodeAmount').disabled = !canExplode;
  $('#explodeAmountValue').disabled = !canExplode;
  $('#saveExplodedPreset').disabled = !canExplode;

  if (!explodeUnits.length) {
    const empty = document.createElement('div');
    empty.className = 'explode-part-empty';
    empty.textContent = 'No separate model parts were found.';
    list.append(empty);
    return;
  }

  explodeUnits.forEach((unit, index) => {
    const row = document.createElement('div');
    row.className = `explode-part-item${unit.enabled ? ' active' : ''}`;
    const toggleLabel = document.createElement('label');
    const toggle = document.createElement('input');
    toggle.type = 'checkbox';
    toggle.checked = unit.enabled;
    toggle.setAttribute('aria-label', `Move ${unit.name}`);
    toggle.addEventListener('change', () => {
      unit.enabled = toggle.checked;
      applyExplodedView();
      renderExplodePartList();
    });
    toggleLabel.append(toggle);
    const select = document.createElement('button');
    select.type = 'button';
    select.className = 'explode-part-select';
    select.title = unit.id;
    select.textContent = `${unit.name}${explodeUnits.filter((item) => item.name === unit.name).length > 1 ? ` · ${index + 1}` : ''}`;
    select.addEventListener('click', () => selectMesh(unit.node));
    row.append(toggleLabel, select);
    list.append(row);
  });

  if (!canExplode) {
    const note = document.createElement('div');
    note.className = 'explode-part-empty';
    note.textContent = 'This file contains one combined mesh. Export separate assembly parts to create an exploded view.';
    list.append(note);
  }
}

function setAllExplodeParts(enabled) {
  explodeUnits.forEach((unit) => { unit.enabled = enabled; });
  applyExplodedView();
  renderExplodePartList();
}

function reassembleModel(showMessage = true) {
  state.explodeAmount = 0;
  setRangePair('explodeAmount', 'explodeAmountValue', 0);
  applyExplodedView();
  if (showMessage) showToast('Model reassembled');
}

function currentModelExplodedPresets() {
  return explodedViewPresets.filter((preset) => preset.model === state.objectName);
}

function saveExplodedViewPreset() {
  const input = $('#explodePresetName');
  const name = input.value.trim();
  if (!name) {
    input.focus();
    showToast('Name this exploded view first');
    return;
  }
  if (explodeUnits.length < 2) return showToast('This model needs separate parts to save an exploded view');
  const preset = {
    id: crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    name,
    model: state.objectName,
    amount: state.explodeAmount,
    enabledPaths: explodeUnits.filter((unit) => unit.enabled).map((unit) => unit.id),
    createdAt: Date.now(),
  };
  const existingIndex = explodedViewPresets.findIndex((item) => item.model === state.objectName && item.name.toLowerCase() === name.toLowerCase());
  if (existingIndex >= 0) {
    preset.id = explodedViewPresets[existingIndex].id;
    explodedViewPresets.splice(existingIndex, 1, preset);
  } else {
    explodedViewPresets.unshift(preset);
  }
  persistExplodedViewPresets();
  renderExplodedViewPresets();
  input.value = '';
  showToast(existingIndex >= 0 ? `Updated “${name}”` : `Saved “${name}”`);
}

function applyExplodedViewPreset(preset) {
  const enabled = new Set(preset.enabledPaths || []);
  explodeUnits.forEach((unit) => { unit.enabled = enabled.has(unit.id); });
  state.explodeAmount = THREE.MathUtils.clamp(Number(preset.amount) || 0, 0, 150);
  setRangePair('explodeAmount', 'explodeAmountValue', state.explodeAmount);
  applyExplodedView();
  renderExplodePartList();
  showToast(`Applied “${preset.name}”`);
}

function renderExplodedViewPresets() {
  const list = $('#explodePresetList');
  if (!list) return;
  list.replaceChildren();
  const presets = currentModelExplodedPresets();
  if (!presets.length) {
    const empty = document.createElement('div');
    empty.className = 'preset-empty';
    empty.textContent = 'No exploded views for this model';
    list.append(empty);
    return;
  }
  presets.forEach((preset) => {
    const row = document.createElement('div');
    row.className = 'preset-item';
    const apply = document.createElement('button');
    apply.type = 'button';
    apply.className = 'preset-apply';
    const title = document.createElement('strong');
    title.textContent = preset.name;
    const detail = document.createElement('small');
    detail.textContent = `${Math.round(preset.amount || 0)}% · ${(preset.enabledPaths || []).length} parts`;
    apply.append(title, detail);
    apply.addEventListener('click', () => applyExplodedViewPreset(preset));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'preset-delete';
    remove.title = `Delete ${preset.name}`;
    remove.setAttribute('aria-label', `Delete ${preset.name}`);
    remove.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 8l8 8M16 8l-8 8"/></svg>';
    remove.addEventListener('click', () => {
      explodedViewPresets = explodedViewPresets.filter((item) => item.id !== preset.id);
      persistExplodedViewPresets();
      renderExplodedViewPresets();
      showToast(`Deleted “${preset.name}”`);
    });
    row.append(apply, remove);
    list.append(row);
  });
}

function applyLightingPreset(name) {
  const presets = {
    softbox: { exposure: 1, hemi: 1.15, key: 8.5, fill: 4.2, rim: 5.5, keyColor: 0xffffff, fillColor: 0xc8dcff, rimColor: 0x7dc244 },
    bright: { exposure: 1.25, hemi: 1.55, key: 11, fill: 7.5, rim: 6.5, keyColor: 0xffffff, fillColor: 0xffffff, rimColor: 0xffffff },
    dramatic: { exposure: .92, hemi: .48, key: 10.5, fill: 1.15, rim: 10, keyColor: 0xfff2dc, fillColor: 0x7aa3ff, rimColor: 0x7dc244 },
    catalog: { exposure: 1.18, hemi: 1.7, key: 7.5, fill: 6.8, rim: 4, keyColor: 0xffffff, fillColor: 0xf7fbff, rimColor: 0xffffff },
  };
  const p = presets[name];
  renderer.toneMappingExposure = p.exposure;
  hemi.intensity = p.hemi;
  keyLight.intensity = p.key;
  fillLight.intensity = p.fill;
  rimLight.intensity = p.rim;
  keyLight.color.setHex(p.keyColor);
  fillLight.color.setHex(p.fillColor);
  rimLight.color.setHex(p.rimColor);
  setRangePair('exposure', 'exposureValue', p.exposure);
}

function setBackdrop(name) {
  state.background = name;
  const colors = { cloud: 0xd8dcda, white: 0xffffff, charcoal: 0x272b2c };
  scene.background = name === 'transparent' ? null : new THREE.Color(colors[name]);
  const backdrop = $('#canvasBackdrop');
  backdrop.className = 'canvas-backdrop';
  if (name === 'white') backdrop.style.background = '#fff';
  else if (name === 'cloud') backdrop.style.background = 'radial-gradient(circle at 50% 42%, #f6f7f6 0%, #d7dcda 60%, #bdc3c1 100%)';
  else if (name === 'charcoal') backdrop.style.background = 'radial-gradient(circle at 50% 42%, #444b49 0%, #272b2c 62%, #171a1a 100%)';
  else backdrop.style.background = 'radial-gradient(circle at 50% 42%, #596160 0%, #343a39 44%, #222626 100%)';
  $$('.swatch').forEach((button) => button.classList.toggle('active', button.dataset.bg === name));
}

function updateRangeFill(input) {
  const min = Number(input.min || 0);
  const max = Number(input.max || 100);
  const value = Number(input.value);
  input.style.setProperty('--fill', `${((value - min) / (max - min)) * 100}%`);
}

function decimalPlaces(step) {
  const text = String(step || '1');
  return text.includes('.') ? text.split('.')[1].length : 0;
}

function writeNumberValue(input, value) {
  input.value = Number(value).toFixed(decimalPlaces(input.step));
}

function clampForInput(input, value) {
  const min = Number.isFinite(Number(input.min)) ? Number(input.min) : -Infinity;
  const max = Number.isFinite(Number(input.max)) ? Number(input.max) : Infinity;
  return THREE.MathUtils.clamp(value, min, max);
}

function setRangePair(rangeId, numberId, rangeValue, numberValue = rangeValue) {
  const range = $(`#${rangeId}`);
  const number = $(`#${numberId}`);
  range.value = String(clampForInput(range, Number(rangeValue)));
  writeNumberValue(number, clampForInput(number, Number(numberValue)));
  updateRangeFill(range);
}

function bindRangePair({ rangeId, numberId, rangeToNumber = (value) => value, numberToRange = (value) => value, onChange }) {
  const range = $(`#${rangeId}`);
  const number = $(`#${numberId}`);
  const applyRange = () => {
    const value = Number(range.value);
    writeNumberValue(number, clampForInput(number, rangeToNumber(value)));
    updateRangeFill(range);
    onChange(value);
  };
  const applyNumber = (commit = false) => {
    if (number.value.trim() === '') return;
    const typed = Number(number.value);
    if (!Number.isFinite(typed)) return;
    const numberValue = clampForInput(number, typed);
    if (commit) writeNumberValue(number, numberValue);
    const rangeValue = clampForInput(range, numberToRange(numberValue));
    range.value = String(rangeValue);
    updateRangeFill(range);
    onChange(rangeValue);
  };
  range.addEventListener('input', applyRange);
  number.addEventListener('input', () => applyNumber(false));
  number.addEventListener('change', () => applyNumber(true));
  number.addEventListener('keydown', (event) => { if (event.key === 'Enter') number.blur(); });
}
$$('input[type="range"]').forEach(updateRangeFill);

$('#loadButton').addEventListener('click', () => $('#fileInput').click());
$('#fileInput').addEventListener('change', (event) => loadFiles([...event.target.files]));

let dragDepth = 0;
window.addEventListener('dragenter', (event) => {
  if (![...event.dataTransfer.types].includes('Files')) return;
  event.preventDefault(); dragDepth += 1; $('#dropZone').classList.add('visible');
});
window.addEventListener('dragover', (event) => event.preventDefault());
window.addEventListener('dragleave', (event) => {
  event.preventDefault(); dragDepth -= 1; if (dragDepth <= 0) $('#dropZone').classList.remove('visible');
});
window.addEventListener('drop', (event) => {
  event.preventDefault(); dragDepth = 0; $('#dropZone').classList.remove('visible'); loadFiles([...event.dataTransfer.files]);
});

async function loadFiles(files) {
  if (!files.length) return;
  const supported = ['glb','gltf','3mf','obj','stl','fbx','usdz'];
  const primary = files.find((file) => supported.includes(extension(file.name)));
  if (!primary) return showToast('Choose a GLB, GLTF, 3MF, OBJ, STL, FBX or USDZ file');
  showStatus(`Opening ${primary.name}…`);
  const objectUrls = [];
  try {
    const filesByName = new Map();
    files.forEach((file) => {
      const url = URL.createObjectURL(file);
      objectUrls.push(url);
      filesByName.set(file.name.toLowerCase(), url);
      filesByName.set(file.webkitRelativePath?.toLowerCase(), url);
    });
    const manager = new THREE.LoadingManager();
    manager.setURLModifier((url) => {
      const clean = decodeURIComponent(url.split('?')[0]);
      const basename = clean.split('/').pop().toLowerCase();
      return filesByName.get(clean.toLowerCase()) || filesByName.get(basename) || url;
    });
    const sourceUrl = filesByName.get(primary.name.toLowerCase());
    let loaded;
    switch (extension(primary.name)) {
      case 'glb':
      case 'gltf': {
        const gltf = await new GLTFLoader(manager).loadAsync(sourceUrl);
        loaded = gltf.scene;
        break;
      }
      case '3mf': loaded = await new ThreeMFLoader(manager).loadAsync(sourceUrl); break;
      case 'obj': {
        const loader = new OBJLoader(manager);
        const mtl = files.find((file) => extension(file.name) === 'mtl');
        if (mtl) {
          const materials = await new MTLLoader(manager).loadAsync(filesByName.get(mtl.name.toLowerCase()));
          materials.preload();
          loader.setMaterials(materials);
        }
        loaded = await loader.loadAsync(sourceUrl);
        break;
      }
      case 'stl': {
        const geometry = await new STLLoader(manager).loadAsync(sourceUrl);
        geometry.computeVertexNormals();
        loaded = new THREE.Mesh(geometry, new THREE.MeshPhysicalMaterial({ color: 0xb9bebc, roughness: .3, metalness: .38, clearcoat: .35 }));
        break;
      }
      case 'fbx': loaded = await new FBXLoader(manager).loadAsync(sourceUrl); break;
      case 'usdz': loaded = await new USDZLoader(manager).loadAsync(sourceUrl); break;
    }
    replaceCurrentObject(loaded, primary.name, files.length);
    showToast(`${primary.name} is ready`);
  } catch (error) {
    console.error(error);
    showToast('That model could not be opened. GLB usually works best.');
  } finally {
    hideStatus();
    setTimeout(() => objectUrls.forEach((url) => URL.revokeObjectURL(url)), 12000);
    $('#fileInput').value = '';
  }
}

function replaceCurrentObject(object, name, fileCount) {
  clearAppearanceWorkspace();
  disposeObject(currentObject);
  orientationPivot.remove(currentObject);
  currentObject = object;
  currentObject.name = name;
  state.objectName = name.replace(/\.[^.]+$/, '');
  pivotRoot.position.set(0, 0, 0);
  modelPivot.rotation.set(0, 0, 0);
  orientationPivot.rotation.set(0, 0, 0);
  orientationPivot.add(currentObject);
  prepareObject(currentObject);
  initializeAppearanceWorkspace(currentObject);
  $('#fileName').textContent = name;
  $('#fileMeta').textContent = fileCount > 1 ? `${fileCount} files` : extension(name).toUpperCase();
  setRangePair('rotation', 'rotationValue', 0);
  setRangePair('rotateX', 'rotateXValue', 0);
  setRangePair('rotateY', 'rotateYValue', 0);
  resetAngleBaseline(false);
}

function disposeObject(root) {
  root?.traverse((child) => {
    child.geometry?.dispose?.();
    const materials = child.material ? (Array.isArray(child.material) ? child.material : [child.material]) : [];
    materials.forEach((material) => {
      Object.values(material).forEach((value) => value?.isTexture && value.dispose());
      material.dispose?.();
    });
  });
}

function extension(name) { return name.split('.').pop().toLowerCase(); }

function switchSidebarTab(name) {
  $$('[data-side-tab]').forEach((button) => {
    const active = button.dataset.sideTab === name;
    button.classList.toggle('active', active);
    button.setAttribute('aria-selected', String(active));
  });
  $$('[data-side-view]').forEach((view) => {
    const active = view.dataset.sideView === name;
    view.classList.toggle('active', active);
    view.hidden = !active;
  });
}

function materialArray(mesh) {
  if (!mesh?.material) return [];
  return Array.isArray(mesh.material) ? mesh.material : [mesh.material];
}

function initializeAppearanceWorkspace(root) {
  originalMaterials.clear();
  meshPathIndex.clear();
  productLabels = [];
  const visit = (node, path) => {
    node.children.forEach((child, index) => {
      const label = (child.name || child.type || 'object').replace(/[\\/]/g, '-');
      const childPath = `${path}/${label}[${index}]`;
      if (child.isMesh && !child.userData.isProductLabel) {
        const materials = materialArray(child);
        child.userData.rendererPath = childPath;
        child.userData.rendererOriginalMaterialKey = materials.map((material) => material.uuid).join('|');
        child.userData.rendererEdited = false;
        originalMaterials.set(child, materials.map((material) => material.clone()));
        meshPathIndex.set(childPath, child);
      }
      visit(child, childPath);
    });
  };
  visit(root, 'root');
  buildExplodeUnits(root);
  if (state.technicalMode) rebuildTechnicalOutlines();
  clearSelection();
  renderLabelList();
  updateMaterialUi();
}

function clearAppearanceWorkspace() {
  clearTechnicalOutlines();
  cancelLabelPlacement(false);
  if (selectionHelper) {
    scene.remove(selectionHelper);
    selectionHelper.geometry?.dispose?.();
    selectionHelper.material?.dispose?.();
    selectionHelper = null;
  }
  selectedMesh = null;
  selectedLabel = null;
  productLabels = [];
  explodeUnits = [];
  originalMaterials.clear();
  meshPathIndex.clear();
  renderExplodePartList();
  renderExplodedViewPresets();
}

function setSelectionHelper(object) {
  if (selectionHelper) {
    scene.remove(selectionHelper);
    selectionHelper.geometry?.dispose?.();
    selectionHelper.material?.dispose?.();
  }
  selectionHelper = object ? new THREE.BoxHelper(object, 0x7dc244) : null;
  if (selectionHelper) {
    selectionHelper.material.depthTest = false;
    selectionHelper.material.transparent = true;
    selectionHelper.material.opacity = .82;
    selectionHelper.renderOrder = 999;
    scene.add(selectionHelper);
  }
}

function clearSelection() {
  selectedMesh = null;
  selectedLabel = null;
  setSelectionHelper(null);
  updateMaterialUi();
  renderLabelList();
}

function selectMesh(mesh) {
  if (!mesh || mesh.userData.isProductLabel) return;
  selectedMesh = mesh;
  selectedLabel = null;
  setSelectionHelper(mesh);
  updateMaterialUi();
  renderLabelList();
  switchSidebarTab('appearance');
}

function selectLabel(label) {
  if (!label?.userData.isProductLabel) return;
  selectedLabel = label;
  selectedMesh = null;
  setSelectionHelper(label);
  updateMaterialUi();
  renderLabelList();
  updateLabelControls();
  switchSidebarTab('appearance');
}

function selectedTargets() {
  if (!selectedMesh) return [];
  if (!$('#applyMatchingMaterial').checked) return [selectedMesh];
  const key = selectedMesh.userData.rendererOriginalMaterialKey;
  const targets = [];
  currentObject.traverse((child) => {
    if (child.isMesh && !child.userData.isProductLabel && child.userData.rendererOriginalMaterialKey === key) targets.push(child);
  });
  return targets;
}

function openMaterialLibraryDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(MATERIAL_LIBRARY_DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(MATERIAL_LIBRARY_STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function readMaterialLibrary() {
  try {
    const db = await openMaterialLibraryDb();
    const result = await new Promise((resolve, reject) => {
      const request = db.transaction(MATERIAL_LIBRARY_STORE).objectStore(MATERIAL_LIBRARY_STORE).get(MATERIAL_LIBRARY_RECORD);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return Array.isArray(result) && result.length ? result : null;
  } catch (error) {
    console.warn('Material library storage unavailable', error);
    return null;
  }
}

async function writeMaterialLibrary() {
  try {
    const db = await openMaterialLibraryDb();
    await new Promise((resolve, reject) => {
      const request = db.transaction(MATERIAL_LIBRARY_STORE, 'readwrite').objectStore(MATERIAL_LIBRARY_STORE).put(materialLibrary, MATERIAL_LIBRARY_RECORD);
      request.onsuccess = resolve;
      request.onerror = () => reject(request.error);
    });
    db.close();
  } catch (error) {
    console.warn('Could not save material library', error);
  }
}

function materialPreset(id) { return materialLibrary.find((preset) => preset.id === id); }

function renderMaterialLibrary() {
  const grid = $('#materialLibraryGrid');
  if (!grid) return;
  const filter = $('#materialCategoryFilter')?.value || 'all';
  grid.replaceChildren();
  const visible = materialLibrary.filter((preset) => filter === 'all' || preset.category === filter);
  visible.forEach((preset) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.materialPreset = preset.id;
    button.classList.toggle('active', activeMaterialPresetId === preset.id);
    button.disabled = !selectedMesh;
    button.innerHTML = `<i class="material-sphere" style="--material-color:${preset.color}"></i><span>${preset.name}</span>`;
    button.addEventListener('click', () => applyMaterialPreset(preset.id));
    grid.append(button);
  });
  if (filter === 'all') {
    const original = document.createElement('button');
    original.type = 'button';
    original.dataset.materialPreset = 'original';
    original.disabled = !selectedMesh;
    original.innerHTML = '<i class="material-sphere original"></i><span>Original material</span>';
    original.addEventListener('click', () => applyMaterialPreset('original'));
    grid.append(original);
  }
  $('#materialLibraryEmpty').hidden = Boolean(visible.length);
  updateMaterialPresetEditor();
}

function updateMaterialPresetEditor() {
  const preset = materialPreset(activeMaterialPresetId);
  $('#materialPresetName').value = preset?.name || '';
  $('#materialPresetCategory').value = preset?.category || 'custom';
  $('#updateMaterialPreset').disabled = !preset;
  $('#deleteMaterialPreset').disabled = !preset;
}

async function initializeMaterialLibrary() {
  for (const select of [$('#materialCategoryFilter'), $('#materialPresetCategory')]) {
    if (!select) continue;
    select.replaceChildren(...MATERIAL_CATEGORIES.filter(([id]) => select.id === 'materialCategoryFilter' || id !== 'all').map(([id, label]) => new Option(label, id)));
  }
  materialLibrary = (await readMaterialLibrary()) || structuredClone(FACTORY_MATERIALS);
  renderMaterialLibrary();
}

function seededRandom(seed) {
  let value = seed >>> 0;
  return () => ((value = Math.imul(1664525, value) + 1013904223 >>> 0) / 4294967296);
}

function makeSurfaceMaps(surface) {
  if (!surface?.type) return {};
  const size = 96;
  const normalData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  const random = seededRandom([...surface.type].reduce((sum, char) => sum + char.charCodeAt(0), 0));
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    const index = (y * size + x) * 4;
    let noise = random() * 2 - 1;
    if (surface.type === 'brushed' || surface.type === 'machined') noise = Math.sin(y * (surface.type === 'brushed' ? 2.4 : .85)) * .55 + noise * .45;
    if (surface.type === 'cast') noise = (random() * random()) * 2 - .7;
    const amount = Number(surface.amount || .15);
    normalData.set([128 + noise * 110 * amount, 128 + (random() * 2 - 1) * 90 * amount, 245, 255], index);
    const gray = THREE.MathUtils.clamp(145 + noise * 90 * amount, 0, 255);
    roughData.set([gray, gray, gray, 255], index);
  }
  const makeTexture = (data, name, colorSpace) => {
    const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = colorSpace;
    texture.name = name;
    texture.userData.rendererProcedural = true;
    texture.needsUpdate = true;
    return texture;
  };
  return {
    normalMap: makeTexture(normalData, `${surface.type} surface`, THREE.NoColorSpace),
    roughnessMap: makeTexture(roughData, `${surface.type} roughness`, THREE.NoColorSpace),
  };
}

function pbrClone(material) {
  const cloned = new THREE.MeshPhysicalMaterial({
    color: material?.color?.clone?.() || new THREE.Color(0xb8bdbb),
    roughness: Number.isFinite(material?.roughness) ? material.roughness : .5,
    metalness: Number.isFinite(material?.metalness) ? material.metalness : 0,
    clearcoat: Number(material?.clearcoat || 0), clearcoatRoughness: Number(material?.clearcoatRoughness ?? .5),
    transmission: Number(material?.transmission || 0), ior: Number(material?.ior || 1.5), thickness: Number(material?.thickness || 0),
    map: material?.map || null, normalMap: material?.normalMap || null, roughnessMap: material?.roughnessMap || null,
    metalnessMap: material?.metalnessMap || null, aoMap: material?.aoMap || null, bumpMap: material?.bumpMap || null,
    alphaMap: material?.alphaMap || null, transparent: Boolean(material?.transparent), opacity: Number(material?.opacity ?? 1),
    envMapIntensity: Number(material?.envMapIntensity ?? 1), side: material?.side ?? THREE.FrontSide,
  });
  if (material?.normalScale) cloned.normalScale.copy(material.normalScale);
  cloned.name = material?.name || 'Product material';
  cloned.userData = structuredClone(material?.userData || {});
  return cloned;
}

function ensureEditableMaterials(mesh) {
  if (!mesh.userData.rendererEdited) {
    const editable = materialArray(mesh).map(pbrClone);
    mesh.material = Array.isArray(mesh.material) ? editable : editable[0];
    mesh.userData.rendererEdited = true;
  }
  return materialArray(mesh);
}

function resetMeshMaterial(mesh) {
  const originals = originalMaterials.get(mesh);
  if (!originals) return;
  const current = materialArray(mesh);
  current.forEach((material) => material.dispose?.());
  const restored = originals.map((material) => material.clone());
  mesh.material = Array.isArray(mesh.material) ? restored : restored[0];
  mesh.userData.rendererEdited = false;
}

function applyTextureTransform(material, scale = 1, rotation = 0) {
  for (const slot of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) {
    const texture = material[slot];
    if (!texture) continue;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(scale, scale);
    texture.center.set(.5, .5);
    texture.rotation = THREE.MathUtils.degToRad(rotation);
    texture.needsUpdate = true;
  }
  material.userData.rendererTextureScale = scale;
  material.userData.rendererTextureRotation = rotation;
}

async function applyPresetToMaterial(material, preset) {
  material.color.set(preset.color);
  for (const key of ['roughness', 'metalness', 'clearcoat', 'clearcoatRoughness', 'transmission', 'ior', 'thickness', 'opacity', 'envMapIntensity']) material[key] = Number(preset[key] ?? material[key]);
  material.transparent = material.opacity < 1 || material.transmission > 0;
  for (const slot of ['normalMap', 'roughnessMap']) if (material[slot]?.userData?.rendererProcedural) material[slot] = null;
  Object.assign(material, makeSurfaceMaps(preset.surface));
  for (const [slot, colorTexture] of [['map', true], ['normalMap', false], ['roughnessMap', false], ['metalnessMap', false], ['aoMap', false]]) {
    const state = preset.textures?.[slot];
    if (state?.dataUrl) material[slot] = await textureFromDataUrl(state.dataUrl, state.fileName, colorTexture);
  }
  material.normalScale.setScalar(Number(preset.normalStrength ?? 0));
  material.userData.rendererSurface = structuredClone(preset.surface || null);
  applyTextureTransform(material, Number(preset.surface?.scale || 1), 0);
  material.name = preset.name;
  material.needsUpdate = true;
}

async function applyPresetToMesh(mesh, preset) {
  if (preset.textures?.aoMap && mesh.geometry?.attributes?.uv && !mesh.geometry.attributes.uv1) mesh.geometry.setAttribute('uv1', mesh.geometry.attributes.uv.clone());
  await Promise.all(ensureEditableMaterials(mesh).map((material) => applyPresetToMaterial(material, preset)));
}

async function applyMaterialPreset(name) {
  if (!selectedMesh) return showToast('Click a part before choosing a material');
  const targets = selectedTargets();
  if (name === 'original') {
    targets.forEach(resetMeshMaterial);
    activeMaterialPresetId = null;
    updateMaterialUi();
    showToast(`Restored ${targets.length > 1 ? `${targets.length} matching parts` : 'the original material'}`);
    return;
  }
  const preset = materialPreset(name);
  if (!preset) return;
  await Promise.all(targets.map((mesh) => applyPresetToMesh(mesh, preset)));
  activeMaterialPresetId = name;
  updateMaterialUi();
  showToast(`Applied ${name.replaceAll('-', ' ')}${targets.length > 1 ? ` to ${targets.length} parts` : ''}`);
}

function applyMaterialValue(property, value) {
  if (!selectedMesh) return;
  selectedTargets().forEach((mesh) => {
    ensureEditableMaterials(mesh).forEach((material) => {
      if (property === 'color') material.color?.set(value);
      else if (property === 'normalStrength') material.normalScale.setScalar(value);
      else if (property === 'textureScale') applyTextureTransform(material, value, Number(material.userData.rendererTextureRotation || 0));
      else if (property === 'textureRotation') applyTextureTransform(material, Number(material.userData.rendererTextureScale || 1), value);
      else material[property] = value;
      if (property === 'opacity' || property === 'transmission') material.transparent = material.opacity < 1 || material.transmission > 0;
      material.needsUpdate = true;
    });
  });
  updateMaterialUi(false);
}

function captureSelectedMaterialPreset() {
  const material = materialArray(selectedMesh || {})[0];
  if (!material) return null;
  return {
    name: $('#materialPresetName').value.trim() || 'Custom material', category: $('#materialPresetCategory').value || 'custom',
    color: `#${material.color.getHexString()}`, roughness: material.roughness, metalness: material.metalness,
    clearcoat: material.clearcoat, clearcoatRoughness: material.clearcoatRoughness, transmission: material.transmission,
    ior: material.ior, thickness: material.thickness, opacity: material.opacity, envMapIntensity: material.envMapIntensity,
    normalStrength: material.normalScale?.x || 0, surface: structuredClone(material.userData.rendererSurface || null),
    textures: Object.fromEntries(['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].map((slot) => [slot, textureState(material[slot])])),
  };
}

function uniqueMaterialId(name) {
  const root = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'custom-material';
  let id = root; let suffix = 2;
  while (materialPreset(id)) id = `${root}-${suffix++}`;
  return id;
}

function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function saveNewMaterialPreset() {
  if (!selectedMesh) return showToast('Click a part before saving a material');
  const captured = captureSelectedMaterialPreset();
  captured.id = uniqueMaterialId(captured.name);
  materialLibrary.push(captured); activeMaterialPresetId = captured.id;
  await writeMaterialLibrary(); renderMaterialLibrary(); showToast(`Saved ${captured.name}`);
}

async function updateActiveMaterialPreset() {
  const index = materialLibrary.findIndex((preset) => preset.id === activeMaterialPresetId);
  if (index < 0 || !selectedMesh) return;
  materialLibrary[index] = { ...captureSelectedMaterialPreset(), id: activeMaterialPresetId };
  await writeMaterialLibrary(); renderMaterialLibrary(); showToast('Material preset updated');
}

async function deleteActiveMaterialPreset() {
  const preset = materialPreset(activeMaterialPresetId); if (!preset) return;
  materialLibrary = materialLibrary.filter((item) => item.id !== activeMaterialPresetId); activeMaterialPresetId = null;
  await writeMaterialLibrary(); renderMaterialLibrary(); showToast(`Deleted ${preset.name}`);
}

async function resetMaterialLibrary() {
  materialLibrary = structuredClone(FACTORY_MATERIALS); activeMaterialPresetId = null;
  await writeMaterialLibrary(); renderMaterialLibrary(); showToast('Factory materials restored');
}

function exportMaterialLibrary() {
  const blob = new Blob([JSON.stringify({ version: 1, materials: materialLibrary }, null, 2)], { type: 'application/json' });
  downloadBlob(blob, 'renderererer-material-library.json');
}

async function importMaterialLibrary(file) {
  try {
    const parsed = JSON.parse(await file.text());
    const presets = Array.isArray(parsed) ? parsed : parsed.materials;
    if (!Array.isArray(presets) || !presets.length) throw new Error('No materials');
    materialLibrary = presets; activeMaterialPresetId = null; await writeMaterialLibrary(); renderMaterialLibrary(); showToast(`Imported ${presets.length} materials`);
  } catch (error) { console.error(error); showToast('That material library could not be imported'); }
}

async function autoAssignMaterials() {
  if (!currentObject) return;
  let matches = 0;
  const assignments = [];
  currentObject.traverse((mesh) => {
    if (!mesh.isMesh || mesh.userData.isProductLabel) return;
    const search = `${mesh.name} ${materialArray(mesh).map((material) => material.name).join(' ')}`;
    const rule = MATERIAL_RULES.find((candidate) => candidate.test.test(search));
    const preset = rule && materialPreset(rule.material);
    if (preset) { assignments.push(applyPresetToMesh(mesh, preset)); matches += 1; }
  });
  await Promise.all(assignments);
  updateMaterialUi(); showToast(matches ? `Assigned materials to ${matches} parts` : 'No recognizable part names were found');
}

function materialDisplayName(mesh) {
  const material = materialArray(mesh)[0];
  return material?.name || `${mesh.geometry?.attributes?.position?.count || 0} vertices`;
}

function setAppearanceInputsEnabled(enabled) {
  ['materialColor','materialHex','materialRoughness','materialRoughnessValue','materialMetalness','materialMetalnessValue','materialClearcoat','materialClearcoatValue','materialClearcoatRoughness','materialClearcoatRoughnessValue','materialTransmission','materialTransmissionValue','materialIor','materialIorValue','materialOpacity','materialOpacityValue','materialEnvIntensity','materialEnvIntensityValue','materialNormalStrength','materialNormalStrengthValue','materialTextureScale','materialTextureScaleValue','materialTextureRotation','materialTextureRotationValue','baseTextureButton','normalTextureButton','roughnessTextureButton','metalnessTextureButton','aoTextureButton','clearMaterialTextures','saveNewMaterialPreset'].forEach((id) => {
    const element = $(`#${id}`);
    if (element) element.disabled = !enabled;
  });
  $$('[data-material-preset]').forEach((button) => { button.disabled = !enabled; });
}

function updateMaterialUi(writeControls = true) {
  const name = $('#selectedPartName');
  const meta = $('#selectedPartMeta');
  const status = $('#selectionStatus');
  if (!selectedMesh) {
    name.textContent = selectedLabel ? selectedLabel.userData.labelName : 'Click a part in the model';
    meta.textContent = selectedLabel ? 'Label selected. Adjust it in the Labels section.' : 'Orbit normally; click without dragging to select.';
    status.textContent = selectedLabel ? 'Label' : 'None';
    status.classList.toggle('ready', Boolean(selectedLabel));
    setAppearanceInputsEnabled(false);
    $('#baseTextureStatus').textContent = 'None';
    $('#normalTextureStatus').textContent = 'None';
    $('#roughnessTextureStatus').textContent = 'None'; $('#metalnessTextureStatus').textContent = 'None'; $('#aoTextureStatus').textContent = 'None';
    renderMaterialLibrary();
    return;
  }
  const material = materialArray(selectedMesh)[0];
  name.textContent = selectedMesh.name || 'Unnamed part';
  meta.textContent = materialDisplayName(selectedMesh);
  status.textContent = 'Ready';
  status.classList.add('ready');
  setAppearanceInputsEnabled(true);
  if (writeControls && material) {
    const hex = `#${material.color?.getHexString?.() || 'b8bdbb'}`;
    $('#materialColor').value = hex;
    $('#materialHex').value = hex.toUpperCase();
    setRangePair('materialRoughness', 'materialRoughnessValue', Number(material.roughness ?? .5), Number(material.roughness ?? .5) * 100);
    setRangePair('materialMetalness', 'materialMetalnessValue', Number(material.metalness ?? 0), Number(material.metalness ?? 0) * 100);
    setRangePair('materialClearcoat', 'materialClearcoatValue', Number(material.clearcoat ?? 0), Number(material.clearcoat ?? 0) * 100);
    setRangePair('materialClearcoatRoughness', 'materialClearcoatRoughnessValue', Number(material.clearcoatRoughness ?? .5), Number(material.clearcoatRoughness ?? .5) * 100);
    setRangePair('materialTransmission', 'materialTransmissionValue', Number(material.transmission ?? 0), Number(material.transmission ?? 0) * 100);
    setRangePair('materialIor', 'materialIorValue', Number(material.ior ?? 1.5));
    setRangePair('materialOpacity', 'materialOpacityValue', Number(material.opacity ?? 1), Number(material.opacity ?? 1) * 100);
    setRangePair('materialEnvIntensity', 'materialEnvIntensityValue', Number(material.envMapIntensity ?? 1), Number(material.envMapIntensity ?? 1) * 100);
    setRangePair('materialNormalStrength', 'materialNormalStrengthValue', Number(material.normalScale?.x ?? 0), Number(material.normalScale?.x ?? 0) * 100);
    setRangePair('materialTextureScale', 'materialTextureScaleValue', Number(material.userData.rendererTextureScale ?? 1));
    setRangePair('materialTextureRotation', 'materialTextureRotationValue', Number(material.userData.rendererTextureRotation ?? 0));
  }
  const textureLabel = (texture) => texture?.userData?.rendererFileName || (texture?.userData?.rendererProcedural ? 'Procedural' : texture?.name || (texture ? 'Embedded' : 'None'));
  $('#baseTextureStatus').textContent = textureLabel(material?.map);
  $('#normalTextureStatus').textContent = textureLabel(material?.normalMap);
  $('#roughnessTextureStatus').textContent = textureLabel(material?.roughnessMap);
  $('#metalnessTextureStatus').textContent = textureLabel(material?.metalnessMap);
  $('#aoTextureStatus').textContent = textureLabel(material?.aoMap);
  renderMaterialLibrary();
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error('File reading failed'));
    reader.readAsDataURL(file);
  });
}

function imageSize(dataUrl) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => reject(new Error('Image could not be opened'));
    image.src = dataUrl;
  });
}

function textureFromDataUrl(dataUrl, fileName, colorTexture = false) {
  return new Promise((resolve, reject) => {
    new THREE.TextureLoader().load(dataUrl, (texture) => {
      texture.flipY = false;
      texture.colorSpace = colorTexture ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      texture.name = fileName || 'Uploaded texture';
      texture.userData.rendererDataUrl = dataUrl;
      texture.userData.rendererFileName = fileName || 'Uploaded texture';
      texture.needsUpdate = true;
      resolve(texture);
    }, undefined, reject);
  });
}

async function applyTextureFile(file, slot) {
  if (!selectedMesh) return showToast('Click a part before adding a texture');
  if (!selectedMesh.geometry?.attributes?.uv) return showToast('This part has no UV coordinates. Place the image as a label instead.');
  showStatus(`Adding ${file.name}…`);
  try {
    const dataUrl = await fileToDataUrl(file);
    const colorTexture = slot === 'map';
    const targets = selectedTargets().filter((mesh) => mesh.geometry?.attributes?.uv);
    for (const mesh of targets) {
      const texture = await textureFromDataUrl(dataUrl, file.name, colorTexture);
      ensureEditableMaterials(mesh).forEach((material) => {
        if (slot === 'aoMap' && mesh.geometry?.attributes?.uv && !mesh.geometry.attributes.uv1) mesh.geometry.setAttribute('uv1', mesh.geometry.attributes.uv.clone());
        material[slot] = texture;
        if (slot === 'map') material.color?.set(0xffffff);
        if (slot === 'normalMap' || slot === 'roughnessMap') material.userData.rendererSurface = null;
        applyTextureTransform(material, Number(material.userData.rendererTextureScale || 1), Number(material.userData.rendererTextureRotation || 0));
        material.needsUpdate = true;
      });
    }
    updateMaterialUi();
    showToast(`Added ${file.name}`);
  } catch (error) {
    console.error(error);
    showToast('That texture could not be opened');
  } finally {
    hideStatus();
  }
}

function clearSelectedTextures() {
  if (!selectedMesh) return;
  selectedTargets().forEach((mesh) => {
    ensureEditableMaterials(mesh).forEach((material) => {
      for (const slot of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) material[slot] = null;
      material.userData.rendererSurface = null;
      material.needsUpdate = true;
    });
  });
  updateMaterialUi();
  showToast('Cleared selected textures');
}

async function beginLabelPlacement(file) {
  try {
    const dataUrl = await fileToDataUrl(file);
    const dimensions = await imageSize(dataUrl);
    pendingLabel = { dataUrl, fileName: file.name, aspect: dimensions.width / dimensions.height };
    $('#placementHint').hidden = false;
    stage.classList.add('placing-label');
    showToast('Click the model surface where the label belongs');
  } catch (error) {
    console.error(error);
    showToast('That label image could not be opened');
  }
}

function cancelLabelPlacement(showMessage = true) {
  pendingLabel = null;
  stage.classList.remove('placing-label');
  $('#placementHint').hidden = true;
  if (showMessage) showToast('Label placement cancelled');
}

function makeLabelMaterial(texture) {
  return new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: texture,
    transparent: true,
    alphaTest: .015,
    toneMapped: false,
    side: THREE.FrontSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
}

async function placePendingLabel(hit) {
  if (!pendingLabel || !hit?.face) return;
  const pending = pendingLabel;
  showStatus(`Placing ${pending.fileName}…`);
  try {
    const texture = await textureFromDataUrl(pending.dataUrl, pending.fileName, true);
    texture.flipY = true;
    texture.needsUpdate = true;
    const maxSize = Math.max(state.pivotReferenceSize.x, state.pivotReferenceSize.y, state.pivotReferenceSize.z, 1);
    const width = maxSize * .34;
    const height = width / Math.max(pending.aspect, .05);
    const label = new THREE.Mesh(new THREE.PlaneGeometry(width, height), makeLabelMaterial(texture));
    label.name = `Label · ${pending.fileName}`;
    label.userData.isProductLabel = true;
    label.userData.labelName = pending.fileName;
    label.userData.labelDataUrl = pending.dataUrl;
    label.userData.labelId = crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    label.userData.labelGeometry = { width, height };

    const normal = hit.face.normal.clone().applyMatrix3(new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld)).normalize();
    const towardCamera = activeCamera.getWorldPosition(new THREE.Vector3()).sub(hit.point).normalize();
    if (normal.dot(towardCamera) < 0) normal.negate();
    const xAxis = new THREE.Vector3().setFromMatrixColumn(activeCamera.matrixWorld, 0).projectOnPlane(normal);
    if (xAxis.lengthSq() < 1e-6) xAxis.set(1, 0, 0).projectOnPlane(normal);
    xAxis.normalize();
    const yAxis = normal.clone().cross(xAxis).normalize();
    const basis = new THREE.Matrix4().makeBasis(xAxis, yAxis, normal);

    scene.add(label);
    label.position.copy(hit.point).addScaledVector(normal, maxSize * .0015);
    label.quaternion.setFromRotationMatrix(basis);
    scene.updateMatrixWorld(true);
    hit.object.attach(label);
    label.userData.labelTargetPath = hit.object.userData.rendererPath || null;
    label.userData.labelBasePosition = label.position.toArray();
    label.userData.labelBaseQuaternion = label.quaternion.toArray();
    label.userData.labelBaseScale = label.scale.toArray();
    label.userData.labelParams = { scale: 1, rotation: 0, x: 0, y: 0, lift: 0, flipX: false, flipY: false };
    label.castShadow = false;
    label.receiveShadow = false;
    productLabels.push(label);
    cancelLabelPlacement(false);
    selectLabel(label);
    showToast(`Placed ${pending.fileName}`);
  } catch (error) {
    console.error(error);
    showToast('The label could not be placed');
  } finally {
    hideStatus();
  }
}

function updateSelectedLabelTransform() {
  if (!selectedLabel) return;
  const data = selectedLabel.userData;
  const params = data.labelParams;
  const basePosition = new THREE.Vector3().fromArray(data.labelBasePosition);
  const baseQuaternion = new THREE.Quaternion().fromArray(data.labelBaseQuaternion);
  const baseScale = new THREE.Vector3().fromArray(data.labelBaseScale);
  const maxSize = Math.max(state.pivotReferenceSize.x, state.pivotReferenceSize.y, state.pivotReferenceSize.z, 1);
  const axisX = new THREE.Vector3(1, 0, 0).applyQuaternion(baseQuaternion);
  const axisY = new THREE.Vector3(0, 1, 0).applyQuaternion(baseQuaternion);
  const axisZ = new THREE.Vector3(0, 0, 1).applyQuaternion(baseQuaternion);
  selectedLabel.position.copy(basePosition)
    .addScaledVector(axisX, maxSize * params.x / 100)
    .addScaledVector(axisY, maxSize * params.y / 100)
    .addScaledVector(axisZ, maxSize * params.lift / 100);
  selectedLabel.quaternion.copy(baseQuaternion);
  selectedLabel.rotateZ(THREE.MathUtils.degToRad(params.rotation));
  selectedLabel.scale.copy(baseScale).multiplyScalar(params.scale);
  selectedLabel.scale.x *= params.flipX ? -1 : 1;
  selectedLabel.scale.y *= params.flipY ? -1 : 1;
  selectedLabel.updateMatrixWorld(true);
  selectionHelper?.update();
}

function updateLabelControls() {
  const controlsPanel = $('#labelControls');
  controlsPanel.hidden = !selectedLabel;
  if (!selectedLabel) return;
  const params = selectedLabel.userData.labelParams;
  $('#selectedLabelName').textContent = selectedLabel.userData.labelName;
  setRangePair('labelScale', 'labelScaleValue', params.scale, params.scale * 100);
  setRangePair('labelRotation', 'labelRotationValue', params.rotation);
  setRangePair('labelPositionX', 'labelPositionXValue', params.x);
  setRangePair('labelPositionY', 'labelPositionYValue', params.y);
  setRangePair('labelLift', 'labelLiftValue', params.lift);
  $('#labelFlipX').classList.toggle('active', Boolean(params.flipX));
  $('#labelFlipY').classList.toggle('active', Boolean(params.flipY));
  $('#labelFlipX').setAttribute('aria-pressed', String(Boolean(params.flipX)));
  $('#labelFlipY').setAttribute('aria-pressed', String(Boolean(params.flipY)));
}

function renderLabelList() {
  const list = $('#labelList');
  if (!list) return;
  list.replaceChildren();
  $('#labelCount').textContent = `${productLabels.length} placed`;
  if (!productLabels.length) {
    const empty = document.createElement('div');
    empty.className = 'label-list-empty';
    empty.textContent = 'No labels placed yet';
    list.append(empty);
  }
  productLabels.forEach((label) => {
    const row = document.createElement('div');
    row.className = `label-list-item${selectedLabel === label ? ' active' : ''}`;
    const select = document.createElement('button');
    select.type = 'button';
    select.textContent = label.userData.labelName;
    select.addEventListener('click', () => selectLabel(label));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'label-list-delete';
    remove.title = `Delete ${label.userData.labelName}`;
    remove.textContent = '×';
    remove.addEventListener('click', () => deleteLabel(label));
    row.append(select, remove);
    list.append(row);
  });
  $('#labelControls').hidden = !selectedLabel;
}

function deleteLabel(label = selectedLabel) {
  if (!label) return;
  productLabels = productLabels.filter((item) => item !== label);
  if (selectedLabel === label) {
    selectedLabel = null;
    setSelectionHelper(null);
  }
  label.removeFromParent();
  label.geometry?.dispose?.();
  materialArray(label).forEach((material) => material.dispose?.());
  renderLabelList();
  updateMaterialUi();
  showToast('Label deleted');
}

function raycastCanvas(event, includeLabels = true) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, activeCamera);
  return raycaster.intersectObject(currentObject, true).filter((hit) => hit.object.isMesh && !hit.object.userData.isTechnicalOutline && (includeLabels || !hit.object.userData.isProductLabel));
}

function textureState(texture) {
  if (!texture?.userData?.rendererDataUrl) return null;
  return { dataUrl: texture.userData.rendererDataUrl, fileName: texture.userData.rendererFileName || texture.name || 'Texture' };
}

function serializeMaterial(material) {
  return {
    color: `#${material.color?.getHexString?.() || 'ffffff'}`,
    roughness: Number(material.roughness ?? .5),
    metalness: Number(material.metalness ?? 0),
    opacity: Number(material.opacity ?? 1),
    transparent: Boolean(material.transparent),
    clearcoat: Number(material.clearcoat ?? 0),
    clearcoatRoughness: Number(material.clearcoatRoughness ?? .5),
    transmission: Number(material.transmission ?? 0),
    ior: Number(material.ior ?? 1.5),
    thickness: Number(material.thickness ?? 0),
    envMapIntensity: Number(material.envMapIntensity ?? 1),
    normalStrength: Number(material.normalScale?.x ?? 0),
    textureScale: Number(material.userData.rendererTextureScale ?? 1),
    textureRotation: Number(material.userData.rendererTextureRotation ?? 0),
    surface: structuredClone(material.userData.rendererSurface || null),
    map: textureState(material.map),
    normalMap: textureState(material.normalMap),
    roughnessMap: textureState(material.roughnessMap),
    metalnessMap: textureState(material.metalnessMap),
    aoMap: textureState(material.aoMap),
  };
}

function serializeLabel(label) {
  return {
    id: label.userData.labelId,
    name: label.userData.labelName,
    dataUrl: label.userData.labelDataUrl,
    geometry: label.userData.labelGeometry,
    basePosition: label.userData.labelBasePosition,
    baseQuaternion: label.userData.labelBaseQuaternion,
    baseScale: label.userData.labelBaseScale,
    params: label.userData.labelParams,
    targetPath: label.userData.labelTargetPath || null,
  };
}

function saveAppearanceSetup() {
  const materials = [];
  meshPathIndex.forEach((mesh, path) => {
    if (mesh.userData.rendererEdited) materials.push({ path, materials: materialArray(mesh).map(serializeMaterial) });
  });
  const setup = {
    format: 'renderererer-appearance-setup',
    version: 2,
    model: state.objectName,
    createdAt: new Date().toISOString(),
    materials,
    labels: productLabels.map(serializeLabel),
  };
  const blob = new Blob([JSON.stringify(setup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const cleanName = state.objectName.replace(/[^a-z0-9-_]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'product';
  anchor.href = url;
  anchor.download = `${cleanName}.renderer.json`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  showToast(`Saved ${materials.length} material changes and ${productLabels.length} labels`);
}

async function applySerializedMaterial(mesh, states) {
  const materials = ensureEditableMaterials(mesh);
  for (let index = 0; index < materials.length; index += 1) {
    const material = materials[index];
    const saved = states[Math.min(index, states.length - 1)];
    if (!saved) continue;
    material.color?.set(saved.color || '#ffffff');
    material.roughness = Number(saved.roughness ?? .5);
    material.metalness = Number(saved.metalness ?? 0);
    material.opacity = Number(saved.opacity ?? 1);
    material.clearcoat = Number(saved.clearcoat ?? 0); material.clearcoatRoughness = Number(saved.clearcoatRoughness ?? .5);
    material.transmission = Number(saved.transmission ?? 0); material.ior = Number(saved.ior ?? 1.5); material.thickness = Number(saved.thickness ?? 0);
    material.envMapIntensity = Number(saved.envMapIntensity ?? 1); material.normalScale.setScalar(Number(saved.normalStrength ?? 0));
    material.transparent = Boolean(saved.transparent || material.opacity < 1 || material.transmission > 0);
    material.userData.rendererSurface = structuredClone(saved.surface || null);
    Object.assign(material, makeSurfaceMaps(saved.surface));
    for (const [slot, colorTexture] of [['map', true], ['normalMap', false], ['roughnessMap', false], ['metalnessMap', false], ['aoMap', false]]) {
      const state = saved[slot]; if (state?.dataUrl) material[slot] = await textureFromDataUrl(state.dataUrl, state.fileName, colorTexture);
    }
    if (saved.aoMap && mesh.geometry?.attributes?.uv && !mesh.geometry.attributes.uv1) mesh.geometry.setAttribute('uv1', mesh.geometry.attributes.uv.clone());
    applyTextureTransform(material, Number(saved.textureScale ?? 1), Number(saved.textureRotation ?? 0));
    material.needsUpdate = true;
  }
}

async function restoreSerializedLabel(saved) {
  if (!saved?.dataUrl || !saved?.geometry) return;
  const texture = await textureFromDataUrl(saved.dataUrl, saved.name, true);
  texture.flipY = true;
  texture.needsUpdate = true;
  const label = new THREE.Mesh(new THREE.PlaneGeometry(saved.geometry.width, saved.geometry.height), makeLabelMaterial(texture));
  label.name = `Label · ${saved.name}`;
  label.userData.isProductLabel = true;
  label.userData.labelId = saved.id || crypto.randomUUID?.() || String(Date.now());
  label.userData.labelName = saved.name || 'Label';
  label.userData.labelDataUrl = saved.dataUrl;
  label.userData.labelGeometry = saved.geometry;
  label.userData.labelBasePosition = saved.basePosition;
  label.userData.labelBaseQuaternion = saved.baseQuaternion;
  label.userData.labelBaseScale = saved.baseScale;
  label.userData.labelTargetPath = saved.targetPath || null;
  label.userData.labelParams = { scale: 1, rotation: 0, x: 0, y: 0, lift: 0, flipX: false, flipY: false, ...(saved.params || {}) };
  label.position.fromArray(saved.basePosition);
  label.quaternion.fromArray(saved.baseQuaternion);
  label.scale.fromArray(saved.baseScale);
  const target = saved.targetPath ? meshPathIndex.get(saved.targetPath) : null;
  (target || currentObject).add(label);
  productLabels.push(label);
  selectedLabel = label;
  updateSelectedLabelTransform();
}

async function loadAppearanceSetup(file) {
  showStatus(`Opening ${file.name}…`);
  try {
    const setup = JSON.parse(await file.text());
    if (setup.format !== 'renderererer-appearance-setup') throw new Error('Not a Renderererer setup');
    meshPathIndex.forEach((mesh) => { if (mesh.userData.rendererEdited) resetMeshMaterial(mesh); });
    [...productLabels].forEach((label) => deleteLabel(label));
    let restoredMaterials = 0;
    for (const saved of setup.materials || []) {
      const mesh = meshPathIndex.get(saved.path);
      if (!mesh) continue;
      await applySerializedMaterial(mesh, saved.materials || []);
      restoredMaterials += 1;
    }
    selectedLabel = null;
    for (const label of setup.labels || []) await restoreSerializedLabel(label);
    if (productLabels.length) selectLabel(productLabels[productLabels.length - 1]);
    else clearSelection();
    renderLabelList();
    updateMaterialUi();
    showToast(`Loaded ${restoredMaterials} materials and ${productLabels.length} labels`);
  } catch (error) {
    console.error(error);
    showToast('That setup file could not be applied to this model');
  } finally {
    hideStatus();
    $('#appearanceSetupInput').value = '';
  }
}

$('#environmentPreset').addEventListener('change', (event) => applyLightingPreset(event.target.value));
$('#technicalMode').addEventListener('change', (event) => setTechnicalMode(event.target.checked));
$('#technicalPalette').addEventListener('change', (event) => { state.technicalPalette = event.target.value; });
bindRangePair({
  rangeId: 'technicalLineWeight',
  numberId: 'technicalLineWeightValue',
  onChange: (value) => { state.technicalLineWeight = value; updateTechnicalOutlineResolution(); },
});
bindRangePair({
  rangeId: 'technicalEdgeAngle',
  numberId: 'technicalEdgeAngleValue',
  onChange: (value) => { state.technicalEdgeAngle = value; queueTechnicalOutlineRebuild(); },
});
bindRangePair({
  rangeId: 'exposure',
  numberId: 'exposureValue',
  onChange: (value) => { renderer.toneMappingExposure = value; },
});
bindRangePair({
  rangeId: 'shadowStrength',
  numberId: 'shadowValue',
  rangeToNumber: (value) => value * 100,
  numberToRange: (value) => value / 100,
  onChange: (value) => { floorMaterial.opacity = value; },
});
bindRangePair({
  rangeId: 'focalLength',
  numberId: 'focalValue',
  onChange: (value) => {
    perspectiveCamera.setFocalLength(value);
    perspectiveCamera.updateProjectionMatrix();
  },
});
bindRangePair({
  rangeId: 'rotation',
  numberId: 'rotationValue',
  onChange: (value) => { modelPivot.rotation.y = THREE.MathUtils.degToRad(value); },
});
bindRangePair({
  rangeId: 'rotateX',
  numberId: 'rotateXValue',
  onChange: (value) => { orientationPivot.rotation.x = THREE.MathUtils.degToRad(value); },
});
bindRangePair({
  rangeId: 'rotateY',
  numberId: 'rotateYValue',
  onChange: (value) => { orientationPivot.rotation.y = THREE.MathUtils.degToRad(value); },
});
bindRangePair({
  rangeId: 'modelScale',
  numberId: 'scaleValue',
  rangeToNumber: (value) => value * 100,
  numberToRange: (value) => value / 100,
  onChange: (scale) => {
    state.modelScale = scale;
    currentObject.scale.setScalar(state.baseScale * scale);
    applyCenterline();
  },
});
bindRangePair({
  rangeId: 'centerlineX',
  numberId: 'centerlineXValue',
  onChange: (value) => setCenterline('x', value),
});
bindRangePair({
  rangeId: 'centerlineY',
  numberId: 'centerlineYValue',
  onChange: (value) => setCenterline('y', value),
});
bindRangePair({
  rangeId: 'centerlineZ',
  numberId: 'centerlineZValue',
  onChange: (value) => setCenterline('z', value),
});
bindRangePair({
  rangeId: 'explodeAmount',
  numberId: 'explodeAmountValue',
  onChange: setExplodeAmount,
});
$('#resetCenterline').addEventListener('click', () => resetCenterline(true));
$('#setObjectFront').addEventListener('click', setObjectFrontOrientation);
$('#reassembleModel').addEventListener('click', () => reassembleModel(true));
$('#frameExplodedModel').addEventListener('click', () => fitCameraToObject());
$('#includeAllExplodeParts').addEventListener('click', () => setAllExplodeParts(true));
$('#excludeAllExplodeParts').addEventListener('click', () => setAllExplodeParts(false));
$('#saveExplodedPreset').addEventListener('click', saveExplodedViewPreset);
$('#explodePresetName').addEventListener('keydown', (event) => { if (event.key === 'Enter') saveExplodedViewPreset(); });
$('#autoRotate').addEventListener('change', (event) => { controls.autoRotate = event.target.checked; controls.autoRotateSpeed = 1.1; });
$('#groundToggle').addEventListener('change', (event) => { floor.visible = event.target.checked; });
$('#gridToggle').addEventListener('change', (event) => { grid.visible = event.target.checked; });
$('#hqShadows').addEventListener('change', (event) => {
  shadowLight.shadow.mapSize.set(event.target.checked ? 2048 : 1024, event.target.checked ? 2048 : 1024);
  shadowLight.shadow.map?.dispose(); shadowLight.shadow.map = null;
});
$$('#cameraType button').forEach((button) => button.addEventListener('click', () => setActiveCamera(button.dataset.camera)));
$$('.swatch').forEach((button) => button.addEventListener('click', () => setBackdrop(button.dataset.bg)));
$$('.angle-grid button').forEach((button) => button.addEventListener('click', () => setViewAngle(button.dataset.angle)));
$('#setAngleBaseline').addEventListener('click', setAngleBaseline);
$('#resetAngleBaseline').addEventListener('click', () => resetAngleBaseline(true));
$('#saveCameraPreset').addEventListener('click', saveCurrentCamera);
$('#presetName').addEventListener('keydown', (event) => { if (event.key === 'Enter') saveCurrentCamera(); });
controls.addEventListener('start', () => $$('.angle-grid button').forEach((button) => button.classList.remove('active')));

$$('[data-side-tab]').forEach((button) => button.addEventListener('click', () => switchSidebarTab(button.dataset.sideTab)));
$('#materialCategoryFilter').addEventListener('change', renderMaterialLibrary);
$('#saveNewMaterialPreset').addEventListener('click', saveNewMaterialPreset);
$('#updateMaterialPreset').addEventListener('click', updateActiveMaterialPreset);
$('#deleteMaterialPreset').addEventListener('click', deleteActiveMaterialPreset);
$('#resetMaterialLibrary').addEventListener('click', resetMaterialLibrary);
$('#exportMaterialLibrary').addEventListener('click', exportMaterialLibrary);
$('#importMaterialLibraryButton').addEventListener('click', () => $('#importMaterialLibraryInput').click());
$('#importMaterialLibraryInput').addEventListener('change', (event) => { const [file] = event.target.files; if (file) importMaterialLibrary(file); event.target.value = ''; });
$('#autoAssignMaterials').addEventListener('click', autoAssignMaterials);

$('#materialColor').addEventListener('input', (event) => {
  $('#materialHex').value = event.target.value.toUpperCase();
  applyMaterialValue('color', event.target.value);
});
const commitMaterialHex = () => {
  const value = $('#materialHex').value.trim();
  if (!/^#[0-9a-f]{6}$/i.test(value)) return updateMaterialUi();
  $('#materialColor').value = value;
  applyMaterialValue('color', value);
};
$('#materialHex').addEventListener('change', commitMaterialHex);
$('#materialHex').addEventListener('keydown', (event) => { if (event.key === 'Enter') { commitMaterialHex(); event.target.blur(); } });
bindRangePair({ rangeId: 'materialRoughness', numberId: 'materialRoughnessValue', rangeToNumber: (value) => value * 100, numberToRange: (value) => value / 100, onChange: (value) => applyMaterialValue('roughness', value) });
bindRangePair({ rangeId: 'materialMetalness', numberId: 'materialMetalnessValue', rangeToNumber: (value) => value * 100, numberToRange: (value) => value / 100, onChange: (value) => applyMaterialValue('metalness', value) });
bindRangePair({ rangeId: 'materialClearcoat', numberId: 'materialClearcoatValue', rangeToNumber: (value) => value * 100, numberToRange: (value) => value / 100, onChange: (value) => applyMaterialValue('clearcoat', value) });
bindRangePair({ rangeId: 'materialClearcoatRoughness', numberId: 'materialClearcoatRoughnessValue', rangeToNumber: (value) => value * 100, numberToRange: (value) => value / 100, onChange: (value) => applyMaterialValue('clearcoatRoughness', value) });
bindRangePair({ rangeId: 'materialTransmission', numberId: 'materialTransmissionValue', rangeToNumber: (value) => value * 100, numberToRange: (value) => value / 100, onChange: (value) => applyMaterialValue('transmission', value) });
bindRangePair({ rangeId: 'materialIor', numberId: 'materialIorValue', onChange: (value) => applyMaterialValue('ior', value) });
bindRangePair({ rangeId: 'materialOpacity', numberId: 'materialOpacityValue', rangeToNumber: (value) => value * 100, numberToRange: (value) => value / 100, onChange: (value) => applyMaterialValue('opacity', value) });
bindRangePair({ rangeId: 'materialEnvIntensity', numberId: 'materialEnvIntensityValue', rangeToNumber: (value) => value * 100, numberToRange: (value) => value / 100, onChange: (value) => applyMaterialValue('envMapIntensity', value) });
bindRangePair({ rangeId: 'materialNormalStrength', numberId: 'materialNormalStrengthValue', rangeToNumber: (value) => value * 100, numberToRange: (value) => value / 100, onChange: (value) => applyMaterialValue('normalStrength', value) });
bindRangePair({ rangeId: 'materialTextureScale', numberId: 'materialTextureScaleValue', onChange: (value) => applyMaterialValue('textureScale', value) });
bindRangePair({ rangeId: 'materialTextureRotation', numberId: 'materialTextureRotationValue', onChange: (value) => applyMaterialValue('textureRotation', value) });

$('#baseTextureButton').addEventListener('click', () => $('#baseTextureInput').click());
$('#normalTextureButton').addEventListener('click', () => $('#normalTextureInput').click());
$('#roughnessTextureButton').addEventListener('click', () => $('#roughnessTextureInput').click());
$('#metalnessTextureButton').addEventListener('click', () => $('#metalnessTextureInput').click());
$('#aoTextureButton').addEventListener('click', () => $('#aoTextureInput').click());
$('#baseTextureInput').addEventListener('change', (event) => { const [file] = event.target.files; if (file) applyTextureFile(file, 'map'); event.target.value = ''; });
$('#normalTextureInput').addEventListener('change', (event) => { const [file] = event.target.files; if (file) applyTextureFile(file, 'normalMap'); event.target.value = ''; });
$('#roughnessTextureInput').addEventListener('change', (event) => { const [file] = event.target.files; if (file) applyTextureFile(file, 'roughnessMap'); event.target.value = ''; });
$('#metalnessTextureInput').addEventListener('change', (event) => { const [file] = event.target.files; if (file) applyTextureFile(file, 'metalnessMap'); event.target.value = ''; });
$('#aoTextureInput').addEventListener('change', (event) => { const [file] = event.target.files; if (file) applyTextureFile(file, 'aoMap'); event.target.value = ''; });
$('#clearMaterialTextures').addEventListener('click', clearSelectedTextures);

$('#addLabelButton').addEventListener('click', () => $('#labelImageInput').click());
$('#labelImageInput').addEventListener('change', (event) => { const [file] = event.target.files; if (file) beginLabelPlacement(file); event.target.value = ''; });
$('#deleteSelectedLabel').addEventListener('click', () => deleteLabel());
$('#labelFlipX').addEventListener('click', () => { if (!selectedLabel) return; selectedLabel.userData.labelParams.flipX = !selectedLabel.userData.labelParams.flipX; updateSelectedLabelTransform(); updateLabelControls(); });
$('#labelFlipY').addEventListener('click', () => { if (!selectedLabel) return; selectedLabel.userData.labelParams.flipY = !selectedLabel.userData.labelParams.flipY; updateSelectedLabelTransform(); updateLabelControls(); });
const setLabelParam = (property, value) => {
  if (!selectedLabel) return;
  selectedLabel.userData.labelParams[property] = value;
  updateSelectedLabelTransform();
};
bindRangePair({ rangeId: 'labelScale', numberId: 'labelScaleValue', rangeToNumber: (value) => value * 100, numberToRange: (value) => value / 100, onChange: (value) => setLabelParam('scale', value) });
bindRangePair({ rangeId: 'labelRotation', numberId: 'labelRotationValue', onChange: (value) => setLabelParam('rotation', value) });
bindRangePair({ rangeId: 'labelPositionX', numberId: 'labelPositionXValue', onChange: (value) => setLabelParam('x', value) });
bindRangePair({ rangeId: 'labelPositionY', numberId: 'labelPositionYValue', onChange: (value) => setLabelParam('y', value) });
bindRangePair({ rangeId: 'labelLift', numberId: 'labelLiftValue', onChange: (value) => setLabelParam('lift', value) });

$('#saveAppearanceSetup').addEventListener('click', saveAppearanceSetup);
$('#loadAppearanceSetup').addEventListener('click', () => $('#appearanceSetupInput').click());
$('#appearanceSetupInput').addEventListener('change', (event) => { const [file] = event.target.files; if (file) loadAppearanceSetup(file); });

canvas.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  pointerDown = { x: event.clientX, y: event.clientY };
});
canvas.addEventListener('pointerup', (event) => {
  if (!pointerDown || Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y) > 5) { pointerDown = null; return; }
  pointerDown = null;
  const hits = raycastCanvas(event, !pendingLabel);
  if (pendingLabel) {
    const surfaceHit = hits.find((hit) => !hit.object.userData.isProductLabel);
    if (surfaceHit) placePendingLabel(surfaceHit);
    else showToast('Click directly on a model surface');
    return;
  }
  const hit = hits[0];
  if (!hit) return;
  if (hit.object.userData.isProductLabel) selectLabel(hit.object);
  else selectMesh(hit.object);
});
window.addEventListener('keydown', (event) => { if (event.key === 'Escape' && pendingLabel) cancelLabelPlacement(true); });

$('#frameModel').addEventListener('click', () => {
  fitCameraToObject();
  $$('.angle-grid button').forEach((button) => button.classList.remove('active'));
});
$('#frontView').addEventListener('click', () => {
  fitCameraToObject('front');
  $$('.angle-grid button').forEach((button) => button.classList.remove('active'));
});
$('#resetScene').addEventListener('click', resetScene);

function resetScene() {
  if (state.technicalMode) setTechnicalMode(false, { restore: false, notify: false });
  modelPivot.rotation.set(0, 0, 0);
  orientationPivot.rotation.set(0, 0, 0);
  setRangePair('rotation', 'rotationValue', 0);
  setRangePair('rotateX', 'rotateXValue', 0);
  setRangePair('rotateY', 'rotateYValue', 0);
  controls.autoRotate = false; $('#autoRotate').checked = false;
  floor.visible = false; $('#groundToggle').checked = false;
  currentObject.scale.setScalar(state.baseScale);
  state.modelScale = 1;
  setRangePair('modelScale', 'scaleValue', 1, 100);
  state.explodeAmount = 0;
  explodeUnits.forEach((unit) => { unit.enabled = true; });
  setRangePair('explodeAmount', 'explodeAmountValue', 0);
  applyExplodedView();
  renderExplodePartList();
  resetCenterline(false);
  $('#environmentPreset').value = 'softbox'; applyLightingPreset('softbox');
  resetAngleBaseline(false);
  fitCameraToObject(); showToast('Scene reset');
}

const sizePresets = {
  web: [2048, 2048],
  print: [4096, 4096],
  social: [2400, 3000],
};
$('#sizePreset').addEventListener('change', (event) => {
  if (sizePresets[event.target.value]) {
    const [width, height] = sizePresets[event.target.value];
    $('#exportWidth').value = width; $('#exportHeight').value = height;
    state.ratio = width / height; updateExportSummary();
  }
});
$('#ratioLock').addEventListener('click', () => {
  state.ratioLocked = !state.ratioLocked;
  $('#ratioLock').classList.toggle('active', state.ratioLocked);
  $('#ratioLock').setAttribute('aria-pressed', String(state.ratioLocked));
  if (state.ratioLocked) state.ratio = clampDimension($('#exportWidth').value) / clampDimension($('#exportHeight').value);
});
$('#exportWidth').addEventListener('input', () => {
  $('#sizePreset').value = 'custom';
  if (state.ratioLocked) $('#exportHeight').value = Math.round(clampDimension($('#exportWidth').value) / state.ratio);
  updateExportSummary();
});
$('#exportHeight').addEventListener('input', () => {
  $('#sizePreset').value = 'custom';
  if (state.ratioLocked) $('#exportWidth').value = Math.round(clampDimension($('#exportHeight').value) * state.ratio);
  updateExportSummary();
});
bindRangePair({
  rangeId: 'padding',
  numberId: 'paddingValue',
  onChange: (value) => { state.padding = value; },
});

function clampDimension(value) { return THREE.MathUtils.clamp(Math.round(Number(value) || 256), 256, 8192); }
function updateExportSummary() {
  const width = clampDimension($('#exportWidth').value);
  const height = clampDimension($('#exportHeight').value);
  $('#megapixels').textContent = `${(width * height / 1e6).toFixed(1)} megapixels`;
  $('#aspectRatio').textContent = `${ratioLabel(width, height)}`;
  $('#exportDimensions').textContent = `${width} × ${height} PNG`;
}
function gcd(a, b) { while (b) [a, b] = [b, a % b]; return a; }
function ratioLabel(width, height) { const d = gcd(width, height); const x = width / d, y = height / d; return x <= 20 && y <= 20 ? `${x}:${y}` : `${(width / height).toFixed(2)}:1`; }
updateExportSummary();

$('#exportButton').addEventListener('click', exportPng);
$('#exportLarge').addEventListener('click', exportPng);
$('#batchExport').addEventListener('click', exportAllAngles);

async function exportPng() {
  const width = clampDimension($('#exportWidth').value);
  const height = clampDimension($('#exportHeight').value);
  const maxPixels = 8192 * 8192;
  if (width * height > maxPixels) return showToast('Keep the total image size at or below 67 megapixels');
  showStatus(`Rendering ${width} × ${height}…`);
  await nextFrame();
  const originalSize = renderer.getSize(new THREE.Vector2());
  const originalPixelRatio = renderer.getPixelRatio();
  const originalBackground = scene.background;
  const originalAspect = perspectiveCamera.aspect;
  const transparent = $('#transparentExport').checked;
  const previousAutoRotate = controls.autoRotate;
  const previousSelectionVisible = selectionHelper?.visible;
  controls.autoRotate = false;
  if (selectionHelper) selectionHelper.visible = false;
  try {
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    perspectiveCamera.aspect = width / height;
    perspectiveCamera.updateProjectionMatrix();
    updateOrthoAspect(width / height);
    if (transparent) scene.background = null;
    else if (!scene.background) scene.background = new THREE.Color(0xf1f3f2);
    renderStudioScene(activeCamera);
    const blob = await new Promise((resolve, reject) => canvas.toBlob((result) => result ? resolve(result) : reject(new Error('PNG encoding failed')), 'image/png'));
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    const cleanName = state.objectName.replace(/[^a-z0-9-_]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'product';
    anchor.href = url; anchor.download = `${cleanName}-${width}x${height}.png`; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    showToast(`Downloaded ${width} × ${height} PNG`);
  } catch (error) {
    console.error(error);
    showToast('The render was too large for this device. Try a smaller size.');
  } finally {
    scene.background = originalBackground;
    renderer.setPixelRatio(originalPixelRatio);
    renderer.setSize(originalSize.x, originalSize.y, false);
    perspectiveCamera.aspect = originalAspect;
    perspectiveCamera.updateProjectionMatrix();
    updateOrthoAspect(originalAspect);
    controls.autoRotate = previousAutoRotate;
    if (selectionHelper) selectionHelper.visible = previousSelectionVisible;
    hideStatus();
  }
}

const batchAngles = [
  { key: 'top', label: 'Top', file: 'top' },
  { key: 'bottom', label: 'Bottom', file: 'bottom' },
  { key: 'front', label: 'Front', file: 'front' },
  { key: 'front-elevated', label: 'Front elevated', file: 'front-elevated' },
  { key: 'back', label: 'Back', file: 'back' },
  { key: 'left', label: 'Left', file: 'left' },
  { key: 'right', label: 'Right', file: 'right' },
  { key: 'three-quarter-left', label: '3/4 left', file: 'three-quarter-left' },
  { key: 'three-quarter-right', label: '3/4 right', file: 'three-quarter-right' },
];

function snapshotCamera(camera) {
  return {
    position: camera.position.toArray(),
    quaternion: camera.quaternion.toArray(),
    up: camera.up.toArray(),
    near: camera.near,
    far: camera.far,
    zoom: camera.zoom,
    aspect: camera.aspect,
    left: camera.left,
    right: camera.right,
    top: camera.top,
    bottom: camera.bottom,
  };
}

function restoreCamera(camera, saved) {
  camera.position.fromArray(saved.position);
  camera.quaternion.fromArray(saved.quaternion);
  camera.up.fromArray(saved.up);
  camera.near = saved.near;
  camera.far = saved.far;
  if (saved.zoom !== undefined) camera.zoom = saved.zoom;
  if (saved.aspect !== undefined) camera.aspect = saved.aspect;
  if (saved.left !== undefined) camera.left = saved.left;
  if (saved.right !== undefined) camera.right = saved.right;
  if (saved.top !== undefined) camera.top = saved.top;
  if (saved.bottom !== undefined) camera.bottom = saved.bottom;
  camera.updateProjectionMatrix();
}

async function canvasToPngBlob() {
  return new Promise((resolve, reject) => canvas.toBlob((result) => result ? resolve(result) : reject(new Error('PNG encoding failed')), 'image/png'));
}

async function exportAllAngles() {
  const width = clampDimension($('#exportWidth').value);
  const height = clampDimension($('#exportHeight').value);
  if (width > 4096 || height > 4096) {
    showToast('Batch exports support up to 4096 px per side. Choose a smaller size.');
    return;
  }

  const batchButton = $('#batchExport');
  const singleButtons = [$('#exportLarge'), $('#exportButton')];
  batchButton.disabled = true;
  singleButtons.forEach((button) => { button.disabled = true; });
  showStatus('Preparing 9-angle render…');
  await nextFrame();

  const originalSize = renderer.getSize(new THREE.Vector2());
  const originalPixelRatio = renderer.getPixelRatio();
  const originalBackground = scene.background;
  const perspectiveState = snapshotCamera(perspectiveCamera);
  const orthographicState = snapshotCamera(orthographicCamera);
  const originalTarget = controls.target.toArray();
  const originalAutoRotate = controls.autoRotate;
  const originalAngle = document.querySelector('.angle-grid button.active')?.dataset.angle || null;
  const transparent = $('#transparentExport').checked;
  const previousSelectionVisible = selectionHelper?.visible;
  const cleanName = state.objectName.replace(/[^a-z0-9-_]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'product';
  controls.autoRotate = false;
  if (selectionHelper) selectionHelper.visible = false;

  try {
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    perspectiveCamera.aspect = width / height;
    perspectiveCamera.updateProjectionMatrix();
    updateOrthoAspect(width / height);
    if (transparent) scene.background = null;
    else if (!scene.background) scene.background = new THREE.Color(0xf1f3f2);

    const zip = new JSZip();
    for (let index = 0; index < batchAngles.length; index += 1) {
      const angle = batchAngles[index];
      showStatus(`Rendering ${index + 1} of 9 · ${angle.label}`);
      setViewAngle(angle.key);
      await nextFrame();
      renderStudioScene(activeCamera);
      const blob = await canvasToPngBlob();
      zip.file(`${cleanName}-${angle.file}-${width}x${height}.png`, blob);
    }

    showStatus('Packaging nine PNGs…');
    const zipBlob = await zip.generateAsync(
      { type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } },
      (metadata) => { $('#renderStatusText').textContent = `Packaging · ${Math.round(metadata.percent)}%`; },
    );
    const url = URL.createObjectURL(zipBlob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${cleanName}-all-angles-${width}x${height}.zip`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
    showToast('Downloaded all 9 object angles');
  } catch (error) {
    console.error(error);
    showToast('The batch render could not finish. Try a smaller output size.');
  } finally {
    scene.background = originalBackground;
    renderer.setPixelRatio(originalPixelRatio);
    renderer.setSize(originalSize.x, originalSize.y, false);
    restoreCamera(perspectiveCamera, perspectiveState);
    restoreCamera(orthographicCamera, orthographicState);
    controls.target.fromArray(originalTarget);
    controls.object = activeCamera;
    controls.autoRotate = originalAutoRotate;
    if (selectionHelper) selectionHelper.visible = previousSelectionVisible;
    controls.update();
    $$('.angle-grid button').forEach((button) => button.classList.toggle('active', button.dataset.angle === originalAngle));
    batchButton.disabled = false;
    singleButtons.forEach((button) => { button.disabled = false; });
    hideStatus();
  }
}

function nextFrame() { return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))); }
function showStatus(message) {
  $('#renderStatusText').textContent = message;
  $('#renderStatus').hidden = false;
  $('#renderStatus').classList.add('show');
}
function hideStatus() {
  $('#renderStatus').classList.remove('show');
  $('#renderStatus').hidden = true;
}
let toastTimer;
function showToast(message) {
  const toast = $('#toast'); toast.textContent = message; toast.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('show'), 2800);
}

setBackdrop('transparent');
applyLightingPreset('softbox');
resizeRenderer();
fitCameraToObject();
updateAngleBaselineUi();
renderCameraPresets();
renderExplodedViewPresets();
updateTechnicalControls();
initializeMaterialLibrary();
