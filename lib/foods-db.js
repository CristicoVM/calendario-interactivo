// Base de datos local de alimentos. Valores por 100 g de porción comestible,
// aproximados a partir de tablas de composición de referencia (USDA FoodData
// Central / BEDCA). Son valores medios: la composición real varía por marca y receta.
//
// Formato compacto: [id, nombre, categoría, kcal, proteína, carbohidratos, grasa, fibra, porción, gramos porción, alias]
// Las bebidas alcohólicas incluyen además `alcohol` (g/100 g, 7 kcal/g).

const RAW = [
    // Cereales, tubérculos y derivados
    ['arroz-blanco', 'Arroz blanco cocido', 'Cereales', 130, 2.7, 28.2, 0.3, 0.4, 'plato', 150, 'arroz'],
    ['arroz-integral', 'Arroz integral cocido', 'Cereales', 123, 2.7, 25.6, 1.0, 1.6, 'plato', 150, 'arroz'],
    ['pasta', 'Pasta cocida (macarrones, espaguetis)', 'Cereales', 158, 5.8, 30.9, 0.9, 1.8, 'plato', 180, 'espagueti macarron fideos tallarines'],
    ['pasta-integral', 'Pasta integral cocida', 'Cereales', 149, 6.0, 30.0, 1.7, 3.9, 'plato', 180, 'espagueti macarron'],
    ['pan-blanco', 'Pan blanco (barra)', 'Cereales', 265, 9.0, 49.0, 3.2, 2.7, 'rebanada', 40, 'baguette barra'],
    ['pan-integral', 'Pan integral', 'Cereales', 247, 13.0, 41.0, 3.4, 7.0, 'rebanada', 40, ''],
    ['pan-molde', 'Pan de molde', 'Cereales', 266, 8.9, 47.0, 3.6, 2.6, 'rebanada', 30, 'sandwich bimbo'],
    ['avena', 'Copos de avena', 'Cereales', 389, 16.9, 66.3, 6.9, 10.6, 'ración', 40, 'oats porridge gachas'],
    ['quinoa', 'Quinoa cocida', 'Cereales', 120, 4.4, 21.3, 1.9, 2.8, 'plato', 150, 'quinua'],
    ['cuscus', 'Cuscús cocido', 'Cereales', 112, 3.8, 23.2, 0.2, 1.4, 'plato', 150, 'couscous'],
    ['tortilla-trigo', 'Tortilla de trigo (wrap)', 'Cereales', 312, 8.3, 51.6, 8.0, 3.5, 'unidad', 45, 'wrap fajita'],
    ['corn-flakes', 'Cereales de desayuno (copos de maíz)', 'Cereales', 357, 7.5, 84.0, 0.4, 3.3, 'bol', 30, 'cornflakes'],
    ['arepa', 'Arepa de maíz', 'Cereales', 219, 4.5, 43.0, 3.0, 2.5, 'unidad', 90, ''],
    ['galletas-maria', 'Galletas tipo María', 'Cereales', 436, 7.0, 74.0, 12.0, 2.5, 'unidad', 6, 'galleta'],
    ['patata-cocida', 'Patata cocida', 'Tubérculos', 87, 1.9, 20.1, 0.1, 1.8, 'unidad mediana', 170, 'papa'],
    ['patatas-fritas', 'Patatas fritas', 'Tubérculos', 312, 3.4, 41.0, 15.0, 3.8, 'ración', 120, 'papas fritas french fries'],
    ['boniato', 'Boniato asado', 'Tubérculos', 90, 2.0, 20.7, 0.2, 3.3, 'unidad', 150, 'batata camote'],
    ['maiz', 'Maíz dulce cocido', 'Cereales', 96, 3.4, 21.0, 1.5, 2.4, 'ración', 80, 'choclo elote'],
    ['yuca', 'Yuca cocida', 'Tubérculos', 112, 1.0, 27.0, 0.2, 1.5, 'ración', 150, 'mandioca'],
    ['platano-macho', 'Plátano macho cocido', 'Tubérculos', 116, 0.8, 31.0, 0.2, 2.3, 'ración', 150, 'platano verde'],

    // Legumbres
    ['lentejas', 'Lentejas cocidas', 'Legumbres', 116, 9.0, 20.0, 0.4, 7.9, 'plato', 200, ''],
    ['garbanzos', 'Garbanzos cocidos', 'Legumbres', 164, 8.9, 27.4, 2.6, 7.6, 'plato', 200, ''],
    ['frijoles-negros', 'Frijoles negros cocidos', 'Legumbres', 132, 8.9, 23.7, 0.5, 8.7, 'plato', 180, 'alubias negras porotos caraotas'],
    ['alubias-blancas', 'Alubias blancas cocidas', 'Legumbres', 139, 9.7, 25.0, 0.4, 6.3, 'plato', 200, 'judias blancas frijoles'],
    ['guisantes', 'Guisantes cocidos', 'Legumbres', 84, 5.4, 15.6, 0.2, 5.5, 'ración', 100, 'arvejas chicharos'],
    ['edamame', 'Edamame', 'Legumbres', 121, 11.9, 8.9, 5.2, 5.2, 'ración', 100, 'soja'],
    ['tofu', 'Tofu firme', 'Legumbres', 144, 17.3, 2.8, 8.7, 2.3, 'ración', 100, ''],
    ['hummus', 'Hummus', 'Legumbres', 166, 7.9, 14.3, 9.6, 6.0, 'cucharada', 30, 'humus'],

    // Carnes
    ['pollo-pechuga', 'Pechuga de pollo a la plancha', 'Carnes', 165, 31.0, 0, 3.6, 0, 'filete', 150, 'pollo'],
    ['pollo-muslo', 'Muslo de pollo asado (sin piel)', 'Carnes', 209, 26.0, 0, 10.9, 0, 'unidad', 100, 'pollo contramuslo'],
    ['pavo-fiambre', 'Pechuga de pavo (fiambre)', 'Carnes', 104, 17.0, 2.5, 2.8, 0, 'loncha', 15, 'pavo'],
    ['ternera-magra', 'Ternera magra a la plancha', 'Carnes', 185, 28.0, 0, 7.6, 0, 'filete', 150, 'res bistec carne vacuno filete'],
    ['carne-picada', 'Carne picada de ternera cocinada', 'Carnes', 217, 26.0, 0, 11.8, 0, 'ración', 120, 'carne molida res'],
    ['cerdo-lomo', 'Lomo de cerdo asado', 'Carnes', 196, 27.0, 0, 9.0, 0, 'filete', 120, 'cerdo chancho'],
    ['jamon-serrano', 'Jamón serrano', 'Carnes', 241, 30.0, 0, 13.6, 0, 'loncha', 15, 'jamon curado'],
    ['jamon-cocido', 'Jamón cocido (york)', 'Carnes', 107, 18.0, 1.5, 3.2, 0, 'loncha', 20, 'jamon dulce'],
    ['chorizo', 'Chorizo', 'Carnes', 455, 24.0, 2.0, 38.0, 0, 'ración', 40, 'embutido'],
    ['bacon', 'Bacon frito', 'Carnes', 541, 37.0, 1.4, 42.0, 0, 'loncha', 10, 'beicon tocino panceta'],
    ['salchicha', 'Salchicha tipo frankfurt', 'Carnes', 290, 11.0, 2.5, 26.0, 0, 'unidad', 50, 'perrito hot dog'],
    ['hamburguesa-carne', 'Hamburguesa de ternera (solo carne)', 'Carnes', 254, 25.9, 0, 16.6, 0, 'unidad', 120, 'burger'],

    // Pescados y mariscos
    ['salmon', 'Salmón al horno', 'Pescados', 206, 22.0, 0, 12.4, 0, 'filete', 150, ''],
    ['atun-natural', 'Atún en lata al natural', 'Pescados', 116, 25.5, 0, 0.8, 0, 'lata escurrida', 56, 'atun'],
    ['atun-aceite', 'Atún en aceite (escurrido)', 'Pescados', 198, 29.0, 0, 8.2, 0, 'lata escurrida', 56, 'atun'],
    ['merluza', 'Merluza cocinada', 'Pescados', 90, 18.6, 0, 1.5, 0, 'filete', 150, 'pescado blanco'],
    ['bacalao', 'Bacalao cocinado', 'Pescados', 105, 22.8, 0, 0.9, 0, 'filete', 150, 'pescado blanco'],
    ['tilapia', 'Tilapia a la plancha', 'Pescados', 128, 26.0, 0, 2.7, 0, 'filete', 120, 'pescado'],
    ['gambas', 'Gambas cocidas', 'Pescados', 99, 24.0, 0.2, 0.3, 0, 'ración', 100, 'camarones langostinos'],
    ['sardinas', 'Sardinas en aceite', 'Pescados', 208, 24.6, 0, 11.5, 0, 'lata escurrida', 60, ''],

    // Huevos y lácteos
    ['huevo', 'Huevo entero cocido', 'Huevos y lácteos', 155, 12.6, 1.1, 10.6, 0, 'unidad', 50, 'huevo duro'],
    ['huevo-frito', 'Huevo frito', 'Huevos y lácteos', 196, 13.6, 0.8, 14.8, 0, 'unidad', 50, ''],
    ['clara-huevo', 'Clara de huevo', 'Huevos y lácteos', 52, 10.9, 0.7, 0.2, 0, 'unidad', 33, 'claras'],
    ['tortilla-francesa', 'Tortilla francesa', 'Huevos y lácteos', 154, 10.6, 0.6, 11.7, 0, 'de 2 huevos', 110, 'omelette revuelto'],
    ['leche-entera', 'Leche entera', 'Huevos y lácteos', 61, 3.2, 4.8, 3.3, 0, 'vaso', 250, ''],
    ['leche-semi', 'Leche semidesnatada', 'Huevos y lácteos', 46, 3.3, 4.8, 1.6, 0, 'vaso', 250, ''],
    ['leche-desnatada', 'Leche desnatada', 'Huevos y lácteos', 34, 3.4, 5.0, 0.1, 0, 'vaso', 250, ''],
    ['bebida-avena', 'Bebida de avena', 'Huevos y lácteos', 46, 1.0, 6.7, 1.5, 0.8, 'vaso', 250, 'leche de avena'],
    ['bebida-soja', 'Bebida de soja sin azúcar', 'Huevos y lácteos', 40, 3.3, 2.5, 1.8, 0.4, 'vaso', 250, 'leche de soja'],
    ['yogur-natural', 'Yogur natural', 'Huevos y lácteos', 61, 3.5, 4.7, 3.3, 0, 'unidad', 125, 'yogurt'],
    ['yogur-griego', 'Yogur griego', 'Huevos y lácteos', 132, 5.7, 4.0, 10.2, 0, 'unidad', 125, 'yogurt'],
    ['skyr', 'Skyr / yogur proteico 0 %', 'Huevos y lácteos', 63, 11.0, 4.0, 0.2, 0, 'unidad', 150, 'yogurt proteina'],
    ['queso-fresco', 'Queso fresco', 'Huevos y lácteos', 174, 12.0, 3.0, 12.8, 0, 'ración', 60, 'burgos'],
    ['queso-cottage', 'Queso cottage', 'Huevos y lácteos', 98, 11.1, 3.4, 4.3, 0, 'ración', 100, 'requeson'],
    ['queso-curado', 'Queso curado', 'Huevos y lácteos', 420, 28.0, 0.5, 34.0, 0, 'ración', 30, 'manchego'],
    ['mozzarella', 'Mozzarella fresca', 'Huevos y lácteos', 254, 18.0, 3.0, 19.0, 0, 'ración', 60, 'queso'],
    ['queso-lonchas', 'Queso en lonchas (gouda/edam)', 'Huevos y lácteos', 356, 25.0, 2.2, 27.4, 0, 'loncha', 20, 'queso'],
    ['mantequilla', 'Mantequilla', 'Grasas', 717, 0.9, 0.1, 81.0, 0, 'porción', 10, ''],
    ['nata-cocinar', 'Nata para cocinar 18 %', 'Huevos y lácteos', 195, 2.5, 3.8, 18.5, 0, 'cucharada', 15, 'crema de leche'],
    ['whey', 'Proteína whey en polvo', 'Suplementos', 400, 80.0, 8.0, 5.0, 0, 'cacito', 30, 'proteina batido suero'],

    // Frutas
    ['platano', 'Plátano', 'Frutas', 89, 1.1, 22.8, 0.3, 2.6, 'unidad mediana', 120, 'banana banano guineo'],
    ['manzana', 'Manzana', 'Frutas', 52, 0.3, 13.8, 0.2, 2.4, 'unidad', 180, ''],
    ['naranja', 'Naranja', 'Frutas', 47, 0.9, 11.8, 0.1, 2.4, 'unidad', 150, ''],
    ['fresas', 'Fresas', 'Frutas', 32, 0.7, 7.7, 0.3, 2.0, 'taza', 150, 'frutillas'],
    ['uvas', 'Uvas', 'Frutas', 69, 0.7, 18.1, 0.2, 0.9, 'racimo pequeño', 100, ''],
    ['pera', 'Pera', 'Frutas', 57, 0.4, 15.2, 0.1, 3.1, 'unidad', 170, ''],
    ['kiwi', 'Kiwi', 'Frutas', 61, 1.1, 14.7, 0.5, 3.0, 'unidad', 75, ''],
    ['mango', 'Mango', 'Frutas', 60, 0.8, 15.0, 0.4, 1.6, 'ración', 150, ''],
    ['pina', 'Piña', 'Frutas', 50, 0.5, 13.1, 0.1, 1.4, 'rodaja', 80, 'anana'],
    ['sandia', 'Sandía', 'Frutas', 30, 0.6, 7.6, 0.2, 0.4, 'tajada', 250, 'patilla'],
    ['melon', 'Melón', 'Frutas', 34, 0.8, 8.2, 0.2, 0.9, 'tajada', 200, ''],
    ['arandanos', 'Arándanos', 'Frutas', 57, 0.7, 14.5, 0.3, 2.4, 'puñado', 75, ''],
    ['aguacate', 'Aguacate', 'Frutas', 160, 2.0, 8.5, 14.7, 6.7, 'medio', 70, 'palta'],
    ['papaya', 'Papaya', 'Frutas', 43, 0.5, 10.8, 0.3, 1.7, 'ración', 150, 'lechosa'],
    ['melocoton', 'Melocotón', 'Frutas', 39, 0.9, 9.5, 0.3, 1.5, 'unidad', 150, 'durazno'],
    ['datiles', 'Dátiles', 'Frutas', 282, 2.5, 75.0, 0.4, 8.0, 'unidad', 8, ''],
    ['pasas', 'Uvas pasas', 'Frutas', 299, 3.1, 79.2, 0.5, 3.7, 'puñado', 30, ''],
    ['zumo-naranja', 'Zumo de naranja natural', 'Bebidas', 45, 0.7, 10.4, 0.2, 0.2, 'vaso', 200, 'jugo'],

    // Verduras
    ['brocoli', 'Brócoli cocido', 'Verduras', 35, 2.4, 7.2, 0.4, 3.3, 'ración', 150, 'brecol'],
    ['espinacas', 'Espinacas', 'Verduras', 23, 2.9, 3.6, 0.4, 2.2, 'ración', 100, ''],
    ['lechuga', 'Lechuga', 'Verduras', 15, 1.4, 2.9, 0.2, 1.3, 'ración', 80, ''],
    ['tomate', 'Tomate', 'Verduras', 18, 0.9, 3.9, 0.2, 1.2, 'unidad', 120, 'jitomate'],
    ['zanahoria', 'Zanahoria', 'Verduras', 41, 0.9, 9.6, 0.2, 2.8, 'unidad', 70, ''],
    ['pepino', 'Pepino', 'Verduras', 15, 0.7, 3.6, 0.1, 0.5, 'unidad', 200, ''],
    ['pimiento', 'Pimiento rojo', 'Verduras', 31, 1.0, 6.0, 0.3, 2.1, 'unidad', 150, 'morron aji'],
    ['cebolla', 'Cebolla', 'Verduras', 40, 1.1, 9.3, 0.1, 1.7, 'unidad', 110, ''],
    ['calabacin', 'Calabacín', 'Verduras', 17, 1.2, 3.1, 0.3, 1.0, 'unidad', 200, 'zucchini'],
    ['champinones', 'Champiñones', 'Verduras', 22, 3.1, 3.3, 0.3, 1.0, 'ración', 100, 'setas hongos'],
    ['judias-verdes', 'Judías verdes cocidas', 'Verduras', 35, 1.9, 7.9, 0.3, 3.2, 'ración', 150, 'ejotes vainitas'],
    ['coliflor', 'Coliflor', 'Verduras', 25, 1.9, 5.0, 0.3, 2.0, 'ración', 150, ''],
    ['berenjena', 'Berenjena', 'Verduras', 25, 1.0, 5.9, 0.2, 3.0, 'ración', 150, ''],
    ['esparragos', 'Espárragos', 'Verduras', 20, 2.2, 3.9, 0.1, 2.1, 'ración', 100, ''],
    ['ensalada-mixta', 'Ensalada mixta (sin aliñar)', 'Verduras', 20, 1.2, 3.5, 0.2, 1.5, 'plato', 200, 'ensalada verde'],
    ['verduras-salteadas', 'Verduras salteadas con aceite', 'Verduras', 70, 2.0, 7.0, 4.0, 2.5, 'plato', 200, 'wok'],
    ['salsa-tomate', 'Salsa de tomate', 'Salsas', 29, 1.3, 5.5, 0.2, 1.5, 'cucharada', 15, 'tomate frito'],
    ['ketchup', 'Kétchup', 'Salsas', 101, 1.0, 27.0, 0.1, 0.3, 'cucharada', 15, 'catsup'],
    ['mayonesa', 'Mayonesa', 'Salsas', 680, 1.0, 0.6, 75.0, 0, 'cucharada', 15, ''],

    // Frutos secos, semillas y grasas
    ['almendras', 'Almendras', 'Frutos secos', 579, 21.2, 21.6, 49.9, 12.5, 'puñado', 30, ''],
    ['nueces', 'Nueces', 'Frutos secos', 654, 15.2, 13.7, 65.2, 6.7, 'puñado', 30, ''],
    ['cacahuetes', 'Cacahuetes', 'Frutos secos', 567, 25.8, 16.1, 49.2, 8.5, 'puñado', 30, 'mani'],
    ['crema-cacahuete', 'Crema de cacahuete', 'Frutos secos', 588, 25.0, 20.0, 50.0, 6.0, 'cucharada', 16, 'mantequilla de mani'],
    ['anacardos', 'Anacardos', 'Frutos secos', 553, 18.2, 30.2, 43.9, 3.3, 'puñado', 30, 'merey castañas de caju'],
    ['chia', 'Semillas de chía', 'Frutos secos', 486, 16.5, 42.1, 30.7, 34.4, 'cucharada', 12, ''],
    ['aceite-oliva', 'Aceite de oliva', 'Grasas', 884, 0, 0, 100, 0, 'cucharada', 13, 'aceite'],
    ['aceitunas', 'Aceitunas', 'Grasas', 145, 1.0, 3.8, 15.3, 3.3, 'ración', 30, 'olivas'],

    // Platos preparados (valores medios de recetas típicas)
    ['pizza', 'Pizza margarita', 'Platos', 266, 11.0, 33.0, 10.0, 2.3, 'porción', 110, ''],
    ['hamburguesa-completa', 'Hamburguesa completa con pan', 'Platos', 254, 13.0, 24.0, 12.0, 1.5, 'unidad', 220, 'burger'],
    ['paella', 'Paella de marisco', 'Platos', 155, 8.0, 20.0, 4.8, 1.0, 'plato', 300, 'arroz'],
    ['tortilla-patatas', 'Tortilla de patatas', 'Platos', 190, 6.5, 14.0, 12.0, 1.3, 'porción', 150, 'tortilla española'],
    ['lasana', 'Lasaña de carne', 'Platos', 165, 9.0, 14.0, 8.0, 1.0, 'porción', 300, 'lasagna'],
    ['ensalada-cesar', 'Ensalada césar con pollo', 'Platos', 150, 10.0, 5.0, 10.0, 1.2, 'plato', 250, ''],
    ['sandwich-mixto', 'Sándwich mixto', 'Platos', 264, 13.0, 26.0, 12.0, 1.5, 'unidad', 130, 'tostado jamon queso'],
    ['burrito', 'Burrito de carne', 'Platos', 205, 10.0, 24.0, 7.6, 2.8, 'unidad', 250, ''],
    ['sushi', 'Sushi (nigiri / maki)', 'Platos', 150, 6.0, 28.0, 1.5, 0.8, 'pieza', 30, ''],
    ['lentejas-chorizo', 'Lentejas estofadas con chorizo', 'Platos', 130, 7.0, 13.0, 5.5, 4.5, 'plato', 300, 'potaje'],
    ['sopa-pollo', 'Sopa de pollo', 'Platos', 36, 2.5, 3.5, 1.2, 0.5, 'plato', 300, 'caldo'],
    ['arroz-pollo', 'Arroz con pollo', 'Platos', 160, 9.0, 20.0, 4.8, 0.8, 'plato', 300, ''],
    ['empanada', 'Empanada de carne', 'Platos', 290, 9.0, 28.0, 16.0, 1.5, 'unidad', 120, ''],
    ['croquetas', 'Croquetas', 'Platos', 230, 6.0, 22.0, 13.0, 1.0, 'unidad', 30, ''],
    ['gazpacho', 'Gazpacho', 'Platos', 40, 0.8, 3.6, 2.5, 0.8, 'vaso', 250, 'salmorejo'],

    // Dulces y snacks
    ['chocolate-negro', 'Chocolate negro 70 %', 'Dulces y snacks', 598, 7.8, 45.9, 42.6, 10.9, 'onza', 10, ''],
    ['chocolate-leche', 'Chocolate con leche', 'Dulces y snacks', 535, 7.6, 59.4, 29.7, 3.4, 'onza', 10, ''],
    ['cookies', 'Galletas tipo cookie', 'Dulces y snacks', 488, 5.5, 64.0, 23.5, 2.5, 'unidad', 15, 'galleta'],
    ['croissant', 'Cruasán', 'Dulces y snacks', 406, 8.2, 45.8, 21.0, 2.6, 'unidad', 60, 'croissant medialuna'],
    ['donut', 'Dónut glaseado', 'Dulces y snacks', 421, 5.0, 50.0, 22.9, 1.5, 'unidad', 60, 'dona rosquilla'],
    ['helado', 'Helado de crema', 'Dulces y snacks', 207, 3.5, 23.6, 11.0, 0.7, 'bola', 70, ''],
    ['chips', 'Patatas chips', 'Dulces y snacks', 536, 7.0, 53.0, 34.6, 4.4, 'bolsa pequeña', 30, 'papas fritas de bolsa'],
    ['palomitas', 'Palomitas sin mantequilla', 'Dulces y snacks', 387, 12.9, 77.8, 4.5, 14.5, 'bol', 25, 'pochoclo cotufas'],
    ['barrita-cereales', 'Barrita de cereales', 'Dulces y snacks', 400, 7.0, 67.0, 11.0, 4.0, 'unidad', 25, ''],
    ['miel', 'Miel', 'Dulces y snacks', 304, 0.3, 82.4, 0, 0.2, 'cucharada', 20, ''],
    ['mermelada', 'Mermelada', 'Dulces y snacks', 250, 0.4, 62.0, 0.1, 1.0, 'cucharada', 20, ''],
    ['azucar', 'Azúcar', 'Dulces y snacks', 387, 0, 100, 0, 0, 'cucharadita', 5, ''],
    ['crema-cacao', 'Crema de cacao y avellanas', 'Dulces y snacks', 539, 6.3, 57.5, 30.9, 3.4, 'cucharada', 15, 'nutella nocilla'],

    // Bebidas
    ['refresco-cola', 'Refresco de cola', 'Bebidas', 42, 0, 10.6, 0, 0, 'lata', 330, 'coca cola gaseosa soda'],
    ['refresco-zero', 'Refresco sin azúcar', 'Bebidas', 1, 0, 0.1, 0, 0, 'lata', 330, 'zero light gaseosa'],
    ['cafe-solo', 'Café solo', 'Bebidas', 2, 0.1, 0, 0, 0, 'taza', 60, 'espresso cafe negro'],
    ['cafe-leche', 'Café con leche semidesnatada', 'Bebidas', 28, 1.9, 2.9, 1.0, 0, 'taza', 200, 'cortado latte'],
    ['zumo-manzana', 'Zumo de manzana', 'Bebidas', 46, 0.1, 11.3, 0.1, 0.2, 'vaso', 200, 'jugo'],
    ['cerveza', 'Cerveza', 'Bebidas', 43, 0.5, 3.6, 0, 0, 'caña', 200, 'birra', 3.9],
    ['vino-tinto', 'Vino tinto', 'Bebidas', 85, 0.1, 2.6, 0, 0, 'copa', 150, 'vino', 10.6]
];

