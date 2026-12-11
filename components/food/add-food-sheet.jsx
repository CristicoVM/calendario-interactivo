'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Clock, ImagePlus, MessageSquareText, PenLine, ScanBarcode, Search, Sparkles, Star, X } from 'lucide-react';
import { FOODS, searchFoods } from '../../lib/foods-db.js';
import { checkEnergyConsistency, mealTypeLabel, suggestMealType, validatePer100 } from '../../lib/nutrition.js';
import { addMeals, deleteMeal, newId, recentFoods, saveCustomFood } from '../../lib/state.js';
import { useAppState } from '../../lib/store.js';
import { postJSON, prepareImage } from '../../lib/image.js';
import { useApp, useCommit } from '../app-context.jsx';
import { Alert, Button, Field, NumberInput, Segmented, Sheet, cx, fmt } from '../ui.jsx';
import { QuantityPanel } from './quantity-panel.jsx';
import { AIReview } from './ai-review.jsx';
import { MealTypePicker, NutrientGrid } from './shared.jsx';
import { BarcodeTab } from './barcode-tab.jsx';

const TABS = [
    { value: 'search', label: 'Buscar', icon: <Search className="h-4 w-4" aria-hidden /> },
    { value: 'barcode', label: 'Código', icon: <ScanBarcode className="h-4 w-4" aria-hidden /> },
    { value: 'photo', label: 'Foto', icon: <Camera className="h-4 w-4" aria-hidden /> },
    { value: 'describe', label: 'Describir', icon: <MessageSquareText className="h-4 w-4" aria-hidden /> },
    { value: 'manual', label: 'Manual', icon: <PenLine className="h-4 w-4" aria-hidden /> }
];

export function AddFoodSheet({ open, onClose, date, defaultMealType, initialTab = 'search' }) {
    const state = useAppState();
    const commit = useCommit();
    const [tab, setTab] = useState(initialTab);
    const [mealType, setMealType] = useState(defaultMealType ?? suggestMealType());
    const [wasOpen, setWasOpen] = useState(false);
    const [manualPrefill, setManualPrefill] = useState(null);
    // Sincroniza pestaña y comida al abrir (durante el render, para no montar antes la pestaña equivocada)
    if (open !== wasOpen) {
        setWasOpen(open);
        if (open) {
            setManualPrefill(null);
            setTab(initialTab ?? 'search');
            setMealType(defaultMealType ?? suggestMealType());
        }
    }

    const save = (entries, extraFn) => {
        const now = Date.now();
        const withIds = entries.map((e, i) => ({ ...e, id: newId(), date, mealType, createdAt: new Date(now + i).toISOString() }));
        const ok = commit(
            (s) => {
                let next = addMeals(s, withIds);
                if (extraFn) next = extraFn(next);
                return next;
            },
            `${withIds.length === 1 ? withIds[0].name : `${withIds.length} alimentos`} → ${mealTypeLabel(mealType)}`,
            { label: 'Deshacer', onClick: () => commit((s) => withIds.reduce((acc, m) => deleteMeal(acc, m.id), s), 'Deshecho') }
        );
        if (ok) onClose();
    };

    return (
        <Sheet open={open} onClose={onClose} title="Añadir alimento" size="lg">
            <Segmented label="Método" options={TABS} value={tab} onChange={setTab} className="mb-4" size="tabs" />
            {tab === 'search' && <SearchTab state={state} mealType={mealType} onMealType={setMealType} onSave={save} />}
            {tab === 'barcode' && (
                <BarcodeTab
                    state={state}
                    mealType={mealType}
                    onMealType={setMealType}
                    onSave={save}
                    onManual={(prefill) => {
                        setManualPrefill({ ...prefill, key: Date.now() });
                        setTab('manual');
                    }}
                />
            )}
            {tab === 'photo' && <AITab mode="photo" state={state} mealType={mealType} onMealType={setMealType} onSave={save} />}
            {tab === 'describe' && <AITab mode="describe" state={state} mealType={mealType} onMealType={setMealType} onSave={save} />}
            {tab === 'manual' && <ManualTab key={manualPrefill?.key ?? 'empty'} prefill={manualPrefill} mealType={mealType} onMealType={setMealType} onSave={save} />}
        </Sheet>
    );
}

