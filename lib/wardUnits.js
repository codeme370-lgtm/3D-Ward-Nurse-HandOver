export const WARD_UNITS = ["NIC", "DSU"];

export function normalizeWardUnit(value) {
  return WARD_UNITS.includes(value) ? value : null;
}

export function wardConfigurationKey(unit, key) {
  return unit === "DSU" ? `DSU:${key}` : key;
}
