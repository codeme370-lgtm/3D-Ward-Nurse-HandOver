"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import WardAppFooter from "./WardAppFooter";
import WardClinicalIcon, { getWardConcernIconName, getWardFieldIconName } from "./WardClinicalIcon";
import { ensureWardFormSection } from "@/lib/wardDefaults";
import { getMissingConditionalRequiredFields } from "@/lib/wardFormValidation";
import { DEFAULT_WARD_SHIFTS, getCurrentWardShift, MAX_WARD_SHIFTS, normalizeWardShifts } from "@/lib/wardShifts";
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BedDouble,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  Clock3,
  Download,
  FileCheck2,
  FileText,
  Filter,
  HeartPulse,
  LockKeyhole,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Plus,
  RotateCcw,
  Save,
  Printer,
  Search,
  Settings2,
  Database,
  Shield,
  ShieldCheck,
  Siren,
  Stethoscope,
  Users,
  UserRound,
  X,
} from "lucide-react";

const nurseScreens = [
  { id: "cover", label: "Cover", icon: ClipboardList },
  { id: "history", label: "Handover history", icon: Clock3 },
  { id: "briefing", label: "Briefing", icon: HeartPulse },
  { id: "specialist", label: "Surgical & Specialist", icon: Stethoscope },
  { id: "followups", label: "Follow-up tasks", icon: ListChecks },
  { id: "signoff", label: "Ward Values & Sign-off", icon: ClipboardCheck },
];

const nurseWorkspaceItems = [
  { id: "profile", label: "My profile", icon: UserRound, screen: "cover" },
  { id: "resume", label: "Resume handover", icon: RotateCcw, action: "resume" },
  { id: "history", label: "Open previous shifts", icon: Clock3, screen: "history" },
  { id: "records", label: "Handover records", icon: FileText, screen: "history" },
  { id: "start", label: "Start briefing", icon: Plus, action: "start" },
  { id: "briefing", label: "Briefing", icon: HeartPulse, screen: "briefing" },
  { id: "specialist", label: "Surgical & Specialist", icon: Stethoscope, screen: "specialist" },
  { id: "followups", label: "Follow-up tasks", icon: ListChecks, screen: "followups" },
  { id: "signoff", label: "Ward values & sign-off", icon: ClipboardCheck, screen: "signoff" },
];

function CoverDateTime({ timeOnly = false }) {
  const [now, setNow] = useState(null);

  useEffect(() => {
    const updateTime = () => setNow(new Date());
    updateTime();
    const intervalId = window.setInterval(updateTime, 30_000);
    return () => window.clearInterval(intervalId);
  }, []);

  if (!now) return <span aria-live="off">Loading current time</span>;

  const time = now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });
  if (timeOnly) return <time dateTime={now.toISOString()}>{time}</time>;

  const date = now.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return <span>Ward 3D · Start of shift briefing · <time dateTime={now.toISOString()}>{time}</time> · {date}</span>;
}

function InactivityWarning({ secondsRemaining, idleTimeoutMinutes, onStaySignedIn }) {
  if (secondsRemaining === null) return null;

  const severity = secondsRemaining < 10 ? "urgent" : secondsRemaining < 30 ? "warning" : "safe";
  const ringProgress = `${(secondsRemaining / 60) * 360}deg`;

  return (
    <div className="wh-modal-backdrop wh-inactivity-backdrop">
      <section className="wh-record-modal wh-inactivity-warning" role="alertdialog" aria-modal="true" aria-labelledby="wh-inactivity-title" aria-describedby="wh-inactivity-description">
        <p className="wh-eyebrow">WARD 3D · SESSION SECURITY</p>
        <h2 id="wh-inactivity-title">Are you still there?</h2>
        <p id="wh-inactivity-description" className="wh-page-description">
          You have been inactive for {idleTimeoutMinutes} minutes. You will be signed out when the countdown ends.
        </p>
        <div
          className={`wh-inactivity-countdown ${severity}`}
          role="timer"
          aria-label={`${secondsRemaining} seconds remaining`}
          style={{ "--wh-inactivity-progress": ringProgress }}
        >
          <span aria-hidden="true">{secondsRemaining}</span>
          <small aria-hidden="true">seconds</small>
        </div>
        {secondsRemaining < 10 && <p className="wh-inactivity-final-alert" role="status">Sign-out is imminent. Please respond now.</p>}
        <div className="wh-record-modal-actions">
          <button type="button" className="wh-button primary" autoFocus onClick={onStaySignedIn}>Stay signed in</button>
        </div>
      </section>
    </div>
  );
}

function CoverPage({
  authenticated = false,
  activeScreen = "cover",
  availableScreens = [],
  wardUnit = "3D",
  inactivitySecondsRemaining = null,
  idleTimeoutMinutes = 5,
  onStaySignedIn,
  onNavigate,
  onAdminAction,
  showAdminAction = false,
  adminActionLabel = "Admin",
  onPrimaryAction,
  onSecondaryAction,
  onSignOut,
  toast = "",
  onDismissToast,
  primaryLabel = "Start new handover",
}) {
  const [startBriefingConfirmationOpen, setStartBriefingConfirmationOpen] = useState(false);
  const sectionName = wardUnit === "3D" ? "Ward 3D" : wardUnit;

  return (
    <main className="wh-app wh-public-cover-page">
      <header className="wh-public-topbar">
        <Link className="wh-public-brand" href="/" aria-label="Barts Health Ward 3D home">
          <strong>Barts Health</strong>
          <small>NHS Trust · {sectionName}</small>
        </Link>
        <div className="wh-public-title">{wardUnit} Safety Briefing &amp; Handover</div>
        {authenticated && (
          <div className="wh-public-header-actions">
            {showAdminAction && <button type="button" className="wh-public-admin-button" onClick={onAdminAction}><Shield size={15} /> {adminActionLabel}</button>}
            <button type="button" className="wh-icon-button" onClick={onSignOut} aria-label="Sign out"><LogOut size={17} /></button>
          </div>
        )}
      </header>
      <nav className="wh-public-tabs" aria-label="Handover sections">
        {nurseScreens.map(({ id, label }) => {
          const active = id === activeScreen;
          if (authenticated) {
            return (
              <button
                key={id}
                type="button"
                className={active ? "active" : ""}
                disabled={!active && !availableScreens.includes(id)}
                onClick={() => onNavigate(id)}
                aria-current={active ? "page" : undefined}
              >
                {label}
              </button>
            );
          }
          return (
            <Link
              key={id}
              className={active ? "active" : ""}
              href={id === "cover" ? "/" : "/sign-in"}
              aria-current={active ? "page" : undefined}
            >
              {label}
            </Link>
          );
        })}
      </nav>
      <section className="wh-public-cover">
        <div className="wh-public-cover-heading">
          <span>BARTS HEALTH NHS TRUST</span>
          <h1>{sectionName}</h1>
          <h2>{sectionName} Safety Briefing &amp; Handover</h2>
          <p>{sectionName} · Start of shift briefing · <CoverDateTime timeOnly /></p>
        </div>
        <div className="wh-public-cover-image" role="group" aria-label="Nursing team sharing a patient safety handover">
          <div className="wh-public-cover-actions">
            {authenticated ? (
              <>
                <button className="wh-public-button primary" onClick={onPrimaryAction}>{primaryLabel}</button>
                <button className="wh-public-button secondary" onClick={onSecondaryAction}>Open previous shift</button>
              </>
            ) : (
              <>
                <Link className="wh-public-button primary" href="/sign-in">Start new handover</Link>
                <Link className="wh-public-button secondary" href="/sign-in">Open previous shift</Link>
              </>
            )}
          </div>
          <small className="wh-cover-credit">Created by Theresa Nkansah</small>
        </div>
        <footer className="wh-public-cover-footer">
          <span>{sectionName} Safety Briefing &amp; Handover · Contains patient information</span>
          {authenticated ? (
            <button type="button" onClick={() => setStartBriefingConfirmationOpen(true)} disabled={!availableScreens.includes("briefing")}>Start briefing <ArrowRight size={15} /></button>
          ) : (
            <Link href="/sign-in">Start briefing <ArrowRight size={15} /></Link>
          )}
        </footer>
      </section>
      {startBriefingConfirmationOpen && (
        <div className="wh-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setStartBriefingConfirmationOpen(false); }}>
          <section className="wh-record-modal wh-start-briefing-dialog" role="dialog" aria-modal="true" aria-labelledby="wh-start-briefing-title">
            <div className="wh-panel-heading">
              <div><p className="wh-eyebrow">WARD 3D · SAFETY BRIEFING</p><h2 id="wh-start-briefing-title">Initiate the briefing?</h2></div>
            </div>
            <p className="wh-page-description">Do you want to initiate the briefing? The form will open so you can enter the shift details.</p>
            <div className="wh-record-modal-actions">
              <button type="button" className="wh-button secondary" onClick={() => setStartBriefingConfirmationOpen(false)}>Cancel</button>
              <button type="button" className="wh-button primary" onClick={() => { setStartBriefingConfirmationOpen(false); onPrimaryAction(); }}>Yes, initiate briefing</button>
            </div>
          </section>
        </div>
      )}
      <InactivityWarning
        secondsRemaining={inactivitySecondsRemaining}
        idleTimeoutMinutes={idleTimeoutMinutes}
        onStaySignedIn={onStaySignedIn}
      />
      {toast && <div className="wh-toast" role="status"><ShieldCheck size={18} />{toast}<button type="button" onClick={onDismissToast} aria-label="Dismiss"><X size={15} /></button></div>}
    </main>
  );
}


const adminScreens = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "records", label: "Handover records", icon: FileText },
  { id: "users", label: "Users & roles", icon: Users },
  { id: "form-settings", label: "Form settings", icon: Settings2 },
  { id: "reports", label: "Reports", icon: BarChart3 },
  { id: "audit", label: "Audit log", icon: Search },
  { id: "retention", label: "Data & retention", icon: Database },
];

const managerScreens = adminScreens.filter(({ id }) => ["dashboard", "records", "users", "reports", "audit"].includes(id));
const allAccessScreens = [...adminScreens, ...nurseScreens];
const managerWorkspaceScreens = [...managerScreens, ...nurseScreens];
const adminWorkspaceScreens = [...adminScreens, ...nurseScreens];
const auditorWorkspaceScreens = [...adminScreens.filter(({ id }) => id === "audit"), ...nurseScreens.filter(({ id }) => id !== "followups")];

const screenRoutes = {
  cover: "/handover/cover",
  history: "/handover/history",
  briefing: "/handover/briefing",
  specialist: "/handover/surgical-specialist",
  followups: "/handover/follow-ups",
  signoff: "/handover/values-signoff",
  dashboard: "/admin/dashboard",
  records: "/admin/handover-records",
  users: "/admin/users-roles",
  "form-settings": "/admin/form-settings",
  reports: "/admin/reports",
  audit: "/admin/audit-log",
  retention: "/admin/data-retention",
};
const routeScreens = Object.fromEntries(Object.entries(screenRoutes).map(([screen, route]) => [route, screen]));

const concernTypes = [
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
  "Diabetic Pts",
];

const signoffChecks = [
  { id: "newsPatientsDiscussed", label: "All unwell / deteriorating (NEWS) patients discussed" },
  { id: "dnarAndPalliativeConfirmed", label: "DNAR and palliative patients confirmed" },
  { id: "safeguardingHandedOver", label: "Safeguarding concerns handed over" },
  { id: "resusTrolleyChecked", label: "Resuscitation trolley checked and sealed" },
  { id: "controlledDrugsChecked", label: "Controlled drugs (CD & Schedule 3) checked" },
  { id: "ttasAndTransportNoted", label: "Outstanding TTAs and transport noted" },
];

const initialForm = {
  date: "",
  shift: "Day",
  nic: "",
  patients: "",
  aAndEPatients: "",
  totalDsuPatients: "",
  expected3FPatients: "",
  expected3DPatients: "",
  emptyBeds: "",
  emptyBedsMale: "",
  emptyBedsFemale: "",
  confirmDischargeMale: "",
  confirmDischargeFemale: "",
  queryDischargeMale: "",
  queryDischargeFemale: "",
  stepDown: "",
  dsuInpatients: "",
  dsuInpatientsMale: "",
  dsuInpatientsFemale: "",
  amber: "",
  queryDischarge: "",
  confirmDischarge: "",
  staffing: "",
  news: "",
  concerns: {},
  concernNotes: {},
  equipmentUsed: "",
  equipmentChecked: "",
  equipmentNotes: "",
  equipmentReference: "",
  appointments: "",
  appointmentNote: "",
  externalAppointments: "",
  externalAppointmentNote: "",
  transport: "",
  transportName: "",
  transportReference: "",
  escorts: "",
  escortCategories: [],
  mobility: "",
  mobilityDetails: { bedRest: "", levelDuration: "", concern: "" },
  surgicalDetails: { nbm: "", imaging: "", emergencyTheatre: "", tci: "", tciName: "", tciMrn: "" },
  labDetails: { preOpBlood: "", postOpBlood: "", generalBlood: "", bloodProduct: "", ivInfusion: "" },
  governanceDetails: { complaint: "", complaintNote: "", incidentReport: "", datixReference: "", incidentNote: "", idhPoc: "", idhPocNote: "" },
  vascularDetails: { cvc: "", picc: "", note: "" },
  feedDetails: { ng: "", nj: "", rig: "", tpn: "", peg: "", jTube: "", note: "" },
  medicationDetails: { cdSchedule3: "", note: "" },
  patientCd: "",
  patientCdItems: "",
  patientCdOtherNote: "",
  tta: "",
  transportDetails: { hospitalTransport: "", reference: "" },
  specificInstructions: "",
  additional: "",
  flap: "",
  checksFrequency: "",
  clinicalConcerns: "",
  checks: {},
  outgoingSigner: "",
  incomingSigner: "",
};

const formPageClearOptions = {
  briefing: {
    label: "Briefing form",
    fields: [
      "patients", "aAndEPatients", "totalDsuPatients", "expected3FPatients", "expected3DPatients", "emptyBeds",
      "emptyBedsMale", "emptyBedsFemale", "confirmDischarge", "confirmDischargeMale", "confirmDischargeFemale",
      "queryDischarge", "queryDischargeMale", "queryDischargeFemale", "stepDown", "dsuInpatients",
      "dsuInpatientsMale", "dsuInpatientsFemale", "amber", "staffing", "news", "concerns", "concernNotes",
      "equipmentUsed", "equipmentChecked", "equipmentNotes", "equipmentReference", "appointments", "appointmentNote",
      "externalAppointments", "externalAppointmentNote", "transport", "transportName", "transportReference",
      "escorts", "escortCategories", "mobility", ["mobilityDetails", "bedRest"],
      ["mobilityDetails", "levelDuration"], ["mobilityDetails", "concern"], "flap", "checksFrequency",
      "clinicalConcerns",
    ],
  },
  specialist: {
    label: "Surgical & Specialist form",
    fields: [
      ...Object.keys(initialForm.surgicalDetails).map((key) => ["surgicalDetails", key]),
      ...Object.keys(initialForm.feedDetails).map((key) => ["feedDetails", key]),
      ...Object.keys(initialForm.vascularDetails).map((key) => ["vascularDetails", key]),
      ...Object.keys(initialForm.labDetails).map((key) => ["labDetails", key]),
      ...Object.keys(initialForm.governanceDetails).map((key) => ["governanceDetails", key]),
      ...Object.keys(initialForm.medicationDetails).map((key) => ["medicationDetails", key]),
      "patientCd", "patientCdItems", "patientCdOtherNote", "tta", "specificInstructions",
      ...Object.keys(initialForm.transportDetails).map((key) => ["transportDetails", key]),
      "additional",
    ],
  },
  signoff: { label: "Ward Values & Sign-off form", fields: ["checks"] },
};

const initialFormConfig = {
  version: 1,
  concerns: concernTypes.map((label, index) => ({ id: `concern-${index + 1}`, label, enabled: true })),
  sections: ["Patient & Staffing Overview", "Unwell / Deteriorating (NEWS)", "Clinical & Safeguarding Concerns", "Equipment & Safety Checks", "Appointments / Transport", "Mobility / Surgical Instructions", "Pre & Post Surgery", "Labs & Infusion", "Governance & Safety", "External Feed", "Vascular Access", "MEDICATIONS/CD AND SCHEDULES 3", "TTA"].map((label, index) => ({ id: `section-${index + 1}`, label, enabled: true })),
  shifts: DEFAULT_WARD_SHIFTS,
  wards: ["3D"],
};

function withCardiacArrestConcern(config) {
  const sections = Array.isArray(config?.sections) ? config.sections.map((section) => {
    const label = String(section?.label || "").trim().toLowerCase();
    return ["medications & discharges", "medications & cd and schedules 3", "medications/cd and schedules 3"].includes(label)
      ? { ...section, label: "MEDICATIONS/CD AND SCHEDULES 3" }
      : section;
  }) : config?.sections;
  const configWithVascularAccess = ensureWardFormSection({ ...config, sections }, "Vascular Access");
  const concerns = Array.isArray(configWithVascularAccess?.concerns) ? configWithVascularAccess.concerns : [];
  let updatedConcerns = concerns;
  if (!concerns.some((item) => item.label?.trim().toLowerCase() === "cardiac arrest")) {
    const dnarIndex = concerns.findIndex((item) => item.label?.trim().toLowerCase() === "dnar");
    updatedConcerns = [
      ...concerns.slice(0, dnarIndex + 1),
      { id: "concern-cardiac-arrest", label: "Cardiac Arrest", enabled: true },
      ...concerns.slice(dnarIndex + 1),
    ];
  }
  if (!updatedConcerns.some((item) => item.label?.trim().toLowerCase() === "diabetic pts")) {
    updatedConcerns = [...updatedConcerns, { id: "concern-diabetic-pts", label: "Diabetic Pts", enabled: true }];
  }
  return { ...configWithVascularAccess, concerns: updatedConcerns };
}

const initialRetentionSettings = {
  retentionYears: 8,
  autoLockMinutes: 5,
};

const initialNotificationPreferences = {
  handoverSentToMe: true,
  handoverAccepted: false,
  handoverWaitingOver15Minutes: false,
};

async function wardApi(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  if (response.status === 204) return {};
  const data = response.headers.get("content-type")?.includes("application/json") ? await response.json() : null;
  if (!response.ok) throw new Error(data?.error || `Ward 3D request failed (${response.status}).`);
  return data || {};
}

function getLocalDate() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function displayStatus(status) {
  return ({ SIGNED_OFF: "Signed off", IN_PROGRESS: "In progress", NOT_SIGNED_OFF: "Not signed off", ACTIVE: "Active", DISABLED: "Disabled", PENDING: "Pending" })[status] || status;
}

function formatDateTime(value) {
  return value ? new Date(value).toLocaleString("en-GB") : "—";
}