function SearchTab({ state, mealType, onMealType, onSave }) {
    const [q, setQ] = useState('');
    const [selected, setSelected] = useState(null);
    const all = useMemo(() => [...state.customFoods, ...FOODS], [state.customFoods]);
    const results = useMemo(() => searchFoods(q, all), [q, all]);
    const recents = useMemo(() => recentFoods(state, 8), [state]);

    if (selected) {
        return (
            <QuantityPanel
                food={selected}
                initialGrams={selected.lastGrams}
                mealType={mealType}
                onMealType={onMealType}
                onBack={() => setSelected(null)}
                onSubmit={(grams) => onSave([{ name: selected.name, grams, per100: selected.per100, source: selected.custom ? 'custom' : selected.source ?? 'db', foodId: selected.id ?? null }])}
            />
        );
    }

    const Row = ({ food, sub, icon }) => (
        <li>
            <button type="button" onClick={() => setSelected(food)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left hover:bg-surface-2">
                {icon}
                <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{food.name}</span>
                    <span className="block text-xs text-muted">{sub}</span>
                </span>
                <span className="shrink-0 text-xs text-muted">{fmt(food.per100.kcal)} kcal/100 g</span>
            </button>
        </li>
    );

    return (
        <div className="grid gap-3">
            <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
                <input
                    className="input pl-9 pr-9"
                    placeholder="Buscar alimento (p. ej. arroz, pollo, yogur)"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    data-autofocus
                    aria-label="Buscar alimento"
                    type="search"
                    enterKeyHint="search"
                />
                {q && (
                    <button type="button" onClick={() => setQ('')} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-muted" aria-label="Borrar búsqueda">
                        <X className="h-4 w-4" />
                    </button>
                )}
            </div>
            {q ? (
                results.length ? (
                    <ul className="-mx-2" aria-label="Resultados">
                        {results.map((f) => (
                            <Row key={f.id} food={f} sub={`${f.category} · ${f.serving.name} ≈ ${fmt(f.serving.grams)} g`} icon={f.custom ? <Star className="h-4 w-4 shrink-0 text-warn" aria-label="Mi alimento" /> : null} />
                        ))}
                    </ul>
                ) : (
                    <div className="rounded-xl bg-surface-2 p-4 text-center text-sm text-muted">
                        No hay resultados para «{q}». Prueba con otra palabra, usa <strong>Describir</strong> para que la IA lo estime o créalo en <strong>Manual</strong>.
                    </div>
                )
            ) : (
                <>
                    {recents.length > 0 && (
                        <section>
                            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Recientes</h3>
                            <ul className="-mx-2">
                                {recents.map((r) => (
                                    <Row
                                        key={r.name}
                                        food={{ name: r.name, per100: r.per100, id: r.foodId, source: r.source, lastGrams: r.grams, serving: FOODS.find((f) => f.id === r.foodId)?.serving }}
                                        sub={`Última vez: ${fmt(r.grams)} g`}
                                        icon={<Clock className="h-4 w-4 shrink-0 text-muted" aria-hidden />}
                                    />
                                ))}
                            </ul>
                        </section>
                    )}
                    {state.customFoods.length > 0 && (
                        <section>
                            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Mis alimentos</h3>
                            <ul className="-mx-2">
                                {state.customFoods.map((f) => (
                                    <Row key={f.id} food={f} sub={`${f.serving.name} ≈ ${fmt(f.serving.grams)} g`} icon={<Star className="h-4 w-4 shrink-0 text-warn" aria-hidden />} />
                                ))}
                            </ul>
                        </section>
                    )}
                    {!recents.length && !state.customFoods.length && (
                        <p className="py-6 text-center text-sm text-muted">Escribe para buscar entre {FOODS.length} alimentos comunes.</p>
                    )}
                </>
            )}
            <Field label="Comida">
                <MealTypePicker value={mealType} onChange={onMealType} />
            </Field>
        </div>
    );
}

function AINotConfigured() {
    return (
        <Alert tone="warn" title="Reconocimiento con IA no disponible">
            El servidor no tiene configurada ninguna clave de IA (<code>GEMINI_API_KEY</code> o <code>ANTHROPIC_API_KEY</code>). Mientras tanto puedes usar la búsqueda o la entrada manual. Consulta el README para activarla.
        </Alert>
    );
}

function AITab({ mode, state, mealType, onMealType, onSave }) {
    const { ai } = useApp();
    const [image, setImage] = useState(null);
    const [text, setText] = useState('');
    const [status, setStatus] = useState('idle'); // idle | preparing | loading | done | error
    const [error, setError] = useState(null);
    const [result, setResult] = useState(null);
    const cameraRef = useRef(null);
    const galleryRef = useRef(null);
    const abortRef = useRef(null);

    useEffect(() => () => abortRef.current?.abort(), []);

    const onFile = async (file) => {
        if (!file) return;
        setError(null);
        setResult(null);
        setStatus('preparing');
        try {
            setImage(await prepareImage(file));
            setStatus('idle');
        } catch (e) {
            setError(e.message);
            setStatus('error');
        }
    };

    const analyze = async () => {
        setError(null);
        setStatus('loading');
        abortRef.current = new AbortController();
        try {
            const body = mode === 'photo' ? { imageBase64: image.base64, mediaType: image.mediaType, text: text.trim() || undefined } : { text: text.trim() };
            const data = await postJSON('/api/ai/food', body, { signal: abortRef.current.signal });
            setResult(data);
            setStatus('done');
        } catch (e) {
            if (e.name === 'AbortError') return;
            setError(e.message);
            setStatus('error');
        }
    };

    const reset = () => {
        setResult(null);
        setStatus('idle');
        setError(null);
    };

    if (ai.loading) return <p className="py-6 text-center text-sm text-muted">Comprobando disponibilidad de la IA…</p>;
    if (!ai.configured) return <AINotConfigured />;

    if (status === 'done' && result) {
        return (
            <AIReview
                result={result}
                mealType={mealType}
                onMealType={onMealType}
                customFoods={state.customFoods}
                onRetry={reset}
                onConfirm={(entries) => onSave(entries)}
            />
        );
    }

    const loading = status === 'loading';
    const canAnalyze = mode === 'photo' ? Boolean(image) : text.trim().length >= 3;

    return (
        <div className="grid gap-4">
            {mode === 'photo' ? (
                <>
                    <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} data-testid="camera-input" />
                    <input ref={galleryRef} type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} data-testid="gallery-input" />
                    {image ? (
                        <div className="relative overflow-hidden rounded-2xl bg-surface-2">
                            <img src={image.dataUrl} alt="Foto de la comida" className="mx-auto max-h-72 w-auto object-contain" />
                            {!loading && (
                                <Button variant="secondary" size="icon" className="absolute right-2 top-2 bg-surface/90" onClick={() => setImage(null)} aria-label="Quitar foto">
                                    <X className="h-4 w-4" />
                                </Button>
                            )}
                        </div>
                    ) : (
                        <div className="grid grid-cols-2 gap-3">
                            <button
                                type="button"
                                onClick={() => cameraRef.current?.click()}
                                className="flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-border p-6 text-sm font-semibold hover:border-primary hover:bg-primary-soft"
                            >
                                <Camera className="h-8 w-8 text-primary" aria-hidden />
                                Hacer foto
                            </button>
                            <button
                                type="button"
                                onClick={() => galleryRef.current?.click()}
                                className="flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-border p-6 text-sm font-semibold hover:border-primary hover:bg-primary-soft"
                            >
                                <ImagePlus className="h-8 w-8 text-primary" aria-hidden />
                                Elegir de la galería
                            </button>
                        </div>
                    )}
                    {status === 'preparing' && <p className="text-center text-sm text-muted">Preparando imagen…</p>}
                    <Field label="Detalles opcionales" id="ai-hint" hint="Ayuda a la IA: ingredientes ocultos, tamaño o peso real.">
                        <input id="ai-hint" className="input" value={text} onChange={(e) => setText(e.target.value)} maxLength={300} placeholder="p. ej. «con aceite de oliva, plato grande»" />
                    </Field>
                </>
            ) : (
                <Field label="Describe lo que has comido" id="ai-text" hint="Incluye cantidades si las sabes. La IA estimará los nutrientes de cada alimento.">
                    <textarea
                        id="ai-text"
                        className="input min-h-28 resize-y"
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        maxLength={1000}
                        placeholder="p. ej. «Un plato de macarrones con tomate y queso rallado, una manzana y un café con leche»"
                        data-autofocus
                    />
                </Field>
            )}
            {error && (
                <Alert tone="bad" title="No se pudo analizar">
                    {error}
                </Alert>
            )}
            <Button size="lg" onClick={analyze} loading={loading} disabled={!canAnalyze || status === 'preparing'}>
                {!loading && <Sparkles className="h-4 w-4" aria-hidden />}
                {loading ? 'Analizando…' : 'Analizar con IA'}
            </Button>
            {loading && <p className="text-center text-xs text-muted">Puede tardar unos segundos.</p>}
            <p className="text-center text-xs text-muted">
                {mode === 'photo' ? 'La foto se envía' : 'La descripción se envía'} al servicio de IA (Google Gemini o Anthropic Claude) solo para este análisis y no se guarda en la aplicación.
            </p>
        </div>
    );
}

