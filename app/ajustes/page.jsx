'use client';

import { useRef, useState } from 'react';
import { Download, Monitor, Moon, Sparkles, Star, Sun, Trash2, Upload, RotateCcw } from 'lucide-react';
import { useTheme } from '../../lib/theme.js';
import { getState, replaceState, resetState, useAppState } from '../../lib/store.js';
import { deleteCustomFood, migrate, setProfile, targetsOn, updateSettings, validateProfile, weightOn } from '../../lib/state.js';
import { calcTargets } from '../../lib/nutrition.js';
import { ageFromBirthDate, todayISO } from '../../lib/dates.js';
import { generateDemoState } from '../../lib/demo.js';
import { useApp, useCommit } from '../../components/app-context.jsx';
import { PageHeader } from '../../components/app-shell.jsx';
import { ActivityFields, GoalFields, PersonalFields } from '../../components/profile-fields.jsx';
import { TargetsSummary } from '../../components/targets-summary.jsx';
import { AccountCard } from '../../components/account/account-card.jsx';
import { useSyncStatus } from '../../lib/sync-client.js';
import { Alert, Badge, Button, Card, Field, NumberInput, SectionTitle, Segmented, Sheet, fmt, useConfirm, useToast } from '../../components/ui.jsx';

export default function SettingsPage() {
    const state = useAppState();
    const { ai } = useApp();
    const commit = useCommit();
    const confirm = useConfirm();
    const toast = useToast();
    const [profileOpen, setProfileOpen] = useState(false);
    const [targetsOpen, setTargetsOpen] = useState(false);
    const fileRef = useRef(null);
    const sync = useSyncStatus();
    const cloudNote = sync.user ? ' El cambio también se aplicará en tu cuenta y en tus otros dispositivos.' : '';
    const targets = targetsOn(state, todayISO());

    const exportData = () => {
        const blob = new Blob([JSON.stringify(getState(), null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `nutrifit-copia-${todayISO()}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        toast('Copia de seguridad descargada');
    };

    const importData = async (file) => {
        if (!file) return;
        try {
            const data = migrate(JSON.parse(await file.text()));
            const ok = await confirm({
                title: 'Restaurar copia de seguridad',
                message: `Se sustituirán tus datos actuales por los de la copia (${data.meals.length} alimentos, ${data.workouts.length} entrenamientos, ${data.weights.length} pesos).${cloudNote}`,
                confirmLabel: 'Restaurar',
                danger: true
            });
            if (ok) {
                replaceState(data);
                toast('Datos restaurados');
            }
        } catch (e) {
            toast(e.errors?.[0] ?? 'El archivo no es una copia de seguridad válida.', 'bad');
        } finally {
            if (fileRef.current) fileRef.current.value = '';
        }
    };

    return (
        <>
            <PageHeader title="Ajustes" hideSettings />
            <div className="grid gap-4">
                <AccountCard />

                <AppearanceCard />

                <Card>
                    <SectionTitle action={<Button variant="secondary" size="sm" onClick={() => setProfileOpen(true)}>Editar</Button>}>Perfil</SectionTitle>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                        <Item k="Nombre" v={state.profile.name || '—'} />
                        <Item k="Edad" v={`${ageFromBirthDate(state.profile.birthDate)} años`} />
                        <Item k="Altura" v={`${state.profile.heightCm} cm`} />
                        <Item k="Sexo" v={state.profile.sex === 'female' ? 'Mujer' : 'Hombre'} />
                    </dl>
                </Card>

                <Card>
                    <SectionTitle action={<Button variant="secondary" size="sm" onClick={() => setTargetsOpen(true)}>Personalizar</Button>}>
                        Objetivos diarios {targets?.custom && <Badge tone="primary">Personalizados</Badge>}
                    </SectionTitle>
                    <TargetsSummary targets={targets} />
                    <label className="mt-4 flex items-start gap-3 text-sm">
                        <input
                            type="checkbox"
                            className="mt-0.5 h-5 w-5 accent-[var(--primary)]"
                            checked={state.settings.addExerciseCalories}
                            onChange={(e) => commit((s) => updateSettings(s, { addExerciseCalories: e.target.checked }), 'Ajuste guardado')}
                        />
                        <span>
                            <span className="font-medium">Sumar las calorías del ejercicio al objetivo del día</span>
                            <span className="block text-xs text-muted">Desactivado por defecto: tu nivel de actividad ya incluye el ejercicio habitual. Actívalo si elegiste «Sedentario» o «Ligero» y registras todo tu ejercicio.</span>
                        </span>
                    </label>
                </Card>

                <Card>
                    <SectionTitle>Inteligencia artificial</SectionTitle>
                    {ai.loading ? (
                        <p className="text-sm text-muted">Comprobando…</p>
                    ) : ai.configured ? (
                        <Alert tone="good" title="Activa">
                            Reconocimiento de alimentos y análisis del entrenamiento disponibles (modelo <code>{ai.model}</code>).
                        </Alert>
                    ) : (
                        <Alert tone="warn" title="No configurada">
                            Añade la variable de entorno <code>GEMINI_API_KEY</code> (gratis con límite diario) o <code>ANTHROPIC_API_KEY</code> en el servidor para activar el reconocimiento de alimentos por foto y el análisis con IA. El resto de la aplicación funciona sin ella.
                        </Alert>
                    )}
                </Card>

                <Card>
                    <SectionTitle>Mis alimentos</SectionTitle>
                    {state.customFoods.length ? (
                        <ul className="divide-y divide-border">
                            {state.customFoods.map((f) => (
                                <li key={f.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                                    <span className="flex min-w-0 items-center gap-2">
                                        <Star className="h-4 w-4 shrink-0 text-warn" aria-hidden />
                                        <span className="min-w-0">
                                            <span className="block truncate font-medium">{f.name}</span>
                                            <span className="block text-xs text-muted">
                                                {fmt(f.per100.kcal)} kcal/100 g · porción {fmt(f.serving.grams)} g
                                            </span>
                                        </span>
                                    </span>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        aria-label={`Eliminar ${f.name}`}
                                        onClick={async () => {
                                            if (await confirm({ title: 'Eliminar alimento', message: `¿Eliminar «${f.name}» de tus alimentos? Los registros ya guardados no cambian.`, confirmLabel: 'Eliminar', danger: true })) {
                                                commit((s) => deleteCustomFood(s, f.id), 'Alimento eliminado');
                                            }
                                        }}
                                    >
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="text-sm text-muted">Al añadir un alimento manual puedes guardarlo aquí para reutilizarlo.</p>
                    )}
                </Card>

                <Card>
                    <SectionTitle>Tus datos</SectionTitle>
                    <p className="mb-3 text-sm text-muted">
                        {sync.user ? 'Tus datos se guardan en este dispositivo y en tu cuenta' : 'Todo se guarda en este navegador'} ({plural(state.meals.length, 'alimento', 'alimentos')}, {plural(state.workouts.length, 'entrenamiento', 'entrenamientos')}, {plural(state.weights.length, 'registro de peso', 'registros de peso')}).{' '}
                        {sync.user ? 'Puedes descargar también una copia en un archivo.' : 'Descarga copias de seguridad con regularidad o crea una cuenta: si borras los datos del navegador se perderán.'}
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2">
                        <Button variant="outline" onClick={exportData}>
                            <Download className="h-4 w-4" aria-hidden /> Descargar copia
                        </Button>
                        <Button variant="outline" onClick={() => fileRef.current?.click()}>
                            <Upload className="h-4 w-4" aria-hidden /> Restaurar copia
                        </Button>
                        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => importData(e.target.files?.[0])} data-testid="import-input" />
                        <Button
                            variant="outline"
                            onClick={async () => {
                                if (await confirm({ title: 'Cargar datos de ejemplo', message: `Se sustituirán tus datos actuales por 5 semanas de datos de ejemplo. Descarga antes una copia si quieres conservarlos.${cloudNote}`, confirmLabel: 'Cargar ejemplo', danger: true })) {
                                    replaceState(generateDemoState());
                                    toast('Datos de ejemplo cargados');
                                }
                            }}
                        >
                            <Sparkles className="h-4 w-4" aria-hidden /> Datos de ejemplo
                        </Button>
                        <Button
                            variant="danger-ghost"
                            onClick={async () => {
                                if (await confirm({ title: 'Borrar todos los datos', message: sync.user ? 'Se eliminarán tu perfil y todos tus registros, en este dispositivo y en tu cuenta. Esta acción no se puede deshacer.' : 'Se eliminarán tu perfil y todos tus registros de este dispositivo. Esta acción no se puede deshacer.', confirmLabel: 'Borrar todo', danger: true })) {
                                    resetState();
                                }
                            }}
                        >
                            <RotateCcw className="h-4 w-4" aria-hidden /> Borrar todo
                        </Button>
                    </div>
                </Card>

                <p className="px-2 text-center text-xs text-muted">
                    NutriFit ofrece estimaciones orientativas basadas en fórmulas y tablas de composición estándar. No sustituye el consejo de un médico o dietista-nutricionista.
                </p>
            </div>

            <ProfileSheet open={profileOpen} onClose={() => setProfileOpen(false)} state={state} />
            <CustomTargetsSheet open={targetsOpen} onClose={() => setTargetsOpen(false)} state={state} />
        </>
    );
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function Item({ k, v }) {
    return (
        <div>
            <dt className="text-xs text-muted">{k}</dt>
            <dd className="font-medium">{v}</dd>
        </div>
    );
}

function ProfileSheet({ open, onClose, state }) {
    const commit = useCommit();
    const [form, setForm] = useState(null);
    const [lastOpen, setLastOpen] = useState(false);
    if (open && !lastOpen) {
        setLastOpen(true);
        setForm({ ...state.profile, heightCm: String(state.profile.heightCm) });
    }
    if (!open && lastOpen) setLastOpen(false);
    if (!open || !form) return null;
    const errors = validateProfile(form);
    const valid = Object.keys(errors).length === 0;
    return (
        <Sheet
            open={open}
            onClose={onClose}
            title="Editar perfil"
            footer={
                <Button className="w-full" size="lg" disabled={!valid} onClick={() => commit((s) => setProfile(s, form), 'Perfil actualizado') && onClose()}>
                    Guardar
                </Button>
            }
        >
            <div className="grid gap-6">
                <PersonalFields value={form} onChange={setForm} errors={errors} showWeight={false} />
                <ActivityFields value={form} onChange={setForm} error={errors.activity} />
                <GoalFields value={form} onChange={setForm} error={errors.goal} />
                <p className="text-xs text-muted">Para cambiar tu peso, regístralo en Progreso → Peso: los objetivos se recalculan con el peso más reciente.</p>
            </div>
        </Sheet>
    );
}

function CustomTargetsSheet({ open, onClose, state }) {
    const commit = useCommit();
    const p = state.profile;
    const calc = calcTargets({ ...p, weightKg: weightOn(state), age: ageFromBirthDate(p.birthDate) });
    const [form, setForm] = useState({});
    const [lastOpen, setLastOpen] = useState(false);
    if (open && !lastOpen) {
        setLastOpen(true);
        const c = state.settings.customTargets ?? {};
        setForm({
            calories: String(c.calories ?? ''),
            proteinG: String(c.proteinG ?? ''),
            carbsG: String(c.carbsG ?? ''),
            fatG: String(c.fatG ?? ''),
            waterMl: String(c.waterMl ?? '')
        });
    }
    if (!open && lastOpen) setLastOpen(false);
    const nums = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v === '' ? null : Number(v)]));
    const errs = [];
    if (nums.calories != null && !(nums.calories >= 800 && nums.calories <= 8000)) errs.push('Las calorías deben estar entre 800 y 8000.');
    for (const k of ['proteinG', 'carbsG', 'fatG']) if (nums[k] != null && !(nums[k] >= 0 && nums[k] <= 1000)) errs.push('Los macronutrientes deben estar entre 0 y 1000 g.');
    if (nums.waterMl != null && !(nums.waterMl >= 500 && nums.waterMl <= 10000)) errs.push('El agua debe estar entre 500 y 10000 ml.');
    const macroKcal = (nums.proteinG ?? calc?.proteinG ?? 0) * 4 + (nums.carbsG ?? calc?.carbsG ?? 0) * 4 + (nums.fatG ?? calc?.fatG ?? 0) * 9;
    const kcal = nums.calories ?? calc?.calories ?? 0;
    const save = () => {
        const custom = Object.fromEntries(Object.entries(nums).filter(([, v]) => v != null && v > 0));
        commit((s) => updateSettings(s, { customTargets: Object.keys(custom).length ? custom : null, adaptive: null }), 'Objetivos guardados') && onClose();
    };
    return (
        <Sheet
            open={open}
            onClose={onClose}
            title="Objetivos personalizados"
            footer={
                <div className="flex gap-2">
                    <Button variant="outline" onClick={() => commit((s) => updateSettings(s, { customTargets: null, adaptive: null }), 'Objetivos recalculados automáticamente') && onClose()}>
                        Restablecer
                    </Button>
                    <Button className="flex-1" disabled={errs.length > 0} onClick={save}>
                        Guardar
                    </Button>
                </div>
            }
        >
            <div className="grid gap-4">
                <p className="text-sm text-muted">Deja un campo vacío para usar el valor calculado. Útil si sigues las pautas de un profesional.</p>
                {[
                    ['calories', 'Calorías (kcal)', calc?.calories],
                    ['proteinG', 'Proteína (g)', calc?.proteinG],
                    ['carbsG', 'Carbohidratos (g)', calc?.carbsG],
                    ['fatG', 'Grasa (g)', calc?.fatG],
                    ['waterMl', 'Agua (ml)', calc?.waterMl]
                ].map(([k, l, ph]) => (
                    <Field key={k} label={l} id={`ct-${k}`}>
                        <NumberInput id={`ct-${k}`} value={form[k]} onChange={(v) => setForm((f) => ({ ...f, [k]: v }))} placeholder={`Calculado: ${fmt(ph)}`} decimals={false} />
                    </Field>
                ))}
                {Math.abs(macroKcal - kcal) > kcal * 0.08 && (
                    <Alert tone="warn">
                        Los macronutrientes suman {fmt(macroKcal)} kcal, pero el objetivo es {fmt(kcal)} kcal. Ajusta los valores para que sean coherentes.
                    </Alert>
                )}
                {errs.length > 0 && <Alert tone="bad">{errs[0]}</Alert>}
            </div>
        </Sheet>
    );
}

function AppearanceCard() {
    const [theme, setTheme] = useTheme();
    return (
        <Card>
            <SectionTitle>Apariencia</SectionTitle>
            <Segmented
                label="Tema de la app"
                value={theme}
                onChange={setTheme}
                options={[
                    { value: 'system', label: 'Automático', icon: <Monitor className="h-4 w-4" aria-hidden /> },
                    { value: 'light', label: 'Claro', icon: <Sun className="h-4 w-4" aria-hidden /> },
                    { value: 'dark', label: 'Oscuro', icon: <Moon className="h-4 w-4" aria-hidden /> }
                ]}
            />
            <p className="mt-2 text-xs text-muted">«Automático» sigue el modo claro u oscuro de tu móvil u ordenador. Se guarda en este dispositivo.</p>
        </Card>
    );
}
