const conditionalRequiredFields = [
  { condition: ["appointments"], path: ["appointmentNote"], label: "Internal appointment note", screen: "briefing" },
  { condition: ["externalAppointments"], path: ["externalAppointmentNote"], label: "External appointment note", screen: "briefing" },
  { condition: ["transport"], path: ["transportReference"], label: "Transport reference", screen: "briefing" },
  { condition: ["escorts"], path: ["escortCategories"], label: "Escort category", screen: "briefing" },
  { condition: ["surgicalDetails", "tci"], path: ["surgicalDetails", "tciName"], label: "TCI name", screen: "specialist" },
  { condition: ["surgicalDetails", "tci"], path: ["surgicalDetails", "tciMrn"], label: "TCI MRN", screen: "specialist" },
  { condition: ["governanceDetails", "complaint"], path: ["governanceDetails", "complaintNote"], label: "Complaint note", screen: "specialist" },
  { condition: ["governanceDetails", "incidentReport"], path: ["governanceDetails", "datixReference"], label: "Datix reference", screen: "specialist" },
  { condition: ["governanceDetails", "incidentReport"], path: ["governanceDetails", "incidentNote"], label: "Incident note", screen: "specialist" },
  { condition: ["governanceDetails", "idhPoc"], path: ["governanceDetails", "idhPocNote"], label: "IDH & POC note", screen: "specialist" },
  { condition: ["transportDetails", "hospitalTransport"], path: ["transportDetails", "reference"], label: "Transport discharge reference", screen: "specialist" },
];

function getValueAtPath(value, path) {
  return path.reduce((current, key) => current?.[key], value);
}

function hasValue(value) {
  return Array.isArray(value)
    ? value.some((item) => typeof item === "string" && item.trim())
    : typeof value === "string" && Boolean(value.trim());
}

export function getMissingConditionalRequiredFields(form) {
  return conditionalRequiredFields.filter(({ condition, path }) => (
    getValueAtPath(form, condition) === "Yes" && !hasValue(getValueAtPath(form, path))
  ));
}
