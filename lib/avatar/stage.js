// Escena 3D del visor de ejercicios: figura, accesorios (mancuernas, barra,
// polea, banco, máquinas), luces, suelo, cámara orbital y bucle de animación.

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createFigure } from './figure.js';
import { poseAt } from './pose.js';

const DEG = Math.PI / 180;
const SHOULDER_LIKE = new Set(['shoulderL', 'shoulderR', 'hipL', 'hipR']);

const PROP = {
    metal: 0x3b4048,
    plate: 0x1f2328,
    chrome: 0x9aa3ad,
    pad: 0x2c5d52,
    frame: 0x59616b,
    cable: 0x15181c,
    mat: 0x2f6f62
};

export function createStage(canvas, { onFrame, onError } = {}) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 50);
    camera.position.set(2.2, 1.5, 3.2);

    const controls = new OrbitControls(camera, canvas);
    controls.target.set(0, 0.9, 0);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 1.6;
    controls.maxDistance = 7;
    controls.maxPolarAngle = Math.PI * 0.62;
    controls.autoRotateSpeed = 2.2;
    controls.update();

    scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.25));
    const key = new THREE.DirectionalLight(0xffffff, 2.1);
    key.position.set(2.5, 4.5, 3);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -2.2;
    key.shadow.camera.right = 2.2;
    key.shadow.camera.top = 2.6;
    key.shadow.camera.bottom = -1;
    key.shadow.bias = -0.0008;
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xbfd8ff, 0.7);
    rim.position.set(-3, 2.5, -3);
    scene.add(rim);

    const floor = new THREE.Mesh(new THREE.CircleGeometry(1.9, 64), new THREE.MeshStandardMaterial({ color: 0x9aa4ae, roughness: 0.95, transparent: true, opacity: 0.22 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.88, 1.9, 64), new THREE.MeshBasicMaterial({ color: 0x9aa4ae, transparent: true, opacity: 0.35 }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.001;
    scene.add(ring);

    const figure = createFigure({ onError: (e) => onError?.(e) });
    scene.add(figure.root);

    const mats = {};
    const mat = (name, color, extra = {}) => (mats[name] ??= new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.35, ...extra }));
    const unit = {
        box: new THREE.BoxGeometry(1, 1, 1),
        cyl: new THREE.CylinderGeometry(1, 1, 1, 24)
    };

    let props = new THREE.Group();
    scene.add(props);
    let handProps = [];
    let dynamic = [];
    let current = null;
    let speed = 1;
    let playing = true;
    let phase = 0;
    let last = performance.now();
    let raf = 0;
    let visible = true;

    const meshOf = (geo, material, { cast = true } = {}) => {
        const m = new THREE.Mesh(geo, material);
        m.castShadow = cast;
        m.receiveShadow = true;
        return m;
    };

    const box = (parent, [w, h, d], [x, y, z], material = mat('frame', PROP.frame), rot) => {
        rot ??= [0, 0, 0];
        const m = meshOf(unit.box, material);
        m.scale.set(w, h, d);
        m.position.set(x, y, z);
        m.rotation.set(rot[0] * DEG, rot[1] * DEG, rot[2] * DEG);
        parent.add(m);
        return m;
    };

    const cyl = (parent, r, len, material) => {
        const m = meshOf(unit.cyl, material);
        m.scale.set(r, len, r);
        parent.add(m);
        return m;
    };

    function dumbbell(axis = 'z') {
        const g = new THREE.Group();
        const handle = cyl(g, 0.014, 0.16, mat('chrome', PROP.chrome));
        handle.rotation.z = Math.PI / 2;
        for (const s of [1, -1]) {
            const plate = cyl(g, 0.05, 0.05, mat('plate', PROP.plate, { metalness: 0.2, roughness: 0.6 }));
            plate.rotation.z = Math.PI / 2;
            plate.position.x = 0.1 * s;
        }
        if (axis === 'z') g.rotation.y = Math.PI / 2;
        return g;
    }

    function barbell(length = 1.6, plateR = 0.2) {
        const g = new THREE.Group();
        const bar = cyl(g, 0.014, length, mat('chrome', PROP.chrome));
        bar.rotation.z = Math.PI / 2;
        if (plateR > 0) {
            for (const s of [1, -1]) {
                const p = cyl(g, plateR, 0.05, mat('plate', PROP.plate, { metalness: 0.2, roughness: 0.6 }));
                p.rotation.z = Math.PI / 2;
                p.position.x = (length / 2 - 0.14) * s;
            }
        }
        return g;
    }

    const handPoint = (side, out = new THREE.Vector3()) => figure.joints[`wrist${side}`].localToWorld(out.set(...figure.handOffset[side]));
    const anklePoint = (side, out = new THREE.Vector3()) => figure.joints[`ankle${side}`].localToWorld(out.set(0, -0.02, 0));
    const tmp = new THREE.Vector3();
    const tmp2 = new THREE.Vector3();

    function attachPoint(name, out) {
        if (name === 'handL') return handPoint('L', out);
        if (name === 'handR') return handPoint('R', out);
        if (name === 'ankleL') return anklePoint('L', out);
        if (name === 'ankleR') return anklePoint('R', out);
        if (name === 'chest') return figure.joints.chest.localToWorld(out.set(0, 0.16, 0.16));
        if (name === 'neck') return figure.joints.chest.localToWorld(out.set(0, 0.27, -0.09));
        if (name === 'hips') return figure.joints.pelvis.localToWorld(out.set(0, 0.05, 0.16));
        // 'hands': punto medio
        handPoint('L', out);
        handPoint('R', tmp2);
        return out.add(tmp2).multiplyScalar(0.5);
    }

    function buildProps(anim) {
        scene.remove(props);
        props.traverse((o) => o.isMesh && o.geometry !== unit.box && o.geometry !== unit.cyl && o.geometry.dispose());
        for (const hp of handProps) hp.parent?.remove(hp);
        props = new THREE.Group();
        handProps = [];
        dynamic = [];
        scene.add(props);

        for (const p of anim.props ?? []) {
            if (p.type === 'dumbbell') {
                for (const side of p.hand === 'both' ? ['L', 'R'] : [p.hand ?? 'L']) {
                    const d = dumbbell(p.axis);
                    d.position.set(...figure.handOffset[side]);
                    figure.joints[`wrist${side}`].add(d);
                    handProps.push(d);
                }
            } else if (p.type === 'barbell') {
                const b = barbell(p.length ?? 1.6, p.plates === false ? 0 : (p.plateR ?? 0.2));
                props.add(b);
                dynamic.push(() => {
                    if (p.at === 'hips') {
                        attachPoint('hips', b.position);
                        b.rotation.set(0, 0, 0);
                        return;
                    }
                    if (p.at === 'back') {
                        attachPoint('neck', b.position);
                        b.rotation.set(0, 0, 0);
                        const yaw = figure.root.rotation.y;
                        b.rotation.y = yaw;
                        return;
                    }
                    handPoint('L', tmp);
                    handPoint('R', tmp2);
                    b.position.copy(tmp).add(tmp2).multiplyScalar(0.5);
                    const dir = tmp.sub(tmp2).normalize();
                    b.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
                });
            } else if (p.type === 'cable') {
                const [px, py, pz] = p.from;
                const tower = box(props, [0.08, Math.max(py, 2.1) + 0.05, 0.08], [px, (Math.max(py, 2.1) + 0.05) / 2, pz + (p.towerOffset ?? -0.06)], mat('frame', PROP.frame));
                tower.castShadow = true;
                box(props, [0.22, 0.5, 0.12], [px, 0.3, pz + (p.towerOffset ?? -0.06) - 0.1], mat('plate', PROP.plate, { metalness: 0.2 }));
                const pulley = cyl(props, 0.045, 0.03, mat('chrome', PROP.chrome));
                pulley.position.set(px, py, pz);
                pulley.rotation.x = Math.PI / 2;
                const line = cyl(props, 0.005, 1, mat('cable', PROP.cable, { metalness: 0 }));
                const handle = p.handle === 'rope' ? null : cyl(props, 0.014, p.handle === 'bar' ? 0.5 : 0.13, mat('chrome', PROP.chrome));
                const start = new THREE.Vector3(px, py, pz);
                const up = new THREE.Vector3(0, 1, 0);
                dynamic.push(() => {
                    attachPoint(p.to, tmp);
                    const len = tmp.distanceTo(start);
                    line.scale.set(0.006, len, 0.006);
                    line.position.copy(start).add(tmp).multiplyScalar(0.5);
                    line.quaternion.setFromUnitVectors(up, tmp2.copy(tmp).sub(start).normalize());
                    if (handle) {
                        handle.position.copy(tmp);
                        if (p.handle === 'bar' || p.to === 'hands') {
                            handPoint('L', tmp);
                            handPoint('R', tmp2);
                            handle.quaternion.setFromUnitVectors(up, tmp.sub(tmp2).normalize());
                        } else {
                            handle.quaternion.copy(figure.joints[p.to === 'handR' ? 'wristR' : 'wristL'].getWorldQuaternion(new THREE.Quaternion()));
                            handle.rotateZ(Math.PI / 2);
                        }
                    }
                });
            } else if (p.type === 'box') {
                box(props, p.size, p.pos, mat(p.color ?? 'pad', p.color === 'frame' ? PROP.frame : PROP.pad, { metalness: 0.05, roughness: 0.7 }), p.rot);
            } else if (p.type === 'bar') {
                const b = cyl(props, 0.018, p.length ?? 1.2, mat('chrome', PROP.chrome));
                b.position.set(...p.pos);
                b.rotation.set(...(p.axis === 'z' ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2]));
                for (const post of p.posts ?? []) {
                    const h = post[1];
                    box(props, [0.05, h, 0.05], [post[0], h / 2, post[2]], mat('frame', PROP.frame));
                }
            } else if (p.type === 'mat') {
                box(props, [0.7, 0.015, 1.9], [p.pos?.[0] ?? 0, 0.008, p.pos?.[2] ?? 0], mat('mat', PROP.mat, { metalness: 0, roughness: 0.9 }));
            } else if (p.type === 'goblet') {
                const d = dumbbell('x');
                d.rotation.set(0, 0, Math.PI / 2);
                props.add(d);
                dynamic.push(() => {
                    attachPoint('hands', d.position);
                    d.position.y -= 0.02;
                });
            } else if (p.type === 'anklePad') {
                const pad = cyl(props, 0.05, 0.34, mat('pad', PROP.pad, { metalness: 0.05, roughness: 0.7 }));
                pad.rotation.z = Math.PI / 2;
                dynamic.push(() => {
                    anklePoint('L', tmp);
                    anklePoint('R', tmp2);
                    pad.position.copy(tmp).add(tmp2).multiplyScalar(0.5);
                    const off = new THREE.Vector3(0, p.offset?.[1] ?? 0.06, p.offset?.[2] ?? 0.0).applyQuaternion(figure.joints.ankleL.getWorldQuaternion(new THREE.Quaternion()));
                    pad.position.add(off);
                });
            } else if (p.type === 'footPlate') {
                const plate = box(props, [0.6, 0.5, 0.05], [0, 0, 0], mat('frame', PROP.frame));
                dynamic.push(() => {
                    const a = figure.joints.ankleL;
                    a.localToWorld(tmp.set(0, -0.075, 0.06));
                    figure.joints.ankleR.localToWorld(tmp2.set(0, -0.075, 0.06));
                    plate.position.copy(tmp).add(tmp2).multiplyScalar(0.5);
                    plate.quaternion.copy(a.getWorldQuaternion(new THREE.Quaternion()));
                    plate.rotateX(Math.PI / 2);
                    plate.translateZ(-0.03);
                });
            } else if (p.type === 'wheel') {
                const w = cyl(props, 0.1, 0.05, mat('plate', PROP.plate));
                w.rotation.z = Math.PI / 2;
                dynamic.push(() => attachPoint('hands', w.position));
            }
        }
    }

    function applyPose(pose) {
        const { joints, root } = figure;
        root.position.set(...pose.root.pos);
        root.rotation.set(pose.root.rot[0] * DEG, pose.root.rot[1] * DEG, pose.root.rot[2] * DEG, 'YXZ');
        for (const [name, [x, y, z]] of Object.entries(pose.j)) {
            const g = joints[name];
            if (!g) continue;
            g.rotation.set(x * DEG, y * DEG, z * DEG, SHOULDER_LIKE.has(name) ? 'YXZ' : 'XYZ');
            g.position.copy(g.userData.rest);
            const off = pose.o?.[name];
            if (off) g.position.add(tmp.set(off[0], off[1], off[2]));
        }
        root.updateMatrixWorld(true);
        const anchor = current?.anchor ?? 'feet';
        if (anchor === 'feet' || anchor === 'ground') {
            let minY = Infinity;
            const sum = new THREE.Vector3();
            const feet = current.anchorFoot ? [current.anchorFoot] : ['L', 'R'];
            for (const side of feet) {
                const a = joints[`ankle${side}`];
                for (const p of [figure.footPoints[side].heel, figure.footPoints[side].toe]) {
                    a.localToWorld(tmp.set(...p));
                    minY = Math.min(minY, tmp.y);
                }
                a.localToWorld(tmp.set(0, 0, 0));
                sum.add(tmp);
            }
            root.position.y += -minY + (current.floorY ?? 0);
            if (anchor === 'feet') {
                sum.multiplyScalar(1 / feet.length);
                const [ax, az] = current.feetAt ?? [0, 0];
                root.position.x += ax - sum.x;
                root.position.z += az - sum.z;
            }
        } else if (anchor === 'hands') {
            attachPoint('hands', tmp);
            const [hx, hy, hz] = current.handsAt;
            root.position.x += hx - tmp.x;
            root.position.y += hy - tmp.y;
            root.position.z += hz - tmp.z;
        }
        root.updateMatrixWorld(true);
        for (const f of dynamic) f();
    }

    function resize() {
        const w = canvas.clientWidth || 300;
        const h = canvas.clientHeight || 300;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
    }

    function frame(now) {
        raf = requestAnimationFrame(frame);
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        if (!visible) return;
        if (current && playing) phase = (phase + (dt * speed) / (current.duration ?? 3.2)) % 1;
        if (current) applyPose(poseAt(current, phase));
        controls.update();
        renderer.render(scene, camera);
        onFrame?.(phase);
    }

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();
    raf = requestAnimationFrame(frame);

    const io = new IntersectionObserver(([e]) => {
        visible = e.isIntersecting;
    });
    io.observe(canvas);

    function setView(view = 'diag') {
        const dist = current?.camDist ?? 3.9;
        const ty = current?.camY ?? 0.9;
        const dirs = { front: [0, 0.12, 1], side: [1, 0.12, 0], back: [0, 0.12, -1], diag: [0.62, 0.22, 0.76] };
        const d = new THREE.Vector3(...(dirs[view] ?? dirs.diag)).normalize().multiplyScalar(dist);
        controls.target.set(current?.camX ?? 0, ty, current?.camZ ?? 0);
        camera.position.copy(controls.target).add(d);
        controls.update();
    }

    return {
        setAnimation(anim, { primary = [], secondary = [] } = {}) {
            current = anim;
            phase = 0;
            buildProps(anim);
            figure.setHighlight(primary, secondary);
            figure.setGrip(anim.grip ?? 1);
            applyPose(poseAt(anim, 0));
            setView(anim.view ?? 'diag');
        },
        setPhase(p) {
            phase = p;
        },
        setPlaying(v) {
            playing = v;
        },
        setSpeed(v) {
            speed = v;
        },
        setAutoRotate(v) {
            controls.autoRotate = v;
        },
        setView,
        ready: figure.ready,
        /** Encuadre manual (pruebas y capturas): objetivo y posición de la cámara. */
        lookAt(target, from) {
            controls.target.set(...target);
            camera.position.set(...from);
            controls.update();
        },
        renderNow() {
            if (current) applyPose(poseAt(current, phase));
            controls.update();
            renderer.render(scene, camera);
        },
        dispose() {
            cancelAnimationFrame(raf);
            ro.disconnect();
            io.disconnect();
            controls.dispose();
            figure.dispose();
            scene.traverse((o) => {
                if (o.isMesh) o.geometry.dispose();
            });
            for (const m of Object.values(mats)) m.dispose();
            renderer.dispose();
        }
    };
}
