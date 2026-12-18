export const ZONE = "Asia/Colombo";
export const TODAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).format(new Date());
export const MONEY = (n) => "Rs. " + Math.round(n).toLocaleString("en-LK");
export const dateAdd = (date, n) => {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const ORIGIN = [6.9271, 79.8612];
export const CHANNELS = ["Dine-in", "Takeaway", "Delivery"];
export const EXTRAS = {
  cheese: { name: "Extra cheese", price: 180, recipe: { cheese: 0.025 } },
  egg: { name: "Fried egg", price: 120, recipe: { eggs: 1 } },
  patty: { name: "Extra chicken", price: 450, recipe: { chicken: 0.15 } },
  mushrooms: { name: "Mushrooms", price: 200, recipe: { mushrooms: 0.06 } },
};
export const SUB_FILLINGS = {
  bbq: {
    name: "BBQ chicken",
    emoji: "🍗",
    description: "Smoky glazed chicken",
    color: 0x99502c,
    sizes: { Small: 600, Large: 1000 },
    recipe: { chicken: 0.15, sauce: 0.025 },
  },
  tandoori: {
    name: "Tandoori chicken",
    emoji: "🍗",
    description: "Roasted, aromatic chicken",
    color: 0xba4b2f,
    sizes: { Small: 600, Large: 1000 },
    recipe: { chicken: 0.15, sauce: 0.02 },
  },
  masala: {
    name: "Masala chicken",
    emoji: "🍗",
    description: "Richly spiced chicken",
    color: 0xb47a2e,
    sizes: { Small: 600, Large: 1000 },
    recipe: { chicken: 0.15, sauce: 0.025 },
  },
  sausage: {
    name: "Devilled sausage",
    emoji: "🌭",
    description: "Sausages with a devilled glaze",
    color: 0xb43d2e,
    sizes: { Small: 500, Large: 800 },
    recipe: { sausage: 2, sauce: 0.03 },
  },
  veg: {
    name: "Vegetarian filling",
    emoji: "🥬",
    description: "Mushrooms & colourful vegetables",
    color: 0x6e9140,
    sizes: { Small: 400, Large: 700 },
    recipe: { mushrooms: 0.08, cabbage: 0.06 },
  },
};
export const KOTTU_TYPES = {
  chicken: {
    name: "Chicken kottu",
    family: "chicken",
    emoji: "🍗",
    description: "Chopped roti, chicken & egg",
    sizes: { Regular: 750, Full: 1200 },
    recipe: { chicken: 0.12, eggs: 1 },
  },
  egg: {
    name: "Egg kottu",
    family: "egg",
    emoji: "🥚",
    description: "Chopped roti & scrambled egg",
    sizes: { Regular: 600, Full: 1000 },
    recipe: { eggs: 2 },
  },
  veg: {
    name: "Veg kottu",
    family: "veg",
    emoji: "🥬",
    description: "Chopped roti & vegetables",
    sizes: { Regular: 450, Full: 750 },
    recipe: { lettuce: 0.04 },
  },
  seafood: {
    name: "Seafood kottu",
    family: "seafood",
    emoji: "🦐",
    description: "Chopped roti, seafood & egg",
    sizes: { Regular: 800, Full: 1300 },
    recipe: { seafood: 0.15, eggs: 1 },
  },
  "dolphin-chicken": {
    name: "Dolphin Chicken kottu",
    family: "dolphin",
    emoji: "🥘",
    description: "Creamy chopped roti, chicken & egg",
    sizes: { Regular: 850, Full: 1300 },
    recipe: { chicken: 0.12, eggs: 1, cream: 0.06 },
  },
  "dolphin-seafood": {
    name: "Dolphin Seafood kottu",
    family: "dolphin",
    emoji: "🦐",
    description: "Creamy chopped roti, seafood & egg",
    sizes: { Regular: 900, Full: 1400 },
    recipe: { seafood: 0.15, eggs: 1, cream: 0.06 },
  },
  "cheese-chicken": {
    name: "Cheese Chicken kottu",
    family: "cheese",
    emoji: "🧀",
    description: "Melted cheese, chicken & egg",
    sizes: { Regular: 900, Full: 1600 },
    recipe: { cheese: 0.06, chicken: 0.12, eggs: 1 },
  },
  "cheese-egg": {
    name: "Cheese Egg kottu",
    family: "cheese",
    emoji: "🧀",
    description: "Melted cheese & scrambled egg",
    sizes: { Regular: 800, Full: 1200 },
    recipe: { cheese: 0.06, eggs: 2 },
  },
  "cheese-veg": {
    name: "Cheese Veg kottu",
    family: "cheese",
    emoji: "🧀",
    description: "Melted cheese & vegetables",
    sizes: { Regular: 650, Full: 1000 },
    recipe: { cheese: 0.06, lettuce: 0.04 },
  },
  "cheese-seafood": {
    name: "Cheese Seafood kottu",
    family: "cheese",
    emoji: "🧀",
    description: "Melted cheese, seafood & egg",
    sizes: { Regular: 1000, Full: 1750 },
    recipe: { cheese: 0.06, seafood: 0.15, eggs: 1 },
  },
};
export const KOTTU_GROUPS = {
  chicken: { name: "Chicken kottu", emoji: "🍗" },
  egg: { name: "Egg kottu", emoji: "🥚" },
  veg: { name: "Veg kottu", emoji: "🥬" },
  seafood: { name: "Seafood kottu", emoji: "🦐" },
  dolphin: { name: "Dolphin kottu", emoji: "🥘" },
  cheese: { name: "Cheese kottu", emoji: "🧀" },
};
export const FRIED_RICE_TYPES = {
  chicken: {
    name: "Chicken fried rice",
    emoji: "🍗",
    description: "Wok-tossed rice, chicken & egg",
    sizes: { Regular: 800, Full: 1600 },
    recipe: { chicken: 0.12, eggs: 1 },
  },
  seafood: {
    name: "Seafood fried rice",
    emoji: "🦐",
    description: "Wok-tossed rice, seafood & egg",
    sizes: { Regular: 900, Full: 1800 },
    recipe: { seafood: 0.15, eggs: 1 },
  },
  sausage: {
    name: "Sausage fried rice",
    emoji: "🌭",
    description: "Wok-tossed rice, sausage & egg",
    sizes: { Regular: 700, Full: 1400 },
    recipe: { sausage: 2, eggs: 1 },
  },
  egg: {
    name: "Egg fried rice",
    emoji: "🥚",
    description: "Wok-tossed rice & scrambled egg",
    sizes: { Regular: 600, Full: 1200 },
    recipe: { eggs: 2 },
  },
};
export const mealVariants = (food) =>
  food.id === "sub"
    ? SUB_FILLINGS
    : food.id === "kottu"
      ? KOTTU_TYPES
      : food.id === "friedrice"
        ? FRIED_RICE_TYPES
        : null;
export const variantPrice = (food, id, size) => food.variantPrices?.[id]?.[size] ?? food.sizes[size];
export const variantPriceTable = (sizes, variants) =>
  Object.fromEntries(Object.entries(variants).map(([id, v]) => [id, { ...(v.sizes || sizes) }]));
export const MAINS = {
  chicken: { name: "Chicken", emoji: "🍗", ingredient: "chicken", qty: 0.15, price: 450, extra: 200 },
  fish: { name: "Fish", emoji: "🐟", ingredient: "fish", qty: 0.15, price: 450, extra: 200 },
  sausage: { name: "Sausage", emoji: "🌭", ingredient: "sausage", qty: 2, price: 400, extra: 100 },
  egg: { name: "Egg", emoji: "🥚", ingredient: "eggs", qty: 1, price: 380, extra: 80 },
  veg: { name: "Veg", emoji: "🥬", price: 350 },
};
export const CURRIES = {
  dhal: { name: "Creamy dhal", emoji: "🟡", ingredient: "dhal", qty: 0.06, color: 0xe5bb45 },
  potato: { name: "Potato curry", emoji: "🥔", ingredient: "potato", qty: 0.07, color: 0xdbaa4a },
  greens: { name: "Gotukola mallung", emoji: "🥬", ingredient: "lettuce", qty: 0.04, color: 0x4c8537 },
  beans: { name: "Green bean curry", emoji: "🫛", ingredient: "beans", qty: 0.06, color: 0x739b45 },
  pumpkin: { name: "Pumpkin curry", emoji: "🎃", ingredient: "pumpkin", qty: 0.07, color: 0xe9a13e },
  beetroot: { name: "Beetroot curry", emoji: "🟣", ingredient: "beetroot", qty: 0.06, color: 0x9b4163 },
  cabbage: { name: "Cabbage stir-fry", emoji: "🥬", ingredient: "cabbage", qty: 0.05, color: 0xafbd69 },
  brinjal: { name: "Brinjal moju", emoji: "🍆", ingredient: "brinjal", qty: 0.05, color: 0x75513d },
};
export const ricePricing = () => ({
  mains: Object.fromEntries(Object.entries(MAINS).map(([id, v]) => [id, v.price])),
  mainExtras: Object.fromEntries(
    Object.entries(MAINS)
      .filter(([id]) => id !== "veg")
      .map(([id, v]) => [id, v.extra]),
  ),
  yellow: 50,
  sideExtra: 80,
});
export const curryLimit = (main) => (main === "veg" ? 5 : 4);
export const mainPrice = (food, id) => food.ricePricing?.mains?.[id] ?? MAINS[id]?.price;
export const mainExtraPrice = (food, id) => food.ricePricing?.mainExtras?.[id] ?? MAINS[id]?.extra;
export const yellowPrice = (food) => food.ricePricing?.yellow ?? 50;
export const sideExtraPrice = (food) => food.ricePricing?.sideExtra ?? 80;
export const minimumPrice = (food) =>
  food.id === "rice"
    ? Math.min(...Object.keys(MAINS).map((id) => mainPrice(food, id)))
    : mealVariants(food)
      ? Math.min(
          ...Object.keys(mealVariants(food)).flatMap((id) =>
            Object.keys(food.sizes).map((size) => variantPrice(food, id, size)),
          ),
        )
      : Math.min(...Object.values(food.sizes));
const ingredients = [
  ["rice", "White rice", "Grains", "🍚", 28, "kg", 10, 240, 45],
  ["redrice", "Red rice", "Grains", "🍚", 12, "kg", 5, 280, 40],
  ["yellowrice", "Yellow rice", "Prepared", "🍚", 8, "kg", 3, 360, 1],
  ["chicken", "Fresh chicken", "Protein", "🍗", 4.5, "kg", 8, 1400, 2],
  ["buns", "Burger buns", "Bakery", "🥯", 18, "pcs", 24, 95, 2],
  ["cheese", "Cheddar cheese", "Dairy", "🧀", 3.2, "kg", 2, 3200, 12],
  ["eggs", "Farm eggs", "Protein", "🥚", 64, "pcs", 30, 45, 14],
  ["lettuce", "Fresh greens", "Produce", "🥬", 2.4, "kg", 3, 700, 1],
  ["tomato", "Tomatoes", "Produce", "🍅", 5.5, "kg", 2, 480, 4],
  ["sauce", "House sauce", "Prepared", "🥫", 4, "L", 1, 850, 7],
  ["flour", "Wheat flour", "Grains", "🌾", 20, "kg", 8, 220, 60],
  ["dhal", "Red lentils", "Grains", "🫘", 9, "kg", 3, 380, 80],
  ["potato", "Potatoes", "Produce", "🥔", 12, "kg", 4, 350, 10],
  ["mushrooms", "Mushrooms", "Produce", "🍄", 1.5, "kg", 1, 1900, 3],
  ["fishbun", "Fish buns", "Bakery", "🥐", 26, "pcs", 10, 85, 1],
  ["eggbun", "Egg buns", "Bakery", "🥖", 20, "pcs", 10, 95, 1],
  ["fish", "Fish curry portions", "Protein", "🐟", 6, "kg", 2, 1600, 2],
  ["sausage", "Sausages", "Protein", "🌭", 80, "pcs", 20, 55, 7],
  ["beans", "Green beans", "Produce", "🫛", 5, "kg", 2, 600, 3],
  ["pumpkin", "Pumpkin", "Produce", "🎃", 8, "kg", 2, 300, 6],
  ["beetroot", "Beetroot", "Produce", "🟣", 5, "kg", 2, 480, 5],
  ["cabbage", "Cabbage", "Produce", "🥬", 6, "kg", 2, 350, 4],
  ["brinjal", "Brinjal", "Produce", "🍆", 5, "kg", 2, 550, 4],
  ["subroll", "Submarine rolls", "Bakery", "🥖", 35, "pcs", 12, 160, 2],
  ["seafood", "Seafood mix", "Protein", "🦐", 4, "kg", 1, 2400, 2],
  ["cream", "Cooking cream", "Dairy", "🥛", 3, "L", 1, 1500, 7],
];
export function seedState() {
  const stock = ingredients.map(([id, name, category, emoji, qty, unit, min, cost, days]) => ({
    id,
    name,
    category,
    emoji,
    qty,
    unit,
    min,
    cost,
    expires: dateAdd(TODAY, days),
  }));
  const menu = [
    {
      id: "burger",
      name: "Crispy Chicken Burger",
      category: "Burgers",
      description: "Golden chicken, fresh greens & our signature house sauce.",
      image: "burger",
      sizes: { Small: 950, Large: 1450 },
      recipe: { chicken: 0.15, buns: 1, lettuce: 0.02, tomato: 0.03, sauce: 0.02 },
      extras: ["cheese", "egg", "patty"],
      enabled: true,
      popular: true,
    },
    {
      id: "rice",
      name: "Your Rice & Curry",
      category: "Rice & curry",
      description:
        "Choose your main, then spoon in 4 sides — or 5 with a veg meal. White & red rice included.",
      image: "rice",
      sizes: { Single: 450 },
      ricePricing: ricePricing(),
      recipe: {},
      extras: [],
      enabled: true,
      popular: true,
    },
    {
      id: "pizza",
      name: "Island Chicken Pizza",
      category: "Pizza",
      description: "A crisp crust, melty cheese & a generous chicken topping.",
      image: "pizza",
      sizes: { Regular: 1500, Medium: 2200, Large: 2900 },
      recipe: { flour: 0.18, chicken: 0.1, cheese: 0.08, tomato: 0.05, sauce: 0.03 },
      extras: ["cheese", "mushrooms", "patty"],
      enabled: true,
      popular: true,
    },
    {
      id: "friedrice",
      name: "Your Fried Rice",
      category: "Fried rice",
      description: "Wok-tossed rice with chicken, seafood, sausage or egg. Choose your favourite.",
      image: "friedrice",
      sizes: { Regular: 800, Full: 1600 },
      variantPrices: variantPriceTable({ Regular: 800, Full: 1600 }, FRIED_RICE_TYPES),
      pricingConfirmed: true,
      recipe: { rice: 0.18, lettuce: 0.03, sauce: 0.015 },
      extras: ["egg", "patty"],
      enabled: true,
      popular: true,
    },
    {
      id: "kottu",
      name: "Kottu Roti",
      category: "Kottu",
      description: "Six kitchen favourites. Choose your kottu, then your portion.",
      image: "friedrice",
      sizes: { Regular: 750, Full: 1200 },
      variantPrices: variantPriceTable({ Regular: 750, Full: 1200 }, KOTTU_TYPES),
      pricingConfirmed: true,
      recipe: { flour: 0.18, cabbage: 0.06, sauce: 0.02 },
      extras: [],
      enabled: true,
    },
    {
      id: "sub",
      name: "Your Submarine",
      category: "Submarines",
      description: "A long toasted roll with BBQ, tandoori, masala, devilled sausage or vegetarian filling.",
      image: "sub",
      sizes: { Small: 600, Large: 1000 },
      variantPrices: variantPriceTable({ Small: 600, Large: 1000 }, SUB_FILLINGS),
      pricingConfirmed: true,
      recipe: { subroll: 1, lettuce: 0.02, tomato: 0.03, sauce: 0.01 },
      extras: [],
      enabled: true,
    },
    {
      id: "fishbun",
      name: "Classic Fish Bun",
      category: "Bakery",
      description: "Soft, freshly baked & filled with spiced fish and potato.",
      image: "bakery",
      sizes: { Single: 160 },
      recipe: { fishbun: 1 },
      extras: [],
      enabled: true,
    },
    {
      id: "eggbun",
      name: "Fresh Egg Bun",
      category: "Bakery",
      description: "Your bakery favourite, baked fresh for a quick bite.",
      image: "bakery",
      sizes: { Single: 180 },
      recipe: { eggbun: 1 },
      extras: [],
      enabled: true,
    },
  ];
  let rand = 47;
  const random = () => (rand = (rand * 1664525 + 1013904223) >>> 0) / 4294967296;
  const names = [
    "Nimali Perera",
    "Kasun Silva",
    "Amaya Fernando",
    "Dinesh Jayasuriya",
    "Tharushi De Silva",
    "Chamath Wijesinghe",
  ];
  const orders = [];
  for (let day = -420; day <= 0; day++) {
    const date = dateAdd(TODAY, day),
      count = day === 0 ? 46 : 6 + Math.floor(random() * 10);
    for (let n = 0; n < count; n++) {
      const food = menu[Math.floor(random() * menu.length)],
        size = Object.keys(food.sizes)[0],
        qty = 1 + Math.floor(random() * 3),
        subtotal = food.sizes[size] * qty;
      const discount = random() < 0.18 ? Math.round(subtotal * 0.1) : 0,
        refund = random() < 0.025 ? Math.round(subtotal * 0.2) : 0;
      const channel = CHANNELS[Math.floor(random() * 3)],
        deliveryFee = channel === "Delivery" ? 250 : 0;
      orders.push({
        id: "R" + (1000 + orders.length),
        date,
        hour: 9 + Math.floor(random() * 13),
        customer: names[Math.floor(random() * names.length)],
        channel,
        payment: random() < 0.6 ? "Card" : "Cash",
        paymentStatus: "Paid",
        status: "Completed",
        items: [
          {
            menuId: food.id,
            name: food.name,
            size,
            qty,
            unitPrice: food.sizes[size],
            config: {},
            recipe: {},
          },
        ],
        subtotal,
        discount,
        refund,
        deliveryFee,
        total: subtotal - discount + deliveryFee,
        source: "Sample data",
        reserved: false,
      });
    }
  }
  const live = [
    ["Nimali Perera", "Dine-in", "New"],
    ["Kasun Silva", "Delivery", "Preparing"],
    ["Amaya Fernando", "Takeaway", "Ready"],
    ["Dinesh Jayasuriya", "Delivery", "New"],
    ["Tharushi De Silva", "Dine-in", "Preparing"],
  ];
  live.forEach(([customer, channel, status], i) => {
    const food = menu[i % 4],
      size = Object.keys(food.sizes)[0],
      subtotal = food.sizes[size] * ((i % 2) + 1);
    orders.push({
      id: "R" + (1000 + orders.length),
      date: TODAY,
      hour: 12,
      customer,
      channel,
      payment: "Cash",
      paymentStatus: "Pending",
      status,
      items: [
        {
          menuId: food.id,
          name: food.name,
          size,
          qty: (i % 2) + 1,
          unitPrice: food.sizes[size],
          config: {},
          recipe: {},
        },
      ],
      subtotal,
      discount: 0,
      refund: 0,
      deliveryFee: channel === "Delivery" ? 250 : 0,
      total: subtotal + (channel === "Delivery" ? 250 : 0),
      source: "Sample data",
      table: channel === "Dine-in" ? "04" : "",
      reserved: false,
    });
  });
  return {
    version: 5,
    stock,
    menu,
    orders,
    movements: [],
    open: true,
    curryAvailability: Object.fromEntries(Object.keys(CURRIES).map((id) => [id, true])),
  };
}
export function migrateState(state) {
  if (
    !state ||
    ![1, 2, 3, 4, 5].includes(state.version) ||
    !Array.isArray(state.orders) ||
    !Array.isArray(state.stock) ||
    !Array.isArray(state.menu)
  )
    return seedState();
  if (state.version === 1) {
    for (const [id, name, category, emoji, qty, unit, min, cost, days] of ingredients)
      if (!state.stock.some((s) => s.id === id))
        state.stock.push({ id, name, category, emoji, qty, unit, min, cost, expires: dateAdd(TODAY, days) });
    const food = state.menu.find((f) => f.id === "rice");
    if (food) {
      food.sizes = { Single: 450 };
      food.ricePricing = ricePricing();
      food.description =
        "Choose your main, then spoon in 4 sides — or 5 with a veg meal. White & red rice included.";
    }
    state.curryAvailability = Object.fromEntries(Object.keys(CURRIES).map((id) => [id, true]));
    state.version = 2;
  }
  if (state.version === 2) {
    for (const [id, name, category, emoji, qty, unit, min, cost, days] of ingredients)
      if (!state.stock.some((s) => s.id === id))
        state.stock.push({ id, name, category, emoji, qty, unit, min, cost, expires: dateAdd(TODAY, days) });
    const sub = state.menu.find((f) => f.id === "sub");
    if (sub) {
      sub.name = "Your Submarine";
      sub.description =
        "A long toasted roll with BBQ, tandoori, masala, devilled sausage or vegetarian filling.";
      sub.recipe = { subroll: 1, lettuce: 0.02, tomato: 0.03, sauce: 0.01 };
      sub.extras = [];
      sub.variantPrices = variantPriceTable(sub.sizes, SUB_FILLINGS);
      sub.pricingConfirmed = false;
    }
    const kottu = state.menu.find((f) => f.id === "kottu");
    if (kottu) {
      kottu.name = "Kottu Roti";
      kottu.description = "Six kitchen favourites. Choose your kottu, then your portion.";
      kottu.recipe = { flour: 0.18, cabbage: 0.06, sauce: 0.02 };
      kottu.extras = [];
      kottu.variantPrices = variantPriceTable(kottu.sizes, KOTTU_TYPES);
      kottu.pricingConfirmed = false;
    }
    state.version = 3;
  }
  if (state.version === 3) {
    for (const id of ["sub", "kottu"]) {
      const f = state.menu.find((food) => food.id === id);
      if (!f) continue;
      f.variantPrices = variantPriceTable(f.sizes, mealVariants(f));
      f.sizes = { ...f.variantPrices[id === "sub" ? "bbq" : "chicken"] };
      f.pricingConfirmed = true;
    }
    state.version = 4;
  }
  if (state.version === 4) {
    const f = state.menu.find((food) => food.id === "friedrice");
    if (f) {
      f.name = "Your Fried Rice";
      f.description = "Wok-tossed rice with chicken, seafood, sausage or egg. Choose your favourite.";
      f.sizes = { Regular: 800, Full: 1600 };
      f.variantPrices = variantPriceTable(f.sizes, FRIED_RICE_TYPES);
      f.pricingConfirmed = true;
      f.recipe = { rice: 0.18, lettuce: 0.03, sauce: 0.015 };
    }
    state.version = 5;
  }
  return state;
}
const PORTION_FACTORS = { Small: 1, Large: 1.5, Regular: 1, Full: 1.5, Medium: 1.3, Single: 1 };
// The cheapest portion, then the smaller one if prices are equal. Never the first
// key: PostgreSQL does not keep the order of JSON keys. Same rule as Pricing.cs.
const defaultSize = (food, type) =>
  Object.keys(food.sizes).sort(
    (a, b) =>
      variantPrice(food, type, a) - variantPrice(food, type, b) ||
      (PORTION_FACTORS[a] || 1) - (PORTION_FACTORS[b] || 1) ||
      (a < b ? -1 : 1),
  )[0];
export const defaultConfig = (food) =>
  food.id === "rice"
    ? {
        size: "Single",
        extras: [],
        main: "chicken",
        rice: "rice",
        curries: ["dhal", "potato", "greens", "beans"],
        mainExtras: {},
        sideExtras: {},
      }
    : food.id === "sub"
      ? { size: defaultSize(food, "bbq"), filling: "bbq" }
      : food.id === "kottu"
        ? { size: defaultSize(food, "chicken"), type: "chicken" }
        : food.id === "friedrice"
          ? { size: defaultSize(food, "chicken"), type: "chicken", extras: [], spice: "Medium" }
          : food.custom
            ? { size: defaultSize(food), extras: [] }
            : { size: defaultSize(food), extras: [], spice: "Medium" };
export function ingredientAvailable(state, id, qty) {
  const s = state.stock.find((s) => s.id === id);
  return !!s && s.qty >= qty && s.expires >= TODAY;
}
export const sideAvailable = (state, id) =>
  !!CURRIES[id] &&
  state.curryAvailability?.[id] !== false &&
  ingredientAvailable(state, CURRIES[id].ingredient, CURRIES[id].qty);
export function readyRiceConfig(state, food, main = "chicken") {
  const config = { ...defaultConfig(food), main };
  config.curries = Object.keys(CURRIES)
    .filter((id) => sideAvailable(state, id))
    .slice(0, curryLimit(main));
  return config;
}
export function riceBreakdown(food, config) {
  if (!MAINS[config.main]) throw Error("Choose your main curry.");
  if (!["rice", "redrice", "yellowrice"].includes(config.rice)) throw Error("Choose your rice.");
  const curries = [...new Set(config.curries || [])];
  if (curries.length > curryLimit(config.main) || curries.some((id) => !CURRIES[id]))
    throw Error(`Choose up to ${curryLimit(config.main)} included secondary curries.`);
  const mainExtras = config.mainExtras || {},
    sideExtras = config.sideExtras || {};
  for (const [id, n] of Object.entries(mainExtras))
    if (!MAINS[id]?.ingredient || !Number.isInteger(n) || n < 0 || n > 20)
      throw Error("Choose a valid extra main portion (0–20).");
  for (const [id, n] of Object.entries(sideExtras))
    if (!CURRIES[id] || !Number.isInteger(n) || n < 0 || n > 20)
      throw Error("Choose a valid extra side portion (0–20).");
  const base = mainPrice(food, config.main),
    rice = config.rice === "yellowrice" ? yellowPrice(food) : 0,
    extras =
      Object.entries(mainExtras).reduce((n, [id, qty]) => n + mainExtraPrice(food, id) * qty, 0) +
      Object.values(sideExtras).reduce((n, qty) => n + sideExtraPrice(food) * qty, 0);
  return { base, rice, extras, total: base + rice + extras, curries };
}
export function burgerLayers(config) {
  const layers = ["bun-bottom", "sauce", "patty"];
  if (config.size === "Large") layers.push("bun-middle", "patty");
  if (config.extras?.includes("patty")) layers.push("patty");
  if (config.extras?.includes("cheese")) layers.push("cheese");
  layers.push("tomato", "lettuce");
  if (config.extras?.includes("egg")) layers.push("egg");
  layers.push("bun-top");
  return layers;
}
export function configDescription(food, config, state) {
  if (food.id === "sub" && config.filling)
    return [SUB_FILLINGS[config.filling]?.name, config.size].filter(Boolean).join(" · ");
  if (food.id === "kottu" && config.type)
    return [KOTTU_TYPES[config.type]?.name, config.size].filter(Boolean).join(" · ");
  if (food.id === "friedrice" && config.type)
    return [
      FRIED_RICE_TYPES[config.type]?.name,
      config.size,
      config.spice,
      ...(config.extras || []).map((id) => EXTRAS[id]?.name),
    ]
      .filter(Boolean)
      .join(" · ");
  if (food.id !== "rice")
    return [config.size, config.spice, ...(config.extras || []).map((id) => EXTRAS[id]?.name)]
      .filter(Boolean)
      .join(" · ");
  if (!config.main)
    return [
      config.size,
      ...(config.curries || []).map((id) => CURRIES[id]?.name || MAINS[id]?.name || id),
    ].join(" · ");
  return [
    MAINS[config.main]?.name + " meal",
    state?.stock.find((s) => s.id === config.rice)?.name || config.rice,
    (config.curries || []).map((id) => CURRIES[id]?.name).join(", "),
    ...Object.entries(config.mainExtras || {})
      .filter(([, n]) => n)
      .map(([id, n]) => `Extra ${MAINS[id]?.name} ×${n}`),
    ...Object.entries(config.sideExtras || {})
      .filter(([, n]) => n)
      .map(([id, n]) => `Extra ${CURRIES[id]?.name} ×${n}`),
  ]
    .filter(Boolean)
    .join(" · ");
}
export function quote(food, config = defaultConfig(food)) {
  if (!food || !Object.hasOwn(food.sizes, config.size)) throw Error("Please select an available portion.");
  if (food.id === "kottu" && Object.keys(config).some((key) => !["type", "size"].includes(key)))
    throw Error("Kottu supports only type and portion size.");
  if (food.id === "sub" && Object.keys(config).some((key) => !["filling", "size"].includes(key)))
    throw Error("Select your submarine filling and size.");
  const extras = [...new Set(config.extras || [])];
  if (extras.some((id) => !food.extras.includes(id)))
    throw Error("This extra is not available for this meal.");
  const factor = PORTION_FACTORS[config.size] || 1;
  let price = food.sizes[config.size];
  const recipe = {};
  for (const [id, qty] of Object.entries(food.recipe))
    recipe[id] =
      id === "subroll"
        ? qty
        : id === "buns"
          ? food.id === "burger" && config.size === "Large"
            ? qty + 0.5
            : qty
          : id === "eggs"
            ? Math.ceil(qty * factor)
            : food.id === "burger" && id === "chicken"
              ? qty * (config.size === "Large" ? 2 : 1)
              : qty * factor;
  if (mealVariants(food)) {
    const id = food.id === "sub" ? config.filling : config.type,
      variant = mealVariants(food)[id];
    if (!variant)
      throw Error(
        food.id === "sub" ? "Choose an available submarine filling." : "Choose an available kottu type.",
      );
    price = variantPrice(food, id, config.size);
    for (const [key, qty] of Object.entries(variant.recipe))
      recipe[key] =
        (recipe[key] || 0) + (key === "eggs" || key === "sausage" ? Math.ceil(qty * factor) : qty * factor);
  }
  for (const id of extras) {
    price += EXTRAS[id].price;
    for (const [key, qty] of Object.entries(EXTRAS[id].recipe)) recipe[key] = (recipe[key] || 0) + qty;
  }
  if (food.id === "rice") {
    const breakdown = riceBreakdown(food, config);
    price = breakdown.total;
    recipe[config.rice] = 0.2;
    const main = MAINS[config.main];
    if (main.ingredient) recipe[main.ingredient] = main.qty;
    for (const id of breakdown.curries) {
      const c = CURRIES[id];
      recipe[c.ingredient] = (recipe[c.ingredient] || 0) + c.qty;
    }
    for (const [id, n] of Object.entries(config.mainExtras || {})) {
      if (!n) continue;
      const c = MAINS[id];
      recipe[c.ingredient] = (recipe[c.ingredient] || 0) + c.qty * n;
    }
    for (const [id, n] of Object.entries(config.sideExtras || {})) {
      if (!n) continue;
      const c = CURRIES[id];
      recipe[c.ingredient] = (recipe[c.ingredient] || 0) + c.qty * n;
    }
  }
  return { price, recipe };
}
export function stockStatus(item) {
  if (item.expires < TODAY) return "Expired";
  if (item.qty <= 0) return "Out of stock";
  if (item.qty <= item.min) return "Low stock";
  return "In stock";
}
export function available(state, food, config = defaultConfig(food)) {
  if (!food.enabled) return false;
  try {
    if (
      food.id === "rice" &&
      [
        ...(config.curries || []),
        ...Object.keys(config.sideExtras || {}).filter((id) => config.sideExtras[id] > 0),
      ].some((id) => !sideAvailable(state, id))
    )
      return false;
    return Object.entries(quote(food, config).recipe).every(([id, n]) => {
      const s = state.stock.find((x) => x.id === id);
      return s && s.qty >= n && s.expires >= TODAY;
    });
  } catch {
    return false;
  }
}
export function totals(orders) {
  const completed = orders.filter((o) => o.status === "Completed" && o.paymentStatus === "Paid");
  const gross = completed.reduce((n, o) => n + o.subtotal, 0),
    discounts = completed.reduce((n, o) => n + o.discount, 0),
    refunds = completed.reduce((n, o) => n + o.refund, 0),
    delivery = completed.reduce((n, o) => n + o.deliveryFee, 0);
  return {
    gross,
    discounts,
    refunds,
    delivery,
    net: gross - discounts - refunds,
    count: completed.length,
    average: completed.length ? (gross - discounts - refunds) / completed.length : 0,
    completed,
  };
}
export function periodOrders(state, period = "daily", value = TODAY) {
  return state.orders.filter((o) =>
    period === "daily"
      ? o.date === value
      : period === "monthly"
        ? o.date.slice(0, 7) === value.slice(0, 7)
        : o.date.slice(0, 4) === value.slice(0, 4),
  );
}
export function chartData(state, period, value) {
  const orders = periodOrders(state, period, value);
  let points;
  if (period === "daily")
    points = Array.from({ length: 8 }, (_, i) => ({
      label: ["8am", "10am", "12pm", "2pm", "4pm", "6pm", "8pm", "10pm"][i],
      orders: orders.filter((o) => o.hour >= 8 + i * 2 && o.hour < 10 + i * 2),
    }));
  else if (period === "monthly") {
    const days = new Date(Number(value.slice(0, 4)), Number(value.slice(5, 7)), 0).getDate();
    points = Array.from({ length: days }, (_, i) => ({
      label: String(i + 1),
      orders: orders.filter((o) => Number(o.date.slice(-2)) === i + 1),
    }));
  } else
    points = Array.from({ length: 12 }, (_, i) => ({
      label: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][i],
      orders: orders.filter((o) => Number(o.date.slice(5, 7)) === i + 1),
    }));
  return points.map((p) => ({ label: p.label, value: totals(p.orders).net }));
}
export function distanceKm(lat, lng) {
  const rad = (x) => (x * Math.PI) / 180;
  const a =
    Math.sin(rad(lat - ORIGIN[0]) / 2) ** 2 +
    Math.cos(rad(ORIGIN[0])) * Math.cos(rad(lat)) * Math.sin(rad(lng - ORIGIN[1]) / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
export function placeOrder(state, cart, details) {
  if (!state.open) throw Error("The kitchen is currently paused. Please try again later.");
  if (!cart.length) throw Error("Your basket is empty.");
  if (!CHANNELS.includes(details.channel)) throw Error("Select your order type.");
  if (!details.name?.trim() || details.name.trim().length > 80)
    throw Error("Please enter your name (up to 80 characters).");
  if (!/^(?:\+94|0)7\d{8}$/.test((details.phone || "").replace(/[\s-]/g, "")))
    throw Error("Enter a Sri Lankan mobile number, e.g. 0771234567.");
  if (details.channel === "Dine-in" && !/^[1-9]\d?$/.test(details.table || ""))
    throw Error("Enter a table number from 1 to 99.");
  if (details.channel === "Delivery") {
    if (!details.address?.trim()) throw Error("Please enter your delivery address.");
    if (
      !details.location ||
      !Number.isFinite(details.location[0]) ||
      !Number.isFinite(details.location[1]) ||
      distanceKm(...details.location) > 15
    )
      throw Error("Choose a delivery pin within 15 km of the restaurant.");
  }
  if (details.payment !== "Cash")
    throw Error("Only cash demo orders are available. Online payments are not connected.");
  const required = {},
    items = cart.map((row) => {
      const food = state.menu.find((f) => f.id === row.menuId);
      if (!food || !food.enabled) throw Error("A meal in your basket is no longer available.");
      if (!Number.isInteger(row.qty) || row.qty < 1 || row.qty > 20)
        throw Error("Select between 1 and 20 of each item.");
      if (
        food.id === "rice" &&
        [
          ...(row.config.curries || []),
          ...Object.keys(row.config.sideExtras || {}).filter((id) => row.config.sideExtras[id] > 0),
        ].some((id) => !sideAvailable(state, id))
      )
        throw Error("A selected curry is no longer available today. Please update your plate.");
      const q = quote(food, row.config);
      for (const [id, n] of Object.entries(q.recipe)) required[id] = (required[id] || 0) + n * row.qty;
      return {
        menuId: food.id,
        name: food.name,
        size: row.config.size,
        config: structuredClone(row.config),
        qty: row.qty,
        unitPrice: q.price,
        recipe: q.recipe,
      };
    });
  for (const [id, n] of Object.entries(required)) {
    const stock = state.stock.find((s) => s.id === id);
    if (!stock || stock.expires < TODAY || stock.qty + 1e-8 < n)
      throw Error(
        `${stock?.name || "An ingredient"} is no longer available in that quantity. Please update your basket.`,
      );
  }
  const subtotal = items.reduce((n, i) => n + i.unitPrice * i.qty, 0),
    deliveryFee = details.channel === "Delivery" ? 250 : 0;
  const order = {
    id: "R" + (Math.max(1000, ...state.orders.map((o) => Number(o.id.slice(1)) || 0)) + 1),
    date: TODAY,
    hour: Number(
      new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, hour: "2-digit", hourCycle: "h23" }).format(
        new Date(),
      ),
    ),
    createdAt: new Date().toISOString(),
    customer: details.name.trim(),
    phone: details.phone,
    channel: details.channel,
    table: details.table || "",
    address: details.address || "",
    location: details.location,
    payment: "Cash",
    paymentStatus: "Pending",
    status: "New",
    items,
    subtotal,
    discount: 0,
    refund: 0,
    deliveryFee,
    total: subtotal + deliveryFee,
    source: "Customer app",
    reserved: true,
  };
  for (const [id, n] of Object.entries(required)) {
    const stock = state.stock.find((s) => s.id === id);
    stock.qty = Math.round((stock.qty - n) * 10000) / 10000;
  }
  state.orders.push(order);
  return order;
}
export function transitionOrder(state, id, next) {
  const order = state.orders.find((o) => o.id === id);
  if (!order) throw Error("Order not found.");
  const flow = {
    New: ["Preparing", "Cancelled"],
    Preparing: ["Ready", "Cancelled"],
    Ready: ["Completed", "Cancelled"],
    Completed: [],
    Cancelled: [],
  };
  if (!flow[order.status]?.includes(next)) throw Error("That status change is not available.");
  if (next === "Completed" && order.paymentStatus !== "Paid")
    throw Error("Record payment received before completing this order.");
  if (next === "Cancelled" && order.reserved) {
    for (const item of order.items)
      for (const [key, n] of Object.entries(item.recipe)) {
        const s = state.stock.find((s) => s.id === key);
        s.qty = Math.round((s.qty + n * item.qty) * 10000) / 10000;
      }
    order.reserved = false;
  }
  order.status = next;
  return order;
}
export function adjustStock(state, id, kind, qty, expiry, note) {
  const s = state.stock.find((x) => x.id === id);
  if (!s) throw Error("Ingredient not found.");
  if (!["Receive", "Use", "Waste"].includes(kind) || !Number.isFinite(qty) || qty <= 0)
    throw Error("Enter a quantity greater than zero.");
  if (s.unit === "pcs" && !Number.isInteger(qty))
    throw Error("Items counted in pieces need a whole-number quantity.");
  if (kind !== "Receive" && qty > s.qty) throw Error("The adjustment cannot exceed stock on hand.");
  if (kind === "Receive" && (!expiry || expiry < TODAY))
    throw Error("Received stock needs a valid expiry date.");
  if (kind === "Receive" && s.qty > 0 && expiry !== s.expires)
    throw Error(
      "This demo tracks one expiry per ingredient. Use the existing expiry, or clear the old stock before receiving a new batch.",
    );
  s.qty = Math.round((s.qty + (kind === "Receive" ? qty : -qty)) * 10000) / 10000;
  if (kind === "Receive") s.expires = expiry;
  state.movements.unshift({
    id: Date.now(),
    date: new Date().toISOString(),
    ingredient: s.name,
    kind,
    qty,
    unit: s.unit,
    note: (note || "").slice(0, 200),
  });
}
export function csvReport(orders) {
  const rows = [
    [
      "Order",
      "Date (Asia/Colombo)",
      "Channel",
      "Payment",
      "Gross sales (LKR)",
      "Discounts (LKR)",
      "Refunds (LKR)",
      "Net sales (LKR)",
      "Delivery fees (LKR)",
    ],
    ...totals(orders).completed.map((o) => [
      o.id,
      o.date,
      o.channel,
      o.payment,
      o.subtotal,
      o.discount,
      o.refund,
      o.subtotal - o.discount - o.refund,
      o.deliveryFee,
    ]),
  ];
  return rows
    .map((row) => row.map((x) => '"' + String(x).replaceAll('"', '""') + '"').join(","))
    .join("\r\n");
}
export const PHOTO_PRESETS = {
  placeholder: "No photo yet",
  burger: "Burger",
  pizza: "Pizza",
  rice: "Rice & curry",
  friedrice: "Fried rice",
  bakery: "Bakery",
  sub: "Submarine",
};
export function foodImage(food) {
  return (
    food.photo ||
    `assets/${Object.hasOwn(PHOTO_PRESETS, food.image) ? food.image : "placeholder"}.${food.image === "placeholder" || !Object.hasOwn(PHOTO_PRESETS, food.image) ? "svg" : "jpg"}`
  );
}
export function upsertFood(state, input, id = null) {
  const existing = id ? state.menu.find((f) => f.id === id) : null;
  if (id && !existing) throw Error("Food item not found.");
  const name = String(input.name || "").trim(),
    description = String(input.description || "").trim(),
    category = String(input.category || "").trim();
  if (!name || name.length > 80) throw Error("Enter a food name up to 80 characters.");
  if (!category || category.length > 40) throw Error("Enter a category up to 40 characters.");
  if (description.length > 400) throw Error("Keep the description under 400 characters.");
  const image = input.image || "placeholder";
  if (!Object.hasOwn(PHOTO_PRESETS, image)) throw Error("Choose an available menu photo.");
  const photo = input.photo || null;
  if (
    photo &&
    (typeof photo !== "string" ||
      photo.length > 800000 ||
      !/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(photo))
  )
    throw Error("Choose a JPG, PNG or WebP photo small enough to save.");
  const next = existing
    ? structuredClone(existing)
    : {
        id:
          "custom-" +
          (globalThis.crypto?.randomUUID?.() ||
            Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8)),
        custom: true,
        recipe: {},
        extras: [],
        enabled: true,
      };
  Object.assign(next, { name, description, category, image, photo });
  const validPrice = (p) => Number.isInteger(p) && p >= 1 && p <= 100000;
  if (mealVariants(next)) {
    const table = {};
    for (const variant of Object.keys(mealVariants(next))) {
      table[variant] = {};
      for (const size of Object.keys(next.sizes)) {
        const price = input.variantPrices?.[variant]?.[size];
        if (!validPrice(price)) throw Error("Enter each recipe price from Rs. 1 to Rs. 100,000.");
        table[variant][size] = price;
      }
    }
    next.variantPrices = table;
    next.sizes = { ...table[next.id === "sub" ? "bbq" : "chicken"] };
    next.pricingConfirmed = true;
  } else if (next.id === "rice") {
    const pricing = input.ricePricing;
    if (!pricing) throw Error("Enter rice meal prices.");
    for (const key of Object.keys(MAINS)) {
      if (!validPrice(pricing.mains?.[key])) throw Error("Enter a valid main meal price.");
      if (key !== "veg" && !validPrice(pricing.mainExtras?.[key]))
        throw Error("Enter a valid extra main price.");
    }
    if (
      !Number.isInteger(pricing.yellow) ||
      pricing.yellow < 0 ||
      pricing.yellow > 100000 ||
      !validPrice(pricing.sideExtra)
    )
      throw Error("Enter valid rice upgrade and extra side prices.");
    next.ricePricing = structuredClone(pricing);
    next.sizes = { Single: pricing.mains.chicken };
  } else {
    const entries = Object.entries(input.sizes || {});
    if (
      !entries.length ||
      entries.length > 4 ||
      entries.some(([size, p]) => !size.trim() || size.length > 24 || !validPrice(p))
    )
      throw Error("Add 1–4 portions with prices from Rs. 1 to Rs. 100,000.");
    if (
      existing &&
      !existing.custom &&
      entries.map(([key]) => key).join("|") !== Object.keys(existing.sizes).join("|")
    )
      throw Error("Keep the existing portion names for this meal.");
    next.sizes = Object.fromEntries(entries);
  }
  if (next.custom) {
    next.recipe = {};
    if (input.stockId) {
      const ingredient = state.stock.find((s) => s.id === input.stockId);
      if (!ingredient || !Number.isFinite(input.stockQty) || input.stockQty <= 0)
        throw Error("Enter the ingredient quantity used per regular portion.");
      next.recipe = { [input.stockId]: input.stockQty };
    }
  }
  if (existing) state.menu[state.menu.findIndex((f) => f.id === id)] = next;
  else state.menu.push(next);
  return next;
}
