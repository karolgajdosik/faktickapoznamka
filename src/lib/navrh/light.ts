// Shared "light studio" for the bright previews: soft daylight, contact shadows, ambient occlusion, clay look.
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

export const BG = "#eef1f6";
export const VOTE = { 1: "#18a874", 2: "#e5484d", 3: "#e8a317", 4: "#9aa3b5", 5: "#d5dae4", 0: "#e2e6ee" } as Record<number, string>;
export const CLUBS = ["#2f7fe0", "#ec6a26", "#0d9e82", "#d1950a", "#dd4d8a", "#8b78ea", "#20a33a"];

export function studio(root: HTMLElement, opts: { fov?: number; ao?: boolean; shadowSize?: number } = {}) {
  const canvas = root.querySelector("canvas")!;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;   // keeps the page background and data colours true
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(BG); scene.fog = new THREE.Fog(BG, 60, 160);
  const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55;
  const camera = new THREE.PerspectiveCamera(opts.fov ?? 32, 1, 0.1, 500);
  const sun = new THREE.DirectionalLight("#fff6ea", 2.4); sun.position.set(-18, 34, 22); sun.castShadow = true;
  const S = opts.shadowSize ?? 30; Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 120 });
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 6; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  scene.add(sun, new THREE.HemisphereLight("#ffffff", "#c9d2e3", 0.9));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShadowMaterial({ color: "#3b4a66", opacity: 0.16 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
  let ao: GTAOPass | null = null;
  if (opts.ao !== false) { ao = new GTAOPass(scene, camera, 1, 1); ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.5, thickness: 1.2, scale: 1.1 }); ao.blendIntensity = 0.85; composer.addPass(ao); }
  composer.addPass(new OutputPass());
  const resize = (offset = 0) => {
    const w = root.clientWidth, h = root.clientHeight; renderer.setSize(w, h, false); composer.setSize(w, h); ao?.setSize(w, h);
    camera.aspect = w / h; if (w > 900 && offset) camera.setViewOffset(w, h, -w * offset, 0, w, h); else camera.clearViewOffset(); camera.updateProjectionMatrix();
  };
  return { renderer, scene, camera, composer, sun, floor, resize };
}

/** lon/lat -> local plane (equirectangular scaled for Slovakia's latitude), centred on the country. */
export const project = (lon: number, lat: number, k = 8.5): [number, number] => [(lon - 19.7) * k * Math.cos((48.7 * Math.PI) / 180), -(lat - 48.67) * k];
export const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