function formatHandoverDate(value) {
  const date = String(value || "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? new Date(`${date}T12:00:00`).toLocaleDateString("en-GB")
    : "Unknown date";
}

function formatProfileDate(value) {
  return value
    ? new Date(`${String(value).slice(0, 10)}T00:00:00.000Z`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" })
    : "—";
}

function formatProfileDateTime(value) {
  return value ? new Date(value).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";
}

function shortName(value) {
  const name = String(value || "").trim();
  const parts = name.split(/\s+/);
  return parts.length > 1 ? `${parts[0][0]}. ${parts[parts.length - 1]}` : name || "—";
}

function dashboardFlagAction(detail) {
  return String(detail || "")
    .replace(/^\s*bed\s*#?\s*[a-z0-9-]+\s*[·:-]?\s*/i, "")
    .replace(/\bNEWS\s*\d+\s*[·:-]?\s*/i, "")
    .trim() || "Review handover";
}

function csvEscape(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

function buildAggregateReportDocument(report) {
  const concerns = (report.concernCounts || []).map((item) => `<tr><td>${escapeHtml(item.label)}</td><td>${escapeHtml(item.count)}</td></tr>`).join("");
  const incidents = (report.incidentCategories || []).map((item) => `<tr><td>${escapeHtml(item.label)}</td><td>${escapeHtml(item.count)}</td></tr>`).join("");
  const weeks = (report.weeklyCompletion || []).map((week) => `<tr><td>${escapeHtml(week.week)}</td><td>${escapeHtml(week.completed)}</td><td>${escapeHtml(week.total)}</td></tr>`).join("");
  const metrics = [
    ["Completion rate", `${report.summary.completionRate}%`, `${report.summary.signedOff} of ${report.summary.totalHandovers} signed off`],
    ["Incidents (Datix)", report.summary.incidents, "Recorded in the selected period"],
    ["Complaints", report.summary.complaints, "Recorded in the selected period"],
    ["Average patients / shift", report.summary.averagePatientsPerShift, "Based on recorded counts"],
    ["Occupancy", `${report.summary.occupancyRate}%`, "Based on occupied and empty beds"],
  ].map(([label, value, note]) => `<article class="metric"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong><small>${escapeHtml(note)}</small></article>`).join("");
  const emptyRow = (columns) => `<tr><td colspan="${columns}" class="empty">No data recorded for this period.</td></tr>`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Ward 3D aggregate report</title>
  <style>
    @page { size: A4 portrait; margin: 15mm 14mm 17mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { margin: 0; color: #1c2d44; background: #fff; font: 10px/1.45 Arial, Helvetica, sans-serif; }
    .document { max-width: 180mm; margin: 0 auto; }
    .letterhead { display: flex; justify-content: space-between; align-items: center; gap: 18px; padding: 11px 0 12px; border-top: 7px solid #b4232a; border-bottom: 2px solid #172443; }
    .brand { display: flex; align-items: center; gap: 10px; }
    .brand-mark { display: grid; width: 39px; height: 39px; place-items: center; background: #172443; color: #fff; font-size: 15px; font-weight: 700; }
    .brand-name { display: block; color: #172443; font-size: 15px; font-weight: 700; letter-spacing: .06em; }
    .brand-subtitle { display: block; margin-top: 2px; color: #63738a; font-size: 8px; letter-spacing: .08em; }
    .letterhead-meta { color: #2447a6; font-size: 8px; font-weight: 700; letter-spacing: .09em; text-align: right; text-transform: uppercase; }
    .title-block { padding: 19px 0 13px; }
    .eyebrow { margin: 0 0 5px; color: #b4232a; font-size: 8px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; }
    h1 { margin: 0; color: #172443; font-size: 22px; line-height: 1.15; }
    .description { margin: 6px 0 0; color: #63738a; font-size: 9px; }
    .filters { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 0 0 14px; }
    .filter { min-height: 43px; padding: 8px 10px; border: 1px solid #d8e0ea; border-left: 3px solid #2447a6; background: #f1f5f9; }
    .filter span, .metric span { display: block; color: #63738a; font-size: 7px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
    .filter strong { display: block; margin-top: 3px; color: #172443; font-size: 10px; }
    .metrics { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 15px; }
    .metric { min-height: 70px; padding: 10px; border: 1px solid #d8e0ea; border-top: 3px solid #2447a6; background: #f8fafc; break-inside: avoid; }
    .metric strong { display: block; margin: 6px 0 3px; color: #172443; font-size: 20px; line-height: 1; }
    .metric small { color: #63738a; font-size: 7px; }
    .section { margin: 14px 0 0; break-inside: avoid; }
    h2 { margin: 0 0 6px; padding: 6px 8px; border-left: 3px solid #b4232a; background: #edf2f7; color: #172443; font-size: 10px; letter-spacing: .04em; }
    table { width: 100%; border-collapse: collapse; font-size: 9px; }
    thead { display: table-header-group; }
    th { padding: 6px 8px; background: #172443; color: #fff; font-size: 7px; letter-spacing: .07em; text-align: left; text-transform: uppercase; }
    td { padding: 6px 8px; border-bottom: 1px solid #d8e0ea; }
    tbody tr:nth-child(even) { background: #f5f7fa; }
    tr { break-inside: avoid; }
    .empty { color: #63738a; font-style: italic; }
    footer { margin-top: 18px; padding-top: 8px; border-top: 1px solid #d8e0ea; color: #63738a; font-size: 7px; }
    @media screen {
      body { padding: 22px; background: #edf1f5; }
      .document { padding: 22px; background: #fff; box-shadow: 0 8px 35px #17244322; }
    }
  </style>
</head>
<body>
  <main class="document">
    <header class="letterhead">
      <div class="brand"><span class="brand-mark">W3</span><span><strong class="brand-name">BARTS HEALTH</strong><small class="brand-subtitle">NHS TRUST · WARD 3D</small></span></div>
      <div class="letterhead-meta">Quality &amp; safety<br>Aggregate report</div>
    </header>
    <section class="title-block">
      <p class="eyebrow">Ward 3D · Safety briefing &amp; handover</p>
      <h1>Aggregate ward report</h1>
      <p class="description">Operational trends only. This report does not include patient-level identifiers.</p>
    </section>
    <section class="filters" aria-label="Report filters">
      <div class="filter"><span>Reporting period</span><strong>Last ${escapeHtml(report.periodDays)} days</strong></div>
      <div class="filter"><span>Shift</span><strong>${escapeHtml(report.shift)}</strong></div>
      <div class="filter"><span>Section</span><strong>${escapeHtml(report.section)}</strong></div>
    </section>
    <section class="metrics" aria-label="Report summary">${metrics}</section>
    <section class="section"><h2>Most frequent concerns</h2><table><thead><tr><th>Concern</th><th>Count</th></tr></thead><tbody>${concerns || emptyRow(2)}</tbody></table></section>
    <section class="section"><h2>Incidents by category</h2><table><thead><tr><th>Category</th><th>Count</th></tr></thead><tbody>${incidents || emptyRow(2)}</tbody></table></section>
    <section class="section"><h2>Handover completion by week</h2><table><thead><tr><th>Week starting</th><th>Signed off</th><th>Total</th></tr></thead><tbody>${weeks || emptyRow(3)}</tbody></table></section>
    <footer>Confidential operational information · Generated ${escapeHtml(new Date().toLocaleString("en-GB"))} · Barts Health NHS Trust · Ward 3D</footer>
  </main>
  <script>window.onload = () => window.print();</script>
</body>
</html>`;
}

function formatHandover(record) {
  const concerns = record.payload?.concerns || {};
  const countEnabled = (name) => {
    const value = concerns[name];
    return value === true || value?.enabled === true;
  };
  const newsCount = typeof record.payload?.news === "string"
    ? record.payload.news.split(/\r?\n/).filter((line) => line.trim()).length
    : 0;
  return {
    ...record,
    date: record.handoverDate ? new Date(record.handoverDate).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "",
    nic: record.nurseInChargeName || "",
    signedOffBy: record.outgoingNicName || "—",
    rawStatus: record.status,
    status: displayStatus(record.status),
    dnarFlags: Object.keys(concerns).filter((key) => /dnar/i.test(key) && countEnabled(key)).length,
    newsFlags: newsCount,
    flags: Object.keys(concerns).filter((key) => countEnabled(key)).length + newsCount,
  };
}

function getHandoverDetailSections(payload) {
  const labels = {
    patients: "Total Pts",
    aAndEPatients: "A&E Pts (UEC)",
    totalDsuPatients: "Total DSU Pts",
    expected3FPatients: "Expected 3F Pts",
    expected3DPatients: "Expected 3D Pts",
    emptyBeds: "Empty Beds",
    emptyBedsMale: "Empty Beds Male",
    emptyBedsFemale: "Empty Beds Female",
    confirmDischarge: "Definite Homes",
    confirmDischargeMale: "Definite Homes Male",
    confirmDischargeFemale: "Definite Homes Female",
    queryDischarge: "Queries Homes",
    queryDischargeMale: "Queries Homes Male",
    queryDischargeFemale: "Queries Homes Female",
    stepDown: "Step Down",
    dsuInpatients: "DSU Inpatient Pts",
    dsuInpatientsMale: "DSU Inpatient Pts Male",
    dsuInpatientsFemale: "DSU Inpatient Pts Female",
    equipmentUsed: "Resuscitation trolley used",
    equipmentChecked: "Trolley checked and sealed",
    equipmentNotes: "Equipment issue / location",
    equipmentReference: "Equipment Ref No",
    appointments: "Internal appointment",
    appointmentNote: "Internal appointment note",
    externalAppointments: "External appointment",
    externalAppointmentNote: "External appointment note",
    transport: "Transport required",
    escorts: "Escorts",
    patientCd: "Patient CD",
    patientCdItems: "Patient CD checklist",
    patientCdOtherNote: "Patient CD other note",
    tta: "Other Outstanding Meds",
    additional: "Additional handover notes",
    transportName: "Transport name (legacy)",
    transportReference: "Transport reference",
    governanceDetails: "Governance & Safety",
    medicationDetails: "MEDICATIONS/CD AND SCHEDULES 3",
  };
  const checkLabels = {
    newsPatientsDiscussed: "NEWS patients discussed",
    dnarAndPalliativeConfirmed: "DNAR and palliative patients confirmed",
    safeguardingHandedOver: "Safeguarding concerns handed over",
    resusTrolleyChecked: "Resuscitation trolley checked and sealed",
    controlledDrugsChecked: "Controlled drugs checked",
    ttasAndTransportNoted: "Outstanding TTAs and transport noted",
  };
  const excluded = new Set([
    "formConfigSnapshot", "concernNotes", "incomingEmail", "incomingPassword",
    "outgoingSigner", "incomingSigner", "outgoingSignerRole", "incomingSignerRole", "signedOffAt", "date", "shift", "nic",
  ]);
  const humanize = (key) => labels[key] || key.replace(/([A-Z])/g, " $1").replace(/^./, (letter) => letter.toUpperCase());
  const sectionForKey = {
    patients: "PATIENT & STAFFING OVERVIEW", aAndEPatients: "PATIENT & STAFFING OVERVIEW",
    totalDsuPatients: "PATIENT & STAFFING OVERVIEW", expected3FPatients: "PATIENT & STAFFING OVERVIEW",
    expected3DPatients: "PATIENT & STAFFING OVERVIEW", emptyBeds: "PATIENT & STAFFING OVERVIEW",
    emptyBedsMale: "PATIENT & STAFFING OVERVIEW", emptyBedsFemale: "PATIENT & STAFFING OVERVIEW",
    confirmDischarge: "PATIENT & STAFFING OVERVIEW", confirmDischargeMale: "PATIENT & STAFFING OVERVIEW",
    confirmDischargeFemale: "PATIENT & STAFFING OVERVIEW", queryDischarge: "PATIENT & STAFFING OVERVIEW",
    queryDischargeMale: "PATIENT & STAFFING OVERVIEW", queryDischargeFemale: "PATIENT & STAFFING OVERVIEW",
    stepDown: "PATIENT & STAFFING OVERVIEW", dsuInpatients: "PATIENT & STAFFING OVERVIEW",
    dsuInpatientsMale: "PATIENT & STAFFING OVERVIEW", dsuInpatientsFemale: "PATIENT & STAFFING OVERVIEW",
    amber: "PATIENT & STAFFING OVERVIEW", staffing: "PATIENT & STAFFING OVERVIEW",
    news: "NEWS SCORE / DETERIORATING & PATIENT REQUIRING ATTENTION",
    concerns: "CLINICAL & SAFEGUARDING CONCERNS", clinicalConcerns: "CLINICAL & SURGICAL INSTRUCTIONS",
    equipmentUsed: "EQUIPMENT & SAFETY CHECKS", equipmentChecked: "EQUIPMENT & SAFETY CHECKS",
    equipmentNotes: "EQUIPMENT & SAFETY CHECKS", equipmentReference: "EQUIPMENT & SAFETY CHECKS",
    appointments: "APPOINTMENTS & TRANSPORT", appointmentNote: "APPOINTMENTS & TRANSPORT",
    externalAppointments: "APPOINTMENTS & TRANSPORT", externalAppointmentNote: "APPOINTMENTS & TRANSPORT",
    transport: "APPOINTMENTS & TRANSPORT", transportName: "APPOINTMENTS & TRANSPORT",
    transportReference: "APPOINTMENTS & TRANSPORT", escorts: "APPOINTMENTS & TRANSPORT",
    escortCategories: "APPOINTMENTS & TRANSPORT", transportDetails: "APPOINTMENTS & TRANSPORT",
    mobility: "MOBILITY / SURGICAL INSTRUCTIONS", mobilityDetails: "MOBILITY / SURGICAL INSTRUCTIONS",
    flap: "CLINICAL & SURGICAL INSTRUCTIONS", checksFrequency: "CLINICAL & SURGICAL INSTRUCTIONS",
    surgicalDetails: "PRE & POST SURGERY", labDetails: "LABS & INFUSION",
    governanceDetails: "GOVERNANCE & SAFETY", feedDetails: "EXTERNAL FEED",
    vascularDetails: "VASCULAR ACCESS", medicationDetails: "MEDICATIONS/CD AND SCHEDULES 3",
    specificInstructions: "MEDICATIONS/CD AND SCHEDULES 3", patientCd: "TTA",
    patientCdItems: "TTA", patientCdOtherNote: "TTA", tta: "TTA",
    additional: "ADDITIONAL HANDOVER NOTES",
    incomingNotes: "HANDOVER & SIGN-OFF",
  };
  const rowsBySection = new Map();
  const addRow = (section, row) => {
    if (!rowsBySection.has(section)) rowsBySection.set(section, []);
    rowsBySection.get(section).push(row);
  };
  const visit = (value, label, section, fieldKey = "") => {
    if (value == null || value === "") return;
    if (typeof value === "boolean" || typeof value === "number" || typeof value === "string") {
      if (typeof value === "string" && !value.trim()) return;
      addRow(section, { label: label || humanize(fieldKey), value: typeof value === "boolean" ? (value ? "Yes" : "No") : String(value) });
      return;
    }
    if (Array.isArray(value)) {
      if (value.every((item) => typeof item !== "object" || item === null)) {
        addRow(section, { label: label || humanize(fieldKey), value: value.map((item) => String(item)).join(", ") });
      } else {
        value.forEach((item, index) => visit(item, `${label || humanize(fieldKey)} ${index + 1}`, section));
      }
      return;
    }
    if (typeof value !== "object") return;
    Object.entries(value).forEach(([key, item]) => {
      if (key === "concerns") {
        const concernValues = item || {};
        const configuredConcerns = payload.formConfigSnapshot?.concerns;
        const concernLabels = Array.isArray(configuredConcerns)
          ? configuredConcerns.filter((concern) => concern?.enabled !== false).map((concern) => concern.label).filter(Boolean)
          : Object.keys(concernValues);
        [...new Set([...concernLabels, ...Object.keys(concernValues), ...Object.keys(payload.concernNotes || {})])].forEach((concern) => {
          const entry = concernValues[concern];
          const enabled = entry === true || entry?.enabled === true;
          const note = (typeof entry === "object" && entry ? entry.note || entry.action : "") || payload.concernNotes?.[concern];
          addRow(section, { label: concern, value: `${enabled ? "Flagged" : "Not flagged"}${note ? ` - ${note}` : ""}` });
        });
        return;
      }
      if (key === "checks") {
        Object.entries(checkLabels).forEach(([check, checkLabel]) => {
          addRow("CHECKS BEFORE SIGN-OFF", { label: checkLabel, value: item?.[check] === true ? "Complete" : item?.[check] === "NA" ? "Not applicable" : "Outstanding" });
        });
        return;
      }
      if (excluded.has(key)) return;
      const nestedLabels = {
        emergencyTheatre: "Awaiting Theatre", hospitalTransport: "Transport Discharge",
        cdSchedule3: "Patients CD and Schedules 3", tciName: "Name", tciMrn: "MRN",
        bedRest: "Bed Rest", levelDuration: "Level / Duration", jTube: "J-Tube",
        preOpBlood: "Pre-Op Blood", postOpBlood: "Post-Op Blood", datixReference: "Datix Ref No",
        idhPoc: "IDH & POC", idhPocNote: "IDH & POC - Note", complaintNote: "Complaint - Note",
        incidentNote: "Incident Report - Note", cvc: "CVC Line", picc: "PICC Line",
      };
      const fieldLabel = nestedLabels[key] || humanize(key);
      visit(item, label ? `${label} · ${fieldLabel}` : fieldLabel, section, key);
    });
  };
  Object.entries(payload).forEach(([key, value]) => {
    if (excluded.has(key)) return;
    if (key === "concerns") {
      const concernValues = value && typeof value === "object" ? value : {};
      const configuredConcerns = payload.formConfigSnapshot?.concerns;
      const concernLabels = Array.isArray(configuredConcerns)
        ? configuredConcerns.filter((concern) => concern?.enabled !== false).map((concern) => concern.label).filter(Boolean)
        : Object.keys(concernValues);
      [...new Set([...concernLabels, ...Object.keys(concernValues), ...Object.keys(payload.concernNotes || {})])].forEach((concern) => {
        const entry = concernValues[concern];
        const enabled = entry === true || entry?.enabled === true;
        const note = (typeof entry === "object" && entry ? entry.note || entry.action : "") || payload.concernNotes?.[concern];
        addRow("CLINICAL & SAFEGUARDING CONCERNS", { label: concern, value: `${enabled ? "Flagged" : "Not flagged"}${note ? ` - ${note}` : ""}` });
      });
      return;
    }
    if (key === "checks") {
      Object.entries(checkLabels).forEach(([check, label]) => {
        addRow("CHECKS BEFORE SIGN-OFF", { label, value: value?.[check] === true ? "Complete" : value?.[check] === "NA" ? "Not applicable" : "Outstanding" });
      });
      return;
    }
    if (key === "checks") {
      Object.entries(checkLabels).forEach(([check, label]) => {
        addRow("CHECKS BEFORE SIGN-OFF", { label, value: value?.[check] === true ? "Complete" : value?.[check] === "NA" ? "Not applicable" : "Outstanding" });
      });
      return;
    }
    visit(value, "", sectionForKey[key] || "OTHER HANDOVER DETAILS", key);
  });
  const defaultOrder = [
    "PATIENT & STAFFING OVERVIEW", "NEWS SCORE / DETERIORATING & PATIENT REQUIRING ATTENTION",
    "CLINICAL & SAFEGUARDING CONCERNS", "EQUIPMENT & SAFETY CHECKS", "APPOINTMENTS & TRANSPORT",
    "MOBILITY / SURGICAL INSTRUCTIONS", "CLINICAL & SURGICAL INSTRUCTIONS", "PRE & POST SURGERY",
    "LABS & INFUSION", "GOVERNANCE & SAFETY", "EXTERNAL FEED", "VASCULAR ACCESS",
    "MEDICATIONS/CD AND SCHEDULES 3", "TTA", "ADDITIONAL HANDOVER NOTES", "CHECKS BEFORE SIGN-OFF",
    "HANDOVER & SIGN-OFF", "OTHER HANDOVER DETAILS",
  ];
  const configured = Array.isArray(payload.formConfigSnapshot?.sections) ? payload.formConfigSnapshot.sections : [];
  const aliases = new Map([
    ["unwell / deteriorating (news)", "NEWS SCORE / DETERIORATING & PATIENT REQUIRING ATTENTION"],
    ["appointments / transport", "APPOINTMENTS & TRANSPORT"],
  ]);
  const order = configured.map((section) => {
    const label = String(section?.label || "").trim();
    return aliases.get(label.toLowerCase()) || label.toUpperCase();
  }).filter((section, index, sections) => defaultOrder.includes(section) && sections.indexOf(section) === index);
  defaultOrder.forEach((section) => {
    if (!order.includes(section)) {
      const insertAt = order.findIndex((existing) => defaultOrder.indexOf(existing) > defaultOrder.indexOf(section));
      if (insertAt < 0) order.push(section);
      else order.splice(insertAt, 0, section);
    }
  });
  return order.filter((section) => rowsBySection.has(section)).map((title) => ({ title, rows: rowsBySection.get(title) }));
}

function getPageNumbers(total, current) {
  if (total <= 5) return Array.from({ length: total }, (_, index) => index + 1);
  if (current <= 3) return [1, 2, 3, "ellipsis", total];
  if (current >= total - 2) return [1, "ellipsis", total - 2, total - 1, total];
  return [1, "ellipsis", current - 1, current, current + 1, "ellipsis", total];
}

function groupHandoversByDate(records) {
  const years = [];
  const yearGroups = new Map();
  for (const record of records) {
    const date = new Date(record.handoverDate);
    const year = date.getUTCFullYear();
    const monthIndex = date.getUTCMonth();
    const dayKey = date.toISOString().slice(0, 10);
    let yearGroup = yearGroups.get(year);
    if (!yearGroup) {
      yearGroup = { year, months: [], monthGroups: new Map() };
      years.push(yearGroup);
      yearGroups.set(year, yearGroup);
    }
    let monthGroup = yearGroup.monthGroups.get(monthIndex);
    if (!monthGroup) {
      monthGroup = {
        month: date.toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" }),
        days: [],
        dayGroups: new Map(),
      };
      yearGroup.months.push(monthGroup);
      yearGroup.monthGroups.set(monthIndex, monthGroup);
    }
    let dayGroup = monthGroup.dayGroups.get(dayKey);
    if (!dayGroup) {
      dayGroup = {
        date: date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }),
        records: [],
      };
      monthGroup.days.push(dayGroup);
      monthGroup.dayGroups.set(dayKey, dayGroup);
    }
    dayGroup.records.push(record);
  }
  return years;
}

function PageTitle({ eyebrow, title, description, action }) {
  return (
    <div className="wh-page-title">
      <div>
        {eyebrow && <p className="wh-eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {description && <p className="wh-page-description">{description}</p>}
      </div>
      {action}
    </div>
  );
}

function MetricCard({ label, value, note, icon: Icon, tone = "blue" }) {
  return (
    <article className={`wh-metric-card tone-${tone}`}>
      <div className="wh-metric-top">
        <span>{label}</span>
        <span className="wh-metric-icon"><Icon size={18} /></span>
      </div>
      <strong>{value}</strong>
      <small>{note}</small>
    </article>
  );
}

function StatusBadge({ children }) {
  const tone = children === "Signed off" || children === "Active" ? "success" : children === "Pending" ? "warning" : "neutral";
  return <span className={`wh-status ${tone}`}><span />{children}</span>;
}

function Field({ label, value, onChange, disabled, type = "text", placeholder, min, max, icon }) {
  const inputType = disabled && type === "number" && value === "NA" ? "text" : type;
  return (
    <label className="wh-field">
      <span className="wh-clinical-field-label">
        {icon && <WardClinicalIcon name={icon} size={16} />}
        {label}
      </span>
      <input
        type={inputType}
        value={value}
        onChange={onChange}
        disabled={disabled}
        placeholder={placeholder}
        min={min}
        max={max}
      />
    </label>
  );
}

function PatientCountField({ label, value, onChange, disabled, genderBreakdown = [] }) {
  return (
    <div className="wh-patient-count-field">
      <label className="wh-patient-count-total wh-field">
        <span>{label}</span>
        <input aria-label={label} type="number" min="0" value={value} onChange={onChange} disabled={disabled} />
      </label>
      {genderBreakdown.length > 0 && (
        <div className="wh-patient-gender-breakdown">
          {genderBreakdown.map(({ label: gender, value: genderValue, onChange: onGenderChange }) => (
            <label className="wh-field" key={gender}>
              <span>{gender}</span>
              <input aria-label={`${label} ${gender}`} type="number" min="0" value={genderValue} onChange={onGenderChange} disabled={disabled} />
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

function TextAreaField({ label, value, onChange, disabled, placeholder, rows = 3, icon }) {
  return (
    <label className="wh-field">
      <span className="wh-clinical-field-label">
        {icon && <WardClinicalIcon name={icon} size={16} />}
        {label}
      </span>
      <textarea rows={rows} value={value} onChange={onChange} disabled={disabled} placeholder={placeholder} />
    </label>
  );
}

function CheckboxChoices({ label, value, options, disabled, onChange }) {
  return (
    <span className="wh-inline-checks wh-choice-checkboxes">
      {options.map((option) => (
        <label key={option}>
          <input
            type="checkbox"
            aria-label={`${label}: ${option}`}
            checked={value === option}
            onChange={(event) => onChange(event.target.checked ? option : "")}
            disabled={disabled}
          />
          {option}
        </label>
      ))}
    </span>
  );
}

function SectionClearButton({ onClick, disabled }) {
  return <button type="button" className="wh-clear-section" onClick={onClick} disabled={disabled}><RotateCcw size={13} /> Clear</button>;
}

function StructuredPanel({ title, caption, icon: Icon, fields, values = {}, disabled, onChange, onClear, tone = "blue", className = "", hidden = false, leadingVisual = null }) {
  const shouldShowField = (field) => {
    if (!field.showIf) return true;
    const value = values[field.showIf.key];
    if (field.showIf.includes) return String(value || "").split(", ").includes(field.showIf.includes);
    return value === field.showIf.value;
  };
  const isRequiredField = (field) => field.showIf?.value === "Yes" || Boolean(field.showIf?.includes);
  return (
    <article className={`wh-panel wh-reference-panel ${className}`} hidden={hidden}>
      <div className="wh-panel-heading"><span className={`wh-heading-icon ${tone}`}>{typeof Icon === "string" ? <WardClinicalIcon name={Icon} size={18} /> : <Icon size={18} />}</span><div><h2>{title}</h2><p>{caption}</p></div>{onClear && <SectionClearButton onClick={onClear} disabled={disabled} />}</div>
      {leadingVisual && <div className="wh-structured-leading-visual" aria-hidden="true">{leadingVisual}</div>}
      <div className="wh-structured-fields">
        {fields.filter(shouldShowField).map((field) => (
          <div className={`wh-structured-field ${field.checkboxOptions && field.options?.includes("Yes") && field.options?.includes("No") ? "wh-yes-no-field" : ""}`} key={field.key}>
            <span className="wh-clinical-field-label"><WardClinicalIcon name={field.icon || getWardFieldIconName(field.key)} size={16} />{field.label}{isRequiredField(field) && <span className="wh-required-marker" aria-hidden="true"> *</span>}</span>
            {field.checkboxOptions ? (
              <CheckboxChoices label={field.label} value={values[field.key] || ""} options={field.options} disabled={disabled} onChange={(value) => onChange(field.key, value)} />
            ) : field.multiline ? (
              <textarea aria-label={field.label} aria-required={isRequiredField(field)} required={isRequiredField(field)} value={values[field.key] || ""} onChange={(event) => onChange(field.key, event.target.value)} disabled={disabled} placeholder={field.placeholder || "Enter details"} rows={2} />
            ) : field.multiple ? (
              <span className={`wh-inline-checks ${field.vertical ? "vertical" : ""}`}>
                {field.options.map((option) => {
                  const selected = (values[field.key] || "").split(", ").includes(option);
                  return (
                    <label key={option}>
                      <input
                        type="checkbox"
                        aria-label={`${field.label}: ${option}`}
                        checked={selected}
                        onChange={(event) => {
                          const next = new Set((values[field.key] || "").split(", ").filter(Boolean));
                          if (event.target.checked) next.add(option);
                          else next.delete(option);
                          onChange(field.key, [...next].join(", "));
                        }}
                        disabled={disabled}
                      />
                      {option}
                    </label>
                  );
                })}
                {disabled && values[field.key] === "NA" && <strong className="wh-form-na-value">NA</strong>}
              </span>
            ) : field.options ? (
              <select aria-label={field.label} aria-required={isRequiredField(field)} required={isRequiredField(field)} value={values[field.key] || ""} onChange={(event) => onChange(field.key, event.target.value)} disabled={disabled}>
                <option value="">Select</option>
                {field.options.map((option) => <option key={option}>{option}</option>)}
              </select>
            ) : (
              <input aria-label={field.label} aria-required={isRequiredField(field)} required={isRequiredField(field)} value={values[field.key] || ""} onChange={(event) => onChange(field.key, event.target.value)} disabled={disabled} placeholder={field.placeholder || "Enter details"} />
            )}
          </div>
        ))}
      </div>
    </article>
  );
}

function StructuredFields({ fields, values = {}, disabled, onChange }) {
  return (
    <div className="wh-structured-fields">
      {fields.map((field) => (
        <label className="wh-structured-field" key={field.key}>
          <span className="wh-clinical-field-label"><WardClinicalIcon name={field.icon || getWardFieldIconName(field.key)} size={16} />{field.label}</span>
          <input value={values[field.key] || ""} onChange={(event) => onChange(field.key, event.target.value)} disabled={disabled} placeholder={field.placeholder || "Enter details"} />
        </label>
      ))}
    </div>
  );
}

export default function WardHandoverApp() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, loading: authLoading, signOut } = useAuth();
  const wardUnit = user?.wardUnit || "3D";
  const wardSectionName = wardUnit === "3D" ? "Ward 3D" : wardUnit;
  const [superAdminWorkspace, setSuperAdminWorkspace] = useState(null);
  const isSuperAdminAccount = user?.wardRole === "Super admin";
  const isSuperAdminFormsMode = isSuperAdminAccount && superAdminWorkspace === "forms";
  const role = isSuperAdminFormsMode ? user.staffRole : user?.wardRole || "";
  const [screen, setScreenState] = useState(() => routeScreens[pathname] || "cover");
  const [form, setForm] = useState(initialForm);
  const [activeRecord, setActiveRecord] = useState(null);
  const [records, setRecords] = useState([]);
  const [followUpTasks, setFollowUpTasks] = useState([]);
  const [followUpCandidates, setFollowUpCandidates] = useState([]);
  const [followUpDraft, setFollowUpDraft] = useState({ description: "", assignedToId: "", dueAt: "" });
  const [followUpSaving, setFollowUpSaving] = useState(false);
  const [followUpActionId, setFollowUpActionId] = useState("");
  const [profileSummary, setProfileSummary] = useState({ recentRecords: [], openRecords: [], total: 0, openTotal: 0, completedToday: 0 });
  const [coverAssignments, setCoverAssignments] = useState([]);
  const [coverCandidates, setCoverCandidates] = useState([]);
  const [coverableOpenCount, setCoverableOpenCount] = useState(0);
  const [coverSelectedNurseId, setCoverSelectedNurseId] = useState("");
  const [coverActionBusy, setCoverActionBusy] = useState(false);
  const [recordFiltersDraft, setRecordFiltersDraft] = useState({ search: "", shift: "All", status: "All", from: "", to: "" });
  const [recordFilters, setRecordFilters] = useState({ search: "", shift: "All", status: "All", from: "", to: "" });
  const [recordPagination, setRecordPagination] = useState({ page: 1, pageSize: 15, total: 0, pages: 0 });
  const [currentRecordPage, setCurrentRecordPage] = useState(1);
  const [recordRefreshVersion, setRecordRefreshVersion] = useState(0);
  const [handoverMaintenanceDialog, setHandoverMaintenanceDialog] = useState(null);
  const [handoverMaintenanceBusy, setHandoverMaintenanceBusy] = useState(false);
  const [historyPage, setHistoryPage] = useState(1);
  const [users, setUsers] = useState([]);
  const [userRoleFilter, setUserRoleFilter] = useState("All");
  const [newUserDialogOpen, setNewUserDialogOpen] = useState(false);
  const [newUser, setNewUser] = useState({ name: "", email: "", staffNumber: "", role: "NIC", password: "" });
  const [editingUserId, setEditingUserId] = useState(null);
  const [editingUserRole, setEditingUserRole] = useState("NIC");
  const [accessRequests, setAccessRequests] = useState([]);
  const [accessRoleOverrides, setAccessRoleOverrides] = useState({});
  const [audit, setAudit] = useState([]);
  const [dashboard, setDashboard] = useState(null);
  const [report, setReport] = useState(null);
  const [reportShift, setReportShift] = useState("All");
  const [reportSection, setReportSection] = useState("All");
  const [formConfig, setFormConfig] = useState(initialFormConfig);
  const [publishedFormConfig, setPublishedFormConfig] = useState(initialFormConfig);
  const [formConfigHistory, setFormConfigHistory] = useState([]);
  const [hasFormDraft, setHasFormDraft] = useState(false);
  const [retentionSettings, setRetentionSettings] = useState(initialRetentionSettings);
  const [retentionSummary, setRetentionSummary] = useState(null);
  const [notificationPreferences, setNotificationPreferences] = useState(initialNotificationPreferences);
  const [notificationPreferencesLoading, setNotificationPreferencesLoading] = useState(true);
  const [notificationPreferencesSaving, setNotificationPreferencesSaving] = useState(false);
  const [notificationPreferencesError, setNotificationPreferencesError] = useState("");
  const [notificationPreferencesSaved, setNotificationPreferencesSaved] = useState(false);
  const [auditFiltersDraft, setAuditFiltersDraft] = useState({ search: "", action: "All", user: "All", days: 0 });
  const [auditFilters, setAuditFilters] = useState({ search: "", action: "All", user: "All", days: 0 });
  const [auditPagination, setAuditPagination] = useState({ page: 1, pageSize: 15, total: 0, pages: 0 });
  const [auditPage, setAuditPage] = useState(1);
  const [auditUsers, setAuditUsers] = useState([]);
  const [auditActions, setAuditActions] = useState([]);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [search, setSearch] = useState("");
  const [reportDays, setReportDays] = useState(30);
  const [toast, setToast] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadingScreen, setLoadingScreen] = useState(false);
  const [currentTime, setCurrentTime] = useState(null);
  const [inactivitySecondsLeft, setInactivitySecondsLeft] = useState(null);
  const [signoffDialogOpen, setSignoffDialogOpen] = useState(false);
  const [confirmationDialog, setConfirmationDialog] = useState(null);
  const [incomingRecipientSearch, setIncomingRecipientSearch] = useState("");
  const [incomingRecipientId, setIncomingRecipientId] = useState("");
  const [incomingRecipientOptions, setIncomingRecipientOptions] = useState([]);
  const [incomingRecipientLoading, setIncomingRecipientLoading] = useState(false);
  const [incomingRecipientError, setIncomingRecipientError] = useState("");
  const [savingUser, setSavingUser] = useState(false);
  const autoSaveTimer = useRef(null);
  const autoSaveQueue = useRef(Promise.resolve());
  const handoverLoadVersion = useRef(0);
  const startingHandover = useRef(false);
  const skipNextHandoverLoad = useRef(false);
  const preserveHandoverOnNavigation = useRef(false);
  const currentFormOwnerId = useRef(user?.id);
  const inactivityAudioContext = useRef(null);

  const isAdmin = ["Ward manager", "Admin", "IG auditor", "All access", "Super admin"].includes(role);
  const canManageRecords = ["Ward manager", "Admin", "All access", "Super admin"].includes(role);
  const showAdminAccessButton = ["Ward manager", "Admin", "All access", "Super admin"].includes(role) || isSuperAdminFormsMode;
  const adminHomeScreen = role === "IG auditor" ? "audit" : isAdmin ? "dashboard" : null;
  const activeScreens = role === "All access"
    ? allAccessScreens
    : role === "Ward manager"
      ? managerWorkspaceScreens
      : role === "Ward staff"
        ? nurseScreens
      : ["Admin", "Super admin"].includes(role)
        ? adminWorkspaceScreens
        : role === "IG auditor"
          ? auditorWorkspaceScreens
          : nurseScreens;
  const adminWorkspace = isAdmin && activeScreens.some(({ id }) => id === screen);
  const sidebarScreens = isAdmin
    ? activeScreens.filter(({ id }) => id === "followups" || !nurseScreens.some((nurseScreen) => nurseScreen.id === id))
    : activeScreens;
  const isLocked = activeRecord?.status === "SIGNED_OFF";
  const activeHandoverFormConfig = withCardiacArrestConcern(activeRecord?.payload?.formConfigSnapshot || formConfig);
  const pendingCount = accessRequests.length;
  const filteredRecords = records;
  const groupedHistory = useMemo(() => groupHandoversByDate(records), [records]);
  const currentProfileShift = currentTime ? getCurrentWardShift(publishedFormConfig.shifts, currentTime) : null;
  const appBarShift = publishedFormConfig.shifts.find((shift) => shift.name === form.shift);
  const expectedHandoverCount = dashboard?.metrics?.handoversExpected ?? publishedFormConfig.shifts.length;
  const profileRecentActivity = [...profileSummary.recentRecords]
    .sort((first, second) => new Date(second.updatedAt || second.createdAt) - new Date(first.updatedAt || first.createdAt))
    .slice(0, 4);
  const pendingCoverCount = coverAssignments.filter((assignment) => assignment.coveringNurseId === user?.id && assignment.status === "PENDING").length;
  const pendingFollowUpCount = followUpTasks.filter((task) => task.status !== "COMPLETED").length;
  const filteredUsers = useMemo(() => users.filter((item) => {
    const matchesText = `${item.name} ${item.email} ${item.role}`.toLowerCase().includes(search.toLowerCase());
    return matchesText && (userRoleFilter === "All" || item.role === userRoleFilter);
  }), [users, search, userRoleFilter]);
  const filteredAudit = audit;

  useEffect(() => {
    const updateCurrentTime = () => setCurrentTime(new Date());
    updateCurrentTime();
    const intervalId = window.setInterval(updateCurrentTime, 30_000);
    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    const configuredNames = new Set(publishedFormConfig.shifts.map((shift) => shift.name));
    if (reportShift !== "All" && !configuredNames.has(reportShift)) setReportShift("All");
    if (recordFiltersDraft.shift !== "All" && !configuredNames.has(recordFiltersDraft.shift)) {
      setRecordFiltersDraft((current) => ({ ...current, shift: "All" }));
      setRecordFilters((current) => ({ ...current, shift: "All" }));
    }
  }, [publishedFormConfig, reportShift, recordFiltersDraft.shift]);

  function setScreen(nextScreen) {
    if (
      preserveHandoverOnNavigation.current
      && screen !== nextScreen
      && ["briefing", "specialist", "signoff"].includes(nextScreen)
    ) {
      skipNextHandoverLoad.current = true;
    }
    setScreenState(nextScreen);
    const route = screenRoutes[nextScreen];
    if (route && pathname !== route) router.push(route, { scroll: false });
  }

  function navigateNurseWorkspace(item) {
    setMenuOpen(false);
    if (item.action === "start") {
      startHandover();
      return;
    }
    if (item.action === "resume") {
      if (activeRecord?.status === "IN_PROGRESS") startHandover();
      else notify("There is no in-progress handover to resume.");
      return;
    }
    setScreen(item.screen);
  }

  function openSuperAdminDashboard() {
    if (!isSuperAdminAccount) return;
    window.sessionStorage.setItem("ward3d:super-admin-workspace", "admin");
    router.push("/super-admin");
  }

  function notify(message) {
    setToast(message);
    window.setTimeout(() => setToast(""), 3200);
  }

  async function loadProfileSummary(isActive = () => true) {
    const today = getLocalDate();
    const coverData = await wardApi(`/api/ward/cover?date=${today}`);
    if (!isActive()) return;
    setProfileSummary(coverData.profileSummary || { recentRecords: [], openRecords: [], total: 0, openTotal: 0, completedToday: 0 });
    setCoverAssignments(coverData.assignments || []);
    setCoverCandidates(coverData.candidates || []);
    setCoverableOpenCount(coverData.coverableOpenCount || 0);
  }

  async function loadNotificationPreferences(isActive = () => true) {
    setNotificationPreferencesLoading(true);
    setNotificationPreferencesError("");
    setNotificationPreferencesSaved(false);
    try {
      const data = await wardApi("/api/ward/notifications");
      if (isActive()) {
        setNotificationPreferences({ ...initialNotificationPreferences, ...data.preferences, handoverSentToMe: true });
      }
    } catch (error) {
      if (isActive()) setNotificationPreferencesError(error.message);
    } finally {
      if (isActive()) setNotificationPreferencesLoading(false);
    }
  }

  async function saveNotificationPreference(key, enabled) {
    if (notificationPreferencesLoading || notificationPreferencesSaving) return;
    const previousPreferences = notificationPreferences;
    const nextPreferences = { ...previousPreferences, [key]: enabled, handoverSentToMe: true };
    setNotificationPreferences(nextPreferences);
    setNotificationPreferencesSaving(true);
    setNotificationPreferencesError("");
    setNotificationPreferencesSaved(false);
    try {
      const data = await wardApi("/api/ward/notifications", {
        method: "PATCH",
        body: JSON.stringify({ preferences: nextPreferences }),
      });
      setNotificationPreferences({ ...initialNotificationPreferences, ...data.preferences, handoverSentToMe: true });
      setNotificationPreferencesSaved(true);
    } catch (error) {
      setNotificationPreferences(previousPreferences);
      setNotificationPreferencesError(error.message);
    } finally {
      setNotificationPreferencesSaving(false);
    }
  }

  async function assignHandoverCover(event) {
    event.preventDefault();
    if (!coverSelectedNurseId) {
      notify("Choose a nurse to request cover.");
      return;
    }
    setCoverActionBusy(true);
    try {
      const data = await wardApi("/api/ward/cover", {
        method: "POST",
        body: JSON.stringify({ coveringNurseId: coverSelectedNurseId }),
      });
      setCoverSelectedNurseId("");
      await loadProfileSummary();
      notify(`Cover requested for ${data.assignment.handovers.length} open handover${data.assignment.handovers.length === 1 ? "" : "s"}.`);
    } catch (error) {
      notify(error.message);
    } finally {
      setCoverActionBusy(false);
    }
  }

  async function respondToCoverRequest(assignmentId, action) {
    setCoverActionBusy(true);
    try {
      const data = await wardApi(`/api/ward/cover/${assignmentId}`, {
        method: "PATCH",
        body: JSON.stringify({ action }),
      });
      await loadProfileSummary();
      notify(data.message);
    } catch (error) {
      notify(error.message);
    } finally {
      setCoverActionBusy(false);
    }
  }

  async function loadUsers() {
    const [userData, accessData] = await Promise.all([
      wardApi("/api/ward/users"),
      wardApi("/api/ward/access-requests"),
    ]);
    setUsers(userData.users || []);
    setAccessRequests(accessData.requests || []);
  }

  function updateForm(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function updateNestedForm(section, key, value) {
    setForm((current) => ({ ...current, [section]: { ...current[section], [key]: value } }));
  }

  function confirmAction(title, message, onConfirm, options = {}) {
    setConfirmationDialog({ title, message, onConfirm, ...options });
  }

  function proceedWithConfirmedAction() {
    const onConfirm = confirmationDialog?.onConfirm;
    setConfirmationDialog(null);
    onConfirm?.();
  }

  function proceedWithAlternativeAction() {
    const onConfirm = confirmationDialog?.alternativeAction?.onConfirm;
    setConfirmationDialog(null);
    onConfirm?.();
  }

  function applyFormFieldClear(fields) {
    setForm((current) => {
      const next = { ...current };
      fields.forEach((field) => {
        const path = Array.isArray(field) ? field : [field];
        if (path.length === 1) {
          next[path[0]] = initialForm[path[0]];
          return;
        }
        const [section, key] = path;
        next[section] = { ...next[section], [key]: initialForm[section][key] };
      });
      return next;
    });
  }

  function applyEntireHandoverClear() {
    if (!canEditForm) return;
    setForm((current) => ({
      ...initialForm,
      date: current.date,
      shift: current.shift,
      nic: current.nic,
    }));
  }

  function clearFormFields(fields, label = "this section") {
    if (!canEditForm) return;
    confirmAction(
      `Clear ${label}?`,
      "Choose whether to clear only this section or the entire handover. Date, shift and nurse details will be kept. Changes will be saved.",
      () => applyFormFieldClear(fields),
      {
        confirmLabel: `Clear only ${label}`,
        alternativeAction: { label: "Clear entire form", onConfirm: applyEntireHandoverClear },
      },
    );
  }

  function clearCurrentForm() {
    const formPage = formPageClearOptions[screen];
    if (!formPage) return;
    clearFormFields(formPage.fields, formPage.label);
  }

  function queueHandoverSave(recordId, payload) {
    const save = autoSaveQueue.current.catch(() => {}).then(() => wardApi(`/api/ward/handovers/${recordId}`, {
      method: "PATCH",
      body: JSON.stringify({ payload }),
    }));
    autoSaveQueue.current = save;
    return save;
  }

  function isFormSectionEnabled(label) {
    return (activeHandoverFormConfig.sections || formConfig.sections).find((section) => section.label === label)?.enabled !== false;
  }

  async function recordExport(details) {
    await wardApi("/api/ward/audit", {
      method: "POST",
      body: JSON.stringify({ action: "Exported", details }),
    });
  }

  async function changeUser(userId, action, roleValue) {
    try {
      await wardApi("/api/ward/users", {
        method: "PATCH",
        body: JSON.stringify({ id: userId, action, ...(roleValue ? { role: roleValue } : {}) }),
      });
      await loadUsers();
      if (action === "role") setEditingUserId(null);
      notify(action === "role" ? "User role updated and audit logged." : `User ${action}d and audit logged.`);
    } catch (error) {
      notify(error.message);
    }
  }

  async function publishFormConfiguration() {
    try {
      const data = await wardApi("/api/ward/form-config", {
        method: "PATCH",
        body: JSON.stringify({ form: formConfig }),
      });
      setFormConfig(data.form);
      setPublishedFormConfig(data.form);
      setHasFormDraft(false);
      const current = await wardApi("/api/ward/form-config");
      setFormConfigHistory(current.history || []);
      notify(`Form configuration v${data.version} published and audit logged.`);
    } catch (error) {
      notify(error.message);
    }
  }

  function updateConfiguredShift(index, field, value) {
    setFormConfig((current) => ({
      ...current,
      shifts: current.shifts.map((shift, shiftIndex) => shiftIndex === index ? { ...shift, [field]: value } : shift),
    }));
  }

  function addConfiguredShift() {
    setFormConfig((current) => {
      let number = current.shifts.length + 1;
      while (current.shifts.some((shift) => shift.name.toLowerCase() === `shift ${number}`.toLowerCase())) number += 1;
      return {
        ...current,
        shifts: [...current.shifts, {
          id: `shift-${Date.now()}`,
          name: `Shift ${number}`,
          startTime: "",
          endTime: "",
        }],
      };
    });
  }

  function removeConfiguredShift(index) {
    setFormConfig((current) => ({
      ...current,
      shifts: current.shifts.filter((_, shiftIndex) => shiftIndex !== index),
    }));
  }

  async function saveFormDraft() {
    try {
      await wardApi("/api/ward/form-config", {
        method: "PATCH",
        body: JSON.stringify({ form: formConfig, draft: true }),
      });
      setHasFormDraft(true);
      notify("Form draft saved.");
    } catch (error) {
      notify(error.message);
    }
  }

  async function discardFormDraft() {
    try {
      await wardApi("/api/ward/form-config", {
        method: "PATCH",
        body: JSON.stringify({ discardDraft: true }),
      });
      setFormConfig(publishedFormConfig);
      setHasFormDraft(false);
      notify("Saved draft discarded.");
    } catch (error) {
      notify(error.message);
    }
  }

  async function createWardUser(event) {
    event.preventDefault();
    try {
      setSavingUser(true);
      await wardApi("/api/ward/users", {
        method: "POST",
        body: JSON.stringify(newUser),
      });
      setNewUser({ name: "", email: "", staffNumber: "", role: "NIC", password: "" });
      setNewUserDialogOpen(false);
      await loadUsers();
      notify("User created and audit logged.");
    } catch (error) {
      notify(error.message);
    } finally {
      setSavingUser(false);
    }
  }

  async function saveRetentionSettings() {
    try {
      const data = await wardApi("/api/ward/settings", {
        method: "PATCH",
        body: JSON.stringify({ settings: retentionSettings }),
      });
      setRetentionSettings({ ...initialRetentionSettings, ...data.settings });
      const summary = await wardApi("/api/ward/settings");
      setRetentionSummary(summary);
      notify("Retention settings saved and audit logged.");
    } catch (error) {
      notify(error.message);
    }
  }

  async function downloadRecordList() {
    try {
      const params = new URLSearchParams({ limit: "250" });
      Object.entries(recordFilters).forEach(([key, value]) => {
        if (value && value !== "All") params.set(key, value);
      });
      const data = await wardApi(`/api/ward/handovers?${params.toString()}`);
      if (data.pagination.total > data.records.length) {
        throw new Error("More than 250 records match. Add filters before exporting the list.");
      }
      const exportRows = (data.records || []).map(formatHandover);
      const rows = [
        ["Date", "Shift", "Nurse in charge", "Status", "DNAR flags", "NEWS flags"],
        ...exportRows.map((record) => [record.date, record.shift, record.nic, record.status, record.dnarFlags, record.newsFlags]),
      ];
      const csv = rows.map((row) => row.map(csvEscape).join(",")).join("\r\n");
      await recordExport({ export: "Handover record list", records: exportRows.length, patientIdentifiersExcluded: true, staffNamesIncluded: true });
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "ward-3d-handover-records.csv";
      link.click();
      URL.revokeObjectURL(url);
      notify("Handover list exported and audit logged.");
    } catch (error) {
      notify(error.message);
    }
  }

  async function downloadAuditLog() {
    try {
      const response = await fetch("/api/ward/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ export: true, ...auditFilters, filterAction: auditFilters.action }),
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Unable to export the audit log.");
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "ward-3d-audit-log.csv";
      link.click();
      URL.revokeObjectURL(url);
      notify("Audit log exported and audit logged.");
    } catch (error) {
      notify(error.message);
    }
  }

  async function startHandover() {
    if (!user?.id) {
      notify("Sign in with an active ward account to start a handover.");
      return;
    }
    if (startingHandover.current) return;
    preserveHandoverOnNavigation.current = false;
    startingHandover.current = true;
    const formOwnerId = user?.id;
    const loadVersion = ++handoverLoadVersion.current;
    try {
      const configData = await wardApi("/api/ward/form-config");
      const activeFormConfig = withCardiacArrestConcern(configData.form || initialFormConfig);
      if (loadVersion !== handoverLoadVersion.current || currentFormOwnerId.current !== formOwnerId) return;
      setPublishedFormConfig(activeFormConfig);
      const currentShift = getCurrentWardShift(normalizeWardShifts(activeFormConfig.shifts), new Date());
      if (!currentShift) {
        notify("No shift is scheduled for the current time. Ask an administrator to update the shift times.");
        return;
      }
      const date = getLocalDate();
      const data = await wardApi("/api/ward/handovers", {
        method: "POST",
        body: JSON.stringify({ date, shift: currentShift.name }),
      });
      if (loadVersion !== handoverLoadVersion.current || currentFormOwnerId.current !== formOwnerId) return;
      setActiveRecord(data.record);
      setForm(data.resumed
        ? { ...initialForm, ...data.record.payload, date, shift: data.record.shift, nic: user.name }
        : { ...initialForm, date, shift: data.record.shift, nic: user.name });
      setScreen("briefing");
      notify(data.resumed ? "Resuming your in-progress handover." : "New handover started. Changes save as you go.");
    } catch (error) {
      if (loadVersion === handoverLoadVersion.current && currentFormOwnerId.current === formOwnerId) notify(error.message);
    } finally {
      if (currentFormOwnerId.current === formOwnerId) startingHandover.current = false;
    }
  }

  function openSignoffDialog() {
    const missingFields = getMissingConditionalRequiredFields(form);
    if (missingFields.length) {
      setScreen(missingFields[0].screen);
      notify(`Complete required fields before sign-off: ${missingFields.map((field) => field.label).join(", ")}.`);
      return;
    }
    setIncomingRecipientSearch("");
    setIncomingRecipientId("");
    setIncomingRecipientOptions([]);
    setIncomingRecipientError("");
    setSignoffDialogOpen(true);
  }

  function closeSignoffDialog() {
    if (saving) return;
    setSignoffDialogOpen(false);
    setIncomingRecipientSearch("");
    setIncomingRecipientId("");
    setIncomingRecipientOptions([]);
    setIncomingRecipientError("");
  }

  async function finishHandover() {
    if (!activeRecord?.id) {
      notify("Start or open a handover before signing off.");
      return;
    }
    if (!incomingRecipientId) {
      notify("Select the incoming staff member by name or staff ID.");
      return;
    }
    try {
      setSaving(true);
      window.clearTimeout(autoSaveTimer.current);
      const savedPayload = { ...form };
      await autoSaveQueue.current.catch(() => {});
      await queueHandoverSave(activeRecord.id, savedPayload);
      const data = await wardApi(`/api/ward/handovers/${activeRecord.id}`, {
        method: "POST",
        body: JSON.stringify({ incomingUserId: incomingRecipientId }),
      });
      setSignoffDialogOpen(false);
      setIncomingRecipientSearch("");
      setIncomingRecipientId("");
      setIncomingRecipientOptions([]);
      setForm((current) => ({ ...current, ...(data.record.payload || {}), incomingSigner: data.record.incomingNicName || current.incomingSigner }));
      setActiveRecord((current) => ({ ...current, ...data.record }));
      notify(data.message);
    } catch (error) {
      notify(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function loadCurrentHandover() {
    if (!user) return;
    const loadVersion = ++handoverLoadVersion.current;
    const configData = await wardApi("/api/ward/form-config");
    const activeFormConfig = withCardiacArrestConcern(configData.form || initialFormConfig);
    if (loadVersion !== handoverLoadVersion.current) return;
    setPublishedFormConfig(activeFormConfig);
    const date = getLocalDate();
    const currentShift = getCurrentWardShift(normalizeWardShifts(activeFormConfig.shifts));
    const shift = currentShift?.name || "";
    if (!shift) {
      setActiveRecord(null);
      setForm({ ...initialForm, date, shift, nic: user.name });
      return;
    }
    const data = await wardApi(`/api/ward/handovers?date=${date}&shift=${encodeURIComponent(shift)}&limit=1&mine=true`);
    if (loadVersion !== handoverLoadVersion.current) return;
    const record = data.records?.[0] || null;
    setActiveRecord(record);
    if (record) {
      setForm({ ...initialForm, ...record.payload, date, shift: record.shift, nic: record.payload?.nic || record.nurseInChargeName || user.name });
    } else {
      setForm({ ...initialForm, date, shift, nic: user.name });
    }
  }

  async function decideAccessRequest(accessRequest, decision) {
    const reason = decision === "DECLINE" ? window.prompt("Reason for declining this request:") || "" : "";
    if (decision === "DECLINE" && !reason.trim()) return;
    const grantedRole = accessRoleOverrides[accessRequest.id] || accessRequest.requestedRole;
    try {
      await wardApi(`/api/ward/access-requests/${accessRequest.id}`, {
        method: "PATCH",
        body: JSON.stringify({ decision, reason, ...(decision === "APPROVE" ? { grantedRole } : {}) }),
      });
      setAccessRoleOverrides((current) => {
        const next = { ...current };
        delete next[accessRequest.id];
        return next;
      });
      if (role === "Admin" || role === "All access") await loadUsers();
      else setAccessRequests((current) => current.filter((item) => item.id !== accessRequest.id));
      notify(decision === "APPROVE" ? "Access request approved and audit logged." : "Access request declined and audit logged.");
    } catch (error) {
      notify(error.message);
    }
  }

  async function refreshDashboard() {
    try {
      setLoadingScreen(true);
      const [data, requestData] = await Promise.all([
        wardApi("/api/ward/dashboard"),
        wardApi("/api/ward/access-requests"),
      ]);
      setDashboard(data);
      setAccessRequests(requestData.requests || []);
    } catch (error) {
      notify(error.message);
    } finally {
      setLoadingScreen(false);
    }
  }

  async function downloadHandoverPdf(record) {
    if (!record?.id) {
      notify("Open a signed handover before downloading its PDF.");
      return;
    }
    try {
      const response = await fetch(`/api/ward/handovers/${record.id}/pdf`);
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Unable to download the handover PDF.");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `ward-3d-handover-${new Date(record.handoverDate).toISOString().slice(0, 10)}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      notify(error.message);
    }
  }

  function getCurrentReportFilters() {
    return { days: reportDays, shift: reportShift, section: reportSection };
  }

  async function exportReportExcel() {
    try {
      const response = await fetch("/api/ward/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(getCurrentReportFilters()),
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Unable to export the aggregate report.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `ward-3d-report-${reportDays}-days.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      notify(error.message);
    }
  }

  async function exportReportPdf() {
    if (!report) {
      notify("Wait for the report data to load before exporting.");
      return;
    }
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      notify("Allow pop-ups to print this aggregate report as a PDF.");
      return;
    }
    try {
      await recordExport({
        export: "Aggregate ward report PDF",
        days: report.periodDays,
        shift: report.shift,
        section: report.section,
        records: report.summary.totalHandovers,
        identifiersExcluded: true,
      });
    } catch (error) {
      printWindow.close();
      notify(error.message);
      return;
    }
    printWindow.document.open();
    printWindow.document.write(buildAggregateReportDocument(report));
    printWindow.document.close();
  }

  async function signOutUser() {
    if (!window.confirm(`Are you sure you want to sign out of the ${wardUnit} workspace?`)) return;
    try {
      await signOut();
      router.replace("/sign-in");
    } catch (error) {
      notify(error.message || "Unable to sign out.");
    }
  }

  async function openRecord(record) {
    try {
      const data = await wardApi(`/api/ward/handovers?id=${record.id}`);
      setSelectedRecord(data.record);
    } catch (error) {
      notify(error.message);
    }
  }

  async function openHandoverForEditing(record) {
    const loadVersion = ++handoverLoadVersion.current;
    try {
      const data = await wardApi(`/api/ward/handovers?id=${record.id}`);
      if (loadVersion !== handoverLoadVersion.current || currentFormOwnerId.current !== user?.id) return;
      if (data.record.status !== "IN_PROGRESS") {
        notify("This handover is no longer open.");
        return;
      }
      setActiveRecord(data.record);
      setForm({
        ...initialForm,
        ...(data.record.payload || {}),
        date: String(data.record.handoverDate).slice(0, 10),
        shift: data.record.shift,
        nic: data.record.payload?.nic || data.record.nurseInChargeName || user.name,
      });
      preserveHandoverOnNavigation.current = true;
      skipNextHandoverLoad.current = true;
      setMenuOpen(false);
      setScreen("briefing");
    } catch (error) {
      notify(error.message);
    }
  }

  async function createFollowUpTask(event) {
    event.preventDefault();
    if (!activeRecord?.id) {
      notify("Open an in-progress handover before adding a follow-up task.");
      return;
    }
    try {
      setFollowUpSaving(true);
      const data = await wardApi("/api/ward/follow-ups", {
        method: "POST",
        body: JSON.stringify({
          handoverId: activeRecord.id,
          description: followUpDraft.description,
          assignedToId: followUpDraft.assignedToId,
          dueAt: followUpDraft.dueAt ? new Date(followUpDraft.dueAt).toISOString() : null,
        }),
      });
      setFollowUpTasks((current) => [data.task, ...current]);
      setFollowUpDraft({ description: "", assignedToId: "", dueAt: "" });
      notify("Follow-up task assigned and audit logged.");
    } catch (error) {
      notify(error.message);
    } finally {
      setFollowUpSaving(false);
    }
  }

  async function updateFollowUpTask(task, action) {
    try {
      setFollowUpActionId(task.id);
      const data = await wardApi(`/api/ward/follow-ups/${task.id}`, {
        method: "PATCH",
        body: JSON.stringify({ action }),
      });
      setFollowUpTasks((current) => current.map((item) => item.id === task.id ? { ...item, ...data.task } : item));
      notify(action === "acknowledge" ? "Task acknowledged and audit logged." : "Task completed and audit logged.");
    } catch (error) {
      notify(error.message);
    } finally {
      setFollowUpActionId("");
    }
  }

  function deleteHandover(record) {
    if (record.nurseInChargeId !== user?.id || record.rawStatus !== "IN_PROGRESS") return;
    confirmAction("Move this in-progress handover to the restore bin?", "It will be hidden from active records and can be restored by an administrator.", async () => {
      try {
        await wardApi(`/api/ward/handovers/${record.id}`, { method: "DELETE" });
        setRecords((current) => current.filter((item) => item.id !== record.id));
        setRecordPagination((current) => {
          const total = Math.max(0, current.total - 1);
          return { ...current, total, pages: Math.ceil(total / current.pageSize) };
        });
        setCurrentRecordPage(1);
        setRecordRefreshVersion((version) => version + 1);
        notify("In-progress handover moved to the restore bin.");
      } catch (error) {
        notify(error.message);
      }
    });
  }

  function deleteAdminHandover(record) {
    if (!canManageRecords) return;
    confirmAction("Move handover to restore bin?", "This removes the handover from active records but it can be restored using Restore handovers.", async () => {
      try {
        await wardApi(`/api/ward/handovers/${record.id}`, { method: "DELETE" });
        setRecords((current) => current.filter((item) => item.id !== record.id));
        setRecordPagination((current) => {
          const total = Math.max(0, current.total - 1);
          return { ...current, total, pages: Math.ceil(total / current.pageSize) };
        });
        setCurrentRecordPage(1);
        setRecordRefreshVersion((version) => version + 1);
        notify("Handover moved to the restore bin.");
      } catch (error) {
        notify(error.message);
      }
    });
  }

  function openHandoverMaintenanceDialog(action) {
    if (!canManageRecords) return;
    setHandoverMaintenanceDialog({ action, scope: "all", throughDate: "" });
  }

  async function submitHandoverMaintenance(event) {
    event.preventDefault();
    if (!handoverMaintenanceDialog || handoverMaintenanceBusy) return;
    if (handoverMaintenanceDialog.scope === "through-date" && !handoverMaintenanceDialog.throughDate) {
      notify("Choose a date through which to clear or restore handovers.");
      return;
    }

    setHandoverMaintenanceBusy(true);
    try {
      const { action, scope, throughDate } = handoverMaintenanceDialog;
      const isRestore = action === "restore";
      const result = await wardApi("/api/ward/handovers", {
        method: isRestore ? "PATCH" : "DELETE",
        body: JSON.stringify({ ...(isRestore ? { action: "restore" } : {}), scope, throughDate }),
      });
      setHandoverMaintenanceDialog(null);
      setCurrentRecordPage(1);
      setRecordRefreshVersion((version) => version + 1);
      notify(result.message || (isRestore ? "Handovers restored." : "Handovers moved to the restore bin."));
    } catch (error) {
      notify(error.message);
    } finally {
      setHandoverMaintenanceBusy(false);
    }
  }

  const ownsActiveHandover = activeRecord?.nurseInChargeId === user?.id;
  const canEditForm = Boolean(user?.id)
    && Boolean(activeRecord)
    && !isLocked
    && (role === "All access" || ownsActiveHandover || activeRecord?.isAcceptedCover);
  const canAddFollowUpTask = canEditForm && activeRecord?.status === "IN_PROGRESS";
  const canSignOffHandover = Boolean(user?.id)
    && Boolean(activeRecord)
    && !isLocked
    && (
      role === "All access"
      || ownsActiveHandover
      || (activeRecord?.isAcceptedCover && role === "NIC")
      || (role === "NIC" && activeRecord.nurseInChargeRole === "Ward staff")
    );

  useEffect(() => {
    if (authLoading) return;
    if (!isSuperAdminAccount) {
      setSuperAdminWorkspace(null);
      return;
    }
    const savedWorkspace = window.sessionStorage.getItem("ward3d:super-admin-workspace");
    setSuperAdminWorkspace(savedWorkspace === "forms" && user?.id ? "forms" : "admin");
  }, [authLoading, isSuperAdminAccount, user?.id, user?.staffNumber, user?.staffRole]);

  useEffect(() => {
    if (authLoading || !user) return;
    if (isSuperAdminAccount && superAdminWorkspace === null) return;
    const routeScreen = routeScreens[pathname];
    if (routeScreen) {
      setScreenState(routeScreen);
      return;
    }
    if (role === "Super admin") {
      router.replace("/super-admin");
      return;
    }
    setScreen(adminHomeScreen || "cover");
  }, [authLoading, user?.id, pathname, role, router, adminHomeScreen, isSuperAdminAccount, superAdminWorkspace]);

  useEffect(() => {
    if (authLoading || !user) return;
    if (isSuperAdminAccount && superAdminWorkspace === null) return;
    const routeScreen = routeScreens[pathname];
    if (!routeScreen || activeScreens.some(({ id }) => id === routeScreen)) return;
    setScreen(adminHomeScreen || "cover");
  }, [authLoading, user?.id, pathname, role, activeScreens, adminHomeScreen, isSuperAdminAccount, superAdminWorkspace]);

  useEffect(() => {
    if (currentFormOwnerId.current === user?.id) return;
    currentFormOwnerId.current = user?.id;
    handoverLoadVersion.current += 1;
    startingHandover.current = false;
    window.clearTimeout(autoSaveTimer.current);
    setActiveRecord(null);
    setForm({ ...initialForm });
    setFollowUpTasks([]);
    setFollowUpCandidates([]);
  }, [user?.id]);

  useEffect(() => {
    if (authLoading || !user) return undefined;
    let cancelled = false;
    wardApi("/api/ward/form-config")
      .then((data) => {
        if (cancelled) return;
        const published = withCardiacArrestConcern(data.form || initialFormConfig);
        const draft = data.draft ? withCardiacArrestConcern(data.draft) : null;
        setPublishedFormConfig(published);
        setFormConfig(draft || published);
        setFormConfigHistory(data.history || []);
        setHasFormDraft(Boolean(data.draft));
      })
      .catch((error) => { if (!cancelled) notify(error.message); });
    return () => { cancelled = true; };
  }, [authLoading, user?.id, role]);

  useEffect(() => {
    if (authLoading || !user) return undefined;
    let cancelled = false;
    wardApi("/api/ward/settings")
      .then((data) => {
        if (cancelled) return;
        if (["Admin", "All access", "Super admin"].includes(role)) setRetentionSettings({ ...initialRetentionSettings, ...data.settings });
        else setRetentionSettings((current) => ({ ...current, autoLockMinutes: data.settings.autoLockMinutes }));
      })
      .catch((error) => { if (!cancelled) notify(error.message); });
    return () => { cancelled = true; };
  }, [authLoading, user?.id, role]);

  useEffect(() => {
    if (authLoading || !user || screen === "followups") return;
    let cancelled = false;
    async function loadScreen() {
      try {
        setLoadingScreen(true);
        if (screen === "dashboard" && ["Ward manager", "Admin", "All access", "Super admin"].includes(role)) {
          const [data, requestData] = await Promise.all([
            wardApi("/api/ward/dashboard"),
            ["Ward manager", "All access"].includes(role)
              ? wardApi("/api/ward/access-requests")
              : Promise.resolve({ requests: [] }),
          ]);
          if (!cancelled) {
            setDashboard(data);
            setAccessRequests(requestData.requests || []);
          }
        } else if (screen === "users" && ["Admin", "All access", "Super admin"].includes(role)) {
          const [userData, requestData] = await Promise.all([wardApi("/api/ward/users"), wardApi("/api/ward/access-requests")]);
          if (!cancelled) {
            setUsers(userData.users || []);
            setAccessRequests(requestData.requests || []);
          }
        } else if (screen === "users" && role === "Ward manager") {
          const requestData = await wardApi("/api/ward/access-requests");
          if (!cancelled) setAccessRequests(requestData.requests || []);
        } else if (screen === "form-settings" && ["Admin", "All access", "Super admin"].includes(role)) {
          const [data, userData] = await Promise.all([wardApi("/api/ward/form-config"), wardApi("/api/ward/users")]);
          if (!cancelled) {
            const published = withCardiacArrestConcern(data.form || initialFormConfig);
            const draft = data.draft ? withCardiacArrestConcern(data.draft) : null;
            setPublishedFormConfig(published);
            setFormConfig(draft || published);
            setFormConfigHistory(data.history || []);
            setHasFormDraft(Boolean(data.draft));
            setUsers(userData.users || []);
          }
        } else if (screen === "reports" && ["Ward manager", "Admin", "All access", "Super admin"].includes(role)) {
          const params = new URLSearchParams({ days: String(reportDays), shift: reportShift, section: reportSection });
          const data = await wardApi(`/api/ward/reports?${params.toString()}`);
          if (!cancelled) setReport(data.report);
        } else if (screen === "retention" && ["Admin", "All access", "Super admin"].includes(role)) {
          const data = await wardApi("/api/ward/settings");
          if (!cancelled) {
            setRetentionSettings({ ...initialRetentionSettings, ...data.settings });
            setRetentionSummary(data);
          }
        } else if (screen === "history") {
          const mine = ["NIC", "All access"].includes(role) ? "" : "&mine=true";
          const data = await wardApi(`/api/ward/handovers?limit=250&page=${historyPage}${mine}`);
          if (!cancelled) {
            setRecords((data.records || []).map(formatHandover));
            setRecordPagination(data.pagination || { page: historyPage, pageSize: 250, total: 0, pages: 0 });
          }
        } else if (["briefing", "specialist", "signoff"].includes(screen)) {
          if (skipNextHandoverLoad.current || preserveHandoverOnNavigation.current) skipNextHandoverLoad.current = false;
          else await loadCurrentHandover();
        } else if (screen === "cover") {
          setProfileSummary({ recentRecords: [], openRecords: [], total: 0, openTotal: 0, completedToday: 0 });
          setCoverAssignments([]);
          setCoverCandidates([]);
          setCoverableOpenCount(0);
          await Promise.all([
            loadProfileSummary(() => !cancelled),
            loadCurrentHandover(),
            loadNotificationPreferences(() => !cancelled),
          ]);
        }
      } catch (error) {
        if (!cancelled) notify(error.message);
      } finally {
        if (!cancelled) setLoadingScreen(false);
      }
    }
    loadScreen();
    return () => { cancelled = true; };
  }, [authLoading, user?.id, role, screen, reportDays, reportShift, reportSection, historyPage]);

  useEffect(() => {
    if (authLoading || !user || screen !== "followups") return undefined;
    let cancelled = false;
    const params = new URLSearchParams();
    if (activeRecord?.id) params.set("handoverId", activeRecord.id);
    setLoadingScreen(true);
    wardApi(`/api/ward/follow-ups${params.toString() ? `?${params.toString()}` : ""}`)
      .then((data) => {
        if (cancelled) return;
        setFollowUpTasks(data.tasks || []);
        setFollowUpCandidates(data.candidates || []);
      })
      .catch((error) => { if (!cancelled) notify(error.message); })
      .finally(() => { if (!cancelled) setLoadingScreen(false); });
    return () => { cancelled = true; };
  }, [authLoading, user?.id, screen, activeRecord?.id]);

  useEffect(() => {
    if (authLoading || !user || screen !== "records" || !["Ward manager", "Admin", "All access", "Super admin"].includes(role)) return undefined;
    let cancelled = false;
    const params = new URLSearchParams({ limit: "15", page: String(currentRecordPage) });
    Object.entries(recordFilters).forEach(([key, value]) => {
      if (value && value !== "All") params.set(key, value);
    });
    setLoadingScreen(true);
    wardApi(`/api/ward/handovers?${params.toString()}`)
      .then((data) => {
        if (cancelled) return;
        setRecords((data.records || []).map(formatHandover));
        setRecordPagination(data.pagination || { page: 1, pageSize: 15, total: 0, pages: 0 });
      })
      .catch((error) => { if (!cancelled) notify(error.message); })
      .finally(() => { if (!cancelled) setLoadingScreen(false); });
    return () => { cancelled = true; };
  }, [authLoading, user?.id, role, screen, currentRecordPage, recordFilters, recordRefreshVersion]);

  useEffect(() => {
    if (authLoading || !user || screen !== "audit" || !["Ward manager", "Admin", "IG auditor", "All access", "Super admin"].includes(role)) return undefined;
    let cancelled = false;
    const params = new URLSearchParams({
      days: String(auditFilters.days),
      search: auditFilters.search,
      action: auditFilters.action,
      user: auditFilters.user,
      page: String(auditPage),
    });
    wardApi(`/api/ward/audit?${params.toString()}`)
      .then((data) => {
        if (cancelled) return;
        setAudit(data.events || []);
        setAuditPagination(data.pagination || { page: 1, pageSize: 15, total: 0, pages: 0 });
        setAuditUsers(data.users || []);
        setAuditActions(data.actions || []);
      })
      .catch((error) => { if (!cancelled) notify(error.message); });
    return () => { cancelled = true; };
  }, [authLoading, user?.id, role, screen, auditFilters, auditPage]);

  useEffect(() => {
    if (!canEditForm || !activeRecord?.id || !["briefing", "specialist", "signoff"].includes(screen)) return undefined;
    window.clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current = window.setTimeout(async () => {
      try {
        setSaving(true);
        const { incomingEmail: _incomingEmail, incomingPassword: _incomingPassword, ...savedPayload } = form;
        await queueHandoverSave(activeRecord.id, savedPayload);
      } catch (error) {
        notify(error.message);
      } finally {
        setSaving(false);
      }
    }, 650);
    return () => window.clearTimeout(autoSaveTimer.current);
  }, [form, activeRecord?.id, canEditForm, screen]);

  useEffect(() => {
    const search = incomingRecipientSearch.trim();
    if (!signoffDialogOpen || !search || incomingRecipientId) {
      setIncomingRecipientOptions([]);
      setIncomingRecipientLoading(false);
      return undefined;
    }

    let cancelled = false;
    const timeoutId = window.setTimeout(async () => {
      setIncomingRecipientLoading(true);
      setIncomingRecipientError("");
      try {
        const params = new URLSearchParams({ search });
        const data = await wardApi(`/api/ward/handovers/recipients?${params.toString()}`);
        if (!cancelled) setIncomingRecipientOptions(data.recipients || []);
      } catch (error) {
        if (!cancelled) {
          setIncomingRecipientOptions([]);
          setIncomingRecipientError(error.message);
        }
      } finally {
        if (!cancelled) setIncomingRecipientLoading(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [signoffDialogOpen, incomingRecipientSearch, incomingRecipientId]);

  useEffect(() => {
    if (!user || authLoading || !Number.isInteger(retentionSettings.autoLockMinutes)) return undefined;
    let idleTimer;
    let countdownInterval;
    let lastSessionRefreshAt = Date.now();
    let idleDeadline;
    let sessionEnding = false;

    const showSessionError = (error) => {
      console.error("Unable to end the inactive Ward 3D session:", error);
      setToast(error.message || "Unable to lock your session.");
    };

    const endSession = () => {
      if (sessionEnding) return;
      sessionEnding = true;
      window.clearTimeout(idleTimer);
      window.clearInterval(countdownInterval);
      setInactivitySecondsLeft(null);
      signOut().then(() => router.replace("/sign-in")).catch((error) => {
        sessionEnding = false;
        showSessionError(error);
        resetTimer();
      });
    };

    const playBeep = () => {
      const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextConstructor) return;
      if (!inactivityAudioContext.current) inactivityAudioContext.current = new AudioContextConstructor();
      const context = inactivityAudioContext.current;
      const playTone = () => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        const now = context.currentTime;
        oscillator.frequency.setValueAtTime(880, now);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start(now);
        oscillator.stop(now + 0.14);
      };
      if (context.state !== "running") {
        context.resume().then(playTone).catch((error) => console.error("Unable to play the inactivity warning sound:", error));
      } else {
        playTone();
      }
    };

    const refreshServerSession = () => {
      const now = Date.now();
      if (now - lastSessionRefreshAt < 60_000) return;
      lastSessionRefreshAt = now;
      fetch("/api/auth/me", { cache: "no-store" })
        .then((response) => {
          if (!response.ok) throw new Error(`Session refresh failed (${response.status}).`);
          return response.json();
        })
        .then((data) => {
          if (!data.user) endSession();
        })
        .catch((error) => {
          console.error("Unable to refresh the active Ward 3D session:", error);
          setToast(error.message || "Unable to refresh your session. Check your connection.");
        });
    };

    const startCountdown = () => {
      const deadline = idleDeadline + 60_000;
      const firstRemaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      if (firstRemaining === 0) {
        endSession();
        return;
      }
      setInactivitySecondsLeft(firstRemaining);
      countdownInterval = window.setInterval(() => {
        const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
        setInactivitySecondsLeft(remaining);
        if (remaining > 0 && remaining < 10) playBeep();
        if (remaining === 0) endSession();
      }, 1000);
    };

    const resetTimer = () => {
      if (sessionEnding) return;
      window.clearTimeout(idleTimer);
      window.clearInterval(countdownInterval);
      setInactivitySecondsLeft(null);
      const idleTimeout = retentionSettings.autoLockMinutes * 60 * 1000;
      idleDeadline = Date.now() + idleTimeout;
      idleTimer = window.setTimeout(startCountdown, idleTimeout);
    };

    const onActivity = (event) => {
      if (sessionEnding) return;
      if (["pointerdown", "keydown", "touchstart"].includes(event.type)) {
        const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
        if (AudioContextConstructor && !inactivityAudioContext.current) {
          inactivityAudioContext.current = new AudioContextConstructor();
        }
        if (inactivityAudioContext.current && inactivityAudioContext.current.state !== "running") {
          inactivityAudioContext.current.resume().catch((error) => console.error("Unable to enable the inactivity warning sound:", error));
        }
      }
      refreshServerSession();
      resetTimer();
    };

    const events = ["pointerdown", "pointermove", "keydown", "touchstart", "scroll", "click"];
    events.forEach((event) => window.addEventListener(event, onActivity, { passive: true }));
    resetTimer();

    return () => {
      window.clearTimeout(idleTimer);
      window.clearInterval(countdownInterval);
      events.forEach((event) => window.removeEventListener(event, onActivity));
      if (inactivityAudioContext.current) {
        inactivityAudioContext.current.close().catch((error) => console.error("Unable to close the inactivity warning audio:", error));
        inactivityAudioContext.current = null;
      }
    };
  }, [user?.id, authLoading, retentionSettings.autoLockMinutes, router, signOut]);

  if (authLoading || (isSuperAdminAccount && superAdminWorkspace === null)) {
    return <main className="wh-auth-loading"><HeartPulse size={28} /><p>Opening Ward 3D secure workspace…</p></main>;
  }

  if (!user) {
    return <CoverPage />;
  }

  return (
    <main className={`wh-app ${adminWorkspace ? "wh-admin-dashboard-app wh-ward-admin-app" : ""} ${selectedRecord ? "wh-printing-record" : ""}`}>
      <header className={`wh-topbar ${["briefing", "specialist", "signoff"].includes(screen) ? "wh-form-topbar" : ""}`}>
        <a className="wh-brand" href="/" aria-label="Ward 3D home">
          <span className="wh-brand-mark"><HeartPulse size={22} strokeWidth={2.5} /></span>
          <span><strong>Barts Health</strong><small>NHS Trust · Ward 3D</small></span>
        </a>
        <div className="wh-topbar-title">
          {screen === "cover" ? "My Profile" : screen === "history" ? "Handover History" : screen === "specialist" ? "Pre / Post Surgery & Specialist Details" : screen === "followups" ? "Follow-up Tasks" : screen === "signoff" ? "Ward Values & Handover Sign-off" : `${wardUnit} Safety Briefing & Handover`}
        </div>
        {["briefing", "specialist", "signoff"].includes(screen) && (
          <div className="wh-form-meta">
            <label>Date<input type="date" value={form.date} readOnly aria-readonly="true" /></label>
            <label>Shift<input value={appBarShift ? `${appBarShift.name} (${appBarShift.startTime}–${appBarShift.endTime})` : form.shift} readOnly aria-readonly="true" /></label>
            <label>Briefing started by<input value={user.name} readOnly aria-readonly="true" /></label>
          </div>
        )}
        <div className="wh-topbar-tools">
          {showAdminAccessButton && !adminWorkspace && (
            <button type="button" className="wh-button primary compact wh-admin-access-button" onClick={() => {
              if (isSuperAdminFormsMode) openSuperAdminDashboard();
              else if (adminHomeScreen) setScreen(adminHomeScreen);
            }}><Shield size={15} /> {isSuperAdminFormsMode ? "Super Admin" : "Admin"}</button>
          )}
          <span className="wh-secure-label"><ShieldCheck size={15} /> Secure workspace</span>
          <span className="wh-user-chip"><UserRound size={16} /><span><strong>{user.name}</strong><small>{role}</small></span></span>
          {!adminWorkspace && <button className="wh-icon-button wh-signout" onClick={signOutUser} aria-label="Sign out"><LogOut size={17} /></button>}
          {(isAdmin || screen === "cover") && <button className="wh-icon-button wh-mobile-menu" onClick={() => setMenuOpen((open) => !open)} aria-label="Toggle navigation"><Menu size={20} /></button>}
        </div>
      </header>

      <div className={`wh-workspace ${adminWorkspace ? "wh-dashboard-workspace wh-super-admin-workspace" : ""}`}>
        {isAdmin && (
          <aside className={`wh-sidebar ${adminWorkspace ? "wh-super-admin-sidebar" : ""} ${menuOpen ? "open" : ""}`}>
            {adminWorkspace && <a className="wh-dashboard-brand" href={screenRoutes.dashboard}><strong>Barts Health</strong><small>NHS Trust · {wardSectionName} Handover</small></a>}
            <div className="wh-sidebar-heading">{adminWorkspace || screen === "dashboard" ? "ADMINISTRATION" : "WARD MANAGEMENT"}</div>
            {sidebarScreens.map(({ id, label, icon: Icon }) => (
              <button key={id} className={`wh-side-link ${screen === id ? "active" : ""}`} onClick={() => { setScreen(id); setMenuOpen(false); }}>
                <Icon size={18} /><span>{label}</span>
                {id === "users" && pendingCount > 0 && <b className="wh-count">{pendingCount}</b>}
                {id === "followups" && pendingFollowUpCount > 0 && <b className="wh-count">{pendingFollowUpCount}</b>}
              </button>
            ))}
            {role === "Super admin" && (
              <div className="wh-sidebar-bottom">
                <button className="wh-sidebar-back" onClick={() => {
                  setMenuOpen(false);
                  router.push("/super-admin");
                }}><ArrowLeft size={18} /><span>Super Admin home</span></button>
              </div>
            )}
          </aside>
        )}
        {!isAdmin && screen === "cover" && (
          <aside className={`wh-sidebar wh-user-sidebar ${menuOpen ? "open" : ""}`}>
            <div className="wh-sidebar-heading">MY {wardSectionName.toUpperCase()} WORKSPACE</div>
            {nurseWorkspaceItems.map(({ id, label, icon: Icon, screen: targetScreen, action }) => (
              <button
                key={id}
                className={`wh-side-link ${targetScreen === screen && id !== "history" ? "active" : ""}`}
                disabled={action === "resume" && activeRecord?.status !== "IN_PROGRESS"}
                onClick={() => navigateNurseWorkspace({ action, screen: targetScreen })}
                aria-current={targetScreen === screen && id !== "history" ? "page" : undefined}
              >
                <Icon size={18} /><span>{label}</span>
                {id === "profile" && pendingCoverCount > 0 && <b className="wh-count">{pendingCoverCount}</b>}
              </button>
            ))}
          </aside>
        )}

        <section className={`wh-content ${isAdmin ? "admin-content" : ""} ${adminWorkspace ? "wh-dashboard-content wh-super-admin-content" : ""}`}>
          {!isAdmin && screen !== "cover" && (
            <nav className="wh-nurse-appbar" aria-label="Handover workspace navigation">
              <div className="wh-nurse-appbar-list">
                {nurseWorkspaceItems.map(({ id, label, icon: Icon, screen: targetScreen, action }) => (
                  <button
                    key={id}
                    type="button"
                    className={`wh-nurse-appbar-link ${targetScreen === screen && id !== "history" ? "active" : ""}`}
                    disabled={action === "resume" && activeRecord?.status !== "IN_PROGRESS"}
                    onClick={() => navigateNurseWorkspace({ action, screen: targetScreen })}
                    aria-current={targetScreen === screen && id !== "history" ? "page" : undefined}
                  >
                    <Icon size={16} /><span>{label}</span>
                    {id === "profile" && pendingCoverCount > 0 && <b className="wh-count">{pendingCoverCount}</b>}
                    {id === "followups" && pendingFollowUpCount > 0 && <b className="wh-count">{pendingFollowUpCount}</b>}
                  </button>
                ))}
              </div>
              {["briefing", "specialist", "signoff"].includes(screen) && (
                <button className="wh-button secondary compact wh-clear-entire-form" onClick={clearCurrentForm} disabled={!canEditForm}>
                  <RotateCcw size={15} /> Clear entire form
                </button>
              )}
            </nav>
          )}

          {screen === "dashboard" && ["Ward manager", "Admin", "All access", "Super admin"].includes(role) && (
            <header className="wh-dashboard-header">
              <div><h1>{wardUnit} Dashboard</h1><p>{wardSectionName} overview · {new Date().toLocaleDateString("en-GB", { weekday: "long", day: "2-digit", month: "long", year: "numeric" })}</p></div>
              <div><button className="wh-icon-button wh-dashboard-menu-button" onClick={() => setMenuOpen((open) => !open)} aria-label="Toggle administration menu"><Menu size={17} /></button><button className="wh-button secondary compact" onClick={refreshDashboard} disabled={loadingScreen}><Activity size={14} className={loadingScreen ? "wh-spin" : ""} /> {loadingScreen ? "Refreshing…" : "Refresh"}</button><span className="wh-data-mode">Live data</span></div>
            </header>
          )}
          {adminWorkspace && screen !== "dashboard" && (
            <header className="wh-dashboard-header">
              <div>
                <h1>{screen === "records" ? "Handover records" : screen === "users" ? "Users & roles" : screen === "form-settings" ? "Form settings" : screen === "reports" ? "Reports" : screen === "audit" ? "Audit log" : "Data & retention"}</h1>
                <p>{screen === "records" ? "Search, open and print past handovers" : screen === "users" ? "Who can see and do what" : screen === "form-settings" ? "Change the handover form without a developer" : screen === "reports" ? "Trends across shifts · no patient identifiers" : screen === "audit" ? "Who viewed, edited, signed off or exported" : "How long records are kept and how they are protected"}</p>
              </div>
              <div className="wh-admin-header-actions">
                <button className="wh-icon-button wh-dashboard-menu-button" onClick={() => setMenuOpen((open) => !open)} aria-label="Toggle administration menu"><Menu size={16} /></button>
                {screen === "records" && <button className="wh-button secondary compact" onClick={downloadRecordList}><Download size={15} /> Export list</button>}
                {screen === "users" && ["Admin", "All access", "Super admin"].includes(role) && <button className="wh-button primary compact" onClick={() => setNewUserDialogOpen(true)}><Plus size={15} /> Add user</button>}
                {screen === "form-settings" && <><button className="wh-button secondary compact" onClick={discardFormDraft}><RotateCcw size={14} /> Discard</button><button className="wh-button secondary compact" onClick={saveFormDraft}><Save size={14} /> Save draft</button><button className="wh-button primary compact" onClick={publishFormConfiguration}><CheckCircle2 size={14} /> Publish changes</button></>}
                {screen === "reports" && <><button className="wh-button secondary compact" onClick={exportReportPdf}><Printer size={14} /> Export PDF</button><button className="wh-button primary compact" onClick={exportReportExcel}><Download size={14} /> Export Excel</button></>}
                {screen === "audit" && <button className="wh-button secondary compact" onClick={downloadAuditLog} disabled={role === "IG auditor"}><Download size={14} /> Export log</button>}
                {screen === "retention" && ["Admin", "All access", "Super admin"].includes(role) && <button className="wh-button primary compact" onClick={saveRetentionSettings}><CheckCircle2 size={14} /> Save settings</button>}
                <span className="wh-data-mode">Live data</span>
              </div>
            </header>
          )}
          <div className={`wh-main ${!isAdmin ? "wh-nurse-full-width" : ""} ${["briefing", "specialist", "signoff"].includes(screen) ? "wh-reference-main" : ""} ${screen === "dashboard" ? "wh-dashboard-main-area" : adminWorkspace ? "wh-admin-page-main" : ""}`}>
            {screen === "cover" && (
              <section className="wh-profile-home wh-staff-profile">
                <header className="wh-profile-heading">
                  <span className="wh-profile-avatar" aria-hidden="true">{(user.name || "?").trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</span>
                  <div>
                    <p className="wh-eyebrow">{wardSectionName} · STAFF PROFILE</p>
                    <h1>{user.name}</h1>
                    <p>{user.staffRole || role || "Ward staff"} · {wardSectionName}</p>
                  </div>
                  <div className="wh-profile-heading-actions">
                    <span className={`wh-profile-active-status ${user.accountStatus === "ACTIVE" ? "active" : ""}`}>
                      {user.accountStatus === "ACTIVE" ? "Account active" : displayStatus(user.accountStatus)}
                    </span>
                    <button className="wh-button secondary compact" type="button" onClick={signOutUser}><LogOut size={14} /> Sign out</button>
                  </div>
                </header>

                <div className="wh-profile-stats" aria-label="Your handover summary">
                  <article className="wh-panel wh-profile-stat">
                    <strong>{profileSummary.openTotal}</strong>
                    <span>Open handovers available</span>
                  </article>
                  <article className="wh-panel wh-profile-stat">
                    <strong>{profileSummary.completedToday}</strong>
                    <span>Completed today</span>
                  </article>
                  <article className="wh-panel wh-profile-stat">
                    <strong>{profileSummary.total}</strong>
                    <span>Handover records available</span>
                  </article>
                </div>

                <div className="wh-profile-layout">
                  <div className="wh-profile-primary">
                    <article className="wh-panel wh-profile-section">
                      <div className="wh-profile-section-heading"><h2>Open handovers</h2><span>{profileSummary.openTotal}</span></div>
                      <div className="wh-table-wrap">
                        <table className="wh-table wh-profile-open-table">
                          <thead><tr><th>Shift</th><th>Date</th><th>Status</th><th>Last updated</th><th>Action</th></tr></thead>
                          <tbody>{profileSummary.openRecords.map((record) => (
                            <tr key={record.id}>
                              <td>{record.shift}</td>
                              <td>{formatProfileDate(record.handoverDate)}</td>
                              <td><span className="wh-record-state pending">In progress</span></td>
                              <td>{formatProfileDateTime(record.updatedAt || record.createdAt)}</td>
                              <td><button className="wh-button secondary compact" type="button" onClick={() => openHandoverForEditing(record)}>Open</button></td>
                            </tr>
                          ))}</tbody>
                        </table>
                        {!profileSummary.openRecords.length && (
                          <div className="wh-empty">{loadingScreen ? "Loading handovers…" : "No open handovers are available."}</div>
                        )}
                      </div>
                    </article>

                    <article className="wh-panel wh-profile-section wh-profile-cover-note">
                      <div className="wh-profile-section-heading"><h2>Handover cover</h2><span>{coverableOpenCount} available to assign</span></div>
                      <p>Request a colleague to cover your unassigned open handovers. They must accept before they can access or update them; original ownership is retained.</p>
                      {coverCandidates.length && coverableOpenCount > 0 ? (
                        <form className="wh-profile-cover-form" onSubmit={assignHandoverCover}>
                          <label>
                            <span>Covering nurse</span>
                            <select value={coverSelectedNurseId} onChange={(event) => setCoverSelectedNurseId(event.target.value)}>
                              <option value="">Select an active nurse</option>
                              {coverCandidates.map((candidate) => (
                                <option value={candidate.id} key={candidate.id}>
                                  {candidate.name}{candidate.staffNumber ? ` · ${candidate.staffNumber}` : ""}
                                </option>
                              ))}
                            </select>
                          </label>
                          <button className="wh-button primary compact" type="submit" disabled={coverActionBusy || !coverSelectedNurseId || coverableOpenCount === 0}>
                            {coverActionBusy ? "Saving…" : `Request cover for ${coverableOpenCount} handover${coverableOpenCount === 1 ? "" : "s"}`}
                          </button>
                        </form>
                      ) : coverableOpenCount === 0 ? (
                        <p>No unassigned open handovers are available for cover.</p>
                      ) : <p>No other active nurses are available in this ward.</p>}
                      {coverAssignments.length ? (
                        <ul className="wh-profile-cover-requests">
                          {coverAssignments.map((assignment) => {
                            const isRecipient = assignment.coveringNurseId === user.id;
                            const linkedHandovers = assignment.handovers
                              .map(({ handover }) => handover)
                              .filter((handover) => !handover.deletedAt);
                            const openHandovers = linkedHandovers.filter((handover) => handover.status === "IN_PROGRESS");
                            const statusLabel = {
                              PENDING: "Awaiting acceptance",
                              ACCEPTED: "Accepted",
                              DECLINED: "Declined",
                              CANCELLED: "Cancelled",
                              EXPIRED: "Expired",
                              ENDED: "Ended",
                            }[assignment.status] || assignment.status;
                            return (
                              <li key={assignment.id}>
                                <div className="wh-profile-cover-title">
                                  <strong>{isRecipient ? `Cover request from ${assignment.assignedBy.name}` : `Covering ${assignment.coveringNurse.name}`}</strong>
                                  <span className={`wh-profile-cover-status ${assignment.status.toLowerCase()}`}>{statusLabel}</span>
                                </div>
                                <p>
                                  Requested {formatProfileDateTime(assignment.assignedAt)} · {openHandovers.length} of {linkedHandovers.length} handover{linkedHandovers.length === 1 ? "" : "s"} still open
                                </p>
                                {assignment.status === "ACCEPTED" && (
                                  <p className="wh-profile-cover-response">
                                    Accepted by {assignment.acceptedBy?.name || assignment.coveringNurse.name} · {formatProfileDateTime(assignment.respondedAt)}
                                  </p>
                                )}
                                {assignment.status === "DECLINED" && (
                                  <p className="wh-profile-cover-response">
                                    Declined by {assignment.coveringNurse.name} · {formatProfileDateTime(assignment.respondedAt)}
                                  </p>
                                )}
                                {assignment.status === "CANCELLED" && (
                                  <p className="wh-profile-cover-response">
                                    Cancelled by {assignment.assignedBy.name} · {formatProfileDateTime(assignment.respondedAt)}
                                  </p>
                                )}
                                {assignment.status === "EXPIRED" && (
                                  <p className="wh-profile-cover-response">Expired · {formatProfileDateTime(assignment.respondedAt)}</p>
                                )}
                                {assignment.status === "ENDED" && (
                                  <p className="wh-profile-cover-response">Ended · {formatProfileDateTime(assignment.endedAt)}</p>
                                )}
                                {openHandovers.length > 0 && (
                                  <ul className="wh-profile-covered-records">
                                    {openHandovers.map((handover) => (
                                      <li key={handover.id}>{handover.shift} · {formatProfileDate(handover.handoverDate)} · Open</li>
                                    ))}
                                  </ul>
                                )}
                                {isRecipient && assignment.status === "PENDING" && (
                                  <div className="wh-profile-cover-actions">
                                    <button className="wh-button primary compact" type="button" disabled={coverActionBusy} onClick={() => respondToCoverRequest(assignment.id, "accept")}>Accept</button>
                                    <button className="wh-button secondary compact" type="button" disabled={coverActionBusy} onClick={() => respondToCoverRequest(assignment.id, "decline")}>Decline</button>
                                  </div>
                                )}
                                {!isRecipient && assignment.status === "PENDING" && (
                                  <div className="wh-profile-cover-actions">
                                    <button className="wh-button secondary compact" type="button" disabled={coverActionBusy} onClick={() => respondToCoverRequest(assignment.id, "cancel")}>Cancel request</button>
                                  </div>
                                )}
                                {assignment.status === "ACCEPTED" && (
                                  <div className="wh-profile-cover-actions">
                                    <button
                                      className="wh-button secondary compact"
                                      type="button"
                                      disabled={coverActionBusy}
                                      onClick={() => confirmAction(
                                        "End this cover assignment?",
                                        "The covering nurse will immediately lose access to the remaining open handovers.",
                                        () => respondToCoverRequest(assignment.id, "end"),
                                      )}
                                    >
                                      End cover
                                    </button>
                                  </div>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      ) : <p>No cover requests yet.</p>}
                    </article>

                    <article className="wh-panel wh-profile-section">
                      <div className="wh-profile-section-heading"><h2>My details</h2><span>Managed by your ward administrator</span></div>
                      <dl className="wh-profile-details">
                        <div><dt>Staff ID</dt><dd>{user.staffNumber || "Not recorded"}</dd></div>
                        <div><dt>Clinical role</dt><dd>{user.staffRole || "Not recorded"}</dd></div>
                        <div><dt>Registration status</dt><dd>{user.accountStatus === "ACTIVE" ? "Active" : displayStatus(user.accountStatus)}</dd></div>
                        <div><dt>Work email</dt><dd>{user.email || "Not recorded"}</dd></div>
                        <div><dt>Ward / section</dt><dd>{wardSectionName}</dd></div>
                        <div><dt>Last sign-in</dt><dd>{formatProfileDateTime(user.lastSignInAt)}</dd></div>
                        <div><dt>Extension / bleep</dt><dd>Not recorded</dd></div>
                      </dl>
                    </article>

                    <article className="wh-panel wh-profile-section">
                      <div className="wh-profile-section-heading"><h2>Training</h2><span>Not configured</span></div>
                      <p>Training completion and renewal dates are not currently recorded in your staff profile.</p>
                    </article>

                    <article className="wh-panel wh-profile-section">
                      <div className="wh-profile-section-heading"><h2>Recent handover activity</h2><span>Your accessible records</span></div>
                      {profileRecentActivity.length ? (
                        <ul className="wh-profile-activity">
                          {profileRecentActivity.map((record) => (
                            <li key={record.id}>
                              <span>{record.status === "SIGNED_OFF" ? "Completed" : "Updated"} {record.shift} handover</span>
                              <time dateTime={record.updatedAt || record.createdAt}>{formatProfileDateTime(record.updatedAt || record.createdAt)}</time>
                            </li>
                          ))}
                        </ul>
                      ) : <p>No handover activity to show yet.</p>}
                    </article>
                  </div>

                  <aside className="wh-profile-secondary">
                    <article className="wh-panel wh-profile-section wh-profile-shift">
                      <div className="wh-profile-section-heading"><h2>Today’s shift</h2></div>
                      {currentProfileShift ? (
                        <>
                          <strong className="wh-profile-shift-time">{currentProfileShift.startTime} – {currentProfileShift.endTime}</strong>
                          <p>{wardUnit === "DSU" ? "Day Surgery Unit" : wardSectionName}</p>
                          <small>{currentProfileShift.name} · Nurse in charge: {user.name}</small>
                        </>
                      ) : (
                        <>
                          <strong>No active shift</strong>
                          <p>{wardUnit === "DSU" ? "Day Surgery Unit" : wardSectionName}</p>
                          <small>No configured shift covers the current time.</small>
                        </>
                      )}
                    </article>

                    <article className="wh-panel wh-profile-section">
                      <div className="wh-profile-section-heading">
                        <h2>Notifications</h2>
                        <span>{notificationPreferencesLoading ? "Loading…" : notificationPreferencesSaving ? "Saving…" : notificationPreferencesSaved ? "Saved" : ""}</span>
                      </div>
                      <div className="wh-profile-notification-options" aria-busy={notificationPreferencesLoading || notificationPreferencesSaving}>
                        <label>
                          <input type="checkbox" checked={notificationPreferences.handoverSentToMe} disabled />
                          <span>A handover is sent to me (always on)</span>
                        </label>
                        <label>
                          <input
                            type="checkbox"
                            checked={notificationPreferences.handoverAccepted}
                            disabled={notificationPreferencesLoading || notificationPreferencesSaving}
                            onChange={(event) => saveNotificationPreference("handoverAccepted", event.target.checked)}
                          />
                          <span>My handover is accepted</span>
                        </label>
                        <label>
                          <input
                            type="checkbox"
                            checked={notificationPreferences.handoverWaitingOver15Minutes}
                            disabled={notificationPreferencesLoading || notificationPreferencesSaving}
                            onChange={(event) => saveNotificationPreference("handoverWaitingOver15Minutes", event.target.checked)}
                          />
                          <span>A handover waits over 15 minutes</span>
                        </label>
                      </div>
                      {notificationPreferencesError && (
                        <p className="wh-profile-notification-error" role="alert">
                          {notificationPreferencesError}
                          <button type="button" onClick={() => loadNotificationPreferences()}>Retry</button>
                        </p>
                      )}
                    </article>

                    <article className="wh-panel wh-profile-section">
                      <div className="wh-profile-section-heading"><h2>Account and security</h2></div>
                      <p>Your session automatically signs out after {retentionSettings.autoLockMinutes} minutes without activity.</p>
                      <p>Signing PIN management is not configured for this account.</p>
                      <button className="wh-button primary wh-profile-signout" type="button" onClick={signOutUser}><LogOut size={14} /> Sign out</button>
                    </article>

                    <article className="wh-panel wh-profile-section">
                      <div className="wh-profile-section-heading"><h2>Help</h2></div>
                      <p>For help with your account or ward access, contact your ward administrator.</p>
                    </article>
                  </aside>
                </div>
              </section>
            )}
            {screen === "history" && (
              <section className="wh-history-page">
                <header className="wh-history-heading">
                  <div>
                    <p className="wh-eyebrow">WARD 3D · READ ONLY</p>
                    <h1>Handover history</h1>
                    <p>{["NIC", "All access"].includes(role) ? "Browse ward handovers by year, month and day. Select a row to view or print the completed form." : "View handovers you started and open handovers assigned to you for cover. You can delete only your own in-progress handovers."}</p>
                  </div>
                </header>
                <article className="wh-panel wh-history-panel">
                  <div className="wh-admin-panel-heading">
                    <strong>PREVIOUS HANDOVERS</strong>
                    <span>{recordPagination.total} records</span>
                  </div>
                  <div className="wh-table-wrap">
                    <table className="wh-table wh-history-table">
                      <thead><tr><th>SHIFT</th><th>NURSE IN CHARGE</th><th>HANDED OVER TO</th><th>STATUS</th><th>FORM</th><th>ACTIONS</th></tr></thead>
                      <tbody>
                        {groupedHistory.map((yearGroup) => (
                          <Fragment key={yearGroup.year}>
                            <tr className="wh-history-group year"><th colSpan={6}>{yearGroup.year}</th></tr>
                            {yearGroup.months.map((monthGroup) => (
                              <Fragment key={`${yearGroup.year}-${monthGroup.month}`}>
                                <tr className="wh-history-group month"><th colSpan={6}>{monthGroup.month}</th></tr>
                                {monthGroup.days.map((dayGroup) => (
                                  <Fragment key={`${yearGroup.year}-${monthGroup.month}-${dayGroup.date}`}>
                                    <tr className="wh-history-group day"><th colSpan={6}>{dayGroup.date}</th></tr>
                                    {dayGroup.records.map((record) => (
                                      <tr
                                        key={record.id}
                                        className="wh-history-row"
                                        tabIndex={0}
                                        onClick={() => openRecord(record)}
                                        onKeyDown={(event) => {
                                          if (event.target !== event.currentTarget) return;
                                          if (event.key === "Enter" || event.key === " ") {
                                            event.preventDefault();
                                            openRecord(record);
                                          }
                                        }}
                                      >
                                        <td>{record.shift}</td>
                                        <td>{record.outgoingNicName || record.nic}</td>
                                        <td>{record.incomingNicName || record.payload?.incomingSigner || "Pending"}</td>
                                        <td><span className={`wh-record-state ${record.rawStatus === "SIGNED_OFF" ? "signed" : "pending"}`}>{record.rawStatus === "SIGNED_OFF" ? "Signed off" : "In progress"}</span></td>
                                        <td><button className="wh-button secondary compact" onClick={(event) => { event.stopPropagation(); openRecord(record); }}>View form</button></td>
                                        <td>{record.rawStatus === "IN_PROGRESS" && record.nurseInChargeId === user?.id && <button className="wh-button danger compact" onClick={(event) => { event.stopPropagation(); deleteHandover(record); }}>Delete</button>}</td>
                                      </tr>
                                    ))}
                                  </Fragment>
                                ))}
                              </Fragment>
                            ))}
                          </Fragment>
                        ))}
                      </tbody>
                    </table>
                    {!groupedHistory.length && <div className="wh-empty">{loadingScreen ? "Loading handover history…" : "No handovers have been recorded yet."}</div>}
                  </div>
                  <footer className="wh-record-pagination">
                    <span>Showing {recordPagination.total ? (historyPage - 1) * recordPagination.pageSize + 1 : 0}–{Math.min(historyPage * recordPagination.pageSize, recordPagination.total)} of {recordPagination.total} handovers</span>
                    <nav aria-label="Handover history pages">
                      <button aria-label="Previous history page" disabled={historyPage <= 1} onClick={() => setHistoryPage((page) => page - 1)}>‹</button>
                      <span>Page {historyPage} of {Math.max(recordPagination.pages, 1)}</span>
                      <button aria-label="Next history page" disabled={historyPage >= recordPagination.pages} onClick={() => setHistoryPage((page) => page + 1)}>›</button>
                    </nav>
                  </footer>
                </article>
              </section>
            )}
            {screen === "followups" && (
              <section className="wh-followups-page">
                <header className="wh-followups-heading">
                  <div>
                    <p className="wh-eyebrow">{wardSectionName.toUpperCase()} · SHIFT CONTINUITY</p>
                    <h1>Follow-up tasks</h1>
                    <p>Assign a clear next step to a nurse. Unresolved tasks carry forward into later handovers.</p>
                  </div>
                  {activeRecord?.id && (
                    <button type="button" className="wh-button secondary compact" onClick={() => setScreen("briefing")}>
                      <FileText size={15} /> Open current handover
                    </button>
                  )}
                  {!activeRecord?.id && (
                    <button type="button" className="wh-button primary compact" onClick={startHandover}>
                      <Plus size={15} /> Start a handover
                    </button>
                  )}
                </header>

                {activeRecord && (
                  <div className="wh-followups-context">
                    <strong>Current handover</strong>
                    <span>{activeRecord.shift} shift · {formatHandoverDate(activeRecord.handoverDate)}</span>
                    <span className={`wh-record-state ${activeRecord.status === "SIGNED_OFF" ? "signed" : "pending"}`}>
                      {activeRecord.status === "SIGNED_OFF" ? "Signed off" : "In progress"}
                    </span>
                  </div>
                )}

                {canAddFollowUpTask && (
                  <article className="wh-panel wh-followups-create">
                    <div className="wh-panel-heading">
                      <span className="wh-heading-icon blue"><ListChecks size={18} /></span>
                      <div><h2>Add a follow-up</h2><p>Keep task notes free of patient names and identifiers.</p></div>
                    </div>
                    <form className="wh-followups-form" onSubmit={createFollowUpTask}>
                      <label className="wh-followups-description">
                        <span>Task</span>
                        <textarea
                          value={followUpDraft.description}
                          onChange={(event) => setFollowUpDraft((current) => ({ ...current, description: event.target.value }))}
                          required
                          minLength={3}
                          maxLength={1000}
                          rows={3}
                          placeholder="For example: Confirm pharmacy delivery for bed 4."
                        />
                      </label>
                      <label>
                        <span>Responsible nurse</span>
                        <select
                          value={followUpDraft.assignedToId}
                          onChange={(event) => setFollowUpDraft((current) => ({ ...current, assignedToId: event.target.value }))}
                          required
                        >
                          <option value="">Select a nurse</option>
                          {followUpCandidates.map((candidate) => (
                            <option key={candidate.id} value={candidate.id}>
                              {candidate.name}{candidate.staffNumber ? ` · ${candidate.staffNumber}` : ""} ({candidate.role})
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        <span>Due date and time <small>Optional</small></span>
                        <input
                          type="datetime-local"
                          value={followUpDraft.dueAt}
                          onChange={(event) => setFollowUpDraft((current) => ({ ...current, dueAt: event.target.value }))}
                        />
                      </label>
                      <div className="wh-followups-submit">
                        <button type="submit" className="wh-button primary" disabled={followUpSaving || followUpCandidates.length === 0}>
                          <Plus size={16} /> {followUpSaving ? "Assigning…" : "Assign task"}
                        </button>
                      </div>
                    </form>
                    {!followUpCandidates.length && <p className="wh-followups-note">No active NIC or Ward staff accounts are available to assign.</p>}
                  </article>
                )}

                {!activeRecord && (
                  <div className="wh-followups-note">
                    Start or open a handover to add a task. Your outstanding assigned tasks are still listed below.
                  </div>
                )}

                <article className="wh-panel wh-followups-list">
                  <div className="wh-panel-heading">
                    <div><h2>Outstanding and recent tasks</h2><p>Only the assigned nurse can acknowledge or complete a task.</p></div>
                    <span className="wh-followups-count">{pendingFollowUpCount} outstanding</span>
                  </div>
                  {loadingScreen ? (
                    <div className="wh-empty">Loading follow-up tasks…</div>
                  ) : followUpTasks.length ? (
                    <div className="wh-followups-items">
                      {followUpTasks.map((task) => {
                        const isCarriedForward = Boolean(activeRecord?.id && task.sourceHandoverId !== activeRecord.id);
                        const isOverdue = task.status !== "COMPLETED" && task.dueAt && new Date(task.dueAt).getTime() < Date.now();
                        return (
                          <article className={`wh-followup-item ${task.status === "COMPLETED" ? "completed" : ""}`} key={task.id}>
                            <div className="wh-followup-item-heading">
                              <div>
                                <span className={`wh-followup-status ${task.status.toLowerCase()}`}>{task.status === "OPEN" ? "Open" : task.status === "ACKNOWLEDGED" ? "Acknowledged" : "Completed"}</span>
                                {isCarriedForward && <span className="wh-followup-carried">Carried forward</span>}
                                {isOverdue && <span className="wh-followup-overdue">Overdue</span>}
                              </div>
                              <small>{task.sourceHandover.shift} · {formatHandoverDate(task.sourceHandover.handoverDate)}</small>
                            </div>
                            <p className="wh-followup-description">{task.description}</p>
                            <div className="wh-followup-meta">
                              <span><strong>Responsible:</strong> {task.assignedTo.name}</span>
                              <span><strong>Due:</strong> {task.dueAt ? formatDateTime(task.dueAt) : "No due time set"}</span>
                              {task.status === "ACKNOWLEDGED" && <span><strong>Acknowledged:</strong> {formatDateTime(task.acknowledgedAt)}</span>}
                              {task.status === "COMPLETED" && <span><strong>Completed:</strong> {formatDateTime(task.completedAt)}</span>}
                            </div>
                            {task.assignedToId === user?.id && task.status !== "COMPLETED" && (
                              <div className="wh-followup-actions">
                                {task.status === "OPEN" && (
                                  <button type="button" className="wh-button secondary compact" disabled={followUpActionId === task.id} onClick={() => updateFollowUpTask(task, "acknowledge")}>
                                    <Check size={15} /> Acknowledge
                                  </button>
                                )}
                                {task.status === "ACKNOWLEDGED" && (
                                  <button type="button" className="wh-button primary compact" disabled={followUpActionId === task.id} onClick={() => updateFollowUpTask(task, "complete")}>
                                    <CheckCircle2 size={15} /> Mark complete
                                  </button>
                                )}
                              </div>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="wh-empty">{loadingScreen ? "Loading follow-up tasks…" : "No outstanding follow-up tasks."}</div>
                  )}
                </article>
              </section>
            )}
            {screen === "briefing" && (
              <section className="wh-reference-form wh-briefing-page">
                <div className="wh-form-grid wh-briefing-grid">
                  <article className="wh-panel wh-briefing-overview" hidden={!isFormSectionEnabled("Patient & Staffing Overview")}>
                    <div className="wh-panel-heading"><span className="wh-heading-icon teal"><BedDouble size={18} /></span><div><h2>Patient &amp; staffing overview</h2><p>Use counts and bed numbers, never patient names.</p></div><SectionClearButton disabled={!canEditForm} onClick={() => clearFormFields(["totalDsuPatients", "expected3FPatients", "expected3DPatients", "patients", "aAndEPatients", "emptyBeds", "emptyBedsMale", "emptyBedsFemale", "amber", "queryDischarge", "queryDischargeMale", "queryDischargeFemale", "confirmDischarge", "confirmDischargeMale", "confirmDischargeFemale", "stepDown", "dsuInpatients", "dsuInpatientsMale", "dsuInpatientsFemale", "staffing"], "Patient & staffing overview")} /></div>
                    <div className="wh-grid-4 wh-patient-overview-counts">
                      <PatientCountField label="Total Pts" value={form.patients} onChange={(event) => updateForm("patients", event.target.value)} disabled={!canEditForm} />
                      <PatientCountField label="A&E Pts (UEC)" value={form.aAndEPatients} onChange={(event) => updateForm("aAndEPatients", event.target.value)} disabled={!canEditForm} />
                      <PatientCountField label="Empty Beds" value={form.emptyBeds} onChange={(event) => updateForm("emptyBeds", event.target.value)} disabled={!canEditForm} genderBreakdown={[
                        { label: "Male", value: form.emptyBedsMale, onChange: (event) => updateForm("emptyBedsMale", event.target.value) },
                        { label: "Female", value: form.emptyBedsFemale, onChange: (event) => updateForm("emptyBedsFemale", event.target.value) },
                      ]} />
                      <PatientCountField label="Definite Homes" value={form.confirmDischarge} onChange={(event) => updateForm("confirmDischarge", event.target.value)} disabled={!canEditForm} genderBreakdown={[
                        { label: "Male", value: form.confirmDischargeMale, onChange: (event) => updateForm("confirmDischargeMale", event.target.value) },
                        { label: "Female", value: form.confirmDischargeFemale, onChange: (event) => updateForm("confirmDischargeFemale", event.target.value) },
                      ]} />
                      <PatientCountField label="Queries Homes" value={form.queryDischarge} onChange={(event) => updateForm("queryDischarge", event.target.value)} disabled={!canEditForm} genderBreakdown={[
                        { label: "Male", value: form.queryDischargeMale, onChange: (event) => updateForm("queryDischargeMale", event.target.value) },
                        { label: "Female", value: form.queryDischargeFemale, onChange: (event) => updateForm("queryDischargeFemale", event.target.value) },
                      ]} />
                      <PatientCountField label="Expected 3D Pts" value={form.expected3DPatients} onChange={(event) => updateForm("expected3DPatients", event.target.value)} disabled={!canEditForm} />
                      <PatientCountField label="Expected 3F Pts" value={form.expected3FPatients} onChange={(event) => updateForm("expected3FPatients", event.target.value)} disabled={!canEditForm} />
                      <PatientCountField label="Total DSU Pts" value={form.totalDsuPatients} onChange={(event) => updateForm("totalDsuPatients", event.target.value)} disabled={!canEditForm} />
                      <PatientCountField label="Step Down" value={form.stepDown} onChange={(event) => updateForm("stepDown", event.target.value)} disabled={!canEditForm} />
                      <PatientCountField label="DSU Inpatient Pts" value={form.dsuInpatients} onChange={(event) => updateForm("dsuInpatients", event.target.value)} disabled={!canEditForm} genderBreakdown={[
                        { label: "Male", value: form.dsuInpatientsMale, onChange: (event) => updateForm("dsuInpatientsMale", event.target.value) },
                        { label: "Female", value: form.dsuInpatientsFemale, onChange: (event) => updateForm("dsuInpatientsFemale", event.target.value) },
                      ]} />
                    </div>
                    <div className="wh-field-spaced"><TextAreaField label="Staffing concerns or skill mix:" icon="people" value={form.staffing} onChange={(e) => updateForm("staffing", e.target.value)} disabled={!canEditForm} placeholder="Record staffing pressures, enhanced observations or support required." /></div>
                  </article>
                  <article className="wh-panel wh-briefing-news" hidden={!isFormSectionEnabled("Unwell / Deteriorating (NEWS)")}>
                    <div className="wh-panel-heading"><span className="wh-heading-icon amber"><WardClinicalIcon name="warning" size={18} /></span><div><h2>NEWS Score / Deteriorating &amp; Patient Requiring Attention</h2><p>Identify patients by bed number only.</p></div><SectionClearButton disabled={!canEditForm} onClick={() => clearFormFields(["news"], "NEWS score section")} /></div>
                    <div className="wh-news-entry"><span className="wh-news-warning-icon" role="img" aria-label="Warning"><span>!</span></span><TextAreaField label="Bed number, NEWS score and action" value={form.news} onChange={(e) => updateForm("news", e.target.value)} disabled={!canEditForm} placeholder="e.g. Bed 12 · NEWS 5 · Medical review requested" /></div>
                  </article>
                  <article className="wh-panel wh-briefing-equipment" hidden={!isFormSectionEnabled("Equipment & Safety Checks")}>
                    <div className="wh-equipment-banner">EQUIPMENT &amp; SAFETY CHECKS<SectionClearButton disabled={!canEditForm} onClick={() => clearFormFields(["equipmentUsed", "equipmentChecked", "equipmentNotes", "equipmentReference"], "Equipment & Safety Checks")} /></div>
                    <div className="wh-equipment-body">
                      <div className="wh-equipment-illustration" role="img" aria-label="Resuscitation trolley">
                        <svg viewBox="0 0 110 110" aria-hidden="true">
                          <path d="M22 96h68M29 91l-4 9m59-9 5 9" fill="none" stroke="#26364a" strokeWidth="3" strokeLinecap="round" />
                          <circle cx="25" cy="101" r="5" fill="#26364a" /><circle cx="89" cy="101" r="5" fill="#26364a" />
                          <path d="M22 43h65l-5 48H30z" fill="#eaf0f5" stroke="#26364a" strokeWidth="3" strokeLinejoin="round" />
                          <path d="M32 46v42m47-42v42" stroke="#26364a" strokeWidth="3" />
                          <rect x="36" y="52" width="40" height="13" rx="2" fill="#cf2637" stroke="#26364a" strokeWidth="2" />
                          <rect x="36" y="68" width="40" height="13" rx="2" fill="#d93642" stroke="#26364a" strokeWidth="2" />
                          <path d="M47 58h18m-18 16h18" stroke="#f8f8f8" strokeWidth="2" strokeLinecap="round" />
                          <rect x="29" y="10" width="42" height="28" rx="3" fill="#26364a" />
                          <rect x="33" y="14" width="34" height="19" rx="2" fill="#78d3d0" />
                          <path d="M37 24h6l3-6 5 12 4-7h9" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                          <path d="M26 39h52M18 45h11m55-8 9 3" fill="none" stroke="#26364a" strokeWidth="3" strokeLinecap="round" />
                          <rect x="14" y="48" width="15" height="31" rx="2" fill="#f4f6f8" stroke="#26364a" strokeWidth="2" />
                          <rect x="16" y="52" width="11" height="8" fill="#2483bc" />
                          <rect x="16" y="64" width="11" height="11" fill="#cf2637" />
                          <path d="M19 68h5m-5 4h5" stroke="#fff" strokeWidth="1.5" />
                        </svg>
                      </div>
                      <div className="wh-equipment-content">
                        <div className="wh-equipment-fields" role="group" aria-label="Resuscitation trolley used">
                          <strong>Resuscitation Trolley – Used:</strong>
                          <div className="wh-equipment-options">
                            <label><input type="checkbox" aria-label="Resuscitation trolley used: Yes" checked={form.equipmentUsed === "Yes"} onChange={(event) => updateForm("equipmentUsed", event.target.checked ? "Yes" : "")} disabled={!canEditForm} />Yes</label>
                            <label><input type="checkbox" aria-label="Resuscitation trolley used: No" checked={form.equipmentUsed === "No"} onChange={(event) => updateForm("equipmentUsed", event.target.checked ? "No" : "")} disabled={!canEditForm} />No</label>
                          </div>
                        </div>
                        <div className="wh-equipment-fields" role="group" aria-label="Resuscitation trolley checked and sealed">
                          <strong>Checked &amp; Sealed:</strong>
                          <div className="wh-equipment-options">
                            {["Yes", "No", "N/A"].map((option) => <label key={option}><input type="checkbox" aria-label={`Checked and sealed: ${option}`} checked={form.equipmentChecked === option} onChange={(event) => updateForm("equipmentChecked", event.target.checked ? option : "")} disabled={!canEditForm} />{option}</label>)}
                          </div>
                        </div>
                        <label className="wh-equipment-notes">
                          <span>Other Equipment Issue / Location:</span>
                          <input aria-label="Other Equipment Issue / Location" value={form.equipmentNotes} onChange={(event) => updateForm("equipmentNotes", event.target.value)} disabled={!canEditForm} />
                        </label>
                        <label className="wh-equipment-notes">
                          <span>Ref No:</span>
                          <input aria-label="Equipment Ref No" value={form.equipmentReference} onChange={(event) => updateForm("equipmentReference", event.target.value)} disabled={!canEditForm} />
                        </label>
                      </div>
                    </div>
                  </article>
                  <article className="wh-panel wh-briefing-appointments" hidden={!isFormSectionEnabled("Appointments / Transport")}>
                    <div className="wh-panel-heading"><span className="wh-heading-icon blue"><WardClinicalIcon name="calendar" size={18} /></span><div><h2>Appointments / transport</h2><p>Plans and escort requirements.</p></div><SectionClearButton disabled={!canEditForm} onClick={() => clearFormFields(["appointments", "appointmentNote", "externalAppointments", "externalAppointmentNote", "transport", "transportName", "transportReference", "escorts", "escortCategories", ["transportDetails", "hospitalTransport"], ["transportDetails", "reference"]], "Appointments / Transport")} /></div>
                    <div className="wh-structured-fields">
                      <div className="wh-structured-field wh-yes-no-field"><span className="wh-clinical-field-label">Internal appointment</span><CheckboxChoices label="Internal appointment" value={form.appointments} options={["Yes", "No"]} disabled={!canEditForm} onChange={(value) => { setForm((current) => ({ ...current, appointments: value, ...(value !== "Yes" ? { appointmentNote: "" } : {}) })); }} /></div>
                      {form.appointments === "Yes" && <label className="wh-structured-field"><span className="wh-clinical-field-label">Internal appointment note<span className="wh-required-marker" aria-hidden="true"> *</span></span><input aria-label="Internal appointment note" aria-required="true" required value={form.appointmentNote} onChange={(event) => updateForm("appointmentNote", event.target.value)} disabled={!canEditForm} placeholder="Enter appointment details" /></label>}
                      <div className="wh-structured-field wh-yes-no-field"><span className="wh-clinical-field-label">External appointment</span><CheckboxChoices label="External appointment" value={form.externalAppointments} options={["Yes", "No"]} disabled={!canEditForm} onChange={(value) => { setForm((current) => ({ ...current, externalAppointments: value, ...(value !== "Yes" ? { externalAppointmentNote: "" } : {}) })); }} /></div>
                      {form.externalAppointments === "Yes" && <label className="wh-structured-field"><span className="wh-clinical-field-label">External appointment note<span className="wh-required-marker" aria-hidden="true"> *</span></span><input aria-label="External appointment note" aria-required="true" required value={form.externalAppointmentNote} onChange={(event) => updateForm("externalAppointmentNote", event.target.value)} disabled={!canEditForm} placeholder="Enter appointment details" /></label>}
                    </div>
                    <div className="wh-structured-fields">
                      <div className="wh-structured-field wh-yes-no-field">
                        <span className="wh-clinical-field-label"><WardClinicalIcon name="transport" size={16} />Transport required</span>
                        <CheckboxChoices label="Transport required" value={form.transport} options={["Yes", "No"]} disabled={!canEditForm} onChange={(value) => {
                          setForm((current) => ({ ...current, transport: value, ...(value !== "Yes" ? { transportName: "", transportReference: "" } : {}) }));
                        }} />
                      </div>
                      {form.transport === "Yes" && <label className="wh-structured-field"><span className="wh-clinical-field-label">Transport reference<span className="wh-required-marker" aria-hidden="true"> *</span></span><input aria-label="Transport reference" aria-required="true" required value={form.transportReference} onChange={(event) => updateForm("transportReference", event.target.value)} disabled={!canEditForm} placeholder="Enter transport reference" /></label>}
                      <div className="wh-structured-field wh-yes-no-field">
                        <span className="wh-clinical-field-label"><WardClinicalIcon name="escort" size={16} />Escorts required</span>
                        <CheckboxChoices label="Escorts required" value={form.escorts} options={["Yes", "No"]} disabled={!canEditForm} onChange={(value) => {
                          setForm((current) => ({ ...current, escorts: value, ...(value !== "Yes" ? { escortCategories: [] } : {}) }));
                        }} />
                      </div>
                      {form.escorts === "Yes" && <div className="wh-structured-field wh-escort-categories" role="group" aria-required="true">
                        <span className="wh-clinical-field-label">Escort categories<span className="wh-required-marker" aria-hidden="true"> *</span></span>
                        <CheckboxChoices label="Escort category" value={Array.isArray(form.escortCategories) ? form.escortCategories[0] || "" : form.escortCategories} options={["RN", "RMN", "HCA"]} disabled={!canEditForm} onChange={(value) => updateForm("escortCategories", value ? [value] : [])} />
                      </div>}
                    </div>
                  </article>
                  <article className="wh-panel wh-briefing-mobility" hidden={!isFormSectionEnabled("Mobility / Surgical Instructions")}>
                    <div className="wh-mobility-banner">MOBILITY / SURGICAL INSTRUCTIONS<SectionClearButton disabled={!canEditForm} onClick={() => clearFormFields(["mobility", ["mobilityDetails", "bedRest"], ["mobilityDetails", "levelDuration"], ["mobilityDetails", "concern"]], "Mobility / Surgical Instructions")} /></div>
                    <div className="wh-mobility-body">
                      <div className="wh-mobility-illustration" role="img" aria-label="Bed and patient">
                        <svg viewBox="0 0 110 110" aria-hidden="true">
                          <path d="M17 18v76M17 81h82v13H17" fill="#dce8f8" stroke="#2447a6" strokeWidth="4" strokeLinejoin="round" />
                          <path d="M24 72h69c4 0 7 3 7 7v2H24z" fill="#fff" stroke="#2447a6" strokeWidth="3" strokeLinejoin="round" />
                          <circle cx="39" cy="40" r="10" fill="#fff" stroke="#2447a6" strokeWidth="4" />
                          <path d="M33 53c7-4 17-3 23 2l8 8h23c4 0 7 3 7 7v2H31V60c0-3 1-5 2-7z" fill="#eaf1fa" stroke="#2447a6" strokeWidth="3" strokeLinejoin="round" />
                          <path d="M21 25h-5m0 61h5m5-4v-9m65 9v-9" fill="none" stroke="#2447a6" strokeWidth="3" strokeLinecap="round" />
                          <circle cx="23" cy="99" r="4" fill="#2447a6" />
                          <circle cx="94" cy="99" r="4" fill="#2447a6" />
                        </svg>
                      </div>
                      <div className="wh-mobility-rows">
                        <label className="wh-mobility-row">
                          <span>Bed Rest:</span>
                          <input aria-label="Bed Rest" value={form.mobilityDetails.bedRest} onChange={(event) => updateNestedForm("mobilityDetails", "bedRest", event.target.value)} disabled={!canEditForm} />
                        </label>
                        <label className="wh-mobility-row">
                          <span>Level / Duration:</span>
                          <input aria-label="Level / Duration" value={form.mobilityDetails.levelDuration} onChange={(event) => updateNestedForm("mobilityDetails", "levelDuration", event.target.value)} disabled={!canEditForm} />
                        </label>
                        <label className="wh-mobility-row">
                          <span>Concern:</span>
                          <input aria-label="Concern" value={form.mobilityDetails.concern} onChange={(event) => updateNestedForm("mobilityDetails", "concern", event.target.value)} disabled={!canEditForm} />
                        </label>
                      </div>
                    </div>
                  </article>
                  <article className="wh-panel wh-briefing-concerns" hidden={!isFormSectionEnabled("Clinical & Safeguarding Concerns")}>
                    <div className="wh-panel-heading"><span className="wh-heading-icon rose"><WardClinicalIcon name="safeguarding" size={18} /></span><div><h2>Clinical &amp; safeguarding concerns</h2><p>Tick each concern and record bed number and action. Never enter patient names.</p></div><SectionClearButton disabled={!canEditForm} onClick={() => clearFormFields(["concerns", "concernNotes"], "Clinical & Safeguarding Concerns")} /></div>
                    <div className="wh-concern-table">
                      <div className="wh-concern-table-head"><span>Concern</span><span>Notes / Patient identifiers / Actions:</span></div>
                      {(activeHandoverFormConfig.concerns || formConfig.concerns).filter((item) => item.enabled).map(({ label }) => (
                        <div className="wh-concern-row" key={label}>
                          <label className={`wh-concern-select ${form.concerns[label] ? "checked" : ""}`}>
                            <input type="checkbox" checked={form.concerns[label] === true || form.concerns[label]?.enabled === true} disabled={!canEditForm} onChange={(event) => updateNestedForm("concerns", label, { enabled: event.target.checked, note: form.concernNotes?.[label] || "" })} />
                            <WardClinicalIcon className="wh-concern-code" name={getWardConcernIconName(label)} size={18} /><strong>{label}</strong>
                          </label>
                          <input aria-label={`${label} bed and action`} value={form.concernNotes?.[label] || form.concerns[label]?.note || ""} onChange={(event) => { const note = event.target.value; setForm((current) => ({ ...current, concernNotes: { ...current.concernNotes, [label]: note }, concerns: { ...current.concerns, [label]: { enabled: current.concerns[label] === true || current.concerns[label]?.enabled === true, note } } })); }} disabled={!canEditForm || !(form.concerns[label] === true || form.concerns[label]?.enabled === true)} placeholder="Bed / patient identifier · action" />
                        </div>
                      ))}
                    </div>
                  </article>
                  <article className="wh-panel wh-briefing-instructions">
                    <div className="wh-panel-heading"><span className="wh-heading-icon violet"><WardClinicalIcon name="clinical" size={18} /></span><div><h2>Clinical &amp; surgical instructions</h2><p>Shift-specific clinical checks and concerns.</p></div><SectionClearButton disabled={!canEditForm} onClick={() => clearFormFields(["flap", "checksFrequency", "clinicalConcerns"], "Clinical & Surgical Instructions")} /></div>
                    <StructuredFields fields={[{ key: "flap", label: "FLAP – IGAP" }, { key: "checksFrequency", label: "Checks Frequency" }, { key: "clinicalConcerns", label: "Concerns" }]} values={form} disabled={!canEditForm} onChange={(key, value) => updateForm(key, value)} />
                  </article>
                </div>
                <div className="wh-form-navigation"><button className="wh-button secondary" onClick={() => setScreen("cover")}><ArrowLeft size={17} /> My profile</button><button className="wh-button primary" onClick={() => setScreen("specialist")}>Surgical &amp; Specialist <ArrowRight size={17} /></button></div>
              </section>
            )}

            {screen === "specialist" && (
              <section className="wh-reference-form wh-specialist-page">
                <div className="wh-form-grid two-col wh-specialist-grid">
                  <StructuredPanel className="wh-specialist-surgery" title="Pre & Post Surgery" caption="Use bed numbers, not patient names." icon="clinical" fields={[{ key: "nbm", label: "NBM" }, { key: "imaging", label: "Imaging" }, { key: "emergencyTheatre", label: "Awaiting Theatre" }, { key: "tci", label: "TCI (Day before Surgery)", options: ["Yes", "No"], checkboxOptions: true }, { key: "tciName", label: "Name", showIf: { key: "tci", value: "Yes" } }, { key: "tciMrn", label: "MRN", showIf: { key: "tci", value: "Yes" } }]} values={form.surgicalDetails} disabled={!canEditForm} onClear={() => clearFormFields(Object.keys(initialForm.surgicalDetails).map((key) => ["surgicalDetails", key]), "Pre & Post Surgery")} onChange={(key, value) => {
                    updateNestedForm("surgicalDetails", key, value);
                    if (key === "tci" && value === "No") {
                      updateNestedForm("surgicalDetails", "tciName", "");
                      updateNestedForm("surgicalDetails", "tciMrn", "");
                    }
                  }} tone="violet" hidden={!isFormSectionEnabled("Pre & Post Surgery")} />
                  <article className="wh-panel wh-reference-panel wh-specialist-feed" hidden={!isFormSectionEnabled("External Feed")}>
                    <div className="wh-feed-banner">EXTERNAL FEED<SectionClearButton disabled={!canEditForm} onClick={() => clearFormFields(Object.keys(initialForm.feedDetails).map((key) => ["feedDetails", key]), "External Feed")} /></div>
                    <div className="wh-feed-body">
                      <div className="wh-feed-illustration" role="img" aria-label="Feeding bag and tube">
                        <svg viewBox="0 0 90 150" aria-hidden="true">
                          <path d="M36 8c0-6 7-6 7 0v7m9-7c0-6 7-6 7 0v7M39 15h18" fill="none" stroke="#365d7f" strokeWidth="2" strokeLinecap="round" />
                          <path d="M27 17h42l4 14v73c0 5-4 9-9 9H31c-5 0-9-4-9-9V31z" fill="#edf6fb" stroke="#365d7f" strokeWidth="2" strokeLinejoin="round" />
                          <path d="M25 51h46v48c0 4-3 7-7 7H32c-4 0-7-3-7-7z" fill="#f2d875" />
                          <path d="M25 51h46M32 22v24m31-24v24" fill="none" stroke="#7ea8c4" strokeWidth="2" />
                          <path d="M31 27h34v18H31z" fill="#dbeaf3" stroke="#7198b3" strokeWidth="1.5" />
                          <path d="M73 33h9v12h-9m0 12h9v27h-9" fill="#fff" stroke="#365d7f" strokeWidth="2" strokeLinejoin="round" />
                          <path d="M77 84v39c0 7-5 11-11 11H50" fill="none" stroke="#365d7f" strokeWidth="2" strokeLinecap="round" />
                          <path d="M49 134v9m-4-4h8" stroke="#365d7f" strokeWidth="2" strokeLinecap="round" />
                          <path d="M23 39h-5v12h5m50 7h7" fill="none" stroke="#365d7f" strokeWidth="2" strokeLinecap="round" />
                        </svg>
                      </div>
                      <div className="wh-feed-content">
                        <div className="wh-feed-columns">
                          <div className="wh-feed-column">
                            {[["ng", "NG:"], ["nj", "NJ:"], ["rig", "RIG:"]].map(([key, label]) => (
                              <label className="wh-feed-field" key={key}>
                                <span>{label}</span>
                                <input aria-label={label.slice(0, -1)} value={form.feedDetails[key]} onChange={(event) => updateNestedForm("feedDetails", key, event.target.value)} disabled={!canEditForm} />
                              </label>
                            ))}
                          </div>
                          <div className="wh-feed-column wh-feed-column-right">
                            {[["tpn", "TPN:"], ["peg", "PEG:"], ["jTube", "J-Tube:"]].map(([key, label]) => (
                              <label className="wh-feed-field" key={key}>
                                <span>{label}</span>
                                <input aria-label={label.slice(0, -1)} value={form.feedDetails[key]} onChange={(event) => updateNestedForm("feedDetails", key, event.target.value)} disabled={!canEditForm} />
                              </label>
                            ))}
                          </div>
                        </div>
                        <label className="wh-feed-note">
                          <span>Note:</span>
                          <input aria-label="Feed note" value={form.feedDetails.note} onChange={(event) => updateNestedForm("feedDetails", "note", event.target.value)} disabled={!canEditForm} />
                        </label>
                      </div>
                    </div>
                  </article>
                  <article className="wh-panel wh-reference-panel wh-specialist-vascular" hidden={!isFormSectionEnabled("Vascular Access")}>
                    <div className="wh-vascular-banner">VASCULAR ACCESS<SectionClearButton disabled={!canEditForm} onClick={() => clearFormFields(Object.keys(initialForm.vascularDetails).map((key) => ["vascularDetails", key]), "Vascular Access")} /></div>
                    <div className="wh-vascular-fields">
                      {[["cvc", "CVC Line:"], ["picc", "PICC Line:"], ["note", "Note:"]].map(([key, label]) => (
                        <label className="wh-vascular-field" key={key}>
                          <span>{label}</span>
                          <input aria-label={label.slice(0, -1)} value={form.vascularDetails?.[key] || ""} onChange={(event) => updateNestedForm("vascularDetails", key, event.target.value)} disabled={!canEditForm} />
                        </label>
                      ))}
                    </div>
                  </article>
                  <StructuredPanel className="wh-specialist-labs" title="Labs & Infusion" caption="Bloods, products and infusions." icon="blood" fields={[{ key: "preOpBlood", label: "Pre-Op Blood" }, { key: "postOpBlood", label: "Post-Op Blood" }, { key: "generalBlood", label: "General Blood" }, { key: "bloodProduct", label: "Blood Product" }, { key: "ivInfusion", label: "IV Infusion" }]} values={form.labDetails} disabled={!canEditForm} onClear={() => clearFormFields(Object.keys(initialForm.labDetails).map((key) => ["labDetails", key]), "Labs & Infusion")} onChange={(key, value) => updateNestedForm("labDetails", key, value)} tone="rose" hidden={!isFormSectionEnabled("Labs & Infusion")} />
                  <StructuredPanel className="wh-specialist-medication" title="MEDICATIONS/CD AND SCHEDULES 3" caption="Controlled drug checks and outstanding actions." icon="medication" fields={[{ key: "cdSchedule3", label: "Patients CD and Schedules 3", options: ["Ordered", "Received", "Not Received"], multiple: true, vertical: true }, { key: "note", label: "Note" }]} values={form.medicationDetails} disabled={!canEditForm} onClear={() => clearFormFields(Object.keys(initialForm.medicationDetails).map((key) => ["medicationDetails", key]), "MEDICATIONS/CD AND SCHEDULES 3")} onChange={(key, value) => updateNestedForm("medicationDetails", key, value)} tone="rose" hidden={!isFormSectionEnabled("MEDICATIONS/CD AND SCHEDULES 3")} leadingVisual={
                    <svg viewBox="0 0 100 120" role="img" aria-label="Medicine bottle and capsule">
                      <defs>
                        <linearGradient id="medicineBottle" x1="0" x2="1" y1="0" y2="0">
                          <stop offset="0" stopColor="#713512" />
                          <stop offset=".25" stopColor="#bd6525" />
                          <stop offset=".58" stopColor="#e9a34b" />
                          <stop offset="1" stopColor="#8c4218" />
                        </linearGradient>
                        <linearGradient id="medicinePill" x1="0" x2="1" y1="0" y2="1">
                          <stop offset="0" stopColor="#ffe66c" />
                          <stop offset="1" stopColor="#dfa91d" />
                        </linearGradient>
                      </defs>
                      <path d="M31 34h39v9c0 4 2 7 6 10 5 4 8 10 8 17v31c0 7-5 12-12 12H28c-7 0-12-5-12-12V70c0-7 3-13 8-17 5-4 7-7 7-12z" fill="url(#medicineBottle)" stroke="#542b1b" strokeWidth="2.5" />
                      <path d="M28 52c10 5 35 5 48 0" fill="none" stroke="#f4ba67" strokeWidth="2" opacity=".8" />
                      <path d="M26 17c0-4 3-7 7-7h34c4 0 7 3 7 7v18H26z" fill="#f3f4f2" stroke="#898b89" strokeWidth="2" />
                      <path d="M30 12v20m5-21v21m5-21v21m5-21v21m5-21v21m5-21v21m5-21v21m5-21v21m5-20v20" stroke="#b8bab8" strokeWidth="1.5" />
                      <g transform="translate(50 83) rotate(24 19 8.5)">
                        <rect width="38" height="17" rx="8.5" fill="url(#medicinePill)" stroke="#9c7d39" strokeWidth="1.5" />
                        <path d="M19 0h10.5a8.5 8.5 0 0 1 0 17H19z" fill="#e9573f" />
                        <path d="M19 1v15" stroke="#d4aa32" strokeWidth="1.5" />
                        <path d="M4 3c3-2 7-2 10 0" fill="none" stroke="#fff4c0" strokeWidth="1.5" />
                      </g>
                    </svg>
                  } />
                  <StructuredPanel className="wh-specialist-governance" title="Governance & Safety" caption="Record references, not confidential incident details." icon="safeguarding" fields={[{ key: "complaint", label: "Complaint", options: ["Yes", "No"], checkboxOptions: true }, { key: "complaintNote", label: "Note", multiline: true, showIf: { key: "complaint", value: "Yes" } }, { key: "incidentReport", label: "Incident Report", options: ["Yes", "No"], checkboxOptions: true }, { key: "datixReference", label: "Datix Ref No", showIf: { key: "incidentReport", value: "Yes" } }, { key: "incidentNote", label: "Note", multiline: true, showIf: { key: "incidentReport", value: "Yes" } }, { key: "idhPoc", label: "IDH & POC", options: ["Yes", "No"], checkboxOptions: true }, { key: "idhPocNote", label: "Note", multiline: true, showIf: { key: "idhPoc", value: "Yes" } }]} values={form.governanceDetails} disabled={!canEditForm} onClear={() => clearFormFields(Object.keys(initialForm.governanceDetails).map((key) => ["governanceDetails", key]), "Governance & Safety")} onChange={(key, value) => {
                    updateNestedForm("governanceDetails", key, value);
                    if (value !== "Yes" && key === "complaint") updateNestedForm("governanceDetails", "complaintNote", "");
                    if (value !== "Yes" && key === "incidentReport") {
                      updateNestedForm("governanceDetails", "datixReference", "");
                      updateNestedForm("governanceDetails", "incidentNote", "");
                    }
                    if (value !== "Yes" && key === "idhPoc") updateNestedForm("governanceDetails", "idhPocNote", "");
                  }} tone="amber" hidden={!isFormSectionEnabled("Governance & Safety")} />
                  <StructuredPanel className="wh-specialist-tta" title="TTA" caption="Track medicines to take away." icon="tta" fields={[{ key: "patientCd", label: "Patient CD", options: ["Yes", "No"], checkboxOptions: true }, { key: "patientCdItems", label: "Patient CD checklist", options: ["In Pharmacy", "In CD Locker", "Return for Collection", "Others"], multiple: true, vertical: true, showIf: { key: "patientCd", value: "Yes" } }, { key: "patientCdOtherNote", label: "Others note", multiline: true, showIf: { key: "patientCdItems", includes: "Others" } }, { key: "tta", label: "Other Outstanding Meds" }]} values={form} disabled={!canEditForm} onClear={() => clearFormFields(["patientCd", "patientCdItems", "patientCdOtherNote", "tta"], "TTA")} onChange={(key, value) => {
                    if (key === "patientCd" && value !== "Yes") {
                      setForm((current) => ({ ...current, patientCd: value, patientCdItems: "", patientCdOtherNote: "" }));
                    } else if (key === "patientCdItems" && !String(value).split(", ").includes("Others")) {
                      setForm((current) => ({ ...current, patientCdItems: value, patientCdOtherNote: "" }));
                    } else {
                      updateForm(key, value);
                    }
                  }} tone="blue" hidden={!isFormSectionEnabled("TTA")} leadingVisual={
                    <svg viewBox="0 0 100 100" aria-hidden="true">
                      <defs>
                        <linearGradient id="ttaBag" x1="0" x2="1" y1="0" y2="1">
                          <stop offset="0" stopColor="#ffffff" />
                          <stop offset="1" stopColor="#dce5ef" />
                        </linearGradient>
                        <linearGradient id="ttaCapsule" x1="0" x2="1" y1="0" y2="0">
                          <stop offset="0" stopColor="#df3c42" />
                          <stop offset=".5" stopColor="#f36a63" />
                          <stop offset=".5" stopColor="#fff5df" />
                          <stop offset="1" stopColor="#e9b955" />
                        </linearGradient>
                      </defs>
                      <path d="M37 24v-7c0-4 3-7 7-7h13c4 0 7 3 7 7v7" fill="none" stroke="#71839a" strokeWidth="4" strokeLinecap="round" />
                      <path d="M28 24h38l7 8v45c0 5-4 9-9 9H25c-5 0-9-4-9-9V34l12-10z" fill="url(#ttaBag)" stroke="#71839a" strokeWidth="3" strokeLinejoin="round" />
                      <path d="M28 24h38v10H28z" fill="#eef2f6" stroke="#71839a" strokeWidth="2" />
                      <path d="M45 42h10v9h9v10h-9v9H45v-9h-9V51h9z" fill="#159b58" />
                      <g transform="translate(52 75) rotate(-23 19 8)">
                        <rect width="38" height="16" rx="8" fill="url(#ttaCapsule)" stroke="#98413e" strokeWidth="1.5" />
                        <path d="M19 1v14" stroke="#c84946" strokeWidth="1.2" />
                        <path d="M4 4c3-2 7-2 10 0" fill="none" stroke="#fff" strokeWidth="1.2" />
                      </g>
                    </svg>
                  } />
                  <article className="wh-panel wh-reference-panel wh-specialist-instructions" hidden={!isFormSectionEnabled("Mobility / Surgical Instructions")}>
                    <div className="wh-specific-banner">SPECIFIC INSTRUCTIONS<SectionClearButton disabled={!canEditForm} onClick={() => clearFormFields(["specificInstructions"], "Specific Instructions")} /></div>
                    <div className="wh-specific-body">
                      <label className="wh-specific-drain-label" htmlFor="wh-specific-drain">Drain:</label>
                      <textarea id="wh-specific-drain" className="wh-specific-drain-input" aria-label="Drain instructions" value={form.specificInstructions} onChange={(event) => updateForm("specificInstructions", event.target.value)} disabled={!canEditForm} />
                      <div className="wh-specific-illustration" role="img" aria-label="Drainage bag">
                        <svg viewBox="0 0 180 145" aria-hidden="true">
                          <path d="M137 8c-5 0-11 4-15 9l-28 33c-7 8-16 13-27 14l-38 4c-9 1-15 7-14 13 1 5 7 8 15 7l37-4c12-1 22-6 31-15l29-30c5-5 11-7 16-6" fill="none" stroke="#64758a" strokeWidth="3" strokeLinecap="round" />
                          <path d="M137 8c6-3 15-1 20 4l7 7-5 5-7-6c-4-3-9-3-13 0" fill="#f3f6fa" stroke="#64758a" strokeWidth="2" />
                          <rect x="139" y="20" width="31" height="14" rx="4" fill="#eef2f5" stroke="#64758a" strokeWidth="2" />
                          <path d="M137 33h34l-2 86c0 5-4 9-9 9h-13c-5 0-9-4-9-9z" fill="#f5f7f8" stroke="#64758a" strokeWidth="2" />
                          <path d="M139 63h30v49c0 4-3 7-7 7h-16c-4 0-7-3-7-7z" fill="#c62632" />
                          <path d="M139 54h30v11h-30z" fill="#e2d852" />
                          <path d="M143 73h22m-22 8h22m-22 8h22m-22 8h22" stroke="#f8c7c9" strokeWidth="1.5" />
                          <path d="M150 123v9m8-9v9m-12 0h17" fill="none" stroke="#64758a" strokeWidth="2" strokeLinecap="round" />
                        </svg>
                      </div>
                    </div>
                  </article>
                  <StructuredPanel className="wh-specialist-transport" title="Transport (Discharge)" caption="Discharge transport and reference." icon="transport" fields={[{ key: "hospitalTransport", label: "Transport Discharge", options: ["Yes", "No"], checkboxOptions: true }, { key: "reference", label: "Ref. No", showIf: { key: "hospitalTransport", value: "Yes" } }]} values={form.transportDetails} disabled={!canEditForm} onClear={() => clearFormFields(Object.keys(initialForm.transportDetails).map((key) => ["transportDetails", key]), "Transport (Discharge)")} onChange={(key, value) => {
                    updateNestedForm("transportDetails", key, value);
                    if (key === "hospitalTransport" && value !== "Yes") updateNestedForm("transportDetails", "reference", "");
                  }} tone="amber" hidden={!isFormSectionEnabled("Appointments / Transport")} leadingVisual={
                    <svg viewBox="0 0 120 80" aria-hidden="true">
                      <path d="M13 29h63v34H13z" fill="#f8fafc" stroke="#64758a" strokeWidth="2.5" strokeLinejoin="round" />
                      <path d="M76 37h18l14 14v12H76z" fill="#f8fafc" stroke="#64758a" strokeWidth="2.5" strokeLinejoin="round" />
                      <path d="M80 40h12l10 11H80z" fill="#83c5e8" stroke="#64758a" strokeWidth="1.5" strokeLinejoin="round" />
                      <path d="M16 50h58v9H16z" fill="#d9424a" />
                      <path d="M41 34h10v7h7v10h-7v7H41v-7h-7V41h7z" fill="#d9424a" />
                      <path d="M18 25h10v4H18z" fill="#e1e7ef" stroke="#64758a" strokeWidth="1.5" />
                      <path d="M27 21h16v6H27z" fill="#e74a50" stroke="#64758a" strokeWidth="1.5" />
                      <circle cx="34" cy="64" r="9" fill="#374151" />
                      <circle cx="34" cy="64" r="4" fill="#dce3eb" />
                      <circle cx="91" cy="64" r="9" fill="#374151" />
                      <circle cx="91" cy="64" r="4" fill="#dce3eb" />
                      <path d="M9 29h5v34H9c-3 0-5-2-5-5V35c0-3 2-6 5-6z" fill="#e6edf5" stroke="#64758a" strokeWidth="2" />
                    </svg>
                  } />
                  <article className="wh-panel wh-panel-wide wh-reference-panel wh-specialist-additional" hidden={!isFormSectionEnabled("Mobility / Surgical Instructions")}>
                    <div className="wh-panel-heading"><span className="wh-heading-icon blue"><FileText size={18} /></span><div><h2>Additional note</h2><p>Notes for the next shift. Do not include patient names.</p></div><SectionClearButton disabled={!canEditForm} onClick={() => clearFormFields(["additional"], "Additional Note")} /></div>
                    <TextAreaField label="Additional handover notes" value={form.additional} onChange={(event) => updateForm("additional", event.target.value)} disabled={!canEditForm} placeholder="Bed number and information needed by the next shift" rows={10} />
                  </article>
                </div>
                <div className="wh-form-navigation"><button className="wh-button secondary" onClick={() => setScreen("briefing")}><ArrowLeft size={17} /> Briefing</button><button className="wh-button primary" onClick={() => setScreen("signoff")}>Ward values &amp; sign-off <ArrowRight size={17} /></button></div>
              </section>
            )}

            {screen === "signoff" && (
              <section className="wh-reference-form wh-signoff-page">
                <div className="wh-signoff-layout">
                  <article className="wh-wecare-panel">
                    <h2>3D Ward</h2><p>We are committed to our <strong>WECARE</strong> values:</p>
                    {[["W", "WELCOMING", "We make people feel welcome."], ["E", "ENGAGING", "We communicate openly."], ["C", "COLLABORATIVE", "We're inclusive and we work together."], ["A", "ACCOUNTABLE", "We take pride in what we do."], ["R", "RESPECTFUL", "We treat everyone with respect."], ["E", "EQUITABLE", "We strive for equity and fairness."]].map(([letter, title, caption]) => <div className="wh-wecare-row" key={`${letter}-${title}`}><b>{letter}</b><span><strong>{title}</strong><small>{caption}</small></span></div>)}
                  </article>
                  <div className="wh-signoff-right">
                    <article className="wh-panel wh-reference-panel wh-signoff-summary">
                      <div className="wh-panel-heading"><h2>Handover Sign-off</h2></div>
                      <p className="wh-signoff-intro">The outgoing and incoming staff members confirm the briefing has been given, and that DNAR, deterioration, safeguarding and controlled drug items were discussed.</p>
                      <div className="wh-signoff-details">
                        <div><strong>Outgoing staff member:</strong><span>{activeRecord?.outgoingNicName || user.name}</span></div>
                        <div><strong>Incoming staff member:</strong><span>{activeRecord?.incomingNicName || (isLocked ? form.incomingSigner : "Pending incoming staff confirmation")}</span></div>
                        <div><strong>Time of handover:</strong><span>{activeRecord?.signedOffAt || activeRecord?.createdAt ? new Date(activeRecord.signedOffAt || activeRecord.createdAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "Not started"}</span></div>
                      </div>
                    </article>
                    <article className="wh-panel wh-reference-panel wh-signoff-checks">
                      <div className="wh-panel-heading"><h2>Checks Before Sign-off</h2><SectionClearButton disabled={!canEditForm} onClick={() => clearFormFields(["checks"], "Checks Before Sign-off")} /></div>
                      <div className="wh-check-list">
                        {signoffChecks.map(({ id, label }) => (
                          <label className={`wh-check-row ${form.checks[id] === true ? "done" : ""}`} key={id}>
                            <input type="checkbox" checked={form.checks[id] === true} disabled={!canEditForm} onChange={(event) => updateForm("checks", { ...form.checks, [id]: event.target.checked })} />
                            <span className="wh-checkbox"><Check size={13} /></span><span>{label}</span>
                            {form.checks[id] === "NA" && <strong className="wh-check-row-na">NA</strong>}
                          </label>
                        ))}
                      </div>
                    </article>
                  </div>
                </div>
                <div className="wh-signoff-actions">
                  <button className="wh-button secondary" onClick={() => setScreen("specialist")}><ArrowLeft size={16} /> Surgical &amp; Specialist</button>
                  <div>
                    <button className="wh-button primary" disabled={!canSignOffHandover || saving} onClick={openSignoffDialog}>{isLocked ? "Handover signed off" : saving ? "Signing off…" : "Sign off & complete handover"}</button>
                    <button className="wh-button secondary" disabled={!isLocked} onClick={() => downloadHandoverPdf(activeRecord)}><Printer size={16} /> Print / Save PDF</button>
                  </div>
                </div>
              </section>
            )}

            {screen === "dashboard" && ["Ward manager", "Admin", "All access", "Super admin"].includes(role) && (
              <section className="wh-live-dashboard">
                <div className="wh-dashboard-metrics">
                  <article className="wh-dashboard-metric green"><span>HANDOVERS TODAY</span><strong>{dashboard?.metrics?.handoversToday || 0} / {expectedHandoverCount}</strong><small>{expectedHandoverCount - (dashboard?.metrics?.handoversToday || 0) > 0 ? `${expectedHandoverCount - (dashboard?.metrics?.handoversToday || 0)} shift${expectedHandoverCount - (dashboard?.metrics?.handoversToday || 0) === 1 ? "" : "s"} pending` : "All shifts recorded"}</small></article>
                  <article className="wh-dashboard-metric blue"><span>DNAR</span><strong>{dashboard?.metrics?.dnar || 0}</strong><small>Across the ward</small></article>
                  <article className="wh-dashboard-metric red"><span>DETERIORATING<br />(NEWS)</span><strong>{dashboard?.metrics?.deteriorating || 0}</strong><small>Beds with open NEWS flags</small></article>
                  <article className="wh-dashboard-metric amber"><span>SAFEGUARDING</span><strong>{dashboard?.metrics?.safeguarding || 0}</strong><small>Open handover flags</small></article>
                  <article className="wh-dashboard-metric blue"><span>OTHER OUTSTANDING MEDS</span><strong>{dashboard?.metrics?.ttaOutstanding || 0}</strong><small>Requires follow-up</small></article>
                  <article className="wh-dashboard-metric red"><span>UNSIGNED<br />HANDOVERS</span><strong>{dashboard?.metrics?.unsigned || 0}</strong><small>Awaiting NIC sign-off</small></article>
                </div>

                <div className="wh-live-dashboard-columns">
                  <div className="wh-live-dashboard-left">
                    <article className="wh-panel wh-dashboard-panel wh-today-panel">
                      <div className="wh-dashboard-panel-title">TODAY&apos;S HANDOVERS BY SHIFT</div>
                      <div className="wh-dashboard-table-scroll">
                        <table className="wh-dashboard-table">
                          <thead><tr><th>SHIFT</th><th>NURSE IN<br />CHARGE</th><th>PTS</th><th>AMBER</th><th>STATUS</th><th>SIGNED OFF BY</th></tr></thead>
                          <tbody>{(dashboard?.shiftRows || []).map((row) => (
                            <tr key={row.id} onClick={() => openRecord(row)} tabIndex={0} onKeyDown={(event) => { if (event.key === "Enter") openRecord(row); }}>
                              <td>{row.shift}{row.signedOffAt && <small>{new Date(row.signedOffAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</small>}</td>
                              <td>{row.nic}</td><td>{row.patients || "—"}</td><td>{row.amber || "—"}</td>
                              <td><span className={`wh-dashboard-status ${row.status === "SIGNED_OFF" ? "signed" : "pending"}`}>{row.status === "SIGNED_OFF" ? "Signed off" : "Pending"}</span></td>
                              <td>{row.signedOffBy ? shortName(row.signedOffBy) : "—"}</td>
                            </tr>
                          ))}</tbody>
                        </table>
                        {!dashboard?.shiftRows?.length && <div className="wh-dashboard-empty">No handovers have been started today.</div>}
                      </div>
                    </article>
                    <article className="wh-panel wh-dashboard-panel wh-completion-panel">
                      <div className="wh-dashboard-panel-title">HANDOVER COMPLETION – LAST 7 DAYS</div>
                      <div className="wh-completion-chart">
                        {(dashboard?.weeklyCompletion || []).map((day) => (
                          <div className="wh-completion-day" key={day.date}>
                            <strong>{day.rate}%</strong>
                            <div className="wh-completion-bar-wrap"><span style={{ height: `${Math.min(day.rate, 100)}%` }} /></div>
                            <small>{day.day}</small>
                          </div>
                        ))}
                      </div>
                    </article>
                    <article className="wh-panel wh-dashboard-panel wh-needs-panel">
                      <div className="wh-dashboard-panel-title">NEEDS ATTENTION</div>
                      {dashboard?.metrics?.unsigned > 0 && <button className="wh-needs-row" onClick={() => setScreen("records")}><span className="wh-needs-tag red">Unsigned</span><span>{dashboard.metrics.unsigned} handover{dashboard.metrics.unsigned === 1 ? "" : "s"} awaiting sign-off</span></button>}
                      {dashboard?.metrics?.ttaOutstanding > 0 && <button className="wh-needs-row" onClick={() => setScreen("records")}><span className="wh-needs-tag amber">TTA</span><span>{dashboard.metrics.ttaOutstanding} other outstanding meds – requires follow-up</span></button>}
                      {dashboard?.metrics?.failedSignIns > 0 && <button className="wh-needs-row" onClick={() => setScreen("audit")}><span className="wh-needs-tag red">Security</span><span>{dashboard.metrics.failedSignIns} failed sign-in attempt{dashboard.metrics.failedSignIns === 1 ? "" : "s"} in the last 7 days</span></button>}
                      {pendingCount > 0 && <button className="wh-needs-row" onClick={() => setScreen("users")}><span className="wh-needs-tag blue">Review</span><span>{pendingCount} access request{pendingCount === 1 ? "" : "s"} awaiting review</span></button>}
                      {!dashboard?.metrics?.unsigned && !dashboard?.metrics?.ttaOutstanding && !dashboard?.metrics?.failedSignIns && !pendingCount && <div className="wh-dashboard-empty">Nothing needs immediate attention.</div>}
                    </article>
                  </div>
                  <div className="wh-live-dashboard-right">
                    <article className="wh-panel wh-dashboard-panel wh-open-flags-panel">
                      <div className="wh-dashboard-panel-title wh-dashboard-panel-title-between"><span>OPEN SAFETY FLAGS</span><small>Bed numbers only</small></div>
                      <div className="wh-dashboard-table-scroll">
                        <table className="wh-dashboard-table">
                          <thead><tr><th>BED</th><th>FLAG</th><th>RAISED IN</th><th>ACTION</th></tr></thead>
                          <tbody>{(dashboard?.flags || []).map((flag, index) => (
                            <tr key={`${flag.recordId}-${flag.flag}-${index}`} onClick={() => openRecord({ id: flag.recordId })} tabIndex={0} onKeyDown={(event) => { if (event.key === "Enter") openRecord({ id: flag.recordId }); }}>
                              <td>{String(flag.bed || "—").replace(/^Bed\\s*/i, "")}</td>
                              <td><span className={`wh-flag-pill ${/news/i.test(flag.flag) ? "red" : /safeguarding/i.test(flag.flag) ? "amber" : "blue"}`}>{flag.flag === "NEWS" ? (String(flag.detail).match(/NEWS\s*\d+/i)?.[0] || "NEWS") : flag.flag}</span></td>
                              <td>{flag.shift} handover</td><td>{dashboardFlagAction(flag.detail)}</td>
                            </tr>
                          ))}</tbody>
                        </table>
                        {!dashboard?.flags?.length && <div className="wh-dashboard-empty">No open safety flags.</div>}
                      </div>
                    </article>
                    <article className="wh-panel wh-dashboard-panel wh-activity-panel">
                      <div className="wh-dashboard-panel-title">RECENT ACTIVITY</div>
                      <div className="wh-dashboard-table-scroll">
                        <table className="wh-dashboard-table">
                          <thead><tr><th>TIME</th><th>USER</th><th>ACTIVITY</th></tr></thead>
                          <tbody>{(dashboard?.recentAudit || []).map((event, index) => (
                            <tr key={`${event.createdAt}-${event.recordId || "activity"}-${index}`}>
                              <td>{new Date(event.createdAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</td>
                              <td>{shortName(event.user)}</td><td>{event.action}{event.recordId ? ` ${event.shift ? `${event.shift} ` : ""}handover` : ""}</td>
                            </tr>
                          ))}</tbody>
                        </table>
                        {!dashboard?.recentAudit?.length && <div className="wh-dashboard-empty">No recent ward activity.</div>}
                      </div>
                    </article>
                  </div>
                </div>
              </section>
            )}

            {screen === "records" && isAdmin && (
              <section className="wh-records-page">
                <form className="wh-record-filterbar" onSubmit={(event) => { event.preventDefault(); setCurrentRecordPage(1); setRecordFilters(recordFiltersDraft); }}>
                  <label><span className="sr-only">Search by date, NIC or reference</span><input value={recordFiltersDraft.search} onChange={(event) => setRecordFiltersDraft((current) => ({ ...current, search: event.target.value }))} placeholder="Search by date, NIC or reference…" /></label>
                  <label><span className="sr-only">Filter by shift</span><select value={recordFiltersDraft.shift} onChange={(event) => setRecordFiltersDraft((current) => ({ ...current, shift: event.target.value }))}><option>All</option>{publishedFormConfig.shifts.map((shift) => <option key={shift.id} value={shift.name}>{shift.name}</option>)}</select></label>
                  <label><span className="sr-only">Filter by status</span><select value={recordFiltersDraft.status} onChange={(event) => setRecordFiltersDraft((current) => ({ ...current, status: event.target.value }))}><option>All</option><option value="SIGNED_OFF">Signed off</option><option value="IN_PROGRESS">Not signed off</option></select></label>
                  <label><span className="sr-only">From date</span><input type="date" value={recordFiltersDraft.from} onChange={(event) => setRecordFiltersDraft((current) => ({ ...current, from: event.target.value }))} /></label>
                  <label><span className="sr-only">To date</span><input type="date" value={recordFiltersDraft.to} onChange={(event) => setRecordFiltersDraft((current) => ({ ...current, to: event.target.value }))} /></label>
                  <button className="wh-button primary compact" type="submit"><Filter size={14} /> Apply filters</button>
                </form>
                {canManageRecords && <div className="wh-records-maintenance-actions">
                  <button className="wh-button danger compact" onClick={() => openHandoverMaintenanceDialog("clear")}>Clear handovers</button>
                  <button className="wh-button secondary compact" onClick={() => openHandoverMaintenanceDialog("restore")}>Restore handovers</button>
                </div>}
                <article className="wh-panel wh-records-panel">
                  <div className="wh-admin-panel-heading"><strong>HANDOVER RECORDS</strong><span>Deleted handovers can be restored</span></div>
                  <div className="wh-table-wrap">
                    <table className="wh-table wh-records-table">
                      <thead><tr><th>DATE</th><th>SHIFT</th><th>NURSE IN CHARGE</th><th>STATUS</th><th>SIGNED OFF BY</th><th>FLAGS</th><th aria-label="Actions" /></tr></thead>
                      <tbody>{filteredRecords.map((record) => (
                        <tr key={record.id}>
                          <td>{record.date}</td><td>{record.shift}</td><td>{record.nic}</td>
                          <td><span className={`wh-record-state ${record.rawStatus === "SIGNED_OFF" ? "signed" : "pending"}`}>{record.rawStatus === "SIGNED_OFF" ? "Signed off" : "Not signed off"}</span></td>
                          <td>{record.rawStatus === "SIGNED_OFF" ? record.signedOffBy : "—"}</td>
                          <td>{record.dnarFlags} DNAR · {record.newsFlags} NEWS</td>
                          <td><div className="wh-record-actions"><button onClick={() => openRecord(record)}>Open</button><button disabled={record.rawStatus !== "SIGNED_OFF"} onClick={() => downloadHandoverPdf(record)} aria-label={`Download PDF for ${record.date} ${record.shift}`}><Printer size={14} /> PDF</button>{canManageRecords && <button className="danger" onClick={() => deleteAdminHandover(record)}>Delete</button>}</div></td>
                        </tr>
                      ))}</tbody>
                    </table>
                    {!filteredRecords.length && <div className="wh-empty">{loadingScreen ? "Loading handover records…" : "No handovers match these filters."}</div>}
                  </div>
                  <footer className="wh-record-pagination">
                    <span>Showing {recordPagination.total ? (currentRecordPage - 1) * recordPagination.pageSize + 1 : 0}–{Math.min(currentRecordPage * recordPagination.pageSize, recordPagination.total)} of {recordPagination.total} records</span>
                    <nav aria-label="Handover record pages">
                      {getPageNumbers(recordPagination.pages, currentRecordPage).map((page, index) => page === "ellipsis"
                        ? <span key={`ellipsis-${index}`} aria-hidden="true">…</span>
                        : <button key={page} className={currentRecordPage === page ? "active" : ""} aria-current={currentRecordPage === page ? "page" : undefined} onClick={() => setCurrentRecordPage(page)}>{page}</button>)}
                      <button aria-label="Next page" disabled={currentRecordPage >= recordPagination.pages} onClick={() => setCurrentRecordPage((page) => page + 1)}>›</button>
                    </nav>
                  </footer>
                </article>
              </section>
            )}

            {screen === "users" && isAdmin && (
              <section className="wh-users-layout">
                <div className="wh-users-main">
                  {["Admin", "All access", "Super admin"].includes(role) && <article className="wh-panel wh-admin-panel wh-users-panel">
                    <div className="wh-admin-panel-heading"><strong>USERS</strong><span>Ward 3D accounts</span></div>
                    <div className="wh-user-filterbar">
                      <label className="wh-user-search"><Search size={15} /><input placeholder="Search staff by name or role…" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
                      <select aria-label="Filter users by role" value={userRoleFilter} onChange={(event) => setUserRoleFilter(event.target.value)}><option>All</option>{["NIC", "Ward staff", "Ward manager", "Admin", "IG auditor", "All access"].map((item) => <option key={item}>{item}</option>)}</select>
                    </div>
                    <div className="wh-table-wrap"><table className="wh-table wh-users-table">
                      <thead><tr><th>NAME</th><th>ROLE</th><th>LAST SIGN-IN</th><th>STATUS</th><th /></tr></thead>
                      <tbody>{filteredUsers.map((wardUser) => (
                        <tr key={wardUser.id}>
                          <td><strong>{wardUser.name}</strong><small className="wh-table-sub">{wardUser.staffNumber || wardUser.email}</small></td>
                          <td>{editingUserId === wardUser.id
                            ? <select aria-label={`Edit role for ${wardUser.name}`} value={editingUserRole} onChange={(event) => setEditingUserRole(event.target.value)}>{["NIC", "Ward staff", "Ward manager", "Admin", "IG auditor"].map((item) => <option key={item}>{item}</option>)}</select>
                            : <span className={`wh-role-pill ${wardUser.role.toLowerCase().replace(/[^a-z]+/g, "-")}`}>{wardUser.role}</span>}</td>
                          <td>{wardUser.lastSignInAt ? formatDateTime(wardUser.lastSignInAt) : "Never"}</td>
                          <td><span className={`wh-record-state ${wardUser.accountStatus === "ACTIVE" ? "signed" : "pending"}`}>{displayStatus(wardUser.accountStatus)}</span></td>
                          <td><div className="wh-user-actions">
                            {editingUserId === wardUser.id
                              ? <><button disabled={wardUser.id === user.id} onClick={() => changeUser(wardUser.id, "role", editingUserRole)}>Save</button><button onClick={() => setEditingUserId(null)}>Cancel</button></>
                              : <button disabled={wardUser.id === user.id || wardUser.role === "All access"} onClick={() => { setEditingUserId(wardUser.id); setEditingUserRole(wardUser.role); }}>Edit</button>}
                            <button className={wardUser.accountStatus === "ACTIVE" ? "danger" : ""} disabled={wardUser.id === user.id} onClick={() => changeUser(wardUser.id, wardUser.accountStatus === "ACTIVE" ? "disable" : "enable")}>{wardUser.accountStatus === "ACTIVE" ? "Disable" : "Enable"}</button>
                          </div></td>
                        </tr>
                      ))}</tbody>
                    </table>{!filteredUsers.length && <div className="wh-empty">{users.length ? "No users match these filters." : "No Ward 3D users are available."}</div>}</div>
                  </article>}
                </div>
                <div className="wh-users-side">
                  <article className="wh-panel wh-admin-panel wh-permissions-card">
                    <div className="wh-admin-panel-heading"><strong>ROLE PERMISSIONS</strong><span>Server-enforced access matrix</span></div>
                    <div className="wh-table-wrap"><table className="wh-table wh-permissions-table">
                      <thead><tr><th>PERMISSION</th>{["NIC", "STAFF", "MGR", "ADMIN", "IG", "ALL ACCESS"].map((item) => <th key={item}>{item}</th>)}</tr></thead>
                      <tbody>{[
                        ["Fill in & sign off handover", [1, 0, 0, 0, 0, 1]],
                        ["View current handover", [1, 1, 1, 0, 0, 1]],
                        ["View past records", [0, 0, 1, 0, 0, 1]],
                        ["Reports", [0, 0, 1, 0, 0, 1]],
                        ["Manage users", [0, 0, 0, 1, 0, 1]],
                        ["Edit form settings", [0, 0, 0, 1, 0, 1]],
                        ["View audit log", [0, 0, 1, 1, 1, 1]],
                        ["See patient notes", [1, 1, 1, 0, 0, 1]],
                      ].map(([label, permissions]) => <tr key={label}><td>{label}</td>{permissions.map((allowed, index) => <td key={`${label}-${index}`}>{allowed ? <Check size={14} aria-label="Allowed" /> : <span aria-label="Not allowed">–</span>}</td>)}</tr>)}</tbody>
                    </table></div>
                  </article>
                  <article className="wh-panel wh-admin-panel wh-requests-panel">
                    <div className="wh-admin-panel-heading"><strong>ACCESS REQUESTS</strong><span>{pendingCount} waiting</span></div>
                    <div className="wh-table-wrap"><table className="wh-table wh-requests-table">
                      <thead><tr><th>REQUEST</th><th>ROLE ASKED</th><th>STATUS</th><th /></tr></thead>
                      <tbody>{accessRequests.map((request) => {
                        const grantedRole = accessRoleOverrides[request.id] || request.requestedRole;
                        return <tr key={request.id}><td>{request.name}<small className="wh-table-sub">{request.email}</small><small className="wh-table-sub">Staff no. {request.staffNumber} · Section {request.wardUnit} · Approver: {request.approverName}</small><small className="wh-table-sub">Requested {formatDateTime(request.requestedAt)}</small></td><td><span className={`wh-role-pill ${request.requestedRole.toLowerCase().replace(/[^a-z]+/g, "-")}`}>{request.requestedRole}</span><select aria-label={`Grant role to ${request.name}`} value={grantedRole} onChange={(event) => setAccessRoleOverrides((current) => ({ ...current, [request.id]: event.target.value }))}><option>Ward staff</option><option>NIC</option><option disabled={role !== "Admin" && role !== "All access"}>Ward manager</option></select></td><td><span className="wh-record-state pending">{request.status}</span></td><td><div className="wh-user-actions"><button className="primary" disabled={role === "Ward manager" && grantedRole === "Ward manager"} onClick={() => decideAccessRequest(request, "APPROVE")}>Approve</button><button className="danger" onClick={() => decideAccessRequest(request, "DECLINE")}>Decline</button></div></td></tr>;
                      })}</tbody>
                    </table>{!accessRequests.length && <div className="wh-empty">No access requests are waiting.</div>}</div>
                  </article>
                </div>
                {newUserDialogOpen && ["Admin", "All access", "Super admin"].includes(role) && <div className="wh-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !savingUser) setNewUserDialogOpen(false); }}>
                  <form className="wh-record-modal wh-add-user-dialog" role="dialog" aria-modal="true" aria-labelledby="wh-add-user-title" onSubmit={createWardUser}>
                    <div className="wh-panel-heading between"><div><p className="wh-eyebrow">WARD 3D · ACCESS CONTROL</p><h2 id="wh-add-user-title">Add user</h2></div><button type="button" className="wh-icon-button" aria-label="Close dialog" disabled={savingUser} onClick={() => setNewUserDialogOpen(false)}><X size={18} /></button></div>
                    <label className="wh-field"><span>Full name</span><input required maxLength={120} value={newUser.name} onChange={(event) => setNewUser((current) => ({ ...current, name: event.target.value }))} /></label>
                    <label className="wh-field"><span>Email address</span><input required type="email" value={newUser.email} onChange={(event) => setNewUser((current) => ({ ...current, email: event.target.value }))} /></label>
                    <label className="wh-field"><span>Staff number</span><input maxLength={40} value={newUser.staffNumber} onChange={(event) => setNewUser((current) => ({ ...current, staffNumber: event.target.value }))} /></label>
                    <label className="wh-field"><span>Role</span><select value={newUser.role} onChange={(event) => setNewUser((current) => ({ ...current, role: event.target.value }))}>{["NIC", "Ward staff", "Ward manager", "Admin", "IG auditor"].map((item) => <option key={item}>{item}</option>)}</select></label>
                    <label className="wh-field"><span>Initial password</span><input required type="password" minLength={12} value={newUser.password} onChange={(event) => setNewUser((current) => ({ ...current, password: event.target.value }))} /><small>At least 12 characters with upper/lower case, a number and a symbol.</small></label>
                    <div className="wh-record-modal-actions"><button type="button" className="wh-button secondary" onClick={() => setNewUserDialogOpen(false)} disabled={savingUser}>Cancel</button><button type="submit" className="wh-button primary" disabled={savingUser}>{savingUser ? "Creating…" : "Create user"}</button></div>
                  </form>
                </div>}
              </section>
            )}

            {screen === "form-settings" && isAdmin && (
              <section className="wh-form-settings-grid">
                <article className="wh-panel wh-admin-panel wh-settings-column wh-concern-settings">
                  <div className="wh-admin-panel-heading"><strong>CLINICAL &amp; SAFEGUARDING</strong><span>Changes apply to future handovers</span></div>
                  <div className="wh-concern-settings-list">{formConfig.concerns.map((concern) => {
                    return <div className="wh-config-concern-row" key={concern.id}>
                      <span className="wh-config-drag" aria-hidden="true">⋮⋮</span>
                      <WardClinicalIcon className="wh-config-concern-code" name={getWardConcernIconName(concern.label)} size={18} />
                      <span className="wh-config-concern-name">{concern.label}</span>
                      <label className="wh-config-switch"><span className="sr-only">Enable {concern.label}</span><input type="checkbox" checked={concern.enabled} onChange={(event) => setFormConfig((current) => ({ ...current, concerns: current.concerns.map((item) => item.id === concern.id ? { ...item, enabled: event.target.checked } : item) }))} /><span /></label>
                      <button className="wh-outline-mini" onClick={() => {
                        const nextLabel = window.prompt("Rename concern", concern.label)?.trim();
                        if (nextLabel) setFormConfig((current) => ({ ...current, concerns: current.concerns.map((item) => item.id === concern.id ? { ...item, label: nextLabel } : item) }));
                      }}>Rename</button>
                    </div>;
                  })}</div>
                  <button className="wh-button primary compact wh-add-config-button" onClick={() => {
                    const label = window.prompt("Name the new clinical or safeguarding concern")?.trim();
                    if (label) setFormConfig((current) => ({ ...current, concerns: [...current.concerns, { id: `concern-${Date.now()}`, label, enabled: true }] }));
                  }}><Plus size={14} /> Add concern</button>
                </article>
                <article className="wh-panel wh-admin-panel wh-settings-column wh-section-settings">
                  <div className="wh-admin-panel-heading"><strong>FORM SECTIONS</strong><span>Switch on / off</span></div>
                  <div className="wh-config-section-list">{formConfig.sections.map((item) => (
                    <label className="wh-config-section-row" key={item.id}>
                      <span>{item.label}</span>
                      <span className="wh-config-switch"><input type="checkbox" checked={item.enabled} onChange={(event) => setFormConfig((current) => ({ ...current, sections: current.sections.map((section) => section.id === item.id ? { ...section, enabled: event.target.checked } : section) }))} /><span /></span>
                    </label>
                  ))}</div>
                  <button className="wh-button primary compact wh-add-config-button" onClick={() => {
                    const label = window.prompt("Name the new handover form section")?.trim();
                    if (label) setFormConfig((current) => ({ ...current, sections: [...current.sections, { id: `section-${Date.now()}`, label, enabled: true }] }));
                  }}><Plus size={14} /> Add section</button>
                  <p className="wh-config-note">Sections switched off are hidden from nurses. Existing handovers keep the form version they were filled in on.</p>
                </article>
                <div className="wh-settings-side">
                  <article className="wh-panel wh-admin-panel wh-dropdown-settings">
                    <div className="wh-admin-panel-heading"><strong>DROPDOWN LISTS</strong></div>
                    <div className="wh-config-shifts">
                      <div className="wh-config-shifts-heading"><strong>Shifts</strong><span>Set each shift name and 24-hour time range</span></div>
                      <div className="wh-config-shift-list">
                        {formConfig.shifts.map((shift, index) => (
                          <div className="wh-config-shift-row" key={shift.id || `${shift.name}-${index}`}>
                            <label><span>Shift name</span><input maxLength={40} value={shift.name} onChange={(event) => updateConfiguredShift(index, "name", event.target.value)} /></label>
                            <label><span>Start time</span><input type="time" step="60" value={shift.startTime} onChange={(event) => updateConfiguredShift(index, "startTime", event.target.value)} /></label>
                            <label><span>End time</span><input type="time" step="60" value={shift.endTime} onChange={(event) => updateConfiguredShift(index, "endTime", event.target.value)} /></label>
                            <button className="wh-outline-mini" type="button" disabled={formConfig.shifts.length <= 1} onClick={() => removeConfiguredShift(index)}>Delete</button>
                          </div>
                        ))}
                      </div>
                      <button className="wh-button secondary compact wh-add-shift-button" type="button" disabled={formConfig.shifts.length >= MAX_WARD_SHIFTS} onClick={addConfiguredShift}><Plus size={14} /> Add shift</button>
                      <p className="wh-config-note">Shift times cannot overlap. Overnight ranges are supported.</p>
                    </div>
                    <div className="wh-config-list-item"><strong>Wards</strong><div className="wh-config-chips">{(formConfig.wards || []).map((ward) => <span key={ward}>{ward}</span>)}{!formConfig.wards?.length && <span>None configured</span>}</div></div>
                    <div className="wh-config-list-item"><strong>NIC list</strong><span>{users.filter((item) => item.role === "NIC" && item.accountStatus === "ACTIVE").length} staff</span><button className="wh-outline-mini" onClick={() => setScreen("users")}>Edit</button></div>
                  </article>
                  <article className="wh-panel wh-admin-panel wh-version-history">
                    <div className="wh-admin-panel-heading"><strong>VERSION HISTORY</strong><span>Published versions</span></div>
                    <div className="wh-version-list">{formConfigHistory.map((entry) => <div key={entry.id}><b>v{entry.version || "—"}{Number(entry.version) === Number(publishedFormConfig.version) ? " (live)" : ""}</b><span>{formatDateTime(entry.changedAt)}</span><small>{entry.by}</small></div>)}{!formConfigHistory.length && <p className="wh-empty">No published changes recorded yet.</p>}</div>
                  </article>
                </div>
              </section>
            )}

            {screen === "reports" && ["Ward manager", "Admin", "All access", "Super admin"].includes(role) && (
              <section className="wh-reports-page">
                <form className="wh-admin-filterbar wh-report-filterbar" onSubmit={(event) => event.preventDefault()}>
                  <label><span className="sr-only">Reporting period</span><select value={reportDays} onChange={(event) => setReportDays(Number(event.target.value))}><option value={7}>Period: Last 7 days</option><option value={30}>Period: Last 30 days</option><option value={90}>Period: Last 90 days</option><option value={365}>Period: Last 12 months</option></select></label>
                  <label><span className="sr-only">Handover shift</span><select value={reportShift} onChange={(event) => setReportShift(event.target.value)}><option value="All">Shift: All</option>{publishedFormConfig.shifts.map((item) => <option key={item.id} value={item.name}>Shift: {item.name}</option>)}</select></label>
                  <label><span className="sr-only">Report concern section</span><select value={reportSection} onChange={(event) => setReportSection(event.target.value)}><option value="All">Section: All</option>{formConfig.concerns.map((item) => <option key={item.id} value={item.label}>{item.label}</option>)}</select></label>
                  <span className="wh-report-filter-spacer" />
                  <button type="button" className="wh-button secondary compact" onClick={exportReportPdf}><Printer size={14} /> Export PDF</button>
                  <button type="button" className="wh-button primary compact" onClick={exportReportExcel}><Download size={14} /> Export Excel</button>
                </form>
                <div className="wh-report-summary-grid">
                  <article className="wh-report-summary-card green"><span>COMPLETION RATE</span><strong>{report?.summary?.completionRate ?? 0}%</strong><small>{report?.summary?.signedOff ?? 0} of {report?.summary?.totalHandovers ?? 0} handovers signed off</small></article>
                  <article className="wh-report-summary-card amber"><span>INCIDENTS (DATIX)</span><strong>{report?.summary?.incidents ?? 0}</strong><small>Last {reportDays} days</small></article>
                  <article className="wh-report-summary-card blue"><span>COMPLAINTS</span><strong>{report?.summary?.complaints ?? 0}</strong><small>Last {reportDays} days</small></article>
                  <article className="wh-report-summary-card blue"><span>AVG. PATIENTS / SHIFT</span><strong>{report?.summary?.averagePatientsPerShift ?? 0}</strong><small>Recorded average · Ward 3D</small></article>
                  <article className="wh-report-summary-card green"><span>OCCUPANCY</span><strong>{report?.summary?.occupancyRate ?? 0}%</strong><small>Based on recorded patient and empty-bed counts</small></article>
                </div>
                <div className="wh-report-chart-grid">
                  <div className="wh-report-left-column">
                    <article className="wh-panel wh-admin-panel wh-report-chart-card">
                      <div className="wh-admin-panel-heading"><strong>MOST FREQUENT CONCERNS</strong><span>Patient identifiers excluded</span></div>
                      <div className="wh-report-category-list">{(report?.concernCounts || []).slice(0, 7).map(({ label, count }) => {
                        const max = Math.max(...(report?.concernCounts || []).map((item) => item.count), 1);
                        return <div className="wh-report-category-row" key={label}><strong>{label}</strong><span><i style={{ width: `${Math.max((count / max) * 100, 4)}%` }} /></span><b>{count}</b></div>;
                      })}{!report?.concernCounts?.length && <div className="wh-empty">{loadingScreen ? "Loading aggregate data…" : "No concern data for this period."}</div>}</div>
                    </article>
                    <article className="wh-panel wh-admin-panel wh-report-chart-card">
                      <div className="wh-admin-panel-heading"><strong>DATIX INCIDENTS BY CATEGORY</strong><span>Last {reportDays} days</span></div>
                      <div className="wh-report-category-list">{(report?.incidentCategories || []).slice(0, 5).map(({ label, count }) => {
                        const max = Math.max(...(report?.incidentCategories || []).map((item) => item.count), 1);
                        return <div className="wh-report-category-row" key={label}><strong>{label}</strong><span><i style={{ width: `${Math.max((count / max) * 100, 4)}%` }} /></span><b>{count}</b></div>;
                      })}{!report?.incidentCategories?.length && <div className="wh-empty">No Datix incident references recorded for this period.</div>}</div>
                    </article>
                  </div>
                  <article className="wh-panel wh-admin-panel wh-report-weekly-card">
                    <div className="wh-admin-panel-heading"><strong>HANDOVER COMPLETION BY WEEK</strong></div>
                    <div className="wh-report-weekly-chart">{(report?.weeklyCompletion || []).map((week) => {
                      const rate = week.total ? Math.round((week.completed / week.total) * 100) : 0;
                      return <div className="wh-report-week-column" key={week.week}><strong>{rate}%</strong><span><i style={{ height: `${Math.max(rate, 2)}%` }} /></span><small>{new Date(`${week.week}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}</small></div>;
                    })}{!report?.weeklyCompletion?.length && <div className="wh-empty">No handover data for this period.</div>}</div>
                  </article>
                </div>
                <p className="wh-privacy-caption"><LockKeyhole size={14} /> Aggregated trends only · no patient-level details are included in reports or exports.</p>
              </section>
            )}

            {screen === "audit" && isAdmin && (
              <section className="wh-audit-page">
                <form className="wh-admin-filterbar wh-audit-filterbar" onSubmit={(event) => { event.preventDefault(); setAuditPage(1); setAuditFilters(auditFiltersDraft); }}>
                  <label className="wh-audit-search"><span className="sr-only">Search audit log</span><input placeholder="Search by user, action or record…" value={auditFiltersDraft.search} onChange={(event) => setAuditFiltersDraft((current) => ({ ...current, search: event.target.value }))} /></label>
                  <label><span className="sr-only">Filter by action</span><select value={auditFiltersDraft.action} onChange={(event) => setAuditFiltersDraft((current) => ({ ...current, action: event.target.value }))}><option value="All">Action: All</option>{auditActions.map((action) => <option key={action} value={action}>{action}</option>)}</select></label>
                  <label><span className="sr-only">Filter by user</span><select value={auditFiltersDraft.user} onChange={(event) => setAuditFiltersDraft((current) => ({ ...current, user: event.target.value }))}><option value="All">User: All</option>{auditUsers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
                  <label><span className="sr-only">Audit period</span><select value={auditFiltersDraft.days} onChange={(event) => setAuditFiltersDraft((current) => ({ ...current, days: Number(event.target.value) }))}><option value={0}>All time</option><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option><option value={365}>Last 12 months</option></select></label>
                  <button type="button" className="wh-button secondary compact" onClick={downloadAuditLog} disabled={role === "IG auditor"}><Download size={14} /> Export log</button>
                </form>
                <article className="wh-panel wh-admin-panel wh-audit-panel">
                  <div className="wh-admin-panel-heading"><strong>AUDIT LOG</strong><span>Read-only · cannot be edited or deleted</span></div>
                  <div className="wh-table-wrap"><table className="wh-table wh-audit-table">
                    <thead><tr><th>TIME</th><th>USER</th><th>ACTION</th><th>RECORD / DETAIL</th><th>DEVICE</th></tr></thead>
                    <tbody>{filteredAudit.map((event) => <tr key={event.id}><td>{new Date(event.createdAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })} {new Date(event.createdAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</td><td>{shortName(event.actorName)}</td><td><span className={`wh-audit-action wh-audit-${event.action.toLowerCase().replace(/[^a-z]+/g, "-")}`}>{event.action}</span></td><td>{event.recordLabel || event.recordId || "—"}</td><td>{event.device || "—"}</td></tr>)}</tbody>
                  </table>{!filteredAudit.length && <div className="wh-empty">No events match these filters.</div>}</div>
                  <footer className="wh-record-pagination"><span>Showing {auditPagination.total ? (auditPage - 1) * auditPagination.pageSize + 1 : 0}–{Math.min(auditPage * auditPagination.pageSize, auditPagination.total)} of {auditPagination.total} events</span><nav aria-label="Audit log pages">{getPageNumbers(auditPagination.pages, auditPage).map((page, index) => page === "ellipsis" ? <span key={`ellipsis-${index}`}>…</span> : <button key={page} className={auditPage === page ? "active" : ""} aria-current={auditPage === page ? "page" : undefined} onClick={() => setAuditPage(page)}>{page}</button>)}<button aria-label="Next page" disabled={auditPage >= auditPagination.pages} onClick={() => setAuditPage((page) => page + 1)}>›</button></nav></footer>
                </article>
              </section>
            )}

            {screen === "retention" && ["Admin", "All access", "Super admin"].includes(role) && (
              <section className="wh-retention-page">
                <article className="wh-panel wh-admin-panel wh-security-settings-card">
                  <div className="wh-admin-panel-heading"><strong>DATA PROTECTION &amp; SECURITY SETTINGS</strong><span>Changes are logged</span></div>
                  <div className="wh-security-settings-body">
                    <div className="wh-security-setting-row"><span><strong>Retention period</strong><small>Handover records are reviewed after the selected period, following Trust policy.</small></span><select aria-label="Retention period" disabled={!["Admin", "All access", "Super admin"].includes(role)} value={retentionSettings.retentionYears} onChange={(event) => setRetentionSettings((current) => ({ ...current, retentionYears: Number(event.target.value) }))}>{[1, 2, 3, 5, 6, 7, 8, 10, 12, 15, 20, 30].map((years) => <option value={years} key={years}>{years} years</option>)}</select></div>
                    <div className="wh-security-setting-row"><span><strong>Auto-lock after inactivity</strong><small>A 60-second warning appears after this idle period, before sign-out.</small></span><select aria-label="Automatic session lock" disabled={!["Admin", "All access", "Super admin"].includes(role)} value={retentionSettings.autoLockMinutes} onChange={(event) => setRetentionSettings((current) => ({ ...current, autoLockMinutes: Number(event.target.value) }))}>{[2, 5, 10, 15, 30, 60].map((minutes) => <option value={minutes} key={minutes}>{minutes} minutes</option>)}</select></div>
                    <div className="wh-security-setting-row policy"><span><strong>Block screenshots / downloads</strong><small>Browser screenshots cannot be blocked here. Signed PDF downloads remain available to authorised users.</small></span><span className="wh-policy-status">Not enforced</span></div>
                    <div className="wh-security-setting-row policy"><span><strong>Exports hide patient identifiers</strong><small>Reports and exports contain aggregate counts only.</small></span><span className="wh-policy-status enabled">Enforced</span></div>
                    <div className="wh-security-setting-row policy"><span><strong>Require incoming NIC sign-off</strong><small>Two-person verification is required by the handover API.</small></span><span className="wh-policy-status enabled">Required</span></div>
                    <div className="wh-security-setting-row policy"><span><strong>Use bed numbers instead of names</strong><small>Clinical notes ask staff to use bed numbers; free text is not automatically screened.</small></span><span className="wh-policy-status">Staff guidance</span></div>
                    <div className="wh-security-setting-row policy"><span><strong>Two-factor sign-in for admins</strong><small>A Trust-approved second factor is not connected.</small></span><span className="wh-policy-status warning">Not configured</span></div>
                    <div className="wh-security-setting-row policy"><span><strong>Daily backup</strong><small>No backup scheduler is configured by this application.</small></span><span className="wh-policy-status">Not configured</span></div>
                    <div className="wh-security-setting-row policy"><span><strong>Email alert for unsigned handovers</strong><small>Email notification delivery is not configured.</small></span><span className="wh-policy-status">Not configured</span></div>
                  </div>
                </article>
                <div className="wh-retention-side">
                  <div className="wh-retention-summary-grid">
                    <article className="wh-panel wh-retention-summary-card"><span>RECORDS STORED</span><strong>{retentionSummary?.recordsStored ?? 0}</strong><small>Current Ward 3D handovers</small></article>
                    <article className="wh-panel wh-retention-summary-card"><span>AUTO-DELETE</span><strong>Off</strong><small>Manual governance review required</small></article>
                  </div>
                  <article className="wh-panel wh-admin-panel wh-review-queue">
                    <div className="wh-admin-panel-heading"><strong>RETENTION REVIEW QUEUE</strong><span>Policy threshold: {retentionSettings.retentionYears} years</span></div>
                    <table className="wh-table"><thead><tr><th>RECORDS BEFORE</th><th>COUNT</th><th>STATUS</th></tr></thead><tbody><tr><td>{retentionSummary?.oldestExpiredDate ? new Date(retentionSummary.oldestExpiredDate).toLocaleDateString("en-GB", { month: "short", year: "numeric" }) : "—"}</td><td>{retentionSummary?.deletionCount ?? 0}</td><td>{retentionSummary?.deletionCount ? "Review required" : "No records due"}</td></tr></tbody></table>
                  </article>
                  <article className="wh-panel wh-admin-panel wh-compliance-card">
                    <div className="wh-admin-panel-heading"><strong>COMPLIANCE</strong></div>
                    {[
                      ["DPIA approval", "Not recorded"],
                      ["IG sign-off", "Not recorded"],
                      ["Clinical safety case (DCB0129 / 0160)", "Not recorded"],
                      ["Data sharing agreement", "Not recorded"],
                      ["Penetration test", "Not recorded"],
                      ["Automated retention deletion", "Not configured"],
                    ].map(([label, status]) => <div className="wh-compliance-row" key={label}><span>{label}</span><span className="wh-policy-status warning">{status}</span></div>)}
                  </article>
                </div>
              </section>
            )}
          </div>
        </section>
      </div>

      {handoverMaintenanceDialog && canManageRecords && (
        <div className="wh-modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !handoverMaintenanceBusy) setHandoverMaintenanceDialog(null);
        }}>
          <form
            className="wh-record-modal wh-handover-maintenance-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="wh-handover-maintenance-title"
            onSubmit={submitHandoverMaintenance}
          >
            <div className="wh-panel-heading between">
              <div>
                <p className="wh-eyebrow">{wardUnit} · HANDOVER RECORDS</p>
                <h2 id="wh-handover-maintenance-title">{handoverMaintenanceDialog.action === "restore" ? "Restore handovers" : "Clear handovers"}</h2>
              </div>
              <button type="button" className="wh-icon-button" aria-label="Close dialog" onClick={() => setHandoverMaintenanceDialog(null)} disabled={handoverMaintenanceBusy}><X size={18} /></button>
            </div>
            <p className="wh-page-description">
              {handoverMaintenanceDialog.action === "restore"
                ? "Restore all cleared handovers or only those with a handover date on or before your chosen date."
                : "Cleared handovers move to the restore bin and can be recovered later. Choose all records or a date cutoff."}
            </p>
            <fieldset className="wh-handover-maintenance-scope">
              <legend>{handoverMaintenanceDialog.action === "restore" ? "Restore scope" : "Clear scope"}</legend>
              <label>
                <input
                  type="radio"
                  name="handoverMaintenanceScope"
                  value="all"
                  checked={handoverMaintenanceDialog.scope === "all"}
                  onChange={() => setHandoverMaintenanceDialog((current) => ({ ...current, scope: "all" }))}
                  disabled={handoverMaintenanceBusy}
                />
                All handovers
              </label>
              <label>
                <input
                  type="radio"
                  name="handoverMaintenanceScope"
                  value="through-date"
                  checked={handoverMaintenanceDialog.scope === "through-date"}
                  onChange={() => setHandoverMaintenanceDialog((current) => ({ ...current, scope: "through-date" }))}
                  disabled={handoverMaintenanceBusy}
                />
                Handovers on or before a date
              </label>
            </fieldset>
            {handoverMaintenanceDialog.scope === "through-date" && (
              <label className="wh-field">
                <span>Through date (inclusive)</span>
                <input
                  type="date"
                  required
                  value={handoverMaintenanceDialog.throughDate}
                  onChange={(event) => setHandoverMaintenanceDialog((current) => ({ ...current, throughDate: event.target.value }))}
                  disabled={handoverMaintenanceBusy}
                />
              </label>
            )}
            <div className="wh-record-modal-actions">
              <button type="button" className="wh-button secondary" onClick={() => setHandoverMaintenanceDialog(null)} disabled={handoverMaintenanceBusy}>Cancel</button>
              <button type="submit" className={`wh-button ${handoverMaintenanceDialog.action === "restore" ? "primary" : "danger"}`} disabled={handoverMaintenanceBusy}>
                {handoverMaintenanceBusy ? "Working…" : handoverMaintenanceDialog.action === "restore" ? "Restore handovers" : "Clear handovers"}
              </button>
            </div>
          </form>
        </div>
      )}

      {confirmationDialog && (
        <div className="wh-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirmationDialog(null); }}>
          <section className="wh-record-modal wh-action-confirmation" role="alertdialog" aria-modal="true" aria-labelledby="wh-action-confirmation-title" aria-describedby="wh-action-confirmation-description">
            <div className="wh-panel-heading">
              <div><p className="wh-eyebrow">WARD 3D · CONFIRM ACTION</p><h2 id="wh-action-confirmation-title">{confirmationDialog.title}</h2></div>
            </div>
            <p id="wh-action-confirmation-description" className="wh-page-description">{confirmationDialog.message}</p>
            <div className={`wh-record-modal-actions ${confirmationDialog.alternativeAction ? "wh-clear-confirmation-actions" : ""}`}>
              <button type="button" className="wh-button secondary" autoFocus onClick={() => setConfirmationDialog(null)}>Cancel</button>
              <button type="button" className={`wh-button ${confirmationDialog.alternativeAction ? "secondary" : "primary"}`} onClick={proceedWithConfirmedAction}>
                {confirmationDialog.confirmLabel || "Yes, proceed"}
              </button>
              {confirmationDialog.alternativeAction && (
                <button type="button" className="wh-button danger" onClick={proceedWithAlternativeAction}>
                  {confirmationDialog.alternativeAction.label}
                </button>
              )}
            </div>
          </section>
        </div>
      )}

      {signoffDialogOpen && (
        <div className="wh-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeSignoffDialog(); }}>
          <form
            className="wh-record-modal wh-signoff-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="wh-signoff-dialog-title"
            onSubmit={(event) => { event.preventDefault(); finishHandover(); }}
          >
            <div className="wh-panel-heading between">
              <div><p className="wh-eyebrow">WARD 3D · HANDOVER RECIPIENT</p><h2 id="wh-signoff-dialog-title">Complete handover</h2></div>
              <button type="button" className="wh-icon-button" aria-label="Close confirmation" onClick={closeSignoffDialog} disabled={saving}><X size={18} /></button>
            </div>
            <p className="wh-page-description">Select the incoming active staff member by name or staff ID. They can start their briefing after signing in with the email linked to that account.</p>
            <div className="wh-signoff-dialog-fields">
              <div className="wh-incoming-nurse-lookup">
                <label className="wh-field">
                  <span className="wh-clinical-field-label">Incoming staff member — name or staff ID</span>
                  <input
                    value={incomingRecipientSearch}
                    onChange={(event) => {
                      setIncomingRecipientSearch(event.target.value);
                      setIncomingRecipientId("");
                    }}
                    disabled={saving}
                    autoComplete="off"
                    aria-autocomplete="list"
                    aria-expanded={incomingRecipientOptions.length > 0}
                    aria-controls={incomingRecipientOptions.length ? "wh-incoming-nurse-options" : undefined}
                    placeholder="Start typing a name or staff ID"
                  />
                </label>
                {incomingRecipientLoading && <p className="wh-incoming-nurse-status" role="status">Searching active ward accounts…</p>}
                {incomingRecipientError && <p className="wh-incoming-nurse-status error" role="alert">{incomingRecipientError}</p>}
                {incomingRecipientOptions.length > 0 && (
                  <div className="wh-incoming-nurse-options" id="wh-incoming-nurse-options" role="listbox" aria-label="Matching staff accounts">
                    {incomingRecipientOptions.map((candidate) => (
                      <button
                        key={candidate.id}
                        type="button"
                        role="option"
                        aria-selected={incomingRecipientId === candidate.id}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => {
                          setIncomingRecipientId(candidate.id);
                          setIncomingRecipientSearch(candidate.staffNumber ? `${candidate.name} - ${candidate.staffNumber}` : candidate.name);
                          setIncomingRecipientOptions([]);
                          setIncomingRecipientError("");
                        }}
                      >
                        {candidate.name} - {candidate.staffNumber}
                      </button>
                    ))}
                  </div>
                )}
                {!incomingRecipientLoading && !incomingRecipientError && incomingRecipientSearch.trim() && !incomingRecipientId && !incomingRecipientOptions.length && (
                  <p className="wh-incoming-nurse-status" role="status">No active staff account matches that search.</p>
                )}
                {incomingRecipientId && <p className="wh-incoming-nurse-status selected" role="status">Recipient selected. Their email will be matched to their account.</p>}
              </div>
            </div>
            <div className="wh-record-modal-actions">
              <button type="button" className="wh-button secondary" onClick={closeSignoffDialog} disabled={saving}>Cancel</button>
              <button type="submit" className="wh-button primary" disabled={saving || !incomingRecipientId}><CheckCircle2 size={16} /> {saving ? "Signing off…" : "Sign off & complete"}</button>
            </div>
          </form>
        </div>
      )}
      {selectedRecord && (
        <div className="wh-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedRecord(null); }}>
          <section className="wh-record-modal" role="dialog" aria-modal="true" aria-labelledby="record-modal-title">
            <div className="wh-record-print-letterhead">
              <span><strong>BARTS HEALTH</strong><small>NHS TRUST · {selectedRecord.wardUnit || wardUnit}</small></span>
              <small>CONFIDENTIAL CLINICAL HANDOVER</small>
            </div>
            <div className="wh-panel-heading between">
              <div>
                <p className="wh-eyebrow">WARD 3D · READ ONLY</p>
                <h2 id="record-modal-title">{new Date(selectedRecord.handoverDate).toLocaleDateString("en-GB")} · {selectedRecord.shift} shift</h2>
                <p>{selectedRecord.nurseInChargeName || "Nurse in charge"} · {displayStatus(selectedRecord.status)}</p>
              </div>
              <button className="wh-icon-button" aria-label="Close record" onClick={() => setSelectedRecord(null)}><X size={18} /></button>
            </div>
            <div className="wh-record-modal-content">
              <div>
                <strong>Nurse in charge</strong><span>{selectedRecord.nurseInChargeName || "—"}</span>
                <strong>Handed over by</strong><span>{selectedRecord.outgoingNicName || selectedRecord.nurseInChargeName || "—"}</span>
                <strong>Handed over to</strong><span>{selectedRecord.incomingNicName || selectedRecord.payload?.incomingSigner || "Pending"}</span>
                <h3 className="wh-record-detail-section">HANDOVER DETAILS</h3>
                {getHandoverDetailSections(selectedRecord.payload).map((section) => (
                  <Fragment key={section.title}>
                    <h3 className="wh-record-detail-section">{section.title}</h3>
                    {section.rows.map(({ label, value }, index) => (
                      <Fragment key={`${label}-${index}`}><strong>{label}</strong><span>{value}</span></Fragment>
                    ))}
                  </Fragment>
                ))}
                <strong>Signed off</strong><span>{selectedRecord.signedOffAt ? formatDateTime(selectedRecord.signedOffAt) : "Not signed off"}</span>
              </div>
            </div>
            <div className="wh-record-modal-actions">
              <button className="wh-button secondary" onClick={() => setSelectedRecord(null)}>Close</button>
              <button className="wh-button secondary" onClick={() => window.print()}><Printer size={16} /> Print form</button>
              {selectedRecord.status === "SIGNED_OFF" && <button className="wh-button primary" onClick={() => downloadHandoverPdf(selectedRecord)}><Download size={16} /> Download signed PDF</button>}
            </div>
          </section>
        </div>
      )}
      <InactivityWarning
        secondsRemaining={inactivitySecondsLeft}
        idleTimeoutMinutes={retentionSettings.autoLockMinutes}
        onStaySignedIn={() => setInactivitySecondsLeft(null)}
      />
      {toast && <div className="wh-toast" role="status"><CheckCircle2 size={18} />{toast}<button onClick={() => setToast("")} aria-label="Dismiss"><X size={15} /></button></div>}
    </main>
  );
}