const EMPTY = { name: '', grams: '100', kcal: '', protein: '', carbs: '', fat: '', fiber: '' };

function fromPrefill(prefill) {
    if (!prefill) return EMPTY;
    const v = (k) => (prefill.per100 && !prefill.missing?.includes(k) && prefill.per100[k] != null ? String(prefill.per100[k]) : '');
    return { ...EMPTY, name: prefill.name ?? '', kcal: v('kcal'), protein: v('protein'), carbs: v('carbs'), fat: v('fat'), fiber: v('fiber') };
}

function ManualTab({ mealType, onMealType, onSave, prefill }) {
    const [f, setF] = useState(() => fromPrefill(prefill));
    const barcode = prefill?.barcode ?? null;
    const [saveAsCustom, setSaveAsCustom] = useState(Boolean(barcode));
    const [servingName, setServingName] = useState('');
    const [touched, setTouched] = useState(false);
    const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
    const per100 = { kcal: f.kcal, protein: f.protein, carbs: f.carbs, fat: f.fat, fiber: f.fiber || 0 };
    const errors = [...(f.name.trim() ? [] : ['Escribe el nombre del alimento.']), ...(Number(f.grams) > 0 && Number(f.grams) <= 5000 ? [] : ['La cantidad debe estar entre 1 y 5000 g.']), ...validatePer100(per100)];
    const numeric = Object.fromEntries(Object.entries(per100).map(([k, v]) => [k, Number(v) || 0]));
    const consistency = f.kcal !== '' && f.protein !== '' && f.carbs !== '' && f.fat !== '' ? checkEnergyConsistency(numeric) : null;

    const submit = (e) => {
        e.preventDefault();
        setTouched(true);
        if (errors.length) return;
        const entry = { name: f.name.trim(), grams: Number(f.grams), per100: numeric, source: barcode ? 'barcode' : 'manual', foodId: barcode ? `barcode-${barcode}` : null };
        onSave(
            [entry],
            saveAsCustom
                ? (s) => saveCustomFood(s, { name: entry.name, per100: numeric, serving: { name: servingName || 'porción', grams: Number(f.grams) }, barcode, brand: prefill?.brand })
                : undefined
        );
    };

    return (
        <form className="grid gap-4" onSubmit={submit} noValidate>
            {barcode && (
                <Alert tone="info" title={`Producto ${barcode}`}>
                    Copia los valores «por 100 g» de la tabla nutricional del envase.
                </Alert>
            )}
            <Field label="Nombre" id="m-name">
                <input id="m-name" className="input" value={f.name} onChange={(e) => set('name')(e.target.value)} maxLength={80} data-autofocus placeholder="p. ej. Bocadillo de atún" />
            </Field>
            <Field label="Cantidad consumida (g)" id="m-grams">
                <NumberInput id="m-grams" value={f.grams} onChange={set('grams')} />
            </Field>
            <fieldset>
                <legend className="label">Valores por 100 g</legend>
                <p className="-mt-1 mb-2 text-xs text-muted">Los encontrarás en la etiqueta nutricional del envase.</p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                    {[
                        ['kcal', 'Calorías (kcal)'],
                        ['protein', 'Proteína (g)'],
                        ['carbs', 'Carbohidratos (g)'],
                        ['fat', 'Grasa (g)'],
                        ['fiber', 'Fibra (g)']
                    ].map(([k, l]) => (
                        <Field key={k} label={<span className="text-xs">{l}</span>} id={`m-${k}`}>
                            <NumberInput id={`m-${k}`} value={f[k]} onChange={set(k)} placeholder={k === 'fiber' ? 'opcional' : '0'} />
                        </Field>
                    ))}
                </div>
            </fieldset>
            {consistency && !consistency.ok && (
                <Alert tone="warn">
                    Con esos macronutrientes se esperarían unas {fmt(consistency.expected)} kcal por 100 g. Revisa los valores (si contiene alcohol o polialcoholes puede ser correcto).
                </Alert>
            )}
            <NutrientGrid per100={numeric} grams={Number(f.grams) || 0} />
            <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="h-5 w-5 accent-[var(--primary)]" checked={saveAsCustom} onChange={(e) => setSaveAsCustom(e.target.checked)} />
                {barcode ? 'Guardar el producto para escanearlo la próxima vez' : 'Guardar en «Mis alimentos» para reutilizarlo'}
            </label>
            {saveAsCustom && (
                <Field label="Nombre de la porción (opcional)" id="m-serving" hint={`La porción será de ${fmt(Number(f.grams) || 0)} g.`}>
                    <input id="m-serving" className="input" value={servingName} onChange={(e) => setServingName(e.target.value)} placeholder="p. ej. unidad, bol" maxLength={30} />
                </Field>
            )}
            <Field label="Comida">
                <MealTypePicker value={mealType} onChange={onMealType} />
            </Field>
            {touched && errors.length > 0 && (
                <Alert tone="bad">
                    <ul className="list-disc pl-4">
                        {[...new Set(errors)].map((e) => (
                            <li key={e}>{e}</li>
                        ))}
                    </ul>
                </Alert>
            )}
            <Button type="submit" size="lg" className={cx(touched && errors.length && 'opacity-70')}>
                Añadir
            </Button>
        </form>
    );
}
