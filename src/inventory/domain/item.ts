// What the person is adding, and the row it becomes on the sheet. Pure.
// Inventory keeps its own copy of the nutrition shape: it does not import the catalog context.
export interface Nutrition {
  kcal: number | null; fat: number | null; satFat: number | null; carbs: number | null;
  sugars: number | null; fiber: number | null; protein: number | null; salt: number | null;
}

export interface ItemDraft {
  name: string;
  brand: string;
  barcode: string;
  nutrition: Nutrition;
  expiry: string;     // yyyy-mm-dd, or '' for no date
  location: string;
}

// The row that goes to the sheet. Quantity and unit are fixed for now. Key order matches the API's item.
export interface ItemRecord {
  name: string;
  brand: string;
  barcode: string;
  quantity: number;
  unit: string;
  expiry: string;
  location: string;
  nutrition: Nutrition;
  notes: string;
}

export function recordFor(d: ItemDraft): ItemRecord {
  return {
    name: d.name, brand: d.brand, barcode: d.barcode, quantity: 1, unit: 'pcs',
    expiry: d.expiry, location: d.location, nutrition: d.nutrition, notes: ''
  };
}
