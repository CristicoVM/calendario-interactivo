import * as z from 'zod/v4';
import { generateDietPlan, AIError } from '../../../../lib/server/ai.js';
import { checkRateLimit, errorResponse, readJson } from '../../../../lib/server/http.js';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const list = z.array(z.string().max(60)).max(40);
const Body = z.object({
    targets: z.object({ kcal: z.number(), protein: z.number(), carbs: z.number(), fat: z.number() }),
    profile: z.object({
        sex: z.string().max(20).optional(),
        age: z.number().optional(),
        weightKg: z.number().optional(),
        heightCm: z.number().optional(),
        goal: z.string().max(30).optional(),
        activity: z.string().max(30).optional()
    }),
    preferences: z.object({
        dietType: z.string().max(30),
        proteins: list,
        vegetables: list,
        carbs: list,
        fats: list,
        mealsPerDay: z.number().int().min(2).max(6),
        cookingTime: z.string().max(30),
        budget: z.string().max(30),
        cuisine: z.string().max(80).optional().default(''),
        avoid: z.string().max(300).optional().default(''),
        notes: z.string().max(400).optional().default('')
    })
});

export async function POST(request) {
    try {
        checkRateLimit(request);
        const parsed = Body.safeParse(await readJson(request, 50_000));
        if (!parsed.success) throw new AIError('Preferencias no válidas.', 400);
        return Response.json(await generateDietPlan(parsed.data));
    } catch (err) {
        return errorResponse(err);
    }
}
