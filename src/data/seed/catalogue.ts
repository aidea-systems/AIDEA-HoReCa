import type { SeedIndustry } from '../types/organization'
import type { Allergen, StockLocationKind } from '../types/shared'

/**
 * What the sample units stock and sell. Invented, generic names: no brands.
 * Kept as compact rows so the lists can be read and edited like a price list.
 *
 *   stock row     "Name|cost per unit"
 *   product row   "Name|price|allergens|recipe|popularity"
 *   recipe        "item-key:quantity" in the item's unit, "@sub-recipe:portions",
 *                 or "=item-key" for something sold as bought.
 *
 * An item's key is its name in lower case with dashes ("Whole milk" is "whole-milk").
 * Prices and costs are EUR, net of VAT.
 */

export interface CatalogueItem {
  key: string
  name: string
  category: string
  unit: string
  cost: number
  /** Which kind of supplier delivers it. */
  supplier: string
  /** Stock location id (see STOCK_LOCATIONS), or 'bars' to spread across the bars. */
  store: string
  perishable: boolean
}

export interface CatalogueProduct {
  name: string
  category: string
  price: number
  allergens: Allergen[]
  lines: { key: string; qty: number }[]
  components: { key: string; portions: number }[]
  resale?: string
  /** Service periods it is sold in. Empty means all day. */
  services: string[]
  weight: number
}

export interface CatalogueSubRecipe {
  key: string
  name: string
  yield: number
  lossPct: number
  lines: { key: string; qty: number }[]
}

export const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

function stock(category: string, unit: string, supplier: string, store: string, perishable: boolean, rows: string): CatalogueItem[] {
  return rows
    .split(';')
    .map((row) => row.trim())
    .filter(Boolean)
    .map((row) => {
      const [name, cost] = row.split('|')
      return { key: slug(name), name, category, unit, cost: Number(cost), supplier, store, perishable }
    })
}

function parseRecipe(text: string): Pick<CatalogueProduct, 'lines' | 'components' | 'resale'> {
  if (text.startsWith('=')) return { lines: [], components: [], resale: text.slice(1) }
  const lines: CatalogueProduct['lines'] = []
  const components: CatalogueProduct['components'] = []
  for (const token of text.split(',').map((entry) => entry.trim()).filter(Boolean)) {
    const [key, amount] = token.split(':')
    if (key.startsWith('@')) components.push({ key: key.slice(1), portions: Number(amount) })
    else lines.push({ key, qty: Number(amount) })
  }
  return { lines, components }
}

function products(category: string, services: string[], weight: number, rows: string): CatalogueProduct[] {
  return rows
    .split('\n')
    .map((row) => row.trim())
    .filter(Boolean)
    .map((row) => {
      const [name, price, allergens, recipe, popularity] = row.split('|')
      return {
        name,
        category,
        price: Number(price),
        allergens: (allergens ? allergens.split(',') : []) as Allergen[],
        ...parseRecipe(recipe ?? ''),
        services,
        weight: weight * (popularity ? Number(popularity) : 1),
      }
    })
}

const sub = (name: string, portions: number, lossPct: number, recipe: string): CatalogueSubRecipe => ({
  key: slug(name),
  name,
  yield: portions,
  lossPct,
  lines: parseRecipe(recipe).lines,
})

/* ------------------------------------------------------------------ */
/* Stock locations per industry (spec 7.3)                             */
/* ------------------------------------------------------------------ */

export const STOCK_LOCATIONS: Record<SeedIndustry, { id: string; name: string; kind: StockLocationKind }[]> = {
  hotel: [
    { id: 'warehouse', name: 'Central warehouse', kind: 'warehouse' },
    { id: 'housekeeping', name: 'Housekeeping store', kind: 'department-store' },
    { id: 'minibar', name: 'Minibar store', kind: 'department-store' },
    { id: 'maintenance', name: 'Maintenance store', kind: 'department-store' },
    { id: 'front-office', name: 'Front office store', kind: 'department-store' },
  ],
  cafe: [{ id: 'stockroom', name: 'Stockroom', kind: 'stockroom' }],
  restaurant: [
    { id: 'kitchen', name: 'Kitchen storage', kind: 'kitchen-storage' },
    { id: 'cellar', name: 'Cellar', kind: 'cellar' },
    { id: 'bar', name: 'Bar', kind: 'bar' },
  ],
  nightclub: [
    { id: 'stockroom', name: 'Stockroom', kind: 'stockroom' },
    { id: 'main-bar', name: 'Main Bar', kind: 'bar' },
    { id: 'terrace-bar', name: 'Terrace Bar', kind: 'bar' },
    { id: 'vip-bar', name: 'VIP Bar', kind: 'bar' },
  ],
}

/* ------------------------------------------------------------------ */
/* Cafe                                                                */
/* ------------------------------------------------------------------ */

const S = 'stockroom'

