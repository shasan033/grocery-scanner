// Turns an Open Food Facts product into the fields the sheet needs. Pure.
// Nutrition is per 100 g; a missing value stays null.
export function parseProduct(p, code) {
  const n = p.nutriments || {};
  const r = v => (v == null || v === '' || isNaN(Number(v)) ? null : Math.round(Number(v) * 10) / 10);
  const kcal = n['energy-kcal_100g'] != null ? n['energy-kcal_100g'] : (n['energy_100g'] != null ? n['energy_100g'] / 4.184 : null);
  return {
    code: code, name: p.product_name || code, brand: p.brands || '',
    nutrition: {
      kcal: r(kcal), fat: r(n.fat_100g), satFat: r(n['saturated-fat_100g']), carbs: r(n.carbohydrates_100g),
      sugars: r(n.sugars_100g), fiber: r(n.fiber_100g), protein: r(n.proteins_100g), salt: r(n.salt_100g)
    }
  };
}
