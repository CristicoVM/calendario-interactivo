import { describe, expect, it } from 'vitest';
import { ANIMATIONS } from '../../lib/avatar/animations.js';
import { MUSCLE_KEYS } from '../../lib/avatar/figure.js';
import { JOINTS, expandPose, poseAt, repProgress } from '../../lib/avatar/pose.js';
import { GUIDE, getGuide, prescription, variantsOf } from '../../lib/exercise-guide.js';
import { DAYS, PLACES, recommendWorkout, recommendationToWorkout } from '../../lib/recommend.js';
import { EXERCISES, MUSCLES } from '../../lib/training.js';
import { addDays } from '../../lib/dates.js';

const TODAY = '2026-12-09';
const strength = (date, exercises) => ({ id: `w-${date}-${Math.random()}`, date, type: 'strength', durationMin: 60, rpe: 8, exercises });
const ex = (id, n = 4, kg = 50) => {
    const g = getGuide(id);
    return { exerciseId: id, name: g.name, muscle: g.muscle, sets: Array.from({ length: n }, () => ({ reps: 8, weightKg: kg })) };
};

describe('biblioteca de ejercicios', () => {
    it('ids únicos y datos completos', () => {
        const ids = GUIDE.map((g) => g.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(GUIDE.length).toBeGreaterThanOrEqual(50);
        for (const g of GUIDE) {
            expect(MUSCLES[g.muscle], g.id).toBeTruthy();
            expect(ANIMATIONS[g.anim], `${g.id} → ${g.anim}`).toBeTruthy();
            expect(g.steps.length, g.id).toBeGreaterThanOrEqual(3);
            expect(g.tips.length, g.id).toBeGreaterThanOrEqual(2);
            expect(g.mistakes.length, g.id).toBeGreaterThanOrEqual(1);
            expect(g.setup, g.id).toBeTruthy();
            for (const m of [...g.primary, ...g.secondary]) expect(MUSCLE_KEYS, `${g.id}: ${m}`).toContain(m);
        }
    });

    it('conserva los ids antiguos usados en entrenos guardados', () => {
        for (const id of ['press-banca', 'sentadilla', 'remo-barra', 'dominadas', 'peso-muerto']) expect(getGuide(id)).toBeTruthy();
        expect(EXERCISES.length).toBe(GUIDE.length);
    });

    it('variantes: misma familia, la propia primero', () => {
        const v = variantsOf('elevaciones-laterales');
        expect(v[0].id).toBe('elevaciones-laterales');
        expect(v.map((x) => x.id)).toContain('elevaciones-laterales-polea');
        expect(new Set(v.map((x) => x.family)).size).toBe(1);
    });

    it('katana: polea a la altura de la cadera', () => {
        expect(getGuide('extension-katana').setup.toLowerCase()).toContain('cadera');
    });

    it('prescripción según objetivo', () => {
        const p = prescription(getGuide('sentadilla'), 'gain');
        expect(p.sets).toBeGreaterThanOrEqual(3);
        expect(p.reps).toBeTruthy();
    });
});

describe('poses del avatar', () => {
    it('todas las animaciones se expanden y son interpolables', () => {
        for (const [key, anim] of Object.entries(ANIMATIONS)) {
            for (const phase of [0, 0.3, 0.6, 0.99]) {
                const p = poseAt(anim, phase);
                for (const j of Object.keys(p.j)) expect(JOINTS, `${key}: ${j}`).toContain(j);
                for (const v of Object.values(p.j)) for (const n of v) expect(Number.isFinite(n), key).toBe(true);
            }
        }
    });

    it('espejo del lado derecho', () => {
        const p = expandPose({ j: { shoulder: [10, 20, 30] } });
        expect(p.j.shoulderL).toEqual([10, 20, 30]);
        expect(p.j.shoulderR).toEqual([10, -20, -30]);
    });

    it('repProgress recorre 0 → 1 → 0', () => {
        expect(repProgress(0)).toBeCloseTo(0);
        expect(repProgress(0.4)).toBeCloseTo(1);
        expect(repProgress(0.999)).toBeLessThan(0.05);
    });
});

describe('recomendador', () => {
    it('sin historial propone cuerpo completo con ejercicios válidos', () => {
        const r = recommendWorkout([], TODAY, {});
        expect(r.dayId).toBe('full');
        expect(r.items.length).toBeGreaterThanOrEqual(4);
        expect(new Set(r.items.map((i) => i.exercise.family)).size).toBe(r.items.length);
    });

    it('tras empuje y pierna recientes propone tirón', () => {
        const ws = [];
        for (let k = 0; k < 4; k++) {
            ws.push(strength(addDays(TODAY, -2 - k * 7), [ex('press-banca'), ex('press-militar')]));
            ws.push(strength(addDays(TODAY, -1 - k * 7), [ex('sentadilla'), ex('prensa')]));
        }
        const r = recommendWorkout(ws, TODAY, {});
        expect(r.dayId).toBe('pull');
        expect(r.reason).toBeTruthy();
    });

    it('respeta el material disponible', () => {
        for (const place of PLACES) {
            const r = recommendWorkout([], TODAY, { place: place.id });
            for (const i of r.items) {
                const ok = place.equipment.includes(i.exercise.equipment) || (place.id === 'bodyweight' && i.exercise.bodyweightOk) || (place.id === 'dumbbells' && i.exercise.equipment === 'Peso corporal');
                expect(ok, `${place.id}: ${i.exercise.id}`).toBe(true);
            }
        }
    });

    it('se puede forzar el día y convertir en plantilla', () => {
        for (const day of Object.keys(DAYS)) {
            const r = recommendWorkout([strength(addDays(TODAY, -3), [ex('press-banca', 3, 72.5)])], TODAY, { day });
            expect(r.dayId).toBe(day);
            const w = recommendationToWorkout(r);
            expect(w.type).toBe('strength');
            expect(w.exercises.length).toBe(r.items.length);
            for (const e of w.exercises) expect(e.sets.every((s) => s.done === false && s.reps > 0)).toBe(true);
            const bench = w.exercises.find((e) => e.exerciseId === 'press-banca');
            if (bench) expect(bench.sets[0].weightKg).toBe(72.5);
        }
    });
});
