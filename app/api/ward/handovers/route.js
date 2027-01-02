import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getWardOperationalRole, getWardUser, hasWardRole, normalizeWardRole, parseHandoverDate, writeWardAudit } from "@/lib/wardAuth";
import { DEFAULT_WARD_FORM, ensureWardFormSection, getWardConfiguration } from "@/lib/wardDefaults";
import { normalizeWardShifts } from "@/lib/wardShifts";
import { getAcceptedCoverHandoverIds } from "@/lib/wardCover";

const readRoles = ["NIC", "Ward staff", "Ward manager", "Admin", "IG auditor"];

function canManageHandoverRecords(user) {
  return hasWardRole(user, ["Ward manager", "Admin"])
    || user?.wardRole === "Super admin"
    || user?.wardRole === "All access";
}

function getDateFromSearch(value) {
  const iso = parseHandoverDate(value);
  if (iso) return iso;
  const match = value.match(/^(\d{1,2})[\s/-]+([a-z]{3,9}|\d{1,2})[\s/-]+(\d{4})$/i);
  if (!match) return null;
  const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const monthText = match[2].toLowerCase();
  const monthIndex = /^\d{1,2}$/.test(monthText)
    ? Number(monthText) - 1
    : months.findIndex((month) => month.startsWith(monthText.slice(0, 3)));
  if (monthIndex < 0 || monthIndex > 11) return null;
  const day = match[1].padStart(2, "0");
  const month = String(monthIndex + 1).padStart(2, "0");
  return parseHandoverDate(`${match[3]}-${month}-${day}`);
}

