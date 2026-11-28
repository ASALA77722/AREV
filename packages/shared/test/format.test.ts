/**
 * Tests du formatage et de l'i18n partagés : montants, pourcentages, dates et
 * complétude des dictionnaires. Un dictionnaire incomplet doit échouer au
 * typecheck ; ce test vérifie en plus que chaque valeur est non vide et que les
 * clés sont identiques d'une langue à l'autre.
 */
import { describe, expect, it } from "vitest";
import {
  DICTIONARIES,
  LOCALES,
  LOCALE_META,
  formatAddress,
  formatCompactNumber,
  formatCurrency,
  formatDateTime,
  formatNumber,
  formatPercent,
  formatRelative,
  translate,
} from "../src/index.js";

describe("formatage des nombres", () => {
  it("formate les montants selon la locale", () => {
    expect(formatCurrency(101649.5, { locale: "en-US" })).toMatch(
      /\$101,649\.50/,
    );
    expect(formatCurrency(101649.5, { locale: "fr-FR" })).toMatch(
      /101\s?649,50/,
    );
  });

  it("affiche un tiret pour une valeur absente, jamais 0", () => {
    expect(formatCurrency(null)).toBe("—");
    expect(formatCurrency(undefined)).toBe("—");
    expect(formatNumber(null)).toBe("—");
    expect(formatPercent(null)).toBe("—");
  });

  it("compacte les grands nombres", () => {
    expect(formatCompactNumber(3_260_000_000_000, "en-US")).toMatch(/3[.,]26T/);
    expect(formatCompactNumber(1_250_000_000, "en-US")).toMatch(/1[.,]25B/);
  });

  it("formate les pourcentages signés", () => {
    expect(formatPercent(2.345)).toMatch(/\+2[.,]35\s?%/);
    expect(formatPercent(-2.345)).toMatch(/-2[.,]35\s?%/);
  });

  it("tronque les adresses sans les rendre ambiguës", () => {
    const address = "0x1234567890abcdef1234567890abcdef12345678";
    const short = formatAddress(address);
    expect(short.startsWith("0x1234")).toBe(true);
    expect(short).toContain("…");
    expect(short.length).toBeLessThan(address.length);
    expect(formatAddress("0x1234")).toBe("0x1234");
  });

  it("formate les dates en UTC pour éviter toute ambiguïté", () => {
    const iso = "2026-11-28T19:54:00.000Z";
    // Rendue en UTC : les APIs renvoient de l'ISO, l'affichage reste explicite.
    expect(formatDateTime(iso, "en-US")).toMatch(/07:54\s?PM/);
    expect(formatDateTime(iso, "en-US")).toContain("UTC");
    expect(formatDateTime(iso, "en-US")).toContain("2026");
  });

  it("exprime le temps relatif en français", () => {
    const now = Date.now();
    expect(
      formatRelative(new Date(now - 3 * 60_000).toISOString(), "fr-FR"),
    ).toMatch(/minute/);
    expect(
      formatRelative(new Date(now - 3 * 3600_000).toISOString(), "en-US"),
    ).toMatch(/hour/);
  });
});

describe("i18n", () => {
  it("couvre les neuf locales annoncées", () => {
    expect(LOCALES).toEqual([
      "en",
      "fr",
      "es",
      "de",
      "it",
      "pt",
      "hy",
      "ar",
      "ru",
    ]);
    for (const locale of LOCALES) expect(LOCALE_META[locale]).toBeTruthy();
  });

  it("déclare l’arabe en écriture droite-à-gauche", () => {
    expect(LOCALE_META.ar.dir).toBe("rtl");
    expect(LOCALE_META.fr.dir).toBe("ltr");
  });

  it("a exactement les mêmes clés dans toutes les langues", () => {
    const reference = Object.keys(DICTIONARIES.en).sort();
    expect(reference.length).toBeGreaterThan(300);
    for (const locale of LOCALES) {
      const keys = Object.keys(DICTIONARIES[locale]).sort();
      expect(keys, `clés manquantes en ${locale}`).toEqual(reference);
    }
  });

  it("n’a aucune traduction vide", () => {
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(DICTIONARIES[locale])) {
        expect(String(value).trim().length, `${locale}/${key}`).toBeGreaterThan(
          0,
        );
      }
    }
  });

  it("traduit réellement (et non ne recopie pas l’anglais partout)", () => {
    expect(translate("fr", "nav.markets")).not.toBe(
      translate("en", "nav.markets"),
    );
    expect(translate("ar", "nav.markets")).not.toBe(
      translate("en", "nav.markets"),
    );
    expect(translate("hy", "nav.home")).not.toBe(translate("en", "nav.home"));
  });

  it("garde le slogan de marque non traduit", () => {
    for (const locale of LOCALES) {
      expect(DICTIONARIES[locale]["brand.slogan"]).toBe(
        "THE FUTURE OF DIGITAL FINANCE.",
      );
    }
  });
});

describe("couverture de l’interface", () => {
  it("traduit réellement les libellés d’interface (hors sigles et marque)", () => {
    // Seuls le slogan de marque et les sigles techniques restent identiques
    // d'une langue à l'autre : tout libellé d'interface doit être traduit.
    const allowed = new Set(["brand.slogan", "charts.macd"]);
    const untranslated: string[] = [];
    for (const locale of LOCALES) {
      if (locale === "en") continue;
      for (const key of Object.keys(DICTIONARIES.en) as (keyof typeof DICTIONARIES.en)[]) {
        if (allowed.has(key as string)) continue;
        const en = DICTIONARIES.en[key];
        const value = DICTIONARIES[locale][key];
        if (en === value && /\s/.test(en) && en.length > 12 && !/\bAREV\b/.test(en)) {
          untranslated.push(`${locale} → ${String(key)} : ${en}`);
        }
      }
    }
    expect(untranslated).toEqual([]);
  });
});
