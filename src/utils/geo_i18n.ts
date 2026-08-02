import type { City, GeographicEntity } from "../models/gallery.ts";

export type GeoLevel = "country" | "prefecture" | "city" | "county";

export interface GeoNameContext {
  countryCode: string;
  level: GeoLevel;
}

export interface GeoAddressPart {
  level: Exclude<GeoLevel, "county">;
  name: string;
}

const JAPANESE_SUFFIXES: Partial<Record<GeoLevel, RegExp>> = {
  prefecture: /-(?:to|do|fu|ken)$/i,
  city: /-(?:shi|cho|machi|mura|son)$/i,
  county: /(?:-(?:gun|shi|shicho)| district)$/i,
};

function japaneseEnglishName(name: string, level: GeoLevel): string {
  if (level === "city") {
    const ward = name.match(/^(.+?)(?:-shi)? (.+?)(-ku| Ward)$/i);
    if (ward) return `${ward[2]}-ku, ${ward[1]}`;
  }
  const suffix = JAPANESE_SUFFIXES[level];
  return suffix ? name.replace(suffix, "") : name;
}

export function geoName(
  entity: GeographicEntity,
  locale: string,
  context: GeoNameContext,
): string {
  const name = entity.i18n[locale] ?? entity.name;
  return locale === "en" && context.countryCode === "JPN"
    ? japaneseEnglishName(name, context.level)
    : name;
}

export function geoAddressParts(
  city: City,
  locale: string,
  includeCountry = true,
): GeoAddressPart[] {
  const country = city.prefecture.country;
  const context = (level: GeoLevel): GeoNameContext => ({
    countryCode: country.code,
    level,
  });
  const prefectureName = geoName(city.prefecture, locale, context("prefecture"));
  const cityName = geoName(city, locale, context("city"));
  const parts: GeoAddressPart[] = [
    { level: "country", name: geoName(country, locale, context("country")) },
    { level: "prefecture", name: prefectureName },
    { level: "city", name: cityName },
  ];
  const visibleParts = includeCountry ? parts : parts.slice(1);
  return locale === "en" ? visibleParts.reverse() : visibleParts;
}

export function geoAddress(city: City, locale: string, includeCountry = true): string {
  return geoAddressParts(city, locale, includeCountry)
    .map((part) => part.name)
    .join(locale === "en" ? ", " : "");
}
