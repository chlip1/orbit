import { FEATURES, type Feature } from "./feature";

export function featuresFor(groups: readonly string[]): Feature[] {
  return FEATURES.filter(feature => groups.includes(feature));
}
