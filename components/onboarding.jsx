'use client';

import { useMemo, useState } from 'react';
import { ArrowLeft, Camera, ChartLine, Dumbbell, LogIn, Sparkles, Utensils } from 'lucide-react';
import { calcTargets } from '../lib/nutrition.js';
import { ageFromBirthDate } from '../lib/dates.js';
import { setProfile, validateProfile } from '../lib/state.js';
import { replaceState, update } from '../lib/store.js';
import { generateDemoState } from '../lib/demo.js';
import { Button, cx, useToast } from './ui.jsx';
import { AccountSheet } from './account/account-sheet.jsx';
import { getState } from '../lib/store.js';
import { useSyncStatus } from '../lib/sync-client.js';
import { ActivityFields, GoalFields, PersonalFields } from './profile-fields.jsx';
import { TargetsSummary } from './targets-summary.jsx';

const STEPS = ['Bienvenida', 'Sobre ti', 'Actividad', 'Objetivo', 'Resumen'];
const STEP_FIELDS = [[], ['sex', 'birthDate', 'heightCm', 'weightKg'], ['activity'], ['goal'], []];

export function Onboarding() {
    const [step, setStep] = useState(0);
    const [form, setForm] = useState({ name: '', sex: '', birthDate: '', heightCm: '', weightKg: '', activity: '', goal: '', rateKgPerWeek: 0.5 });
    const [showErrors, setShowErrors] = useState(false);
    const [loginOpen, setLoginOpen] = useState(false);
    const sync = useSyncStatus();
    const toast = useToast();

    const errors = useMemo(() => validateProfile(form), [form]);
    const stepErrors = STEP_FIELDS[step].filter((k) => errors[k]);
    const targets = useMemo(() => {
        if (Object.keys(errors).length) return null;
        return calcTargets({ ...form, heightCm: Number(form.heightCm), weightKg: Number(form.weightKg), age: ageFromBirthDate(form.birthDate) });
    }, [form, errors]);

    const next = () => {
        if (stepErrors.length) {
            setShowErrors(true);
            return;
        }
        setShowErrors(false);
        setStep((s) => s + 1);
    };

    const finish = () => update((s) => setProfile(s, form, Number(form.weightKg)));

    if (step === 0) {
        return (
            <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-10">
                <div className="mb-6 grid h-14 w-14 place-items-center rounded-2xl bg-primary text-primary-fg">
                    <Utensils className="h-7 w-7" aria-hidden />
                </div>
                <h1 className="text-3xl font-bold tracking-tight">Bienvenido a NutriFit</h1>
                <p className="mt-2 text-muted">Tu diario de nutrición y entrenamiento, con objetivos calculados para ti.</p>
                <ul className="mt-8 grid gap-4">
                    {[
                        [Camera, 'Registra comidas con una foto', 'La IA identifica los alimentos y estima cantidades; tú revisas antes de guardar.'],
                        [Dumbbell, 'Anota tus entrenamientos', 'Series, cargas, cardio y deportes, con gasto calórico estimado.'],
                        [ChartLine, 'Mide tu progreso', 'Peso, adherencia a tus objetivos, volumen y fuerza a lo largo del tiempo.']
                    ].map(([Icon, title, text]) => (
                        <li key={title} className="flex gap-3">
                            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
                                <Icon className="h-5 w-5" aria-hidden />
                            </span>
                            <span>
                                <span className="block font-semibold">{title}</span>
                                <span className="block text-sm text-muted">{text}</span>
                            </span>
                        </li>
                    ))}
                </ul>
                <div className="mt-10 grid gap-2">
                    <Button size="lg" onClick={() => setStep(1)}>
                        Crear mi perfil
                    </Button>
                    {sync.accounts?.configured && !sync.user && (
                        <Button variant="outline" onClick={() => setLoginOpen(true)}>
                            <LogIn className="h-4 w-4" aria-hidden />
                            Ya tengo cuenta
                        </Button>
                    )}
                    <Button variant="ghost" onClick={() => replaceState(generateDemoState())}>
                        <Sparkles className="h-4 w-4" aria-hidden />
                        Explorar con datos de ejemplo
                    </Button>
                </div>
                <p className="mt-6 text-center text-xs text-muted">
                    {sync.user ? `Sesión iniciada como ${sync.user.email}. Crea tu perfil y se sincronizará.` : 'Tus datos se guardan en este dispositivo. Puedes crear una cuenta para sincronizarlos.'}
                </p>
                <AccountSheet
                    open={loginOpen}
                    onClose={() => setLoginOpen(false)}
                    initialMode="login"
                    onDone={() => {
                        if (!getState().profile) toast('Sesión iniciada. Tu cuenta aún no tiene perfil: créalo ahora.');
                        else toast('Datos recuperados de tu cuenta');
                    }}
                />
            </div>
        );
    }

    return (
        <div className="mx-auto flex min-h-dvh max-w-md flex-col px-6 py-6">
            <div className="mb-6 flex items-center gap-2">
                <Button variant="ghost" size="icon" onClick={() => setStep((s) => s - 1)} aria-label="Atrás">
                    <ArrowLeft className="h-5 w-5" />
                </Button>
                <div className="flex flex-1 gap-1.5" aria-hidden>
                    {STEPS.slice(1).map((s, i) => (
                        <span key={s} className={cx('h-1.5 flex-1 rounded-full', i < step ? 'bg-primary' : 'bg-surface-2')} />
                    ))}
                </div>
                <span className="w-10 text-right text-xs text-muted">
                    {step}/{STEPS.length - 1}
                </span>
            </div>
            <h1 className="mb-1 text-2xl font-bold">{STEPS[step]}</h1>
            <p className="mb-6 text-sm text-muted">
                {
                    [
                        '',
                        'Necesitamos estos datos para calcular tu gasto energético.',
                        'Incluye tu trabajo y el ejercicio que haces normalmente.',
                        '¿Qué quieres conseguir?',
                        'Estos son tus objetivos diarios. Podrás ajustarlos cuando quieras.'
                    ][step]
                }
            </p>

            <div className="flex-1">
                {step === 1 && <PersonalFields value={form} onChange={setForm} errors={showErrors ? errors : {}} />}
                {step === 2 && <ActivityFields value={form} onChange={setForm} error={showErrors ? errors.activity : null} />}
                {step === 3 && <GoalFields value={form} onChange={setForm} error={showErrors ? errors.goal : null} />}
                {step === 4 && <TargetsSummary targets={targets} />}
            </div>

            <div className="safe-bottom sticky bottom-0 mt-6 bg-bg py-3">
                {step < 4 ? (
                    <Button size="lg" className="w-full" onClick={next}>
                        Continuar
                    </Button>
                ) : (
                    <Button size="lg" className="w-full" onClick={finish} disabled={!targets}>
                        Empezar
                    </Button>
                )}
            </div>
        </div>
    );
}
