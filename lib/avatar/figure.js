// Figura 3D para demostrar ejercicios: un cuerpo humano realista (malla de
// MakeHuman, CC0, preparada con scripts/avatar/bake.py) con un esqueleto de
// 17 articulaciones. Los músculos se resaltan en el propio cuerpo con un
// shader: rojo los principales y tono suave los secundarios.
//
// Convenciones: Y hacia arriba, la figura mira hacia +Z y su lado izquierdo
// está en +X. Unidades en metros (≈1,80 m de altura). En reposo los brazos
// cuelgan con las palmas hacia el cuerpo y las piernas están rectas.

import * as THREE from 'three';
import { BODY_META } from './body-meta.js';
import { parseBody } from './body-format.js';

export const MUSCLE_KEYS = BODY_META.muscles;
export const BODY_URL = '/avatar/body.bin';

const COLORS = {
    skin: 0xe4e6ea,
    shorts: 0x45484e,
    hair: 0x55585f,
    primary: 0xdc3a22,
    secondary: 0xf0a08a,
    eye: 0xf4f4f2,
    iris: 0x3b3430
};

let bodyPromise = null;
/** Descarga (una sola vez) y decodifica la malla del cuerpo. */
export function loadBody(url = BODY_URL) {
    bodyPromise ??= fetch(url)
        .then((r) => {
            if (!r.ok) throw new Error(`No se pudo cargar el avatar (${r.status})`);
            return r.arrayBuffer();
        })
        .then(parseBody)
        .catch((e) => {
            bodyPromise = null;
            throw e;
        });
    return bodyPromise;
}

function buildGeometry(body) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(body.position, 3));
    g.setIndex(new THREE.BufferAttribute(body.index, 1));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(body.skinIndex, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(body.skinWeight, 4));
    g.setAttribute('muscle', new THREE.BufferAttribute(body.muscle, 4));
    g.setAttribute('paint', new THREE.BufferAttribute(body.paint, 3, true));
    g.morphAttributes.position = [new THREE.BufferAttribute(body.fist, 3)];
    g.morphTargetsRelative = true;
    g.computeVertexNormals();
    return g;
}

function bodyMaterial(levels) {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.58, metalness: 0.0 });
    m.onBeforeCompile = (shader) => {
        shader.uniforms.uLevel = { value: levels };
        shader.uniforms.uSkin = { value: new THREE.Color(COLORS.skin) };
        shader.uniforms.uShorts = { value: new THREE.Color(COLORS.shorts) };
        shader.uniforms.uHair = { value: new THREE.Color(COLORS.hair) };
        shader.uniforms.uPrimary = { value: new THREE.Color(COLORS.primary) };
        shader.uniforms.uSecondary = { value: new THREE.Color(COLORS.secondary) };
        shader.vertexShader = shader.vertexShader
            .replace(
                '#include <common>',
                `#include <common>
attribute vec4 muscle;
attribute vec3 paint;
uniform float uLevel[${MUSCLE_KEYS.length}];
varying float vPrim;
varying float vSec;
varying vec3 vPaint;`
            )
            .replace(
                '#include <begin_vertex>',
                `#include <begin_vertex>
float lA = uLevel[int(muscle.x)];
float lB = uLevel[int(muscle.z)];
float wA = muscle.y / 255.0;
float wB = muscle.w / 255.0;
vPrim = clamp(step(1.5, lA) * wA + step(1.5, lB) * wB, 0.0, 1.0);
vSec = clamp(step(0.5, lA) * step(lA, 1.5) * wA + step(0.5, lB) * step(lB, 1.5) * wB, 0.0, 1.0);
vPaint = paint;`
            );
        shader.fragmentShader = shader.fragmentShader
            .replace(
                '#include <common>',
                `#include <common>
uniform vec3 uSkin;
uniform vec3 uShorts;
uniform vec3 uHair;
uniform vec3 uPrimary;
uniform vec3 uSecondary;
varying float vPrim;
varying float vSec;
varying vec3 vPaint;`
            )
            .replace(
                '#include <color_fragment>',
                `#include <color_fragment>
vec3 base = mix(mix(uSkin, uShorts, vPaint.x), uHair, vPaint.y);
vec3 tinted = mix(base, uSecondary, vSec * 0.85);
tinted = mix(tinted, uPrimary, vPrim * 0.92);
diffuseColor.rgb *= tinted * mix(1.0, vPaint.z, 0.9 - 0.6 * vPaint.x);`
            )
            .replace(
                '#include <emissivemap_fragment>',
                `#include <emissivemap_fragment>
totalEmissiveRadiance += uPrimary * vPrim * 0.12;`
            );
    };
    m.customProgramCacheKey = () => 'exercise-body-v1';
    return m;
}

