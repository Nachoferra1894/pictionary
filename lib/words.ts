import type { Category } from "./board";
import esJson from "../data/categories_spanish.json";
import enJson from "../data/categories.json";

/**
 * Word banks live behind this module so pages can load them lazily
 * (dynamic import): the ~1,700-word JSON banks must not be parsed on every
 * page render or shipped in the initial client bundle.
 */
const BANKS: Record<"es" | "en", Record<Category, string[]>> = {
  es: esJson as Record<Category, string[]>,
  en: enJson as Record<Category, string[]>,
};

export function getBank(lang: "es" | "en"): Record<Category, string[]> {
  return BANKS[lang];
}