const CAFE_STOCK: CatalogueItem[] = [
  ...stock('Coffee', 'kg', 'coffee', S, false, 'Espresso beans|16.5; Decaf espresso beans|18.2; Filter coffee beans|15.4; Single-origin beans|24'),
  ...stock('Coffee', 'L', 'coffee', S, true, 'Cold brew concentrate|6.2'),
  ...stock('Dairy', 'L', 'dairy', S, true, 'Whole milk|0.92; Semi-skimmed milk|0.89; Lactose-free milk|1.25; Oat drink|1.65; Soy drink|1.4; Almond drink|1.95; Coconut drink|2.05; Cream|3.2; Whipping cream|3.6'),
  ...stock('Dairy', 'kg', 'dairy', S, true, 'Butter|7.8; Yoghurt|2.4; Cream cheese|6.5; Mozzarella|7.9; Gouda|8.2'),
  ...stock('Syrups and sauces', 'L', 'dry', S, false, 'Vanilla syrup|7.5; Caramel syrup|7.5; Hazelnut syrup|7.5; Cinnamon syrup|7.8; Chocolate sauce|6.9; White chocolate sauce|7.4; Honey|9.5; Agave syrup|11; Chai concentrate|5.6'),
  ...stock('Tea', 'pcs', 'dry', S, false, 'Green tea bag|0.12; Black tea bag|0.11; Earl Grey tea bag|0.12; Mint tea bag|0.11; Chamomile tea bag|0.11; Rooibos tea bag|0.13; Fruit tea bag|0.12'),
  ...stock('Dry goods', 'kg', 'dry', S, false, 'Matcha powder|62; Hot chocolate powder|9.2; Cocoa powder|11.5; Granola|6.8; Rolled oats|1.9; Chia seeds|8.4; White sugar|1.1; Brown sugar|1.6; Ground cinnamon|14; Salt|0.6; Black pepper|18'),
  ...stock('Bakery', 'pcs', 'bakery', S, true, 'Croissant|0.62; Pain au chocolat|0.74; Almond croissant|0.98; Cinnamon roll|0.85; Blueberry muffin|0.9; Chocolate muffin|0.9; Banana bread slice|0.8; Brownie|0.95; Chocolate chip cookie|0.55; Oat cookie|0.5; Cheesecake slice|1.6; Carrot cake slice|1.5; Chocolate cake slice|1.55; Apple strudel|1.1; Bagel|0.48; Ciabatta roll|0.42; Sourdough slice|0.25; Toast bread slice|0.12; Tortilla wrap|0.3'),
  ...stock('Deli', 'kg', 'fresh', S, true, 'Cooked ham|9.8; Prosciutto|22; Turkey breast|12.5; Tuna in oil|11; Smoked salmon|29; Hummus|6.4; Pesto|13; Tomatoes|2.4; Lettuce|3.1; Cucumber|1.9; Rocket|8.5'),
  ...stock('Deli', 'pcs', 'fresh', S, true, 'Eggs|0.24; Avocado|1.05'),
  ...stock('Deli', 'L', 'dry', S, false, 'Mayonnaise|3.8; Mustard|3.2; Olive oil|8.9'),
  ...stock('Fruit', 'kg', 'fresh', S, true, 'Oranges|1.3; Lemons|1.9; Bananas|1.4; Frozen berries|5.6; Fresh ginger|6.2; Fresh mint|14; Apples|1.5'),
  ...stock('Fruit', 'L', 'drinks', S, true, 'Apple juice|1.3; Orange juice|1.8'),
  ...stock('Bottled drinks', 'pcs', 'drinks', S, false, 'Still water 0.5 L|0.32; Sparkling water 0.5 L|0.34; Cola 0.33 L|0.62; Lemonade bottle|0.85; Iced tea bottle|0.8; Kombucha bottle|1.45; Juice bottle|0.9; Energy drink can|0.95'),
  ...stock('Packaging', 'pcs', 'packaging', S, false, 'Paper cup 8 oz|0.06; Paper cup 12 oz|0.07; Paper cup 16 oz|0.08; Cup lid small|0.03; Cup lid large|0.03; Cold cup 16 oz|0.09; Cold cup lid|0.03; Paper straw|0.02; Cup sleeve|0.03; Paper bag small|0.04; Paper bag large|0.07; Takeaway box|0.18; Sandwich wrap paper|0.03; Carrier tray|0.11; Wooden stirrer|0.01; Sugar sachet white|0.01; Sugar sachet brown|0.02; Sweetener sachet|0.02; Napkin pack|1.9; Receipt paper roll|0.9'),
  ...stock('Cleaning', 'L', 'cleaning', S, false, 'Dish detergent|3.4; Surface sanitiser|4.2; Descaler|6.5; Milk system cleaner|9.8; Floor cleaner|2.9; Glass cleaner|2.6; Hand soap|3.1'),
  ...stock('Cleaning', 'pcs', 'cleaning', S, false, 'Espresso machine cleaning tablet|0.35; Bin bag|0.09; Paper towel roll|1.2; Disposable gloves pair|0.08; Microfibre cloth|0.9; Sponge|0.4; Toilet paper roll|0.35'),
  ...stock('Other', 'pcs', 'packaging', S, false, 'Water filter cartridge|38; Retail coffee bag 250 g|5.4; Reusable cup|4.2; Tea tin|3.9'),
  ...stock('Other', 'kg', 'drinks', S, true, 'Ice|0.3'),
]

const CAFE_PRODUCTS: CatalogueProduct[] = [
  ...products('Coffee', [], 10, `
    Espresso|1.8||espresso-beans:0.009|1.6
    Double espresso|2.4||espresso-beans:0.018
    Espresso macchiato|2|milk|espresso-beans:0.009,whole-milk:0.03|0.8
    Americano|2.3||espresso-beans:0.018|1.2
    Cappuccino|2.8|milk|espresso-beans:0.018,whole-milk:0.15|2.6
    Flat white|3.1|milk|espresso-beans:0.018,whole-milk:0.13|1.8
    Caffè latte|3|milk|espresso-beans:0.018,whole-milk:0.22|2
    Cortado|2.5|milk|espresso-beans:0.018,whole-milk:0.06|0.6
    Mocha|3.5|milk|espresso-beans:0.018,whole-milk:0.2,chocolate-sauce:0.025|0.6
    Vanilla latte|3.5|milk|espresso-beans:0.018,whole-milk:0.22,vanilla-syrup:0.02|0.7
    Caramel latte|3.5|milk|espresso-beans:0.018,whole-milk:0.22,caramel-syrup:0.02|0.7
    Hazelnut latte|3.5|milk,nuts|espresso-beans:0.018,whole-milk:0.22,hazelnut-syrup:0.02|0.4
    Oat flat white|3.5||espresso-beans:0.018,oat-drink:0.13|0.8
    Decaf cappuccino|2.9|milk|decaf-espresso-beans:0.018,whole-milk:0.15|0.3
    Filter coffee|2.2||filter-coffee-beans:0.015|0.7
    Iced latte|3.4|milk|espresso-beans:0.018,whole-milk:0.2,ice:0.12|0.9
    Iced americano|2.8||espresso-beans:0.018,ice:0.15|0.4
    Cold brew|3.3||cold-brew-concentrate:0.1,ice:0.12|0.5
  `),
  ...products('Tea and hot drinks', [], 3, `
    Green tea|2.4||green-tea-bag:1
    Black tea|2.3||black-tea-bag:1
    Earl Grey|2.4||earl-grey-tea-bag:1
    Mint tea|2.3||mint-tea-bag:1
    Chamomile tea|2.3||chamomile-tea-bag:1|0.6
    Matcha latte|3.9|milk|matcha-powder:0.003,whole-milk:0.22|1.2
    Chai latte|3.6|milk|chai-concentrate:0.08,whole-milk:0.18|1.2
    Hot chocolate|3.2|milk|hot-chocolate-powder:0.03,whole-milk:0.22|1.6
  `),
  ...products('Cold drinks', [], 3, `
    Fresh orange juice|3.6||oranges:0.35|1.8
    Lemonade|3||lemons:0.08,white-sugar:0.02,fresh-mint:0.003,ice:0.1|1.2
    Berry smoothie|4.2|milk|frozen-berries:0.12,bananas:0.1,yoghurt:0.1,apple-juice:0.1
    Still water 0.5 L|1.9||=still-water-0-5-l|1.6
    Sparkling water 0.5 L|1.9||=sparkling-water-0-5-l
    Cola|2.6||=cola-0-33-l
    Iced tea|2.6||=iced-tea-bottle|0.7
    Kombucha|3.6||=kombucha-bottle|0.5
    Bottled juice|2.6||=juice-bottle|0.7
  `),
  ...products('Bakery', [], 4, `
    Croissant|1.9|gluten,milk,eggs|=croissant|2.4
    Pain au chocolat|2.2|gluten,milk,eggs,soy|=pain-au-chocolat|1.4
    Almond croissant|2.8|gluten,milk,eggs,nuts|=almond-croissant
    Cinnamon roll|2.6|gluten,milk,eggs|=cinnamon-roll|1.2
    Blueberry muffin|2.5|gluten,milk,eggs|=blueberry-muffin
    Chocolate muffin|2.5|gluten,milk,eggs,soy|=chocolate-muffin
    Banana bread|2.4|gluten,eggs,nuts|=banana-bread-slice|0.8
    Brownie|2.7|gluten,milk,eggs,nuts|=brownie
    Chocolate chip cookie|1.8|gluten,milk,eggs,soy|=chocolate-chip-cookie|1.3
    Cheesecake|3.9|gluten,milk,eggs|=cheesecake-slice|0.8
    Carrot cake|3.7|gluten,milk,eggs,nuts|=carrot-cake-slice|0.7
    Chocolate cake|3.8|gluten,milk,eggs|=chocolate-cake-slice|0.7
    Apple strudel|2.9|gluten,milk|=apple-strudel|0.6
  `),
  ...products('Food', [], 3, `
    Ham and cheese toastie|4.6|gluten,milk|toast-bread-slice:2,cooked-ham:0.05,gouda:0.04,butter:0.01|1.6
    Prosciutto ciabatta|5.6|gluten,milk|ciabatta-roll:1,prosciutto:0.05,mozzarella:0.05,rocket:0.01,olive-oil:0.005|1.2
    Turkey bagel|5.2|gluten,milk,sesame|bagel:1,turkey-breast:0.06,cream-cheese:0.03,lettuce:0.015
    Tuna wrap|5|gluten,fish,eggs|tortilla-wrap:1,tuna-in-oil:0.07,mayonnaise:0.015,lettuce:0.02,cucumber:0.03
    Avocado toast|5.4|gluten|sourdough-slice:2,avocado:1,lemons:0.01,olive-oil:0.005|1.3
    Salmon bagel|6.4|gluten,milk,fish,sesame|bagel:1,smoked-salmon:0.05,cream-cheese:0.03,cucumber:0.02
    Caprese ciabatta|4.9|gluten,milk,nuts|ciabatta-roll:1,mozzarella:0.07,tomatoes:0.06,pesto:0.012
    Granola bowl|4.4|gluten,milk,nuts|granola:0.06,yoghurt:0.15,frozen-berries:0.04,honey:0.01
    Hummus wrap|4.8|gluten,sesame|tortilla-wrap:1,hummus:0.06,cucumber:0.03,tomatoes:0.04,rocket:0.01|0.7
  `),
  ...products('Retail', [], 0.4, `
    Coffee beans 250 g|9.9||=retail-coffee-bag-250-g
    Reusable cup|9.5||=reusable-cup|0.5
  `),
]