/**
 * Crea la figura. Devuelve { root, joints, setHighlight, setGrip, ready, handOffset, footPoints, dispose }.
 * joints: mapa nombre → THREE.Bone (pelvis, spine, chest, neck, head,
 * shoulderL/R, elbowL/R, wristL/R, hipL/R, kneeL/R, ankleL/R). El esqueleto
 * existe desde el primer momento; la malla se añade cuando termina de cargar.
 */
export function createFigure({ onReady, onError } = {}) {
    const root = new THREE.Group();
    root.name = 'figure';
    const joints = {};
    const rest = BODY_META.rest;
    for (const name of BODY_META.joints) {
        const b = new THREE.Bone();
        b.name = name;
        const parent = BODY_META.parent[name];
        const p = rest[name];
        const pp = parent ? rest[parent] : [0, 0, 0];
        b.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2]);
        b.userData.rest = b.position.clone();
        (parent ? joints[parent] : root).add(b);
        joints[name] = b;
    }

    const levels = new Array(MUSCLE_KEYS.length).fill(0);
    const disposables = [];
    let mesh = null;
    let grip = 1;
    let disposed = false;

    // Ojos: esferas unidas a la cabeza
    const eyeGeo = new THREE.SphereGeometry(1, 20, 14);
    const eyeMat = new THREE.MeshStandardMaterial({ color: COLORS.eye, roughness: 0.3 });
    const irisMat = new THREE.MeshStandardMaterial({ color: COLORS.iris, roughness: 0.4 });
    disposables.push(eyeGeo, eyeMat, irisMat);
    for (const side of ['L', 'R']) {
        const { center, radius } = BODY_META.eyes[side];
        const h = rest.head;
        const eye = new THREE.Mesh(eyeGeo, eyeMat);
        eye.position.set(center[0] - h[0], center[1] - h[1], center[2] - h[2]);
        eye.scale.setScalar(radius * 0.92);
        const iris = new THREE.Mesh(eyeGeo, irisMat);
        iris.position.set(0, 0, 0.62);
        iris.scale.set(0.45, 0.45, 0.42);
        eye.add(iris);
        joints.head.add(eye);
    }

    const ready = loadBody()
        .then((body) => {
            if (disposed) return;
            const geometry = buildGeometry(body);
            const material = bodyMaterial(levels);
            disposables.push(geometry, material);
            mesh = new THREE.SkinnedMesh(geometry, material);
            mesh.name = 'body';
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.frustumCulled = false;
            mesh.morphTargetInfluences = [grip];
            root.add(mesh);
            // Vincular en la pose de reposo
            const saved = [root.position.clone(), root.quaternion.clone()];
            const savedRot = Object.values(joints).map((j) => [j.quaternion.clone(), j.position.clone()]);
            root.position.set(0, 0, 0);
            root.quaternion.identity();
            for (const j of Object.values(joints)) {
                j.quaternion.identity();
                j.position.copy(j.userData.rest);
            }
            root.updateMatrixWorld(true);
            mesh.bind(new THREE.Skeleton(BODY_META.joints.map((n) => joints[n])), new THREE.Matrix4());
            root.position.copy(saved[0]);
            root.quaternion.copy(saved[1]);
            Object.values(joints).forEach((j, i) => {
                j.quaternion.copy(savedRot[i][0]);
                j.position.copy(savedRot[i][1]);
            });
            root.updateMatrixWorld(true);
            onReady?.();
        })
        .catch((e) => onError?.(e));

    function setHighlight(primary = [], secondary = []) {
        MUSCLE_KEYS.forEach((k, i) => {
            levels[i] = primary.includes(k) ? 2 : secondary.includes(k) ? 1 : 0;
        });
    }

    return {
        root,
        joints,
        ready,
        handOffset: BODY_META.handGrip,
        footPoints: BODY_META.foot,
        setHighlight,
        setGrip(v) {
            grip = v;
            if (mesh) mesh.morphTargetInfluences[0] = v;
        },
        dispose() {
            disposed = true;
            for (const d of disposables) d.dispose();
        }
    };
}
