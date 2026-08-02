export type MapRegionDestination =
  | { type: "country"; code: string }
  | { type: "prefecture"; id: number };

const COUNTRY_DRILLDOWNS: Readonly<Record<string, Readonly<Record<number, string>>>> = {
  CHN: {
    96: "TWN",
  },
};

export function mapRegionDestination(
  countryCode: string,
  prefectureId: number,
): MapRegionDestination {
  const targetCountryCode = COUNTRY_DRILLDOWNS[countryCode]?.[prefectureId];
  return targetCountryCode
    ? { type: "country", code: targetCountryCode }
    : { type: "prefecture", id: prefectureId };
}
