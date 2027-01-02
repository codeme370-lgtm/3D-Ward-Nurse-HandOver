import { wardConfigurationKey } from "@/lib/wardUnits";
import { DEFAULT_WARD_SHIFTS } from "@/lib/wardShifts";

export const DEFAULT_WARD_FORM = {
  version: 1,
  concerns: [
    "DNAR",
    "Cardiac Arrest",
    "Palliative Patient",
    "Fast Track",
    "Red Tray",
    "Falls Risk",
    "Confusion / Delirium",
    "Enhance Care",
    "Mental Health Pt",
    "Disability",
    "Learning Disability",
    "Care Giver",
    "Adolescent",
    "Forms Completed",
    "Guardian / Parent",
    "Pressure Damage",
    "Infection Control",
    "Safeguarding",
  ].map((label, index) => ({ id: `concern-${index + 1}`, label, enabled: true })),
  sections: [
    "Patient & Staffing Overview",
    "Unwell / Deteriorating (NEWS)",
    "Clinical & Safeguarding Concerns",
    "Equipment & Safety Checks",
    "Appointments / Transport",
    "Mobility / Surgical Instructions",
    "Pre & Post Surgery",
    "Labs & Infusion",
    "Governance & Safety",
    "External Feed",
    "Vascular Access",
    "MEDICATIONS/CD AND SCHEDULES 3",
    "TTA",
  ].map((label, index) => ({ id: `section-${index + 1}`, label, enabled: true })),
  shifts: DEFAULT_WARD_SHIFTS,
  wards: ["3D"],
};

export const DEFAULT_WARD_SETTINGS = {
  retentionYears: 8,
  autoLockMinutes: 5,
  blockScreenshots: true,
  hideIdentifiersInExports: true,
  requireIncomingNicSignoff: true,
  useBedNumbers: true,
  twoFactorForAdmins: true,
  dailyBackupTime: "02:00",
  emailUnsignedHandoverAlerts: false,
};

export function ensureWardFormSection(form, label) {
  if (!form || typeof form !== "object" || !Array.isArray(form.sections)) return form;
  const sections = form.sections;
  if (sections.some((section) => section?.label?.trim().toLowerCase() === label.toLowerCase())) return form;
  const defaultSection = DEFAULT_WARD_FORM.sections.find((section) => section.label === label);
  if (!defaultSection) return form;

  const usedIds = new Set(sections.map((section) => section?.id).filter(Boolean));
  let id = defaultSection.id;
  let suffix = 2;
  while (usedIds.has(id)) {
    id = `${defaultSection.id}-${suffix}`;
    suffix += 1;
  }
  const section = { ...defaultSection, id };
  const insertionIndex = sections.findIndex((item) => item?.label === "External Feed");
  const index = insertionIndex < 0 ? sections.length : insertionIndex + 1;
  return {
    ...form,
    sections: [...sections.slice(0, index), section, ...sections.slice(index)],
  };
}

export async function getWardConfiguration(prisma, key, fallback, wardUnit = "3D") {
  const config = await prisma.wardConfiguration.findUnique({ where: { key: wardConfigurationKey(wardUnit, key) } });
  return config || { value: fallback, version: 1 };
}
