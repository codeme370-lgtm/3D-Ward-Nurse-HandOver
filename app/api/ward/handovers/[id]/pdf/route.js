import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getWardUser, hasWardRole, writeWardAudit } from "@/lib/wardAuth";
import { buildHandoverPdf, HANDOVER_PDF_LAYOUT_MARKER } from "@/lib/wardPdf";
import { hasAcceptedCoverForHandover } from "@/lib/wardCover";

export async function GET(request, { params }) {
  try {
    const user = await getWardUser(request);
    if (!user) {
      return NextResponse.json({ error: "You do not have permission to access handover PDFs." }, { status: user ? 403 : 401 });
    }
    const { id } = await params;
    const canViewAllHandovers = hasWardRole(user, ["NIC", "Ward manager", "Admin"])
      || user.wardRole === "Super admin";
    const record = await prisma.wardHandover.findUnique({
      where: { id, wardUnit: user.wardUnit, deletedAt: null },
    });
    const hasCoverAccess = record && !canViewAllHandovers && record.nurseInChargeId !== user.id
      ? await hasAcceptedCoverForHandover(user.id, user.wardUnit, id)
      : false;
    if (!record || (!canViewAllHandovers && record.nurseInChargeId !== user.id && !hasCoverAccess)) {
      return NextResponse.json({ error: "Handover not found." }, { status: 404 });
    }
    if (record.status !== "SIGNED_OFF") {
      return NextResponse.json({ error: "A PDF is available only after the handover is signed off." }, { status: 409 });
    }

    let pdfData = record.pdfData;
    const hasCurrentLayout = pdfData
      && Buffer.from(pdfData).includes(Buffer.from(HANDOVER_PDF_LAYOUT_MARKER));
    if (!hasCurrentLayout) {
      pdfData = buildHandoverPdf(record);
      await prisma.wardHandover.update({
        where: { id, wardUnit: user.wardUnit, deletedAt: null },
        data: { pdfData, pdfGeneratedAt: new Date() },
      });
    }
    await writeWardAudit({ user, request, action: "Printed", recordId: id });

    return new Response(pdfData, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="ward-${record.wardUnit.toLowerCase()}-handover-${record.handoverDate.toISOString().slice(0, 10)}-${record.shift.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("Unable to generate Ward 3D handover PDF:", error);
    return NextResponse.json({ error: "Unable to generate the handover PDF." }, { status: 500 });
  }
}