/** A hotel lobby bar is a cafe that also pours a short bar list. */
const CAFE_BAR_STOCK: CatalogueItem[] = [
  ...stock('Bar', 'pcs', 'wine', S, false, 'House white wine 0.75 L|4.8; House red wine 0.75 L|5; Prosecco 0.75 L|8.2'),
  ...stock('Bar', 'pcs', 'drinks', S, false, 'Lager bottle 0.33 L|0.85; Tonic 0.2 L|0.55'),
  ...stock('Bar', 'pcs', 'spirits', S, false, 'Gin 0.7 L|14.5; Aperitivo bitter 0.7 L|11.5'),
  ...stock('Bar', 'kg', 'fresh', S, true, 'Limes|3.4'),
]

const CAFE_BAR_PRODUCTS: CatalogueProduct[] = products('Bar', [], 2.5, `
  Glass of white wine|5.5|sulphites|house-white-wine-0-75-l:0.2
  Glass of red wine|5.5|sulphites|house-red-wine-0-75-l:0.2
  Glass of prosecco|6.5|sulphites|prosecco-0-75-l:0.17
  Lager 0.33 L|4.2|gluten|=lager-bottle-0-33-l|1.4
  Gin and tonic|8.5||gin-0-7-l:0.0571,tonic-0-2-l:1,limes:0.02|1.2
  Aperitivo spritz|7.5|sulphites|aperitivo-bitter-0-7-l:0.0857,prosecco-0-75-l:0.12,sparkling-water-0-5-l:0.2|1.3
`)

/* ------------------------------------------------------------------ */
/* Restaurant                                                          */
/* ------------------------------------------------------------------ */

const K = 'kitchen'

const RESTAURANT_STOCK: CatalogueItem[] = [
  ...stock('Meat', 'kg', 'butcher', K, true, 'Beef tenderloin|38; Beef ribeye|29; Beef cheeks|14.5; Minced beef|9.8; Veal loin|27; Lamb rack|31; Pork belly|8.9; Chicken breast|8.4; Chicken thigh|6.2; Duck breast|19.5; Pancetta|13; Prosciutto|22'),
  ...stock('Fish and seafood', 'kg', 'fish', K, true, 'Sea bass|16.5; Sea bream|14.8; Tuna loin|34; Octopus|18.5; Squid|13.2; Shrimp|21; Mussels|4.8; Scampi|36; Salmon fillet|19; Anchovies|16'),
  ...stock('Dairy', 'kg', 'dairy', K, true, 'Butter|7.8; Parmesan|19.5; Mozzarella|7.9; Burrata|14; Goat cheese|15.5; Mascarpone|8.6; Sheep cheese|21; Yoghurt|2.4'),
  ...stock('Dairy', 'L', 'dairy', K, true, 'Cream|3.2; Whole milk|0.92'),
  ...stock('Dairy', 'pcs', 'dairy', K, true, 'Eggs|0.24'),
  ...stock('Vegetables', 'kg', 'fresh', K, true, 'Potatoes|1.1; Onions|0.9; Garlic|6.5; Carrots|1; Celery|2.2; Tomatoes|2.4; Cherry tomatoes|4.6; Zucchini|2.1; Eggplant|2.3; Bell peppers|3.2; Spinach|5.4; Rocket|8.5; Lettuce|3.1; Mushrooms|6.9; Asparagus|9.5; Leek|2.6; Fennel|3.4; Beetroot|1.8; Swiss chard|3.2; Black truffle|640'),
  ...stock('Fruit', 'kg', 'fresh', K, true, 'Lemons|1.9; Oranges|1.3; Mixed berries|9.5; Figs|8.2; Apples|1.5; Pears|2.2'),
  ...stock('Herbs', 'kg', 'fresh', K, true, 'Parsley|9; Basil|16; Rosemary|14; Thyme|15; Sage|15; Dill|12; Chives|18; Mint|14'),
  ...stock('Dry goods', 'kg', 'dry', K, false, 'Flour type 00|1.1; Semolina|1.4; Arborio rice|3.2; Dry pasta|2.1; Polenta|1.6; Lentils|2.8; Chickpeas|2.6; Breadcrumbs|2.2; Sugar|1.1; Sea salt|0.9; Black pepper|18; Capers|12; Olives|7.4; Pine nuts|42; Walnuts|11; Almonds|12.5; Honey|9.5; Dark chocolate|13.5; Cocoa powder|11.5; Vanilla pods|290; Gelatine|24; Fresh yeast|3.8; Dried porcini|68'),
  ...stock('Dry goods', 'L', 'dry', K, false, 'Olive oil|8.9; Sunflower oil|1.9; Balsamic vinegar|7.2; White wine vinegar|2.4; Tomato passata|1.7; Veal stock|4.8; Fish stock|4.2; Soy sauce|5.5'),
  ...stock('Bread', 'pcs', 'bakery', K, true, 'Bread loaf|1.9; Focaccia|2.4; Burger bun|0.45'),
  ...stock('Wine', 'pcs', 'wine', 'cellar', false, 'Malvazija 0.75 L|9.5; Graševina 0.75 L|7.2; Pošip 0.75 L|12.5; Chardonnay 0.75 L|11; Sauvignon blanc 0.75 L|10.5; Rosé 0.75 L|8.5; Plavac mali 0.75 L|13.5; Teran 0.75 L|11.5; Merlot 0.75 L|9.8; Cabernet sauvignon 0.75 L|12; Dingač 0.75 L|24; Sparkling brut 0.75 L|14; Prosecco 0.75 L|8.2; Dessert wine 0.375 L|16; House white 1 L|4.2; House red 1 L|4.4'),
  ...stock('Beer and spirits', 'pcs', 'spirits', 'bar', false, 'Lager keg 30 L|62; Pilsner bottle 0.33 L|0.95; Craft IPA bottle 0.33 L|1.6; Alcohol-free beer 0.33 L|0.9; Gin 0.7 L|16; Vodka 0.7 L|12; White rum 0.7 L|13; Whisky 0.7 L|19; Aperitivo bitter 0.7 L|11.5; Sweet vermouth 0.75 L|9.5; Grape brandy 1 L|11; Herbal liqueur 0.7 L|10.5; Limoncello 0.7 L|9.8'),
  ...stock('Soft drinks', 'pcs', 'drinks', 'bar', false, 'Still water 0.75 L|0.55; Sparkling water 0.75 L|0.58; Cola 0.25 L|0.6; Tonic 0.2 L|0.55; Orange juice 1 L|1.8; Apple juice 1 L|1.3'),
  ...stock('Coffee and tea', 'kg', 'coffee', 'bar', false, 'Espresso beans|16.5'),
  ...stock('Coffee and tea', 'pcs', 'dry', 'bar', false, 'Tea bag assorted|0.12'),
  ...stock('Consumables', 'pcs', 'packaging', K, false, 'Paper napkin pack|1.9; Candle|0.4; Takeaway box|0.18; Vacuum bag|0.07; Baking paper roll|3.2; Cling film roll|4.1; Aluminium foil roll|3.6; Disposable gloves pair|0.08; Piping bag|0.12; Kitchen twine roll|2.4; Receipt paper roll|0.9; Toothpick box|0.8'),
  ...stock('Cleaning', 'L', 'cleaning', K, false, 'Dish detergent|3.4; Surface sanitiser|4.2; Degreaser|5.1; Oven cleaner|6.8; Rinse aid|4.4; Floor cleaner|2.9; Hand soap|3.1'),
  ...stock('Cleaning', 'pcs', 'cleaning', K, false, 'Dishwasher salt bag|0.7; Bin bag|0.09; Paper towel roll|1.2; Scouring pad|0.3; Probe wipes pack|2.1'),
]

