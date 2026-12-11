import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { AircraftId, FlightLogEntry, LiveryId, StartMode, Telemetry } from "../shared/types";
import {
  createAirbusA320LandingGear,
  type AirbusA320LandingGear
} from "./createAirbusA320.js";
import { createBoeing777LandingGear, type Boeing777LandingGear } from "./createBoeing777LandingGear";
import {
  calculateAerodynamicForces,
  calculateGroundAcceleration,
  calculateStallSpeed,
  getPitchInput
} from "./flightDynamics";
import { addAirportParkedAircraft, createAirportWorld, type AirportWorld } from "./world";

<<<<<<< HEAD
const GROUND_CLEARANCE = 3.76;
=======
const GROUND_CLEARANCE = 3.59;
const AIRCRAFT_MODEL_SPAN = 37;
const MAX_THRUST_NEWTONS = 240_000;
const AIRCRAFT_MASS_KG = 64_000;
const MAX_AIRSPEED = 185;
const METRES_PER_SECOND_TO_KNOTS = 1.943844;
const METRES_TO_FEET = 3.28084;

type FlightEvent = "takeoff" | "landing";

const BOEING_777_LIVERY_TEXTURES: Record<string, string> = {
  "FUZEL-FACES": "Fuselage Lufthansa 777.jpeg",
  "FUZEL-FACES_0": "Fuselage Lufthansa 777.jpeg",
  "FUZEL-FACES_1": "Fuselage Lufthansa 777.jpeg",
  "FUZEL-FACES_2": "Fuselage Lufthansa 777.jpeg",
  "KIL-FACES": "KIL-FACES_baseColor(Lufth)1.png",
  "KRILO_LEV-FACES": "KRILO_LEV-FACES_baseColor.png",
  "KRILO_LEV01-FACES": "KRILO_LEV01-FACES_baseColor.png",
  "OPER_GOR-FACES": "OPER_GOR-FACES_baseColor.png",
  "DVIGATEL-FACES_1": "DVIGATEL01-FACES_1_baseColor(Luft).jpeg",
  "DVIGATEL01-FACES_1": "DVIGATEL01-FACES_1_baseColor(Luft).jpeg",
  "PILON-FACES": "PILON-FACES_baseColor.png",
  "PILON01-FACES": "PILON-FACES_baseColor.png",
  "COREN-FACES": "COREN-FACES_baseColor(Lufthansa).jpeg",
  "GIDR_LV-FACES": "GIDR_LV-FACES_baseColor.png",
  "GIDR_LV01-FACES": "GIDR_LV-FACES_baseColor.png"
};

function applyBoeing777Livery(model: THREE.Object3D, liveryId: LiveryId): void {
  if (liveryId !== "lufthansa") return;

  const textureLoader = new THREE.TextureLoader();
  const textures = new Map<string, THREE.Texture>();
  const entries = Object.entries(BOEING_777_LIVERY_TEXTURES);
  let pending = entries.length;

  const applyTextures = () => {
    model.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const material = object.material;
      if (Array.isArray(material)) {
        material.forEach((entry) => {
          const texture = textures.get(entry.name);
          if (texture && "map" in entry) {
            entry.map = texture;
            if (entry.name.startsWith("FUZEL-FACES")) {
              entry.color.set(0xffffff);
              entry.opacity = 1;
              entry.transparent = false;
            }
            entry.needsUpdate = true;
          }
        });
      } else {
        const texture = textures.get(material.name);
        if (texture && "map" in material) {
          material.map = texture;
          if (material.name.startsWith("FUZEL-FACES")) {
            material.color.set(0xffffff);
            material.opacity = 1;
            material.transparent = false;
          }
          material.needsUpdate = true;
        }
      }
    });
  };

  entries.forEach(([materialName, fileName]) => {
    textureLoader.load(
      `/boeing777/Lufthansa/${encodeURIComponent(fileName)}`,
      (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 8;
        texture.flipY = false;
        texture.wrapS = THREE.ClampToEdgeWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        texture.needsUpdate = true;
        textures.set(materialName, texture);
        pending -= 1;
        if (pending === 0) applyTextures();
      },
      undefined,
      (error) => {
        console.error(`Unable to load Lufthansa texture ${fileName}.`, error);
        pending -= 1;
        if (pending === 0) applyTextures();
      }
    );
  });
}

