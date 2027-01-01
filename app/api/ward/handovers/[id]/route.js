import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getWardOperationalRole, getWardUser, hasWardRole, jsonObject, normalizeWardRole, writeWardAudit } from "@/lib/wardAuth";
import { getMissingConditionalRequiredFields } from "@/lib/wardFormValidation";
import { buildHandoverPdf } from "@/lib/wardPdf";
import { hasAcceptedCoverForHandover } from "@/lib/wardCover";

const handoverReaders = ["NIC", "Ward staff", "Ward manager", "Admin", "IG auditor"];
const canManageHandoverRecords = (user) => hasWardRole(user, ["Ward manager", "Admin"])
  || user?.wardRole === "Super admin"
  || user?.wardRole === "All access";
const signoffCheckIds = [
  "newsPatientsDiscussed",
  "dnarAndPalliativeConfirmed",
  "safeguardingHandedOver",
  "resusTrolleyChecked",
  "controlledDrugsChecked",
  "ttasAndTransportNoted",
];

function markBlankValuesAsNA(value) {
  if (typeof value === "string") return value.trim() ? value : "NA";
  if (Array.isArray(value)) return value.length ? value.map(markBlankValuesAsNA) : "NA";
  if (value && typeof value === "object") {
    const entries = Object.entries(value);
    return entries.length ? Object.fromEntries(entries.map(([key, item]) => [key, markBlankValuesAsNA(item)])) : "NA";
  }
  return value;
}