const RESTAURANT_SUB_RECIPES: CatalogueSubRecipe[] = [
  sub('Fresh pasta dough', 10, 0.03, 'flour-type-00:1,semolina:0.2,eggs:10,olive-oil:0.02'),
  sub('Demi-glace', 20, 0.45, 'veal-stock:4,onions:0.5,carrots:0.3,celery:0.2,tomato-passata:0.2,butter:0.1'),
  sub('Tomato sauce', 12, 0.12, 'tomato-passata:2,onions:0.3,garlic:0.03,olive-oil:0.1,basil:0.02'),
  sub('Beef ragù', 10, 0.2, 'beef-cheeks:1.5,onions:0.4,carrots:0.3,celery:0.2,tomato-passata:1,veal-stock:1'),
]

const LUNCH_DINNER = ['lunch', 'dinner']

const RESTAURANT_PRODUCTS: CatalogueProduct[] = [
  ...products('Starters', LUNCH_DINNER, 3, `
    Beef tartare|14.5|eggs,gluten,mustard|beef-tenderloin:0.09,eggs:1,capers:0.005,olive-oil:0.01,bread-loaf:0.1|1.2
    Octopus salad|13.5|molluscs|octopus:0.12,potatoes:0.08,olive-oil:0.015,parsley:0.003,lemons:0.02|1.3
    Burrata with tomatoes|11.5|milk|burrata:0.12,cherry-tomatoes:0.1,basil:0.003,olive-oil:0.01|1.4
    Prosciutto and sheep cheese|12.5|milk|prosciutto:0.07,sheep-cheese:0.06,olives:0.02
    Tuna tartare|15|fish,soy|tuna-loin:0.09,soy-sauce:0.01,lemons:0.02,chives:0.002|0.8
    Grilled squid|12.5|molluscs|squid:0.18,garlic:0.005,parsley:0.003,olive-oil:0.015,lemons:0.03
    Mussels buzara|11|molluscs,gluten,sulphites|mussels:0.4,garlic:0.01,parsley:0.005,breadcrumbs:0.01,olive-oil:0.02|0.9
    Beetroot and goat cheese salad|10.5|milk,nuts|beetroot:0.15,goat-cheese:0.05,walnuts:0.015,rocket:0.03|0.8
  `),
  ...products('Soups', LUNCH_DINNER, 2, `
    Fish soup|7.5|fish,celery|fish-stock:0.25,sea-bream:0.04,arborio-rice:0.02,parsley:0.002
    Beef soup with noodles|6|gluten,celery,eggs|veal-stock:0.25,dry-pasta:0.03,carrots:0.03|1.2
    Tomato soup|6|milk|tomato-passata:0.2,cream:0.03,basil:0.002|0.8
  `),
  ...products('Pasta and risotto', LUNCH_DINNER, 3.5, `
    Truffle pasta|19.5|gluten,eggs,milk|@fresh-pasta-dough:1,black-truffle:0.004,butter:0.03,parmesan:0.03|1.3
    Scampi risotto|21|shellfish,milk,fish|arborio-rice:0.09,scampi:0.12,fish-stock:0.3,butter:0.02,garlic:0.003
    Mushroom risotto|15.5|milk|arborio-rice:0.09,mushrooms:0.12,dried-porcini:0.004,butter:0.02,parmesan:0.03,veal-stock:0.3
    Seafood pasta|18.5|gluten,eggs,shellfish,molluscs|@fresh-pasta-dough:1,@tomato-sauce:0.5,shrimp:0.06,mussels:0.12,squid:0.06|1.2
    Ragù pappardelle|16|gluten,eggs,celery|@fresh-pasta-dough:1,@beef-ragu:1,parmesan:0.02|1.4
    Beef cheeks with gnocchi|19|gluten,eggs,celery|beef-cheeks:0.22,potatoes:0.2,flour-type-00:0.05,@demi-glace:1|1.1
  `),
  ...products('Meat', LUNCH_DINNER, 3, `
    Beef tenderloin steak|34|milk,celery|beef-tenderloin:0.22,butter:0.02,@demi-glace:1,potatoes:0.2,rosemary:0.002|1.5
    Ribeye steak|31|milk|beef-ribeye:0.3,potatoes:0.2,butter:0.02,thyme:0.002|1.2
    Beef burger|16.5|gluten,milk,eggs,mustard|minced-beef:0.18,burger-bun:1,tomatoes:0.04,lettuce:0.02,potatoes:0.2|1.4
    Veal escalope|23|gluten,eggs|veal-loin:0.18,breadcrumbs:0.04,eggs:1,potatoes:0.2,lemons:0.03
    Lamb rack|32||lamb-rack:0.28,swiss-chard:0.15,potatoes:0.15,garlic:0.005|0.7
    Pork belly|19.5||pork-belly:0.25,polenta:0.08,carrots:0.08|0.8
    Chicken supreme|17.5|milk|chicken-breast:0.2,mushrooms:0.08,cream:0.05,potatoes:0.2|1.1
    Duck breast|26||duck-breast:0.2,figs:0.05,potatoes:0.15,honey:0.01|0.7
  `),
  ...products('Fish', LUNCH_DINNER, 3, `
    Sea bass fillet|25|fish|sea-bass:0.22,swiss-chard:0.15,potatoes:0.15,olive-oil:0.02,lemons:0.03|1.4
    Whole sea bream|23|fish|sea-bream:0.4,swiss-chard:0.15,potatoes:0.15,olive-oil:0.02
    Tuna steak|28|fish,sesame|tuna-loin:0.2,rocket:0.03,cherry-tomatoes:0.06,olive-oil:0.015|0.9
    Grilled octopus|24|molluscs|octopus:0.25,potatoes:0.15,olive-oil:0.02,parsley:0.003
    Salmon fillet|22|fish,milk|salmon-fillet:0.2,asparagus:0.1,butter:0.015,lemons:0.03|0.8
    Shrimp buzara|22|shellfish,gluten,sulphites|shrimp:0.22,garlic:0.01,tomato-passata:0.08,breadcrumbs:0.01,parsley:0.004|0.8
  `),
  ...products('Vegetarian', LUNCH_DINNER, 1.5, `
    Grilled vegetables plate|13.5||zucchini:0.12,eggplant:0.12,bell-peppers:0.1,mushrooms:0.06,olive-oil:0.02
    Eggplant parmigiana|14.5|milk|eggplant:0.25,@tomato-sauce:1,mozzarella:0.08,parmesan:0.03,basil:0.003
  `),
  ...products('Sides', LUNCH_DINNER, 2.5, `
    French fries|4.5||potatoes:0.25,sunflower-oil:0.03|1.5
    Swiss chard with potatoes|5||swiss-chard:0.15,potatoes:0.12,garlic:0.004,olive-oil:0.015
    Mixed salad|4.5||lettuce:0.08,tomatoes:0.06,rocket:0.02,olive-oil:0.01,white-wine-vinegar:0.005
    Grilled vegetables|5.5||zucchini:0.08,eggplant:0.08,bell-peppers:0.06,olive-oil:0.01|0.7
    Bread basket|2.5|gluten|bread-loaf:0.3,olive-oil:0.01|1.6
  `),
  ...products('Desserts', LUNCH_DINNER, 2, `
    Chocolate fondant|8|gluten,milk,eggs|dark-chocolate:0.06,butter:0.04,eggs:1,sugar:0.03,flour-type-00:0.02|1.3
    Panna cotta|6.5|milk|cream:0.12,sugar:0.02,gelatine:0.003,mixed-berries:0.04,vanilla-pods:0.0005
    Tiramisu|7|milk,eggs,gluten|mascarpone:0.08,eggs:1,espresso-beans:0.008,cocoa-powder:0.003,sugar:0.02|1.3
    Pear and almond tart|7|gluten,milk,eggs,nuts|pears:0.1,almonds:0.03,flour-type-00:0.04,butter:0.03,sugar:0.03,eggs:0.5|0.7
    Cheese plate|12|milk,nuts|sheep-cheese:0.05,goat-cheese:0.05,parmesan:0.04,honey:0.01,walnuts:0.02|0.5
  `),
  ...products('Wine', LUNCH_DINNER, 2, `
    Glass of Malvazija|5.5|sulphites|malvazija-0-75-l:0.2|2
    Glass of Graševina|4.5|sulphites|grasevina-0-75-l:0.2|1.6
    Glass of Plavac mali|6.5|sulphites|plavac-mali-0-75-l:0.2|1.6
    Glass of rosé|5|sulphites|rose-0-75-l:0.2
    Glass of sparkling|6.5|sulphites|sparkling-brut-0-75-l:0.17
    Bottle of Malvazija|29|sulphites|=malvazija-0-75-l|0.6
    Bottle of Pošip|38|sulphites|=posip-0-75-l|0.4
    Bottle of Plavac mali|42|sulphites|=plavac-mali-0-75-l|0.4
    Bottle of Dingač|72|sulphites|=dingac-0-75-l|0.15
    Bottle of Teran|34|sulphites|=teran-0-75-l|0.3
    Bottle of Chardonnay|33|sulphites|=chardonnay-0-75-l|0.3
    House wine 0.5 L|9|sulphites|house-white-1-l:0.5|1.2
  `),
  ...products('Drinks', LUNCH_DINNER, 2.5, `
    Draught lager 0.5 L|4.5|gluten|lager-keg-30-l:0.0167|2
    Pilsner bottle|4.2|gluten|=pilsner-bottle-0-33-l
    Craft IPA|5.5|gluten|=craft-ipa-bottle-0-33-l|0.6
    Gin and tonic|8.5||gin-0-7-l:0.0571,tonic-0-2-l:1,lemons:0.02
    Aperitivo spritz|7.5|sulphites|aperitivo-bitter-0-7-l:0.0857,prosecco-0-75-l:0.12,sparkling-water-0-75-l:0.1|1.4
    Negroni|9|sulphites|gin-0-7-l:0.043,aperitivo-bitter-0-7-l:0.043,sweet-vermouth-0-75-l:0.04|0.5
    Grape brandy|3.5||grape-brandy-1-l:0.03|0.6
    Still water 0.75 L|4.5||=still-water-0-75-l|2.4
    Sparkling water 0.75 L|4.5||=sparkling-water-0-75-l|1.8
    Cola|3.2||=cola-0-25-l
    Orange juice|3.4||orange-juice-1-l:0.2|0.7
    Espresso|2.2||espresso-beans:0.009|2.6
    Tea|2.5||tea-bag-assorted:1|0.5
  `),
]