export class FlightSimulator {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly world: AirportWorld;
  private readonly aircraft: THREE.Group;
  private landingGearVisual: AirbusA320LandingGear | Boeing777LandingGear | null = null;
  private readonly canvas: HTMLCanvasElement;
  private readonly startMode: StartMode;
  private readonly aircraftId: AircraftId;
  private readonly liveryId: LiveryId;
  private readonly onTelemetry: (telemetry: Telemetry) => void;
  private readonly onFlightEvent: (event: FlightEvent, telemetry: Telemetry) => void;
  private readonly onPauseChange: (paused: boolean) => void;
  private readonly pressed = new Set<string>();
  private animationFrame = 0;
  private telemetryElapsed = 0;
  private previousTime = 0;
  private speed = 0;
  private throttle = 0;
  private pitch = 0;
  private pitchRate = 0;
  private flapSetting = 0;
  private landingImpact = 0;
  private roll = 0;
  private rollRate = 0;
  private yaw = 0;
  private verticalSpeed = 0;
  private onGround = true;
  private bridgeDeployed = false;
  private cameraMode: "chase" | "cinematic" = "chase";
  private paused = false;
  private cameraSensitivity = 1;
  private gearDown = true;
  private gearExtension = 1;
  private braking = false;
  private disposed = false;
  private readonly position = new THREE.Vector3();
  private readonly forward = new THREE.Vector3(0, 0, -1);
  private readonly cameraTarget = new THREE.Vector3();
  private readonly cameraDesired = new THREE.Vector3();
  private readonly lookTarget = new THREE.Vector3();
  private cameraOrbitYaw = 0;
  private cameraOrbitPitch = 0;
  private cameraDistance = 36;
  private activePointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;

  constructor(
    canvas: HTMLCanvasElement,
    startMode: StartMode,
    aircraftId: AircraftId,
    liveryId: LiveryId,
    onTelemetry: (telemetry: Telemetry) => void,
    onFlightEvent: (event: FlightEvent, telemetry: Telemetry) => void,
    onPauseChange: (paused: boolean) => void
  ) {
    this.canvas = canvas;
    this.startMode = startMode;
    this.aircraftId = aircraftId;
    this.liveryId = liveryId;
    this.onTelemetry = onTelemetry;
    this.onFlightEvent = onFlightEvent;
    this.onPauseChange = onPauseChange;
    this.flapSetting = startMode === "runway" ? 0.35 : 0;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
      logarithmicDepthBuffer: true,
      stencil: false,
      depth: true
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xa9c5d2);
    this.scene.fog = new THREE.Fog(0xa9c5d2, 42000, 250000);

    // A practical near plane and logarithmic depth preserve detail across Jamaica-scale distances.
    this.camera = new THREE.PerspectiveCamera(58, 1, 2, 260000);
    this.camera.position.set(0, 18, 54);

    this.addLighting();
    this.world = createAirportWorld(this.scene);
    addAirportParkedAircraft(this.scene);
    this.aircraft = new THREE.Group();
    this.aircraft.name = aircraftId === "a320" ? "A320neo" : "Boeing 777";
    this.scene.add(this.aircraft);
    this.loadAircraftModel();

    if (startMode === "gate") {
      this.position.set(190, GROUND_CLEARANCE, 0);
    } else {
      this.position.set(0, GROUND_CLEARANCE, 565);
    }
    this.position.y = this.world.getGroundHeight(this.position.x, this.position.z) + GROUND_CLEARANCE;
    this.aircraft.position.copy(this.position);
    this.previousTime = performance.now();

