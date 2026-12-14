// A product as the catalog knows it: what it is called and what it holds per 100 g. Pure.
export interface Nutrition {
  kcal: number | null; fat: number | null; satFat: number | null; carbs: number | null;
  sugars: number | null; fiber: number | null; protein: number | null; salt: number | null;
}

export interface Product {
  code: string;   // the barcode (GTIN) it was found under
  name: string;
  brand: string;
  nutrition: Nutrition;
}