/** Sold only where the restaurant has a breakfast service (the hotel outlet). */
const BREAKFAST_PRODUCTS: CatalogueProduct[] = products('Breakfast', ['breakfast'], 4, `
  Breakfast buffet|16|gluten,milk,eggs,nuts|bread-loaf:0.2,eggs:2,butter:0.02,prosciutto:0.03,yoghurt:0.1,mixed-berries:0.03,espresso-beans:0.012,orange-juice-1-l:0.2|5
  Omelette|7.5|eggs,milk|eggs:3,butter:0.015,mushrooms:0.04,bread-loaf:0.1
  Eggs Benedict with salmon|9.5|eggs,milk,gluten,fish|eggs:2,salmon-fillet:0.06,butter:0.03,bread-loaf:0.1,lemons:0.01|0.8
  Pancakes with berries|7|gluten,milk,eggs|flour-type-00:0.08,whole-milk:0.12,eggs:1,mixed-berries:0.05,honey:0.015|0.9
  Fresh fruit plate|7||apples:0.1,pears:0.1,oranges:0.15,mixed-berries:0.05|0.6
  Yoghurt with honey and walnuts|5.5|milk,nuts|yoghurt:0.2,honey:0.02,walnuts:0.02|0.7
`)

/* ------------------------------------------------------------------ */
/* Nightclub                                                           */
/* ------------------------------------------------------------------ */