    window.addEventListener("resize", this.handleResize);
    window.addEventListener("keydown", this.handleKeyDown);
    window.addEventListener("keyup", this.handleKeyUp);
    window.addEventListener("blur", this.handleBlur);
    this.canvas.addEventListener("wheel", this.handleWheel, { passive: false });
    this.canvas.addEventListener("pointerdown", this.handlePointerDown);
    this.canvas.addEventListener("pointermove", this.handlePointerMove);
    this.canvas.addEventListener("pointerup", this.handlePointerUp);
    this.canvas.addEventListener("pointercancel", this.handlePointerUp);
    this.canvas.addEventListener("lostpointercapture", this.handlePointerUp);
    this.canvas.style.cursor = "grab";
    this.handleResize();
    this.updateCamera(1);
    this.animationFrame = requestAnimationFrame(this.animate);
    this.onTelemetry(this.getTelemetry());
  }

  private addLighting() {
    const hemisphere = new THREE.HemisphereLight(0xc7e0ef, 0x56634b, 1.45);
    this.scene.add(hemisphere);

    const sun = new THREE.DirectionalLight(0xffe4be, 2.55);
    sun.position.set(-330, 420, -260);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -580;
    sun.shadow.camera.right = 580;
    sun.shadow.camera.top = 580;
    sun.shadow.camera.bottom = -580;
    sun.shadow.camera.near = 20;
    sun.shadow.camera.far = 1100;
    sun.shadow.bias = -0.00018;
    sun.shadow.normalBias = 0.035;
    sun.shadow.radius = 3;
    this.scene.add(sun);

    const skyFill = new THREE.DirectionalLight(0x9bc7e4, 0.42);
    skyFill.position.set(400, 140, 350);
    this.scene.add(skyFill);

    const ambient = new THREE.AmbientLight(0x52626b, 0.16);
    this.scene.add(ambient);
  }

  private handleResize = () => {
    if (this.disposed) return;
    const width = Math.max(1, this.canvas.clientWidth);
    const height = Math.max(1, this.canvas.clientHeight);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  };

  private handleKeyDown = (event: KeyboardEvent) => {
    const code = event.code;
    if (code === "Escape") {
      event.preventDefault();
      if (!event.repeat) this.togglePause();
      return;
    }
    if (this.paused) return;
    if ([
      "KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE",
      "KeyB", "KeyF", "ShiftLeft", "ShiftRight", "ControlLeft", "ControlRight",
      "Space", "KeyC", "KeyG"
    ].includes(code)) {
      event.preventDefault();
    }
    if (!this.pressed.has(code)) {
      if (code === "KeyC") this.cameraMode = this.cameraMode === "chase" ? "cinematic" : "chase";
      if (code === "KeyG" && (!this.onGround || !this.gearDown)) this.gearDown = !this.gearDown;
      if (code === "KeyF") {
        const flapStages = [0, 0.35, 0.7, 1];
        const currentStage = flapStages.findIndex((stage) => stage === this.flapSetting);
        this.flapSetting = flapStages[(currentStage + 1) % flapStages.length];
      }
    }
    this.pressed.add(code);
  };

  private handleKeyUp = (event: KeyboardEvent) => {
    this.pressed.delete(event.code);
  };

  private handleBlur = () => {
    this.pressed.clear();
  };

  private handleWheel = (event: WheelEvent) => {
    event.preventDefault();
    const zoom = event.deltaY > 0 ? 1.07 : 0.93;
    this.camera.fov = THREE.MathUtils.clamp(this.camera.fov * zoom, 38, 78);
    this.camera.updateProjectionMatrix();
  };

  private handlePointerDown = (event: PointerEvent) => {
    if (event.button !== 0) return;
    event.preventDefault();
    this.activePointerId = event.pointerId;
    this.lastPointerX = event.clientX;
    this.lastPointerY = event.clientY;
    this.canvas.setPointerCapture(event.pointerId);
    this.canvas.style.cursor = "grabbing";
  };

  private handlePointerMove = (event: PointerEvent) => {
    if (event.pointerId !== this.activePointerId) return;
    event.preventDefault();
    this.cameraOrbitYaw -= (event.clientX - this.lastPointerX) * 0.006 * this.cameraSensitivity;
    this.cameraOrbitPitch = THREE.MathUtils.clamp(
      this.cameraOrbitPitch + (event.clientY - this.lastPointerY) * 0.005 * this.cameraSensitivity,
      -0.5,
      0.9
    );
    this.lastPointerX = event.clientX;
    this.lastPointerY = event.clientY;
  };

  private handlePointerUp = (event: PointerEvent) => {
    if (event.pointerId !== this.activePointerId) return;
    this.activePointerId = null;
    this.canvas.style.cursor = "grab";
  };

  snapshot(): Telemetry {
    return this.getTelemetry();
  }

  toggleCamera() {
    this.cameraMode = this.cameraMode === "chase" ? "cinematic" : "chase";
  }

  togglePause() {
    this.setPaused(!this.paused);
  }

  setPaused(paused: boolean) {
    if (this.paused === paused) return;
    this.paused = paused;
    this.pressed.clear();
    this.onPauseChange(paused);
  }

  setCameraSensitivity(value: number) {
    this.cameraSensitivity = THREE.MathUtils.clamp(value, 0.4, 2);
  }

  setShadowsEnabled(enabled: boolean) {
    this.renderer.shadowMap.enabled = enabled;
  }

  setThrottle(value: number) {
    this.throttle = THREE.MathUtils.clamp(value, 0, 100) / 100;
  }

  setBraking(value: boolean) {
    this.braking = value;
  }

  requestGate() {
    if (!this.getTelemetry().gateAvailable) return false;
    this.bridgeDeployed = !this.bridgeDeployed;
    return true;
  }

  private animate = (time: number) => {
    if (this.disposed) return;
    const delta = Math.min((time - this.previousTime) / 1000, 0.05);
    this.previousTime = time;
    if (!this.paused) this.update(delta);
    this.renderer.render(this.scene, this.camera);
    this.animationFrame = requestAnimationFrame(this.animate);
  };

  private update(delta: number) {
    const dt = Math.max(0.001, delta);
    const throttleUp = this.pressed.has("ShiftLeft") || this.pressed.has("ShiftRight");
    const throttleDown = this.pressed.has("ControlLeft") || this.pressed.has("ControlRight");
    if (throttleUp) this.throttle = Math.min(1, this.throttle + dt * 0.19);
    if (throttleDown) this.throttle = Math.max(0, this.throttle - dt * 0.19);

    const pitchInput = getPitchInput(this.pressed.has("KeyW"), this.pressed.has("KeyS"));
    const rollInput = (this.pressed.has("KeyA") ? 1 : 0) - (this.pressed.has("KeyD") ? 1 : 0);
    const rudderInput = (this.pressed.has("KeyQ") ? 1 : 0) - (this.pressed.has("KeyE") ? 1 : 0);

    const altitude = Math.max(
      0,
      this.position.y - this.world.getGroundHeight(this.position.x, this.position.z) - GROUND_CLEARANCE
    );
    const controlAuthority = THREE.MathUtils.clamp(this.speed / 55, 0, 1.2);
    const pitchRateTarget = pitchInput * 0.11 * controlAuthority;
    this.pitchRate += (pitchRateTarget - this.pitchRate) * (1 - Math.exp(-dt * 4.5));
    this.pitchRate = THREE.MathUtils.clamp(this.pitchRate, -0.15, 0.15);
    this.pitch = THREE.MathUtils.clamp(this.pitch + this.pitchRate * dt, -0.35, 0.42);

    const rollRateTarget = this.onGround ? 0 : rollInput * 0.3 * controlAuthority;
    this.rollRate += (rollRateTarget - this.rollRate) * (1 - Math.exp(-dt * 3.5));
    this.rollRate = THREE.MathUtils.clamp(this.rollRate, -0.38, 0.38);
    this.roll = THREE.MathUtils.clamp(this.roll + this.rollRate * dt, -0.96, 0.96);

    const turnRate = this.onGround
      ? this.speed * Math.tan(rudderInput * 0.28) / 14
      : (9.81 * Math.tan(this.roll)) / Math.max(this.speed, 25) + rudderInput * 0.015 * controlAuthority;
    this.yaw += turnRate * dt;

    const orientation = new THREE.Euler(this.pitch, this.yaw, this.roll, "YXZ");
    this.aircraft.rotation.set(orientation.x, orientation.y, orientation.z, "YXZ");
    this.forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();

    const braking = (this.braking || this.pressed.has("Space")) && this.onGround;
    const reverseThrust = this.pressed.has("KeyB") && this.onGround;
    const spoilers = this.onGround && (braking || reverseThrust) ? 1 : 0;
    const forces = calculateAerodynamicForces({
      speed: this.speed,
      pitch: this.pitch,
      verticalSpeed: this.verticalSpeed,
      altitude,
      gearExtension: this.gearExtension,
      flapSetting: this.flapSetting,
      spoilers,
      aircraftId: this.aircraftId
    });
    const performance = AIRCRAFT_PERFORMANCE[this.aircraftId];
    const availableThrustAcceleration = (this.throttle * performance.maxThrustN) / performance.massKg;
    const thrustAcceleration = reverseThrust
      ? -availableThrustAcceleration * 0.35
      : availableThrustAcceleration;
    const longitudinalAcceleration = this.onGround
      ? calculateGroundAcceleration(
        thrustAcceleration,
        forces.dragAcceleration,
        forces.liftAcceleration * Math.cos(this.roll),
        braking ? 1 : 0,
        this.world.getGroundSurface(this.position.x, this.position.z)
      )
      : thrustAcceleration
        - forces.dragAcceleration
        - 9.81 * Math.sin(forces.flightPathAngle);
    this.speed = THREE.MathUtils.clamp(
      this.speed + longitudinalAcceleration * dt,
      0,
      performance.maxAirspeedMps
    );

    const updatedForces = calculateAerodynamicForces({
      speed: this.speed,
      pitch: this.pitch,
      verticalSpeed: this.verticalSpeed,
      altitude,
      gearExtension: this.gearExtension,
      flapSetting: this.flapSetting,
      spoilers,
      aircraftId: this.aircraftId
    });
    const verticalAcceleration = updatedForces.liftAcceleration * Math.cos(this.roll)
      - 9.81
      - this.verticalSpeed * 0.25;
    const takeoffReady = this.speed
      > calculateStallSpeed(altitude, this.flapSetting, this.aircraftId) * 1.03
      && updatedForces.angleOfAttack > 0.06
      && updatedForces.liftAcceleration * Math.cos(this.roll) >= 9.81;
    if (this.onGround && takeoffReady) {
      this.onGround = false;
      this.verticalSpeed = Math.max(this.verticalSpeed, 0.15);
      this.onFlightEvent("takeoff", this.getTelemetry());
    }

    if (this.onGround) {
      this.verticalSpeed = 0;
      this.position.y = this.world.getGroundHeight(this.position.x, this.position.z) + GROUND_CLEARANCE;
    } else {
      this.verticalSpeed += verticalAcceleration * dt;
      this.position.y += this.verticalSpeed * dt;
    }

    const horizontalSpeed = this.speed * Math.cos(updatedForces.flightPathAngle);
    this.position.x += this.forward.x * horizontalSpeed * dt;
    this.position.z += this.forward.z * horizontalSpeed * dt;

    const ground = this.world.getGroundHeight(this.position.x, this.position.z) + GROUND_CLEARANCE;
    this.landingImpact *= Math.exp(-dt * 1.8);
    if (!this.onGround && this.position.y <= ground) {
      this.position.y = ground;
      this.onGround = true;
      this.landingImpact = THREE.MathUtils.clamp(-this.verticalSpeed / 6, 0, 1);
      this.verticalSpeed = 0;
      this.pitch = Math.min(this.pitch, 0.04);
      this.pitchRate = 0;
      this.roll = 0;
      this.rollRate = 0;
      this.onFlightEvent("landing", this.getTelemetry());
    }

    this.aircraft.position.copy(this.position);
<<<<<<< HEAD
    this.world.update(dt, this.bridgeDeployed, this.position.x, this.position.z);
=======
    const gearTarget = this.gearDown ? 1 : 0;
    this.gearExtension = THREE.MathUtils.clamp(
      this.gearExtension + Math.sign(gearTarget - this.gearExtension) * dt
        * (this.aircraftId === "b777" ? 0.18 : 0.65),
      0,
      1
    );
    this.landingGearVisual?.setExtension(this.gearExtension);
    if (this.landingGearVisual && "setPitch" in this.landingGearVisual) {
      this.landingGearVisual.setPitch(this.pitch);
    }
    this.landingGearVisual?.spinWheels(this.onGround ? (this.speed * dt) / 0.55 : 0);
    this.world.update(dt, this.bridgeDeployed);
>>>>>>> 79a8abb (New Airbus A320 flight dynamics model and landing gear simulation added. Updated README and ROADMAP with new features. Added license and package-lock files.)
    this.updateCamera(dt);

    this.telemetryElapsed += dt;
    if (this.telemetryElapsed >= 0.12) {
      this.telemetryElapsed = 0;
      this.onTelemetry(this.getTelemetry());
    }
  }

  private loadAircraftModel() {
    const modelPath = this.aircraftId === "a320"
      ? "/a320/scene.gltf"
      : "/boeing777/scene.gltf";
    new GLTFLoader().load(
      modelPath,
      (gltf) => {
        if (this.disposed) {
          gltf.scene.traverse((object) => {
            if (object instanceof THREE.Mesh) {
              object.geometry.dispose();
              const materials = Array.isArray(object.material) ? object.material : [object.material];
              materials.forEach((material) => material.dispose());
            }
          });
          return;
        }

        const model = gltf.scene;
        model.rotation.y = this.aircraftId === "a320" ? Math.PI : -Math.PI / 2;
        const bounds = new THREE.Box3().setFromObject(model);
        if (bounds.isEmpty()) {
          console.error(`The loaded ${this.aircraftId} model has no renderable geometry.`);
          return;
        }

        const wingspan = this.aircraftId === "b777"
          ? bounds.max.x - bounds.min.x
          : Math.max(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z);
        if (wingspan <= 0) {
          console.error(`The loaded ${this.aircraftId} model has invalid dimensions.`);
          return;
        }

        model.scale.setScalar(AIRCRAFT_PERFORMANCE[this.aircraftId].wingSpanM / wingspan);
        model.updateMatrixWorld(true);
        bounds.setFromObject(model);
        model.position.set(
          -(bounds.min.x + bounds.max.x) / 2,
          -1.65 - bounds.min.y,
          -(bounds.min.z + bounds.max.z) / 2
        );
        model.traverse((object) => {
          if (object instanceof THREE.Mesh) {
            object.castShadow = true;
            object.receiveShadow = true;
          }
        });

        this.aircraft.add(model);
        applyBoeing777Livery(model, this.liveryId);
        const landingGear = this.aircraftId === "a320"
          ? createAirbusA320LandingGear()
          : createBoeing777LandingGear(this.liveryId);
        landingGear.setExtension(this.gearExtension);
        this.landingGearVisual = landingGear;
        this.aircraft.add(landingGear.group);
      },
      undefined,
      (error) => {
        if (!this.disposed) {
          console.error(`Unable to load ${modelPath}; the selected aircraft model is unavailable.`, error);
        }
      }
    );
  }

  private updateCamera(delta: number) {
    const up = new THREE.Vector3(0, 1, 0);
<<<<<<< HEAD
    const right = new THREE.Vector3(1, 0, 0).applyAxisAngle(up, this.yaw);
    const backward = this.forward.clone().multiplyScalar(-1);
    // At the airport, look out over the landscape instead of aiming down into the runway.
    // Once airborne, return to the closer chase framing used for normal flight.
    const groundSceneryView = this.onGround;
    if (this.cameraMode === "chase") {
      this.cameraDesired.copy(this.position)
        .addScaledVector(backward, groundSceneryView ? 70 : 34)
        .addScaledVector(up, groundSceneryView ? 28 : 12);
    } else {
      this.cameraDesired.copy(this.position)
        .addScaledVector(backward, groundSceneryView ? 82 : 43)
        .addScaledVector(right, 22)
        .addScaledVector(up, groundSceneryView ? 34 : 19);
    }
    this.cameraTarget.lerp(this.cameraDesired, 1 - Math.exp(-delta * 2.8));
    this.camera.position.copy(this.cameraTarget);
    this.lookTarget.copy(this.position)
      .addScaledVector(this.forward, groundSceneryView ? 480 : 17)
      .add(new THREE.Vector3(0, groundSceneryView ? 20 : 3.2, 0));
=======
    const cinematic = this.cameraMode === "cinematic";
    const orbitYaw = this.yaw + this.cameraOrbitYaw + (cinematic ? 0.42 : 0);
    const elevation = THREE.MathUtils.clamp(
      (cinematic ? 0.38 : 0.34) + this.cameraOrbitPitch,
      -0.2,
      1.25
    );
    const distance = this.cameraDistance * (cinematic ? 1.44 : 1);
    const horizontalDistance = distance * Math.cos(elevation);
    this.cameraDesired.set(
      this.position.x + Math.sin(orbitYaw) * horizontalDistance,
      this.position.y + distance * Math.sin(elevation),
      this.position.z + Math.cos(orbitYaw) * horizontalDistance
    );
    this.cameraTarget.lerp(this.cameraDesired, 1 - Math.exp(-delta * 2.8));
    this.camera.position.copy(this.cameraTarget);
    this.lookTarget.copy(this.position).add(up.multiplyScalar(1.5));
>>>>>>> 79a8abb (New Airbus A320 flight dynamics model and landing gear simulation added. Updated README and ROADMAP with new features. Added license and package-lock files.)
    this.camera.lookAt(this.lookTarget);
  }

  private getTelemetry(): Telemetry {
    const groundY = this.world.getGroundHeight(this.position.x, this.position.z);
    const altitudeAgl = Math.max(0, this.position.y - groundY - GROUND_CLEARANCE);
    const densityRatio = Math.exp(-altitudeAgl / 8500);
    const speedKt = this.speed * Math.sqrt(densityRatio) * METRES_PER_SECOND_TO_KNOTS;
    const heading = (THREE.MathUtils.radToDeg(this.yaw) + 360) % 360;
    const gateAvailable = this.onGround
      && this.speed < 1.2
      && Math.abs(this.position.x - 190) < 18
      && Math.abs(this.position.z) < 29;
    let phase = "PARKED";
    if (!this.onGround) phase = altitudeAgl > 18 ? "AIRBORNE" : "ROTATION";
    else if (this.speed > 8) phase = "TAXI";
    else if (this.bridgeDeployed) phase = "AT GATE";
    return {
      speedKt,
      altitudeFt: altitudeAgl * METRES_TO_FEET,
      verticalSpeedFpm: this.verticalSpeed * METRES_TO_FEET * 60,
      heading,
      throttle: this.throttle * 100,
      flapSetting: this.flapSetting,
      onGround: this.onGround,
      phase,
      gateAvailable,
      bridgeDeployed: this.bridgeDeployed,
      cameraMode: this.cameraMode,
      gearDown: this.gearDown
    };
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.animationFrame);
    window.removeEventListener("resize", this.handleResize);
    window.removeEventListener("keydown", this.handleKeyDown);
    window.removeEventListener("keyup", this.handleKeyUp);
    window.removeEventListener("blur", this.handleBlur);
    this.canvas.removeEventListener("wheel", this.handleWheel);
    this.canvas.removeEventListener("pointerdown", this.handlePointerDown);
    this.canvas.removeEventListener("pointermove", this.handlePointerMove);
    this.canvas.removeEventListener("pointerup", this.handlePointerUp);
    this.canvas.removeEventListener("pointercancel", this.handlePointerUp);
    this.canvas.removeEventListener("lostpointercapture", this.handlePointerUp);
    this.canvas.style.cursor = "";
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => material.dispose());
      }
    });
    this.renderer.dispose();
  }
}
