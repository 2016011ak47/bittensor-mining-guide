import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Hotspot, SceneId } from "../game/content";

type SceneVariant = Exclude<SceneId, "intro" | "archive" | "finale"> | "archive" | "finale";

interface WorldCallbacks {
  onHotspot: (id: string) => void;
}

interface BuiltScene {
  group: THREE.Group;
  cameraPosition: THREE.Vector3;
  cameraTarget: THREE.Vector3;
}

const palette = {
  ink: 0x17201d,
  paper: 0xe9dfc8,
  paperDark: 0xb8aa8b,
  cinnabar: 0xa93d2e,
  pine: 0x21463c,
  jade: 0x668b73,
  river: 0x285f68,
  riverLight: 0x7aa3a2,
  sky: 0xb8c9c1,
  earth: 0x9c5238,
  tin: 0x7d8581,
  ochre: 0xb27a42,
  gold: 0xc39b54,
};

export class World {
  private readonly container: HTMLElement;
  private readonly callbacks: WorldCallbacks;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly clock = new THREE.Clock();
  private activeGroup: THREE.Group | null = null;
  private hotspots = new Map<string, THREE.Object3D>();
  private hotspotRings: THREE.Mesh[] = [];
  private hotspotSprites: THREE.Sprite[] = [];
  private waterMeshes: THREE.Mesh[] = [];
  private pointerDown = { x: 0, y: 0, time: 0 };
  private reducedMotion = false;
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, callbacks: WorldCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.domElement.setAttribute("aria-label", "古舟渡海三维历史舞台");
    this.container.append(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(palette.sky, 0.025);

    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 120);
    this.camera.position.set(8, 6, 10);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.enablePan = false;
    this.controls.minDistance = 5.5;
    this.controls.maxDistance = 17;
    this.controls.minPolarAngle = Math.PI * 0.24;
    this.controls.maxPolarAngle = Math.PI * 0.48;
    this.controls.rotateSpeed = 0.55;
    this.controls.zoomSpeed = 0.7;