const B = 'bars'
const R = 'stockroom'

const NIGHTCLUB_STOCK: CatalogueItem[] = [
  ...stock('Spirits', 'pcs', 'spirits', B, false, 'Vodka 0.7 L|11.5; Vodka 1 L|15.5; Premium vodka 0.7 L|24; Premium vodka 1.75 L|68; Gin 0.7 L|14.5; Premium gin 0.7 L|26; Pink gin 0.7 L|17; White rum 0.7 L|12.5; Dark rum 0.7 L|14; Spiced rum 0.7 L|15; Aged rum 0.7 L|29; Tequila blanco 0.7 L|19; Tequila reposado 0.7 L|27; Blended whisky 0.7 L|15; Bourbon 0.7 L|21; Single malt whisky 0.7 L|38; Irish whiskey 0.7 L|20; Cognac 0.7 L|36; Grape brandy 1 L|11'),
  ...stock('Liqueurs', 'pcs', 'spirits', B, false, 'Triple sec 0.7 L|10.5; Coffee liqueur 0.7 L|13; Herbal liqueur 0.7 L|10.5; Herbal bitter 0.7 L|15.5; Amaretto 0.7 L|12; Peach schnapps 0.7 L|9.5; Blue curaçao 0.7 L|9.8; Elderflower liqueur 0.7 L|16; Aperitivo bitter 0.7 L|11.5; Dry vermouth 0.75 L|9; Sweet vermouth 0.75 L|9.5; Cream liqueur 0.7 L|13.5; Sambuca 0.7 L|12.5'),
  ...stock('Sparkling and wine', 'pcs', 'wine', B, false, 'Prosecco 0.75 L|8.2; Champagne brut 0.75 L|34; Champagne rosé 0.75 L|46; Champagne magnum 1.5 L|88; Prestige champagne 0.75 L|145; House sparkling 0.75 L|5.6; House white wine 0.75 L|4.8; House red wine 0.75 L|5; Rosé wine 0.75 L|6.2'),
  ...stock('Beer', 'pcs', 'drinks', B, false, 'Lager bottle 0.33 L|0.85; Premium lager bottle 0.33 L|1.1; IPA bottle 0.33 L|1.6; Alcohol-free beer 0.33 L|0.9; Cider bottle 0.33 L|1.2; Lager keg 30 L|62'),
  ...stock('Mixers and soft drinks', 'pcs', 'drinks', B, false, 'Tonic 0.2 L|0.55; Cola 0.25 L|0.6; Cola zero 0.25 L|0.6; Lemon soda 0.25 L|0.6; Ginger beer 0.2 L|0.75; Ginger ale 0.2 L|0.65; Soda water 0.2 L|0.4; Energy drink 0.25 L|0.95; Sugar-free energy drink 0.25 L|0.95; Still water 0.33 L|0.28; Sparkling water 0.33 L|0.3; Still water 0.75 L|0.55'),
  ...stock('Mixers and soft drinks', 'L', 'drinks', B, true, 'Orange juice|1.8; Cranberry juice|2.4; Pineapple juice|2.1; Tomato juice|1.9; Apple juice|1.3'),
  ...stock('Bar supplies', 'kg', 'fresh', B, true, 'Limes|3.4; Lemons|1.9; Oranges|1.3; Fresh mint|14; Cucumber|1.9; Ice cubes|0.25; Crushed ice|0.28'),
  ...stock('Bar supplies', 'kg', 'dry', R, false, 'White sugar|1.1; Brown sugar|1.6; Sea salt|0.9'),
  ...stock('Bar supplies', 'L', 'dry', B, false, 'Sugar syrup|2.2; Grenadine|6.5; Lime cordial|5.4; Passion fruit purée|9.8; Strawberry purée|8.6; Coconut cream|6.2; Aromatic bitters|38; Coffee concentrate|6.2'),
  ...stock('Bar supplies', 'pcs', 'dry', R, false, 'Cocktail cherries jar|4.5; Olives jar|3.2'),
  ...stock('Consumables', 'pcs', 'packaging', R, false, 'Plastic cup 0.3 L|0.05; Plastic cup 0.5 L|0.06; Shot cup|0.03; Paper straw|0.02; Cocktail napkin pack|1.4; Wristband green|0.04; Wristband gold|0.05; Wristband black|0.05; Wristband silver|0.05; Hand stamp ink|4.5; Bottle sparkler|0.45; Ice bucket|6.5; Bar mat|7.5; Pour spout|0.6; Cloakroom ticket roll|1.8; Earplugs pair|0.15; Glow stick|0.12; Printer roll|0.9'),
  ...stock('Glassware', 'pcs', 'technical', R, false, 'Highball glass|1.2; Tumbler glass|1.3; Champagne flute|1.6; Shot glass|0.6; Wine glass|1.5; Cocktail coupe|2.2; Beer glass 0.3 L|1.1'),
  ...stock('Cleaning', 'L', 'cleaning', R, false, 'Glass-wash detergent|4.6; Rinse aid|4.4; Surface sanitiser|4.2; Floor cleaner|2.9; Hand soap|3.1; Toilet cleaner|2.7'),
  ...stock('Cleaning', 'pcs', 'cleaning', R, false, 'Bin bag|0.09; Paper towel roll|1.2; Toilet paper roll|0.35; Mop head|3.8; Disposable gloves pair|0.08'),
  ...stock('Safety and production', 'pcs', 'technical', R, false, 'First-aid kit refill|18; Fire blanket|14; Torch battery|0.9; Cable tie pack|2.2; Gaffer tape roll|7.5; Confetti cannon|6.5; CO2 cylinder|42; Fog fluid 5 L|19'),
]

