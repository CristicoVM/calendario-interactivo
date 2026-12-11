// Esquemas de salida estructurada para la IA (compartidos por servidor y pruebas).
import * as z from 'zod/v4';

export const FoodItemSchema = z.object({
    name: z.string(),
    estimatedGrams: z.number(),
    confidence: z.enum(['alta', 'media', 'baja']),
    per100: z.object({
        kcal: z.number(),
        protein: z.number(),
        carbs: z.number(),
        fat: z.number(),
        fiber: z.number()
    }),
    notes: z.string()
});

export const FoodAnalysisSchema = z.object({
    isFood: z.boolean(),
    description: z.string(),
    items: z.array(FoodItemSchema),
    warnings: z.array(z.string())
});

export const TrainingAnalysisSchema = z.object({
    summary: z.string(),
    strengths: z.array(z.string()),
    improvements: z.array(z.string()),
    recommendations: z.array(
        z.object({
            title: z.string(),
            detail: z.string(),
            priority: z.enum(['alta', 'media', 'baja'])
        })
    ),
    nextWeekPlan: z.array(z.object({ day: z.string(), focus: z.string(), details: z.string() })),
    nutritionNotes: z.string()
});

const Macros = { kcal: z.number(), protein: z.number(), carbs: z.number(), fat: z.number() };

export const DietPlanSchema = z.object({
    summary: z.string(),
    dailyTargets: z.object(Macros),
    meals: z.array(
        z.object({
            mealType: z.enum(['breakfast', 'lunch', 'dinner', 'snack']),
            name: z.string(),
            time: z.string(),
            options: z.array(
                z.object({
                    title: z.string(),
                    ingredients: z.array(z.object({ food: z.string(), grams: z.number() })),
                    ...Macros,
                    prep: z.string()
                })
            )
        })
    ),
    shoppingList: z.array(z.object({ category: z.string(), items: z.array(z.string()) })),
    tips: z.array(z.string()),
    warnings: z.array(z.string())
});