    this.addBaseLights();
    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);
    this.resize();
    this.animate();
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  setScene(
    sceneId: SceneId,
    hotspots: Hotspot[],
    immediate = false,
  ): void {
    const variant: SceneVariant =
      sceneId === "intro"
        ? "ancestral"
        : sceneId === "archive" || sceneId === "finale"
          ? sceneId
          : sceneId;

    if (this.activeGroup) {
      this.scene.remove(this.activeGroup);
      disposeGroup(this.activeGroup);
    }

    this.hotspots.clear();
    this.hotspotRings = [];
    this.hotspotSprites = [];
    this.waterMeshes = [];
    const built = this.buildScene(variant);
    this.activeGroup = built.group;
    this.scene.add(built.group);

    if (variant !== "archive" && variant !== "finale") {
      this.addHotspots(hotspots.filter((hotspot) => hotspot.scene === variant));
    }

    this.camera.position.copy(built.cameraPosition);
    this.controls.target.copy(built.cameraTarget);
    this.controls.update();

    if (immediate) {
      this.controls.saveState();
    }

    const fogColor =
      variant === "malaysia"
        ? 0xb9ad8e
        : variant === "australia"
          ? 0xd6bb93
          : variant === "dock"
            ? 0xb3c6c1
            : 0x17201d;
    this.scene.fog = new THREE.FogExp2(
      fogColor,
      variant === "archive" ? 0.045 : 0.018,
    );
    (this.scene.fog as THREE.FogExp2).color.setHex(fogColor);
    this.scene.background = new THREE.Color(fogColor);
    this.renderer.setClearColor(fogColor, 1);
  }

  private addBaseLights(): void {
    const hemi = new THREE.HemisphereLight(0xf2ead7, 0x253832, 2.35);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffe4b3, 3.4);
    key.position.set(5, 10, 7);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -14;
    key.shadow.camera.right = 14;
    key.shadow.camera.top = 14;
    key.shadow.camera.bottom = -14;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x7aa6a1, 1.4);
    rim.position.set(-7, 5, -8);
    this.scene.add(rim);
  }

  private bindEvents(): void {
    const canvas = this.renderer.domElement;
    canvas.addEventListener("pointerdown", (event) => {
      this.pointerDown = {
        x: event.clientX,
        y: event.clientY,
        time: performance.now(),
      };
    });
    canvas.addEventListener("pointerup", (event) => {
      const distance = Math.hypot(
        event.clientX - this.pointerDown.x,
        event.clientY - this.pointerDown.y,
      );
      const elapsed = performance.now() - this.pointerDown.time;
      if (distance > 7 || elapsed > 650) {
        return;
      }
      this.pickHotspot(event);
    });
  }

  private pickHotspot(event: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const targets = [...this.hotspots.values()];
    const hit = this.raycaster.intersectObjects(targets, true)[0];
    if (!hit) {
      return;
    }

    let current: THREE.Object3D | null = hit.object;
    while (current && !current.userData.hotspotId) {
      current = current.parent;
    }
    if (current?.userData.hotspotId) {
      this.callbacks.onHotspot(current.userData.hotspotId as string);
    }
  }

  private resize(): void {
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 320);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  private animate = (): void => {
    requestAnimationFrame(this.animate);
    const delta = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;
    this.controls.update();

    if (!this.reducedMotion) {
      this.hotspotRings.forEach((ring, index) => {
        const pulse = 1 + Math.sin(elapsed * 2.4 + index * 0.7) * 0.16;
        ring.scale.setScalar(pulse);
        ring.rotation.z += delta * 0.32;
      });
      this.hotspotSprites.forEach((sprite, index) => {
        const pulse = 1 + Math.sin(elapsed * 2.1 + index * 0.65) * 0.18;
        sprite.scale.set(0.76 * pulse, 0.76 * pulse, 1);
      });

      this.waterMeshes.forEach((water) => {
        const positions = water.geometry.getAttribute("position") as THREE.BufferAttribute;
        for (let i = 0; i < positions.count; i += 1) {
          const x = positions.getX(i);
          const y = positions.getY(i);
          positions.setZ(
            i,
            Math.sin(x * 0.8 + elapsed * 1.2) * 0.055 +
              Math.cos(y * 1.1 - elapsed * 0.9) * 0.045,
          );
        }
        positions.needsUpdate = true;
        water.geometry.computeVertexNormals();
      });

      if (this.activeGroup?.userData.floaters) {
        const floaters = this.activeGroup.userData.floaters as THREE.Object3D[];
        floaters.forEach((object, index) => {
          object.position.y += Math.sin(elapsed * 1.1 + index) * 0.0015;
          object.rotation.y += delta * 0.08;
        });
      }
    }

    this.renderer.render(this.scene, this.camera);
  };

  private addHotspots(hotspots: Hotspot[]): void {
    hotspots.forEach((hotspot, index) => {
      const group = new THREE.Group();
      group.position.fromArray(hotspot.position);
      group.userData.hotspotId = hotspot.id;

      const hitArea = new THREE.Mesh(
        new THREE.SphereGeometry(0.56, 12, 12),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.001 }),
      );
      hitArea.userData.hotspotId = hotspot.id;
      group.add(hitArea);

      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.21, 0),
        new THREE.MeshBasicMaterial({
          color: hotspot.kind === "source" ? palette.gold : palette.paper,
          transparent: true,
          opacity: 0.95,
        }),
      );
      core.rotation.z = Math.PI / 4;
      core.userData.hotspotId = hotspot.id;
      group.add(core);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.48, 0.024, 6, 40),
        new THREE.MeshBasicMaterial({
          color: palette.gold,
          transparent: true,
          opacity: 0.72,
        }),
      );
      ring.userData.hotspotId = hotspot.id;
      group.add(ring);
      this.hotspotRings.push(ring);

      const sprite = makeHotspotSprite();
      sprite.userData.hotspotId = hotspot.id;
      sprite.renderOrder = 25;
      group.add(sprite);
      this.hotspotSprites.push(sprite);

      const light = new THREE.PointLight(0xf4ce83, 1.2, 2.8, 2);
      group.add(light);
      group.userData.phase = index * 0.8;
      this.activeGroup?.add(group);
      this.hotspots.set(hotspot.id, group);
    });
  }

  private buildScene(scene: SceneVariant): BuiltScene {
    switch (scene) {
      case "ancestral":
        return this.buildAncestralHall();
      case "dock":
        return this.buildDock();
      case "malaysia":
        return this.buildMalaysia();
      case "australia":
        return this.buildAustralia();
      case "archive":
        return this.buildArchive();
      case "finale":
        return this.buildFinale();
    }
  }

  private buildAncestralHall(): BuiltScene {
    const group = new THREE.Group();
    group.name = "宗祠";

    const floor = mesh(
      new THREE.BoxGeometry(12, 0.28, 9),
      material(palette.paperDark, 0.94),
      [0, -0.25, 0],
    );
    floor.receiveShadow = true;
    group.add(floor);

    for (let x = -5.4; x <= 5.4; x += 1.2) {
      group.add(
        mesh(
          new THREE.BoxGeometry(0.9, 0.035, 7.8),
          material(x % 2 === 0 ? 0xcbbd9e : 0xd8ccb1, 1),
          [x, -0.08, 0],
        ),
      );
    }

    const base = mesh(
      new THREE.BoxGeometry(8.2, 0.42, 4.7),
      material(0x8b7554, 0.96),
      [0, 0.1, -0.65],
    );
    base.receiveShadow = true;
    group.add(base);

    const backWall = mesh(
      new THREE.BoxGeometry(7.8, 4.2, 0.25),
      material(0x8c795f, 0.98),
      [0, 2.2, -2.8],
    );
    backWall.receiveShadow = true;
    group.add(backWall);

    [-3.45, 3.45].forEach((x) => {
      for (const z of [-1.8, 1.2]) {
        const column = mesh(
          new THREE.CylinderGeometry(0.16, 0.2, 4.4, 10),
          material(palette.cinnabar, 0.74),
          [x, 2.15, z],
        );
        column.castShadow = true;
        group.add(column);
      }
    });

    const roof = mesh(
      new THREE.BoxGeometry(9.4, 0.22, 3.7),
      material(palette.ink, 0.86),
      [0, 4.55, -1.25],
      [0.16, 0, 0],
    );
    roof.castShadow = true;
    group.add(roof);

    const altar = mesh(
      new THREE.BoxGeometry(2.4, 1.25, 0.8),
      material(0x573d2b, 0.84),
      [0, 0.86, -2.15],
    );
    altar.castShadow = true;
    group.add(altar);

    for (let i = -3; i <= 3; i += 1) {
      group.add(
        mesh(
          new THREE.BoxGeometry(0.16, 0.7 + Math.abs(i) * 0.04, 0.05),
          material(i === 0 ? palette.gold : 0x34261d, 0.75),
          [i * 0.32, 1.7, -2.6],
        ),
      );
    }

    for (const x of [-2.4, 2.4]) {
      const lantern = new THREE.Group();
      lantern.position.set(x, 3.25, 0.2);
      lantern.add(
        mesh(
          new THREE.CylinderGeometry(0.24, 0.3, 0.58, 8),
          new THREE.MeshStandardMaterial({
            color: palette.cinnabar,
            emissive: 0x5c160d,
            emissiveIntensity: 0.6,
            roughness: 0.8,
          }),
          [0, 0, 0],
        ),
      );
      lantern.add(
        mesh(
          new THREE.CylinderGeometry(0.31, 0.31, 0.08, 8),
          material(0x2d2118, 0.8),
          [0, 0.33, 0],
        ),
      );
      const light = new THREE.PointLight(0xffb35c, 1.8, 5, 2);
      lantern.add(light);
      group.add(lantern);
    }

    group.add(makeTextPanel("古氏宗祠", 3.2, 0.75, [0, 3.58, -2.65]));
    group.add(makeTextPanel("源 自 亶 父", 2.2, 0.58, [-3.35, 2.7, -1.93]));
    group.add(makeTextPanel("望 出 新 安", 2.2, 0.58, [3.35, 2.7, -1.93]));
    this.addDust(group, 0xe5d7b5, 80);

    return {
      group,
      cameraPosition: new THREE.Vector3(9.8, 7.1, 11.4),
      cameraTarget: new THREE.Vector3(0, 1.7, -0.5),
    };
  }

  private buildDock(): BuiltScene {
    const group = new THREE.Group();
    group.name = "松口码头";

    const bank = mesh(
      new THREE.BoxGeometry(8, 0.55, 10),
      material(0x78684e, 1),
      [-5.2, -0.22, 0],
    );
    bank.receiveShadow = true;
    group.add(bank);

    const wall = mesh(
      new THREE.BoxGeometry(3.8, 2.5, 0.45),
      material(0xc1b292, 0.95),
      [-6.4, 1.15, -2.4],
    );
    group.add(wall);
    group.add(makeTextPanel("松 口", 2.1, 0.65, [-6.4, 1.6, -2.13]));

    const water = mesh(
      new THREE.PlaneGeometry(18, 24, 34, 34),
      new THREE.MeshStandardMaterial({
        color: palette.river,
        roughness: 0.28,
        metalness: 0.12,
        side: THREE.DoubleSide,
      }),
      [5.5, -0.14, 0],
      [-Math.PI / 2, 0, 0],
    );
    water.receiveShadow = true;
    this.waterMeshes.push(water);
    group.add(water);

    for (let z = -5; z <= 5; z += 0.75) {
      group.add(
        mesh(
          new THREE.BoxGeometry(6.1, 0.14, 0.58),
          material(z % 1.5 === 0 ? 0x70563d : 0x816748, 0.92),
          [-3.1, 0.18, z],
        ),
      );
    }
    for (let z = -4.7; z <= 4.8; z += 1.6) {
      for (const x of [-5.4, -0.4]) {
        group.add(
          mesh(
            new THREE.CylinderGeometry(0.09, 0.11, 1.2, 7),
            material(0x493624, 0.95),
            [x, -0.2, z],
          ),
        );
      }
    }

    group.add(this.createBoat([1.7, 0, 0.2]));

    const mountains = new THREE.Group();
    for (let i = 0; i < 7; i += 1) {
      mountains.add(
        mesh(
          new THREE.ConeGeometry(2.3 + (i % 2) * 0.9, 4.4 + (i % 3), 5),
          material(i % 2 === 0 ? 0x536b5d : 0x465f57, 1),
          [-8 + i * 3, 0.4, -10 - (i % 3) * 1.2],
        ),
      );
    }
    group.add(mountains);

    for (const x of [-3.9, -1.9]) {
      group.add(this.createLantern([x, 2.8, -0.8]));
    }

    const floaters: THREE.Object3D[] = [];
    for (let i = 0; i < 9; i += 1) {
      const paperBoat = mesh(
        new THREE.TetrahedronGeometry(0.16),
        new THREE.MeshStandardMaterial({
          color: 0xe6d6ad,
          emissive: 0x9c7133,
          emissiveIntensity: 0.35,
          roughness: 0.85,
        }),
        [2.4 + (i % 3) * 1.8, 0.04, -4 + Math.floor(i / 3) * 2.5],
      );
      floaters.push(paperBoat);
      group.add(paperBoat);
    }
    group.userData.floaters = floaters;

    return {
      group,
      cameraPosition: new THREE.Vector3(9.8, 6.2, 10.9),
      cameraTarget: new THREE.Vector3(0, 0.8, 0),
    };
  }

  private buildMalaysia(): BuiltScene {
    const group = new THREE.Group();
    group.name = "马来亚";

    const ground = mesh(
      new THREE.BoxGeometry(15, 0.45, 12),
      material(0x6f4933, 1),
      [0, -0.35, 0],
    );
    ground.receiveShadow = true;
    group.add(ground);

    for (let i = 0; i < 5; i += 1) {
      group.add(
        mesh(
          new THREE.ConeGeometry(2.2 + i * 0.25, 2.8, 7),
          material(i % 2 ? 0x486449 : 0x3e5843, 1),
          [-7 + i * 3.5, 0.6, -5.7],
        ),
      );
    }

    for (const [x, z, scale] of [
      [-4.5, -1.7, 1],
      [-3.7, -2.7, 0.8],
      [4.2, -2.4, 1.1],
      [5.2, -0.8, 0.75],
    ] as const) {
      group.add(this.createRubberTree([x, 0, z], scale));
    }

    const mine = new THREE.Group();
    mine.position.set(0.7, 0, 1.1);
    const frameMat = material(0x3c342d, 0.9);
    mine.add(
      mesh(new THREE.BoxGeometry(0.18, 3.2, 0.18), frameMat, [-1.6, 1.4, 0]),
      mesh(new THREE.BoxGeometry(0.18, 3.2, 0.18), frameMat, [1.6, 1.4, 0]),
      mesh(new THREE.BoxGeometry(3.8, 0.17, 0.17), frameMat, [0, 2.75, 0]),
      mesh(new THREE.BoxGeometry(3.8, 0.17, 0.17), frameMat, [0, 1.55, 0]),
    );
    const wheel = mesh(
      new THREE.TorusGeometry(0.72, 0.09, 8, 24),
      material(palette.tin, 0.6),
      [0, 1.55, 0.08],
    );
    mine.add(wheel);
    group.add(mine);

    const shop = new THREE.Group();
    shop.position.set(-3.9, 0, 2.3);
    shop.add(
      mesh(new THREE.BoxGeometry(3.3, 2.9, 2.2), material(0xb39567, 0.95), [0, 1.45, 0]),
      mesh(new THREE.BoxGeometry(3.75, 0.22, 2.55), material(0x3d574d, 0.9), [0, 3, 0]),
    );
    for (const x of [-1.2, 1.2]) {
      shop.add(
        mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.25, 7), material(0x5a3f2b, 0.92), [x, 1.15, 1.2]),
      );
    }
    shop.add(makeTextPanel("同 乡 杂 货", 2.2, 0.45, [0, 2.2, 1.18]));
    group.add(shop);

    for (let i = 0; i < 12; i += 1) {
      group.add(
        mesh(
          new THREE.DodecahedronGeometry(0.13 + (i % 3) * 0.04),
          material(palette.tin, 0.58),
          [1.2 + (i % 4) * 0.22, 0.16 + Math.floor(i / 4) * 0.13, 2.2],
        ),
      );
    }

    this.addDust(group, 0xe3c277, 45);
    return {
      group,
      cameraPosition: new THREE.Vector3(9.4, 5.9, 10.5),
      cameraTarget: new THREE.Vector3(0, 1.2, 0.2),
    };
  }

  private buildAustralia(): BuiltScene {
    const group = new THREE.Group();
    group.name = "澳大利亚";

    const ground = mesh(
      new THREE.BoxGeometry(15, 0.4, 12),
      material(0x9b5f3d, 1),
      [0, -0.32, 0],
    );
    ground.receiveShadow = true;
    group.add(ground);

    const creek = mesh(
      new THREE.PlaneGeometry(5.5, 12, 18, 20),
      new THREE.MeshStandardMaterial({
        color: 0x587b78,
        roughness: 0.36,
        metalness: 0.08,
        side: THREE.DoubleSide,
      }),
      [3.8, -0.03, 0],
      [-Math.PI / 2, 0, 0],
    );
    creek.receiveShadow = true;
    this.waterMeshes.push(creek);
    group.add(creek);

    for (const [x, z, s] of [
      [-5.1, -2.2, 1.1],
      [-4.6, -3.4, 0.8],
      [5.4, -3.4, 1],
      [5.8, -1.8, 0.72],
    ] as const) {
      group.add(this.createEucalyptus([x, 0, z], s));
    }

    const booth = new THREE.Group();
    booth.position.set(-2.3, 0, 2.7);
    booth.add(
      mesh(new THREE.BoxGeometry(3.2, 2.6, 2.2), material(0xb9a47a, 0.94), [0, 1.3, 0]),
      mesh(new THREE.BoxGeometry(3.65, 0.22, 2.55), material(0x573f2d, 0.92), [0, 2.68, 0]),
      mesh(new THREE.BoxGeometry(1.2, 0.1, 0.95), material(0x684a31, 0.8), [0, 1.1, 1.26]),
    );
    booth.add(makeTextPanel("CUSTOMS", 2.1, 0.46, [0, 2.05, 1.14]));
    group.add(booth);

    const sluice = new THREE.Group();
    sluice.position.set(1.8, 0, 1.2);
    sluice.add(
      mesh(
        new THREE.BoxGeometry(4.2, 0.16, 1.3),
        material(0x715438, 0.92),
        [0, 0.36, 0],
        [0, 0, 0.08],
      ),
      mesh(
        new THREE.BoxGeometry(4.4, 0.1, 0.12),
        material(0x4a382a, 0.88),
        [0, 0.1, 0.58],
      ),
    );
    for (let i = 0; i < 8; i += 1) {
      sluice.add(
        mesh(
          new THREE.IcosahedronGeometry(0.08 + (i % 3) * 0.02),
          material(i % 3 === 0 ? palette.gold : 0x6c7167, 0.5),
          [-1.6 + i * 0.45, 0.49, (i % 2 - 0.5) * 0.35],
        ),
      );
    }
    group.add(sluice);

    const shop = new THREE.Group();
    shop.position.set(-4.3, 0, 1.7);
    shop.add(
      mesh(new THREE.BoxGeometry(3.3, 3.4, 2.3), material(0x8c6d53, 0.97), [0, 1.7, 0]),
      mesh(new THREE.BoxGeometry(3.7, 0.25, 2.6), material(0x293b36, 0.9), [0, 3.45, 0]),
    );
    shop.add(makeTextPanel("唐 人 街", 2.25, 0.5, [0, 2.5, 1.2]));
    group.add(shop);

    this.addDust(group, 0xddbb7f, 55);
    return {
      group,
      cameraPosition: new THREE.Vector3(9.7, 6.2, 10.8),
      cameraTarget: new THREE.Vector3(0, 1.1, 0.1),
    };
  }

  private buildArchive(): BuiltScene {
    const group = new THREE.Group();
    group.name = "档案室";

    group.add(
      mesh(
        new THREE.BoxGeometry(12, 0.35, 9),
        material(0x262c28, 0.92),
        [0, -0.2, 0],
      ),
    );

    const table = mesh(
      new THREE.BoxGeometry(6.5, 0.25, 3.7),
      material(0x705c42, 0.88),
      [0, 0.7, 0],
    );
    table.castShadow = true;
    group.add(table);
    for (const [x, z] of [
      [-2.8, -1.4],
      [2.8, -1.4],
      [-2.8, 1.4],
      [2.8, 1.4],
    ] as const) {
      group.add(
        mesh(
          new THREE.BoxGeometry(0.18, 1.5, 0.18),
          material(0x3f3125, 0.9),
          [x, -0.05, z],
        ),
      );
    }

    for (let i = 0; i < 10; i += 1) {
      const card = mesh(
        new THREE.BoxGeometry(0.75, 0.02, 1.05),
        material(i % 3 === 0 ? 0xd5c4a2 : 0xe2d7bf, 0.98),
        [-2.6 + (i % 4) * 1.2, 0.85 + Math.floor(i / 4) * 0.035, -0.2 + (i % 2) * 0.35],
        [0, (i % 2 ? -0.08 : 0.08), 0],
      );
      card.castShadow = true;
      group.add(card);
    }

    for (const x of [-4.8, 4.8]) {
      group.add(
        mesh(
          new THREE.BoxGeometry(1.1, 5.3, 5.6),
          material(0x3a3027, 0.9),
          [x, 2.25, -0.7],
        ),
      );
      for (let shelf = 0; shelf < 4; shelf += 1) {
        for (let book = 0; book < 5; book += 1) {
          group.add(
            mesh(
              new THREE.BoxGeometry(0.76, 0.48, 0.14),
              material(book % 2 ? 0x8a5a3d : 0x9b8056, 0.9),
              [x - 0.38 + book * 0.18, 0.7 + shelf * 0.9, 1.88],
            ),
          );
        }
      }
    }

    const lamp = new THREE.PointLight(0xffe6b0, 4, 9, 2);
    lamp.position.set(0, 4.7, 0.4);
    group.add(lamp);
    const cone = mesh(
      new THREE.ConeGeometry(2.5, 4.1, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xf7dda8,
        transparent: true,
        opacity: 0.025,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
      [0, 3.4, 0.3],
    );
    group.add(cone);

    return {
      group,
      cameraPosition: new THREE.Vector3(7.6, 5.6, 8.9),
      cameraTarget: new THREE.Vector3(0, 0.9, 0),
    };
  }

  private buildFinale(): BuiltScene {
    const group = new THREE.Group();
    group.name = "尾声";

    const water = mesh(
      new THREE.PlaneGeometry(28, 28, 36, 36),
      new THREE.MeshStandardMaterial({
        color: 0x173f47,
        roughness: 0.22,
        metalness: 0.15,
        side: THREE.DoubleSide,
      }),
      [0, -0.3, 0],
      [-Math.PI / 2, 0, 0],
    );
    this.waterMeshes.push(water);
    group.add(water);

    const moon = mesh(
      new THREE.CircleGeometry(2.2, 48),
      new THREE.MeshBasicMaterial({
        color: 0xf1d79e,
        transparent: true,
        opacity: 0.86,
      }),
      [-5.5, 5.6, -10],
    );
    group.add(moon);

    const floaters: THREE.Object3D[] = [];
    for (let i = 0; i < 16; i += 1) {
      const lantern = this.createLantern([
        -6 + (i % 5) * 3,
        0.35 + (i % 2) * 0.12,
        -4 + Math.floor(i / 5) * 3,
      ]);
      lantern.scale.setScalar(0.45 + (i % 3) * 0.1);
      floaters.push(lantern);
      group.add(lantern);
    }
    group.userData.floaters = floaters;

    return {
      group,
      cameraPosition: new THREE.Vector3(10.2, 6.8, 11.6),
      cameraTarget: new THREE.Vector3(0, 1.4, -0.6),
    };
  }

  private createBoat(position: [number, number, number]): THREE.Group {
    const boat = new THREE.Group();
    boat.position.fromArray(position);
    boat.rotation.y = -Math.PI * 0.42;

    boat.add(
      mesh(
        new THREE.BoxGeometry(3.3, 0.48, 1.05),
        material(0x563923, 0.9),
        [0, 0.32, 0],
      ),
    );
    const prow = mesh(
      new THREE.ConeGeometry(0.56, 1.35, 4),
      material(0x4a3020, 0.9),
      [1.95, 0.28, 0],
      [0, Math.PI / 4, Math.PI / 2],
    );
    boat.add(prow);
    boat.add(
      mesh(
        new THREE.BoxGeometry(1.3, 0.75, 0.9),
        material(0x9c7045, 0.92),
        [-0.45, 0.8, 0],
      ),
    );
    boat.add(
      mesh(
        new THREE.BoxGeometry(1.7, 0.1, 1.2),
        material(0x2e3833, 0.88),
        [-0.5, 1.24, 0],
      ),
    );
    boat.add(
      mesh(
        new THREE.CylinderGeometry(0.04, 0.04, 3.2, 6),
        material(0x4e3726, 0.9),
        [-1.25, 1.65, 0],
      ),
    );
    boat.add(
      mesh(
        new THREE.BoxGeometry(0.04, 1.2, 1.3),
        material(0xb09162, 0.95),
        [-1.25, 2.2, 0],
      ),
    );
    return boat;
  }

  private createLantern(position: [number, number, number]): THREE.Group {
    const lantern = new THREE.Group();
    lantern.position.fromArray(position);
    lantern.add(
      mesh(
        new THREE.CylinderGeometry(0.18, 0.24, 0.45, 8),
        new THREE.MeshStandardMaterial({
          color: palette.cinnabar,
          emissive: 0xac3b1f,
          emissiveIntensity: 0.55,
          roughness: 0.85,
        }),
        [0, 0, 0],
      ),
    );
    lantern.add(new THREE.PointLight(0xffad63, 1.2, 3.2, 2));
    lantern.add(
      mesh(
        new THREE.SphereGeometry(0.04),
        new THREE.MeshBasicMaterial({ color: 0xffc477 }),
        [0, 0.1, 0],
      ),
    );
    return lantern;
  }

  private createRubberTree(position: [number, number, number], scale: number): THREE.Group {
    const tree = new THREE.Group();
    tree.position.fromArray(position);
    tree.scale.setScalar(scale);
    tree.add(
      mesh(
        new THREE.CylinderGeometry(0.11, 0.18, 2.8, 7),
        material(0x4a3424, 0.93),
        [0, 1.35, 0],
      ),
    );
    for (let i = 0; i < 3; i += 1) {
      const foliage = mesh(
        new THREE.DodecahedronGeometry(0.78 - i * 0.08),
        material(i % 2 ? 0x2f6241 : 0x376f45, 0.96),
        [0, 2.35 + i * 0.42, 0],
      );
      tree.add(foliage);
    }
    return tree;
  }

  private createEucalyptus(position: [number, number, number], scale: number): THREE.Group {
    const tree = new THREE.Group();
    tree.position.fromArray(position);
    tree.scale.setScalar(scale);
    tree.add(
      mesh(
        new THREE.CylinderGeometry(0.12, 0.24, 3.4, 7),
        material(0x7a6a51, 0.95),
        [0, 1.7, 0],
      ),
    );
    const canopyMaterial = material(0x6b8061, 1);
    [
      [-0.45, 3.05, 0],
      [0.42, 3.35, 0.08],
      [0.05, 3.8, -0.14],
      [0.72, 2.8, -0.2],
    ].forEach(([x, y, z], index) => {
      tree.add(
        mesh(
          new THREE.DodecahedronGeometry(0.68 - index * 0.06),
          canopyMaterial,
          [x, y, z],
        ),
      );
    });
    return tree;
  }

  private addDust(group: THREE.Group, color: number, count: number): void {
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 14;
      positions[i * 3 + 1] = Math.random() * 5.5;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 11;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const particles = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        color,
        size: 0.035,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      }),
    );
    group.add(particles);
  }
}