const NIGHTCLUB_PRODUCTS: CatalogueProduct[] = [
  ...products('Spirits and mixers', [], 6, `
    Vodka shot|4||vodka-0-7-l:0.0429|1.2
    Vodka with mixer|7.5||vodka-0-7-l:0.0571,cola-0-25-l:1,ice-cubes:0.15|3
    Premium vodka with mixer|10.5||premium-vodka-0-7-l:0.0571,tonic-0-2-l:1,ice-cubes:0.15|0.9
    Gin and tonic|8.5||gin-0-7-l:0.0571,tonic-0-2-l:1,limes:0.02,ice-cubes:0.15|2.2
    Premium gin and tonic|11.5||premium-gin-0-7-l:0.0571,tonic-0-2-l:1,cucumber:0.02,ice-cubes:0.15|0.8
    Rum and cola|7.5||white-rum-0-7-l:0.0571,cola-0-25-l:1,limes:0.01,ice-cubes:0.15|1.8
    Spiced rum and cola|8||spiced-rum-0-7-l:0.0571,cola-0-25-l:1,ice-cubes:0.15|0.7
    Whisky and cola|8||blended-whisky-0-7-l:0.0571,cola-0-25-l:1,ice-cubes:0.15|1.4
    Bourbon and cola|9.5||bourbon-0-7-l:0.0571,cola-0-25-l:1,ice-cubes:0.15|0.5
    Single malt|12||single-malt-whisky-0-7-l:0.0571|0.2
    Tequila shot|4.5||tequila-blanco-0-7-l:0.0429,limes:0.01,sea-salt:0.001|1.3
    Herbal bitter shot|4||herbal-bitter-0-7-l:0.0429|1.5
    Sambuca shot|4||sambuca-0-7-l:0.0429|0.5
    Herbal liqueur shot|3.5||herbal-liqueur-0-7-l:0.0429|0.8
    Cognac|12|sulphites|cognac-0-7-l:0.0571|0.15
  `),
  ...products('Cocktails', [], 3, `
    Mojito|9.5||white-rum-0-7-l:0.0714,limes:0.05,fresh-mint:0.008,brown-sugar:0.01,soda-water-0-2-l:1,crushed-ice:0.2|1.6
    Aperitivo spritz|8.5|sulphites|aperitivo-bitter-0-7-l:0.0857,prosecco-0-75-l:0.12,soda-water-0-2-l:0.5,ice-cubes:0.15|1.8
    Espresso martini|10.5|milk|vodka-0-7-l:0.0571,coffee-liqueur-0-7-l:0.0286,coffee-concentrate:0.03,sugar-syrup:0.01|1.5
    Margarita|10||tequila-blanco-0-7-l:0.0714,triple-sec-0-7-l:0.0286,limes:0.04,sea-salt:0.001
    Cosmopolitan|10||vodka-0-7-l:0.0571,triple-sec-0-7-l:0.0214,cranberry-juice:0.03,limes:0.02|0.7
    Long Island iced tea|12||vodka-0-7-l:0.0214,gin-0-7-l:0.0214,white-rum-0-7-l:0.0214,tequila-blanco-0-7-l:0.0214,triple-sec-0-7-l:0.0214,cola-0-25-l:1,lemons:0.02|1.2
    Negroni|10|sulphites|gin-0-7-l:0.043,aperitivo-bitter-0-7-l:0.043,sweet-vermouth-0-75-l:0.04|0.5
    Passion fruit martini|11|sulphites|vodka-0-7-l:0.0571,passion-fruit-puree:0.04,sugar-syrup:0.01,prosecco-0-75-l:0.05|1.3
    Strawberry daiquiri|10||white-rum-0-7-l:0.0714,strawberry-puree:0.05,limes:0.03,crushed-ice:0.2|0.8
    Piña colada|10.5|milk|white-rum-0-7-l:0.0714,coconut-cream:0.04,pineapple-juice:0.1,crushed-ice:0.2|0.7
    Moscow mule|9.5||vodka-0-7-l:0.0714,ginger-beer-0-2-l:1,limes:0.03,ice-cubes:0.15|1.2
    Virgin mojito|6.5||limes:0.05,fresh-mint:0.008,brown-sugar:0.01,soda-water-0-2-l:1,crushed-ice:0.2|0.4
  `),
  ...products('Beer and wine', [], 5, `
    Lager 0.33 L|4.5|gluten|=lager-bottle-0-33-l|2.6
    Premium lager 0.33 L|5.5|gluten|=premium-lager-bottle-0-33-l|1.4
    IPA 0.33 L|6.5|gluten|=ipa-bottle-0-33-l|0.5
    Alcohol-free beer|4.5|gluten|=alcohol-free-beer-0-33-l|0.3
    Cider|5.5|sulphites|=cider-bottle-0-33-l|0.5
    Draught lager 0.3 L|4|gluten|lager-keg-30-l:0.01|1.8
    Glass of house white|5|sulphites|house-white-wine-0-75-l:0.2|0.6
    Glass of house red|5|sulphites|house-red-wine-0-75-l:0.2|0.3
    Glass of prosecco|6.5|sulphites|prosecco-0-75-l:0.17|0.9
  `),
  ...products('Bottle service', [], 0.25, `
    Vodka bottle 0.7 L|110||vodka-0-7-l:1,cola-0-25-l:2,tonic-0-2-l:2,energy-drink-0-25-l:2,ice-cubes:2,bottle-sparkler:1|2.2
    Premium vodka bottle 0.7 L|160||premium-vodka-0-7-l:1,tonic-0-2-l:3,energy-drink-0-25-l:3,ice-cubes:2,bottle-sparkler:1|1.2
    Premium vodka magnum 1.75 L|380||premium-vodka-1-75-l:1,tonic-0-2-l:6,energy-drink-0-25-l:6,ice-cubes:4,bottle-sparkler:2|0.2
    Gin bottle 0.7 L|120||gin-0-7-l:1,tonic-0-2-l:6,limes:0.2,ice-cubes:2,bottle-sparkler:1|0.8
    Premium gin bottle 0.7 L|170||premium-gin-0-7-l:1,tonic-0-2-l:6,cucumber:0.2,ice-cubes:2,bottle-sparkler:1|0.5
    Whisky bottle 0.7 L|130||blended-whisky-0-7-l:1,cola-0-25-l:6,ice-cubes:2,bottle-sparkler:1|0.6
    Tequila bottle 0.7 L|150||tequila-blanco-0-7-l:1,limes:0.3,sea-salt:0.02,bottle-sparkler:1|0.4
    Champagne brut bottle|140|sulphites|champagne-brut-0-75-l:1,bottle-sparkler:1,ice-cubes:2|0.9
    Champagne rosé bottle|190|sulphites|champagne-rose-0-75-l:1,bottle-sparkler:1,ice-cubes:2|0.4
    Champagne magnum|360|sulphites|champagne-magnum-1-5-l:1,bottle-sparkler:2,ice-cubes:4|0.15
    Prestige champagne bottle|480|sulphites|prestige-champagne-0-75-l:1,bottle-sparkler:2,ice-cubes:2|0.08
    Prosecco bottle|45|sulphites|prosecco-0-75-l:1,ice-cubes:2|1
  `),
  ...products('Soft drinks', [], 2.5, `
    Cola|3.5||=cola-0-25-l|1.4
    Cola zero|3.5||=cola-zero-0-25-l|0.8
    Tonic|3.5||=tonic-0-2-l|0.4
    Energy drink|5.5||=energy-drink-0-25-l|1.8
    Sugar-free energy drink|5.5||=sugar-free-energy-drink-0-25-l|0.6
    Still water 0.33 L|3||=still-water-0-33-l|2.2
    Sparkling water 0.33 L|3||=sparkling-water-0-33-l|0.7
    Still water 0.75 L|5.5||=still-water-0-75-l|0.5
    Orange juice|4||orange-juice:0.2|0.5
  `),
]

/* ------------------------------------------------------------------ */
/* Hotel (stock only: the hotel sells room nights, its outlets sell F&B) */
/* ------------------------------------------------------------------ */

const HK = 'housekeeping'