export async function GET(request, { params }) {
  try {
    const user = await getWardUser(request);
    if (!hasWardRole(user, handoverReaders) && user?.wardRole !== "Super admin") {
      return NextResponse.json({ error: "You do not have permission to view this handover." }, { status: user ? 403 : 401 });
    }
    const canViewAllHandovers = hasWardRole(user, ["NIC", "Ward manager", "Admin"])
      || user?.wardRole === "Super admin";
    const { id } = await params;
    const record = await prisma.wardHandover.findUnique({
      where: { id, wardUnit: user.wardUnit, deletedAt: null },
      select: {
        id: true,
        handoverDate: true,
        shift: true,
        nurseInChargeId: true,
        status: true,
        payload: true,
        formVersion: true,
        outgoingNicId: true,
        incomingNicId: true,
        signedOffAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    const hasCoverAccess = record && record.nurseInChargeId !== user.id
      ? await hasAcceptedCoverForHandover(user.id, user.wardUnit, id)
      : false;
    if (!record || (!canViewAllHandovers && record.nurseInChargeId !== user.id && !hasCoverAccess)) {
      return NextResponse.json({ error: "Handover not found." }, { status: 404 });
    }
    await writeWardAudit({ user, request, action: "Opened", recordId: id });
    return NextResponse.json({ record: { ...record, isAcceptedCover: hasCoverAccess } });
  } catch (error) {
    console.error("Unable to open Ward 3D handover:", error);
    return NextResponse.json({ error: "Unable to open this handover." }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  try {
    const user = await getWardUser(request);
    if (!user) return NextResponse.json({ error: "Sign in with an active ward account to delete a handover." }, { status: 401 });
    const canManageRecords = canManageHandoverRecords(user);
    const { id } = await params;
    const result = await prisma.$transaction(async (transaction) => {
      const record = await transaction.wardHandover.findUnique({
        where: { id, wardUnit: user.wardUnit, deletedAt: null },
        select: { id: true, nurseInChargeId: true, status: true },
      });
      if (!record) return { status: 404, error: "Handover not found." };
      if (canManageRecords) {
        const deleted = await transaction.wardHandover.updateMany({
          where: { id, wardUnit: user.wardUnit, deletedAt: null },
          data: { deletedAt: new Date() },
        });
        if (deleted.count !== 1) return { status: 409, error: "This handover changed before it could be moved to the restore bin. Reload and try again." };
        await transaction.wardAuditEvent.create({
          data: {
            actorUserId: user.id,
            actorEmail: user.email,
            action: "Deleted handover",
            recordId: id,
            wardUnit: user.wardUnit,
            device: request.headers.get("user-agent")?.slice(0, 250) || "Unknown device",
            details: { status: record.status, recoverable: true },
          },
        });
        return { status: 204 };
      }
      if (record.nurseInChargeId !== user.id) return { status: 403, error: "You can only delete a handover that you started." };
      if (record.status !== "IN_PROGRESS") return { status: 409, error: "Only an in-progress handover can be deleted." };
      const deleted = await transaction.wardHandover.updateMany({
        where: { id, wardUnit: user.wardUnit, nurseInChargeId: user.id, status: "IN_PROGRESS", deletedAt: null },
        data: { deletedAt: new Date() },
      });
      if (deleted.count !== 1) return { status: 409, error: "This handover changed before it could be deleted. Reload and try again." };
      await transaction.wardAuditEvent.create({
        data: {
          actorUserId: user.id,
          actorEmail: user.email,
          action: "Deleted in-progress handover",
          recordId: id,
          wardUnit: user.wardUnit,
          device: request.headers.get("user-agent")?.slice(0, 250) || "Unknown device",
          details: { recoverable: true },
        },
      });
      return { status: 204 };
    });
    if (result.status !== 204) return NextResponse.json({ error: result.error }, { status: result.status });
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error("Unable to delete Ward 3D handover:", error);
    return NextResponse.json({ error: "Unable to delete the handover." }, { status: 500 });
  }
}

export async function PATCH(request, { params }) {
  try {
    const user = await getWardUser(request);
    if (!user) return NextResponse.json({ error: "Sign in with an active ward account to edit a handover." }, { status: 401 });
    const { id } = await params;
    const body = await request.json();
    const record = await prisma.wardHandover.findUnique({
      where: { id, wardUnit: user.wardUnit, deletedAt: null },
      select: { id: true, status: true, nurseInChargeId: true, payload: true, updatedAt: true },
    });
    if (!record) return NextResponse.json({ error: "Handover not found." }, { status: 404 });
    const canEditAnyHandover = hasWardRole(user, ["All access"]);
    const hasCoverAccess = record.nurseInChargeId !== user.id && !canEditAnyHandover
      ? await hasAcceptedCoverForHandover(user.id, user.wardUnit, id)
      : false;
    if (record.nurseInChargeId !== user.id && !canEditAnyHandover && !hasCoverAccess) {
      return NextResponse.json({ error: "You can only edit a handover that you started." }, { status: 403 });
    }
    if (record.status !== "IN_PROGRESS") {
      return NextResponse.json({ error: "Signed-off handovers are locked and cannot be edited." }, { status: 409 });
    }
    if (!body.payload || typeof body.payload !== "object" || Array.isArray(body.payload)) {
      return NextResponse.json({ error: "A valid handover payload is required." }, { status: 400 });
    }
    const payload = { ...jsonObject(record.payload), ...jsonObject(body.payload) };
    delete payload.transportName;
    for (const key of ["incomingEmail", "incomingPassword", "outgoingSigner", "outgoingSignerRole", "incomingSigner", "incomingSignerRole", "signedOffAt", "formConfigSnapshot"]) {
      if (key === "incomingEmail" || key === "incomingPassword") {
        delete payload[key];
      } else if (key in jsonObject(record.payload)) {
        payload[key] = record.payload[key];
      } else {
        delete payload[key];
      }
    }
    const saved = await prisma.$transaction(async (transaction) => {
      const updated = await transaction.wardHandover.updateMany({
        where: {
          id,
          wardUnit: user.wardUnit,
          deletedAt: null,
          status: "IN_PROGRESS",
          updatedAt: record.updatedAt,
        },
        data: { payload },
      });
      if (updated.count !== 1) return false;
      await transaction.wardAuditEvent.create({
        data: {
          actorUserId: user.id,
          actorEmail: user.email,
          action: "Edited",
          recordId: id,
          wardUnit: user.wardUnit,
          device: request.headers.get("user-agent")?.slice(0, 250) || "Unknown device",
        },
      });
      return true;
    });
    if (!saved) {
      return NextResponse.json({ error: "This handover was changed or signed off by another session. Reload the record before continuing." }, { status: 409 });
    }
    return NextResponse.json({ record: { id, status: "IN_PROGRESS" } });
  } catch (error) {
    console.error("Unable to save Ward 3D handover:", error);
    return NextResponse.json({ error: "Unable to save the handover." }, { status: 500 });
  }
}

export async function POST(request, { params }) {
  try {
    const user = await getWardUser(request);
    if (!user) return NextResponse.json({ error: "Sign in with an active ward account to sign off a handover." }, { status: 401 });
    const { id } = await params;
    const body = await request.json();
    const incomingUserId = typeof body.incomingUserId === "string" ? body.incomingUserId.trim() : "";
    if (!incomingUserId) {
      return NextResponse.json({ error: "Select the incoming staff member by full name or staff ID." }, { status: 400 });
    }
    const record = await prisma.wardHandover.findUnique({ where: { id, wardUnit: user.wardUnit, deletedAt: null } });
    if (!record) return NextResponse.json({ error: "Handover not found." }, { status: 404 });
    const canEditAnyHandover = hasWardRole(user, ["All access"]);
    const hasCoverAccess = record.nurseInChargeId !== user.id && !canEditAnyHandover
      ? await hasAcceptedCoverForHandover(user.id, user.wardUnit, id)
      : false;
    const starter = record.nurseInChargeId !== user.id && !canEditAnyHandover
      ? await prisma.user.findFirst({ where: { id: record.nurseInChargeId, wardUnit: user.wardUnit }, select: { role: true, staffRole: true } })
      : null;
    const starterRole = normalizeWardRole(starter?.staffRole) || normalizeWardRole(starter?.role);
    const canSignOffWardStaffHandover = getWardOperationalRole(user) === "NIC" && starterRole === "Ward staff";
    const canSignOffAsCover = hasCoverAccess && getWardOperationalRole(user) === "NIC";
    if (record.nurseInChargeId !== user.id && !canEditAnyHandover && !canSignOffWardStaffHandover && !canSignOffAsCover) {
      return NextResponse.json({ error: "Only the handover starter, an authorised NIC for a Ward staff handover, an accepted cover NIC, or All access can sign it off." }, { status: 403 });
    }
    if (record.status !== "IN_PROGRESS") {
      return NextResponse.json({ error: "This handover has already been signed off and locked." }, { status: 409 });
    }
    const missingFields = getMissingConditionalRequiredFields(jsonObject(record.payload));
    if (missingFields.length) {
      return NextResponse.json({
        error: `Complete required fields before sign-off: ${missingFields.map((field) => field.label).join(", ")}.`,
      }, { status: 400 });
    }

    const incoming = await prisma.user.findFirst({
      where: { id: incomingUserId, wardUnit: user.wardUnit },
      select: { id: true, name: true, email: true, staffNumber: true, staffRole: true, role: true, accountStatus: true },
    });
    const incomingRole = normalizeWardRole(incoming?.staffRole) || normalizeWardRole(incoming?.role);
    if (!incoming || incoming.accountStatus !== "ACTIVE" || !incomingRole) {
      return NextResponse.json({ error: "The selected incoming staff account is no longer active. Choose another account." }, { status: 400 });
    }
    if (incoming.id === user.id) {
      return NextResponse.json({ error: "Choose a different staff member to receive this handover." }, { status: 400 });
    }

    const updated = await prisma.$transaction(async (transaction) => {
      const current = await transaction.wardHandover.findUnique({ where: { id, wardUnit: user.wardUnit, deletedAt: null } });
      if (!current || current.status !== "IN_PROGRESS" || (!canEditAnyHandover && !canSignOffWardStaffHandover && !canSignOffAsCover && current.nurseInChargeId !== user.id)) return { conflict: true };
      const payload = jsonObject(current.payload);
      const checks = jsonObject(payload.checks);
      const normalizedChecks = Object.fromEntries(signoffCheckIds.map((check) => [check, checks[check] === true ? true : "NA"]));

      const signedOffAt = new Date();
      const signedPayload = {
        ...markBlankValuesAsNA(payload),
        checks: normalizedChecks,
        outgoingSigner: user.name,
        outgoingSignerRole: getWardOperationalRole(user),
        incomingSigner: incoming.name,
        incomingSignerRole: incomingRole,
        signedOffAt: signedOffAt.toISOString(),
      };
      const pdfRecord = { ...current, payload: signedPayload, status: "SIGNED_OFF", signedOffAt };
      const pdfData = buildHandoverPdf(pdfRecord);
      const saved = await transaction.wardHandover.updateMany({
        where: {
          id,
          wardUnit: user.wardUnit,
          deletedAt: null,
          ...(!canEditAnyHandover && !canSignOffWardStaffHandover && !canSignOffAsCover ? { nurseInChargeId: user.id } : {}),
          status: "IN_PROGRESS",
          updatedAt: current.updatedAt,
        },
        data: {
          status: "SIGNED_OFF",
          payload: signedPayload,
          outgoingNicId: user.id,
          incomingNicId: incoming.id,
          signedOffAt,
          pdfData,
          pdfGeneratedAt: signedOffAt,
        },
      });
      if (saved.count !== 1) return { conflict: true };
      const savedRecord = await transaction.wardHandover.findUnique({
        where: { id, wardUnit: user.wardUnit, deletedAt: null },
        select: { id: true, status: true, signedOffAt: true, outgoingNicId: true, incomingNicId: true, payload: true },
      });
      await transaction.wardAuditEvent.create({
        data: {
          actorUserId: user.id,
          actorEmail: user.email,
          action: "Signed off",
          recordId: id,
          wardUnit: user.wardUnit,
          device: request.headers.get("user-agent")?.slice(0, 250) || "Unknown device",
          details: { incomingNicId: incoming.id, pdfGenerated: true },
        },
      });
      return { record: savedRecord };
    });
    if (updated.conflict) {
      return NextResponse.json({ error: "This handover was changed or signed off by another session. Reload the record before continuing." }, { status: 409 });
    }
    return NextResponse.json({
      record: {
        ...updated.record,
        outgoingNicName: user.name,
        incomingNicName: incoming.name,
      },
      message: "Handover signed off and locked. Authorized nurses can start their own handovers for the same date and shift.",
    });
  } catch (error) {
    console.error("Unable to sign off Ward 3D handover:", error);
    return NextResponse.json({ error: "Unable to complete sign-off." }, { status: 500 });
  }
}
