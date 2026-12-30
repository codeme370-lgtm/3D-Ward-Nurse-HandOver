export const WARD_UNITS = ["DSU", "3D"];

export function normalizeWardUnit(value) {
  if (value === "NIC") return "3D";
  return WARD_UNITS.includes(value) ? value : null;
}

export function wardConfigurationKey(unit, key) {
  return unit === "DSU" ? `DSU:${key}` : key;
}