function material(color: number, roughness = 0.9): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness: 0.02,
    flatShading: true,
  });
}

function makeHotspotSprite(): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Canvas 2D context unavailable");
  }

  const glow = context.createRadialGradient(64, 64, 6, 64, 64, 61);
  glow.addColorStop(0, "rgba(255, 244, 205, 0.98)");
  glow.addColorStop(0.18, "rgba(241, 203, 121, 0.9)");
  glow.addColorStop(0.36, "rgba(212, 160, 73, 0.2)");
  glow.addColorStop(1, "rgba(212, 160, 73, 0)");
  context.fillStyle = glow;
  context.fillRect(0, 0, 128, 128);

  context.strokeStyle = "rgba(255, 236, 188, 0.96)";
  context.lineWidth = 4;
  context.beginPath();
  context.arc(64, 64, 31, 0, Math.PI * 2);
  context.stroke();

  context.fillStyle = "rgba(255, 244, 207, 1)";
  context.beginPath();
  context.moveTo(64, 44);
  context.lineTo(82, 64);
  context.lineTo(64, 84);
  context.lineTo(46, 64);
  context.closePath();
  context.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  );
  sprite.scale.set(0.76, 0.76, 1);
  return sprite;
}

function mesh(
  geometry: THREE.BufferGeometry,
  meshMaterial: THREE.Material,
  position: [number, number, number] = [0, 0, 0],
  rotation: [number, number, number] = [0, 0, 0],
): THREE.Mesh {
  const object = new THREE.Mesh(geometry, meshMaterial);
  object.position.fromArray(position);
  object.rotation.set(...rotation);
  object.castShadow = true;
  object.receiveShadow = true;
  return object;
}

function makeTextPanel(
  text: string,
  width: number,
  height: number,
  position: [number, number, number],
): THREE.Mesh {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = Math.round((1024 * height) / width);
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Canvas 2D context unavailable");
  }
  context.fillStyle = "#2b241b";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#d8b568";
  context.font = `700 ${Math.round(canvas.height * 0.55)}px "STKaiti", "KaiTi", serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(text, canvas.width / 2, canvas.height / 2 + canvas.height * 0.04);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const panel = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true }),
  );
  panel.position.fromArray(position);
  return panel;
}

function disposeGroup(group: THREE.Group): void {
  group.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) {
      return;
    }
    object.geometry.dispose();
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    materials.forEach((meshMaterial) => {
      if ("map" in meshMaterial && meshMaterial.map instanceof THREE.Texture) {
        meshMaterial.map.dispose();
      }
      meshMaterial.dispose();
    });
  });
}
