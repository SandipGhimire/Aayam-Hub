import type { CreateCategoryInput } from "../schemas/money.schema.ts";

type DefaultCategory = Omit<CreateCategoryInput, "id" | "archived">;

/** What a new user starts with. The app knows the icons by these names. */
export const DEFAULT_CATEGORIES: readonly DefaultCategory[] = [
    { kind: "expense", name: "Food", icon: "utensils", color: "#f0b429" },
    { kind: "expense", name: "Groceries", icon: "shopping-cart", color: "#7fd6a4" },
    { kind: "expense", name: "Transport", icon: "bus", color: "#7ec1f0" },
    { kind: "expense", name: "Fuel", icon: "fuel", color: "#f29b5c" },
    { kind: "expense", name: "Rent", icon: "house", color: "#c4a1f5" },
    { kind: "expense", name: "Bills", icon: "receipt", color: "#f29b5c" },
    { kind: "expense", name: "Electricity", icon: "zap", color: "#f0b429" },
    { kind: "expense", name: "Water", icon: "droplets", color: "#7ec1f0" },
    { kind: "expense", name: "Internet", icon: "wifi", color: "#c4a1f5" },
    { kind: "expense", name: "Mobile recharge", icon: "smartphone", color: "#7fd6a4" },
    { kind: "expense", name: "Shopping", icon: "shopping-bag", color: "#f59ac8" },
    { kind: "expense", name: "Clothes", icon: "shirt", color: "#c4a1f5" },
    { kind: "expense", name: "Health", icon: "heart-pulse", color: "#f58a8a" },
    { kind: "expense", name: "Education", icon: "graduation-cap", color: "#7ec1f0" },
    { kind: "expense", name: "Entertainment", icon: "clapperboard", color: "#7fd6a4" },
    { kind: "expense", name: "Travel", icon: "plane", color: "#7ec1f0" },
    { kind: "expense", name: "Gifts", icon: "gift", color: "#f59ac8" },
    { kind: "expense", name: "Repairs", icon: "wrench", color: "#98a1b0" },
    { kind: "expense", name: "Subscriptions", icon: "repeat", color: "#7ec1f0" },
    { kind: "expense", name: "Other", icon: "circle-ellipsis", color: "#98a1b0" },
    { kind: "income", name: "Salary", icon: "briefcase", color: "#7fd6a4" },
    { kind: "income", name: "Freelance", icon: "laptop", color: "#7ec1f0" },
    { kind: "income", name: "Business", icon: "store", color: "#f29b5c" },
    { kind: "income", name: "Rent", icon: "house", color: "#c4a1f5" },
    { kind: "income", name: "Interest", icon: "percent", color: "#f0b429" },
    { kind: "income", name: "Investment", icon: "piggy-bank", color: "#f59ac8" },
    { kind: "income", name: "Gift", icon: "gift", color: "#f59ac8" },
    { kind: "income", name: "Refund", icon: "receipt", color: "#7ec1f0" },
    { kind: "income", name: "Other", icon: "circle-ellipsis", color: "#98a1b0" },
];