export async function GET(request) {
  try {
    const user = await getWardUser(request);
    if (!hasWardRole(user, readRoles) && user?.wardRole !== "Super admin") {
      return NextResponse.json({ error: "You do not have permission to view handover records." }, { status: user ? 403 : 401 });
    }
    const canViewAllHandovers = hasWardRole(user, ["NIC", "Ward manager", "Admin"])
      || user?.wardRole === "Super admin";

    const search = new URL(request.url).searchParams;
    const id = search.get("id");
    const date = search.get("date") ? parseHandoverDate(search.get("date")) : null;
    const from = search.get("from") ? parseHandoverDate(search.get("from")) : null;
    const to = search.get("to") ? parseHandoverDate(search.get("to")) : null;
    if ((search.get("date") && !date) || (search.get("from") && !from) || (search.get("to") && !to)) {
      return NextResponse.json({ error: "Use valid YYYY-MM-DD dates for the date range." }, { status: 400 });
    }
    if (date && (from || to)) {
      return NextResponse.json({ error: "Use either an exact date or a date range, not both." }, { status: 400 });
    }
    if (from && to && from > to) {
      return NextResponse.json({ error: "The start date must be on or before the end date." }, { status: 400 });
    }
    const searchText = search.get("search")?.trim().slice(0, 120) || "";
    const searchDate = searchText ? getDateFromSearch(searchText) : null;
    const matchedUsers = searchText
      ? await prisma.user.findMany({
          where: { wardUnit: user.wardUnit, name: { contains: searchText, mode: "insensitive" } },
          select: { id: true },
          take: 250,
        })
      : [];
    const restrictToMine = !canViewAllHandovers || search.get("mine") === "true";
    const coveredHandoverIds = await getAcceptedCoverHandoverIds(user.id, user.wardUnit);
    const coveredHandoverIdSet = new Set(coveredHandoverIds);
    const accessFilter = {
      OR: [
        { nurseInChargeId: user.id },
        { id: { in: coveredHandoverIds } },
      ],
    };
    const additionalFilters = [];
    if (restrictToMine) additionalFilters.push(accessFilter);
    if (searchText) {
      additionalFilters.push({
        OR: [
          { id: { contains: searchText, mode: "insensitive" } },
          ...(matchedUsers.length ? [{ nurseInChargeId: { in: matchedUsers.map((item) => item.id) } }] : []),
          ...(searchDate ? [{ handoverDate: searchDate }] : []),
        ],
      });
    }
    const where = id
      ? {
          id,
          wardUnit: user.wardUnit,
          deletedAt: null,
          ...(restrictToMine ? accessFilter : {}),
        }
      : {
          wardUnit: user.wardUnit,
          deletedAt: null,
          ...(date ? { handoverDate: date } : from || to ? {
            handoverDate: {
              ...(from ? { gte: from } : {}),
              ...(to ? { lte: to } : {}),
            },
          } : {}),
          ...(search.get("shift") && search.get("shift") !== "All" ? { shift: search.get("shift") } : {}),
          ...(search.get("status") && search.get("status") !== "All" ? { status: search.get("status") } : {}),
          ...(additionalFilters.length ? { AND: additionalFilters } : {}),
        };
    const limit = Math.min(Math.max(Number(search.get("limit")) || 100, 1), 250);
    const page = Math.max(Number.parseInt(search.get("page") || "1", 10) || 1, 1);
    const [total, records] = await Promise.all([
      prisma.wardHandover.count({ where }),
      prisma.wardHandover.findMany({
      where,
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
      orderBy: [{ handoverDate: "desc" }, { shift: "asc" }, { createdAt: "desc" }, { id: "desc" }],
      ...(id ? {} : { skip: (page - 1) * limit, take: limit }),
    })]);

    const userIds = [...new Set(records.flatMap((record) => [record.nurseInChargeId, record.outgoingNicId, record.incomingNicId].filter(Boolean)))];
    const wardUsers = userIds.length
      ? await prisma.user.findMany({ where: { id: { in: userIds }, wardUnit: user.wardUnit }, select: { id: true, name: true, role: true, staffRole: true } })
      : [];
    const names = new Map(wardUsers.map((wardUser) => [wardUser.id, wardUser.name]));
    const roles = new Map(wardUsers.map((wardUser) => [wardUser.id, normalizeWardRole(wardUser.staffRole) || normalizeWardRole(wardUser.role)]));
    const recordsWithNames = records.map((record) => ({
      ...record,
      isAcceptedCover: coveredHandoverIdSet.has(record.id),
      nurseInChargeName: names.get(record.nurseInChargeId) || "Unknown",
      nurseInChargeRole: roles.get(record.nurseInChargeId) || null,
      outgoingNicName: record.outgoingNicId ? names.get(record.outgoingNicId) || "Unknown" : null,
      incomingNicName: record.incomingNicId ? names.get(record.incomingNicId) || "Unknown" : null,
    }));

    if (id && records[0]) {
      await writeWardAudit({ user, request, action: "Opened", recordId: id });
      return NextResponse.json({ record: recordsWithNames[0] });
    }
    await writeWardAudit({
      user,
      request,
      action: "Viewed handover records",
      details: { page, pageSize: limit, total, date: date?.toISOString().slice(0, 10) || null },
    });
    return NextResponse.json({
      records: recordsWithNames,
      pagination: { page, pageSize: limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    console.error("Unable to load Ward 3D handovers:", error);
    return NextResponse.json({ error: "Unable to load handover records." }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    const user = await getWardUser(request);
    if (!canManageHandoverRecords(user)) {
      return NextResponse.json({ error: "Only an authorised ward manager, admin, All access or Super Admin can clear handovers." }, { status: user ? 403 : 401 });
    }

    const body = await request.json();
    const scope = body.scope;
    const throughDate = scope === "through-date" ? parseHandoverDate(body.throughDate) : null;
    if (!["all", "through-date"].includes(scope) || (scope === "through-date" && !throughDate)) {
      return NextResponse.json({ error: "Choose all handovers or provide a valid date through which to clear." }, { status: 400 });
    }

    const result = await prisma.$transaction(async (transaction) => {
      const deletedAt = new Date();
      const cleared = await transaction.wardHandover.updateMany({
        where: {
          wardUnit: user.wardUnit,
          deletedAt: null,
          ...(throughDate ? { handoverDate: { lte: throughDate } } : {}),
        },
        data: { deletedAt },
      });
      await transaction.wardAuditEvent.create({
        data: {
          actorUserId: user.id,
          actorEmail: user.email,
          action: "Cleared handovers",
          wardUnit: user.wardUnit,
          device: request.headers.get("user-agent")?.slice(0, 250) || "Unknown device",
          details: { scope, throughDate: throughDate?.toISOString().slice(0, 10) || null, count: cleared.count },
        },
      });
      return cleared.count;
    });
    return NextResponse.json({ count: result, message: `${result} handover${result === 1 ? "" : "s"} moved to the restore bin.` });
  } catch (error) {
    console.error("Unable to clear Ward 3D handovers:", error);
    return NextResponse.json({ error: "Unable to clear handovers." }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    const user = await getWardUser(request);
    if (!canManageHandoverRecords(user)) {
      return NextResponse.json({ error: "Only an authorised ward manager, admin, All access or Super Admin can restore handovers." }, { status: user ? 403 : 401 });
    }

    const body = await request.json();
    const scope = body.scope;
    const throughDate = scope === "through-date" ? parseHandoverDate(body.throughDate) : null;
    if (body.action !== "restore" || !["all", "through-date"].includes(scope) || (scope === "through-date" && !throughDate)) {
      return NextResponse.json({ error: "Choose all handovers or provide a valid date through which to restore." }, { status: 400 });
    }

    const result = await prisma.$transaction(async (transaction) => {
      const restored = await transaction.wardHandover.updateMany({
        where: {
          wardUnit: user.wardUnit,
          deletedAt: { not: null },
          ...(throughDate ? { handoverDate: { lte: throughDate } } : {}),
        },
        data: { deletedAt: null },
      });
      await transaction.wardAuditEvent.create({
        data: {
          actorUserId: user.id,
          actorEmail: user.email,
          action: "Restored handovers",
          wardUnit: user.wardUnit,
          device: request.headers.get("user-agent")?.slice(0, 250) || "Unknown device",
          details: { scope, throughDate: throughDate?.toISOString().slice(0, 10) || null, count: restored.count },
        },
      });
      return restored.count;
    });
    return NextResponse.json({ count: result, message: `${result} handover${result === 1 ? "" : "s"} restored.` });
  } catch (error) {
    console.error("Unable to restore Ward 3D handovers:", error);
    return NextResponse.json({ error: "Unable to restore handovers." }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const user = await getWardUser(request);
    if (!user) return NextResponse.json({ error: "Sign in with an active ward account to start a handover." }, { status: 401 });

    const body = await request.json();
    const handoverDate = parseHandoverDate(body.date);
    const shift = typeof body.shift === "string" ? body.shift.trim() : "";
    const formConfig = await getWardConfiguration(prisma, "handover-form", DEFAULT_WARD_FORM, user.wardUnit);
    const configuredShifts = normalizeWardShifts(formConfig.value?.shifts);
    if (!handoverDate || !configuredShifts.some((configuredShift) => configuredShift.name === shift)) {
      return NextResponse.json({ error: "Select a valid handover date and shift." }, { status: 400 });
    }

    const initialPayload = {
      date: body.date,
      shift,
      nic: user.name,
      vascularDetails: { cvc: "", picc: "", note: "" },
    };

    const result = await prisma.$transaction(async (transaction) => {
      const current = await transaction.wardHandover.findFirst({
        where: { handoverDate, shift, nurseInChargeId: user.id, wardUnit: user.wardUnit, status: "IN_PROGRESS", deletedAt: null },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      });
      if (current) {
        await transaction.wardAuditEvent.create({
          data: {
            actorUserId: user.id,
            actorEmail: user.email,
            wardUnit: user.wardUnit,
            action: "Opened",
            recordId: current.id,
            device: request.headers.get("user-agent")?.slice(0, 250) || "Unknown device",
          },
        });
        return { record: current, resumed: true };
      }
      const created = await transaction.wardHandover.create({
        data: {
          handoverDate,
          shift,
          nurseInChargeId: user.id,
          wardUnit: user.wardUnit,
          payload: { ...initialPayload, formConfigSnapshot: ensureWardFormSection({ ...formConfig.value, shifts: configuredShifts }, "Vascular Access") },
          formVersion: String(formConfig.version),
        },
        select: {
          id: true,
          handoverDate: true,
          shift: true,
          nurseInChargeId: true,
          status: true,
          payload: true,
          formVersion: true,
          createdAt: true,
        },
      });
      await transaction.wardAuditEvent.create({
        data: {
          actorUserId: user.id,
          actorEmail: user.email,
          wardUnit: user.wardUnit,
          action: "Opened",
          recordId: created.id,
          device: request.headers.get("user-agent")?.slice(0, 250) || "Unknown device",
        },
      });
      return { record: created, resumed: false };
    });
    const nurseInChargeRole = getWardOperationalRole(user);
    return NextResponse.json(
      { record: { ...result.record, nurseInChargeRole }, resumed: result.resumed },
      { status: result.resumed ? 200 : 201 },
    );
  } catch (error) {
    if (error?.code === "P2002") {
      return NextResponse.json({
        error: "A new handover could not be created because the database still enforces the previous one-handover-per-date-and-shift limit. Ask an administrator to review and apply the required handover database migration.",
      }, { status: 409 });
    }
    if (error?.code === "P2034") {
      return NextResponse.json({ error: "This handover was started at the same time in another session. Retry the request." }, { status: 409 });
    }
    console.error("Unable to start Ward 3D handover:", error);
    return NextResponse.json({ error: "Unable to start a new handover." }, { status: 500 });
  }
}