const HOTEL_STOCK: CatalogueItem[] = [
  ...stock('Guest amenities', 'pcs', 'amenities', HK, false, 'Shampoo 30 ml|0.28; Shower gel 30 ml|0.26; Soap bar 20 g|0.14; Body lotion 30 ml|0.3; Conditioner 30 ml|0.3; Shower cap|0.07; Dental kit|0.22; Shaving kit|0.35; Sewing kit|0.12; Vanity kit|0.15; Slippers pair|0.55; Toilet paper roll|0.3; Tissue box|0.6; Bottled water still 0.5 L|0.3; Bottled water sparkling 0.5 L|0.32; Coffee capsule|0.27; Tea bag|0.1; Sugar stick|0.01; Creamer portion|0.04; Welcome chocolate|0.35; Laundry bag|0.08; Notepad|0.25; Pen|0.12; Shoe shine sponge|0.2; Bin liner small|0.03'),
  ...stock('Minibar', 'pcs', 'drinks', 'minibar', false, 'Minibar cola 0.33 L|0.6; Minibar juice 0.2 L|0.5; Minibar beer 0.33 L|0.9; Minibar white wine 0.187 L|2.1; Minibar red wine 0.187 L|2.1; Minibar sparkling wine 0.2 L|2.6; Minibar chips|0.8; Minibar nuts|1.1; Minibar chocolate bar|0.9; Minibar energy drink|0.95; Minibar tonic 0.2 L|0.55; Gin miniature 0.05 L|1.8; Whisky miniature 0.05 L|2.2; Vodka miniature 0.05 L|1.6'),
  ...stock('Linen', 'pcs', 'linen', HK, false, 'Bath towel|6.5; Hand towel|3.2; Face towel|1.4; Bath mat|4.1; Bathrobe|19; Double bed sheet|11; Single bed sheet|8.5; Double duvet cover|17; Single duvet cover|13; Pillowcase|3.4; Pillow|9.5; Duvet|32; Mattress protector|14; Pool towel|8.2; Extra blanket|16; Baby cot linen set|12'),
  ...stock('Cleaning', 'L', 'cleaning', HK, false, 'All-purpose cleaner|2.4; Bathroom cleaner|2.8; Glass cleaner|2.6; Floor cleaner|2.9; Disinfectant|4.2; Descaler|6.5; Air freshener|5.1; Furniture polish|6.4; Laundry detergent|3.9; Fabric softener|2.7; Bleach|1.2; Stain remover|7.5; Carpet shampoo|6.9'),
  ...stock('Cleaning', 'pcs', 'cleaning', HK, false, 'Bin bag large|0.12; Microfibre cloth|0.9; Sponge|0.4; Mop head|3.8; Rubber gloves pair|1.1; Toilet brush|2.4; Vacuum bag|1.3; Dust cloth|0.5; Scrub brush|1.9; Trolley caddy|14'),
  ...stock('Maintenance spares', 'pcs', 'technical', 'maintenance', false, 'LED bulb E27|1.9; LED bulb E14|1.8; LED spot GU10|2.2; AC filter|8.5; Door-lock battery|0.9; Key card|0.35; Shower head|9.5; Shower hose|6.2; Tap cartridge|11; Toilet seat|17; Silicone sealant|4.8; Fuse set|3.2; Extension cord|7.5; TV remote control|8.9; AA battery|0.4; AAA battery|0.4; Smoke detector battery|2.6; Door closer|34; Curtain hook pack|1.9; Wall plug socket|4.4; Light switch|3.9; Thermostat|28; Lubricant spray|5.2; Cable tie pack|2.2; Minibar fridge thermostat|19; Hairdryer|16; Kettle|14; Safe battery pack|3.5'),
  ...stock('Maintenance spares', 'L', 'technical', 'maintenance', false, 'Drain cleaner|4.6; White wall paint|6.8'),
  ...stock('Front office and office', 'pcs', 'office', 'front-office', false, 'A4 paper ream|4.2; Printer toner|64; Envelope pack|3.1; Registration form pad|2.8; Luggage tag|0.08; Key card sleeve|0.05; Ballpoint pen box|4.5; Receipt paper roll|0.9; City map|0.3; Umbrella|6.5; Travel adapter|4.8; Welcome letter card|0.2; Badge holder|0.5; Stapler refill|1.2; Marker set|3.4'),
  ...stock('Pool and grounds', 'kg', 'technical', 'warehouse', false, 'Pool chlorine|6.5; pH reducer|3.8; Garden fertiliser|2.9; De-icing salt|0.5'),
  ...stock('Pool and grounds', 'pcs', 'technical', 'warehouse', false, 'Pool algaecide 5 L|46; Pool test strips pack|7.5; Sunbed cushion|24; Outdoor candle|1.2'),
  ...stock('Staff', 'pcs', 'linen', 'warehouse', false, 'Uniform shirt|18; Housekeeping tunic|22; Apron|7.5; Name badge|1.5; Safety shoes pair|39; Work gloves pair|3.2'),
  ...stock('Guest services', 'pcs', 'amenities', 'warehouse', false, 'Iron|21; Ironing board cover|7.5; Baby cot mattress|29; First-aid kit refill|18; Guest directory folder|6.5; Do-not-disturb sign|0.6; Luggage rack strap|4.2; Clothes hanger|0.7; Wine glass|1.5; Water glass|0.9; Coffee cup|1.8; Teaspoon|0.5; Ice bucket|6.5; Tray|5.5'),
]

/* ------------------------------------------------------------------ */

export interface IndustryCatalogue {
  stock: CatalogueItem[]
  products: CatalogueProduct[]
  subRecipes: CatalogueSubRecipe[]
}

/** The catalogue of one unit: its industry's lists, plus the extras its facts call for. */
export function catalogueFor(industry: SeedIndustry, options: { barMenu?: boolean; services?: string[] } = {}): IndustryCatalogue {
  switch (industry) {
    case 'hotel':
      return { stock: HOTEL_STOCK, products: [], subRecipes: [] }
    case 'cafe':
      return options.barMenu
        ? { stock: [...CAFE_STOCK, ...CAFE_BAR_STOCK], products: [...CAFE_PRODUCTS, ...CAFE_BAR_PRODUCTS], subRecipes: [] }
        : { stock: CAFE_STOCK, products: CAFE_PRODUCTS, subRecipes: [] }
    case 'restaurant': {
      const services = options.services ?? LUNCH_DINNER
      const breakfast = services.includes('breakfast')
      // Each dish is sold in the services the restaurant actually runs.
      const menu = RESTAURANT_PRODUCTS.map((product) => ({ ...product, services: product.services.filter((id) => services.includes(id)) }))
      return {
        stock: RESTAURANT_STOCK,
        products: breakfast ? [...menu, ...BREAKFAST_PRODUCTS] : menu,
        subRecipes: RESTAURANT_SUB_RECIPES,
      }
    }
    case 'nightclub':
      return { stock: NIGHTCLUB_STOCK, products: NIGHTCLUB_PRODUCTS, subRecipes: [] }
  }
}

/** The amenities a room clean uses, by room type (hotel PRD 6.2). Illustrative and configurable. */
export const ROOM_STANDARD_ITEMS = [
  'shampoo-30-ml',
  'shower-gel-30-ml',
  'soap-bar-20-g',
  'toilet-paper-roll',
  'bottled-water-still-0-5-l',
  'coffee-capsule',
  'tea-bag',
  'slippers-pair',
  'body-lotion-30-ml',
] as const