export const FOODS = RAW.map(([id, name, category, kcal, protein, carbs, fat, fiber, servingName, servingG, aliases, alcohol]) => ({
    id,
    name,
    category,
    per100: { kcal, protein, carbs, fat, fiber },
    serving: { name: servingName, grams: servingG },
    aliases: aliases || '',
    ...(alcohol ? { alcohol } : {})
}));

export const FOOD_CATEGORIES = [...new Set(FOODS.map((f) => f.category))];

export function normalizeText(s) {
    return String(s ?? '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z0-9ñ\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

/**
 * Busca alimentos por texto (sin distinguir tildes ni mayúsculas). Todas las
 * palabras de la consulta deben aparecer en el nombre o en los alias.
 * Puntuación: coincidencia al inicio del nombre > palabra completa > subcadena.
 */
export function searchFoods(query, foods = FOODS, limit = 30) {
    const q = normalizeText(query);
    if (!q) return [];
    const tokens = q.split(' ');
    const scored = [];
    for (const food of foods) {
        const name = normalizeText(food.name);
        const hay = `${name} ${normalizeText(food.aliases)}`;
        if (!tokens.every((t) => hay.includes(t))) continue;
        let score = 0;
        if (name.startsWith(q)) score += 100;
        else if (name.includes(q)) score += 50;
        for (const t of tokens) {
            if (new RegExp(`(^|\\s)${t}(\\s|$)`).test(name)) score += 10;
            else if (name.includes(t)) score += 5;
        }
        score -= name.length / 100; // a igualdad, nombres más cortos primero
        scored.push({ food, score });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, limit).map((s) => s.food);
}

/** Mejor coincidencia en la base de datos para un nombre libre (p. ej. devuelto por la IA). */
export function bestMatch(name, foods = FOODS) {
    const tokens = normalizeText(name)
        .split(' ')
        .filter((t) => t.length > 2);
    if (!tokens.length) return null;
    let best = null;
    for (const food of foods) {
        const hay = normalizeText(`${food.name} ${food.aliases}`);
        const hits = tokens.filter((t) => hay.includes(t)).length;
        const ratio = hits / tokens.length;
        if (ratio >= 0.6 && (!best || ratio > best.ratio)) best = { food, ratio };
    }
    return best?.food ?? null;
}
