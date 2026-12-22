const pageWidth = 595;
const pageHeight = 842;
const pageMargin = 38;
const contentWidth = pageWidth - pageMargin * 2;
const contentBottom = 790;

const pdfColors = {
  navy: "#172443",
  red: "#B4232A",
  ink: "#1C2D44",
  muted: "#63738A",
  border: "#D8E0EA",
  pale: "#F1F5F9",
  white: "#FFFFFF",
};

export const HANDOVER_PDF_LAYOUT_MARKER = "%WARD3D-HANDOVER-V3";

function printableText(value) {
  return String(value)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[·•]/g, " - ")
    .replace(/[–—]/g, "-")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function wrapLine(value, width = 88) {
  const words = String(value).split(/\s+/);
  const lines = [];
  let line = "";
  for (const word of words) {
    if (line && `${line} ${word}`.length > width) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function pdfStream(lines) {
  const commands = ["BT", "/F1 10 Tf", "48 790 Td", "14 TL"];
  for (const line of lines) commands.push(`(${printableText(line)}) Tj`, "T*");
  commands.push("ET");
  return commands.join("\n");
}

export function buildTextPdf(textLines) {
  const lines = textLines.flatMap((line) => (line ? wrapLine(line) : [""]));
  const pageLines = [];
  for (let index = 0; index < lines.length; index += 50) pageLines.push(lines.slice(index, index + 50));
  if (pageLines.length === 0) pageLines.push(["Ward 3D report"]);

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${pageLines.map((_, index) => `${4 + index * 2} 0 R`).join(" ")}] /Count ${pageLines.length} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];

  for (let index = 0; index < pageLines.length; index += 1) {
    const pageObject = 4 + index * 2;
    const streamObject = pageObject + 1;
    const stream = pdfStream(pageLines[index]);
    objects.push(`<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 3 0 R >> >> /MediaBox [0 0 595 842] /Contents ${streamObject} 0 R >>`);
    objects.push(`<< /Length ${Buffer.byteLength(stream, "ascii")} >>\nstream\n${stream}\nendstream`);
  }

  let output = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(output, "ascii"));
    output += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(output, "ascii");
  output += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) output += `${String(offset).padStart(10, "0")} 00000 n \n`;
  output += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(output, "ascii");
}

export function buildHandoverPdf(record) {
  const payload = record.payload && typeof record.payload === "object" ? record.payload : {};
  const checks = payload.checks && typeof payload.checks === "object" ? payload.checks : {};
  const sections = [
    {
      title: "PATIENT & STAFFING OVERVIEW",
      fields: [
        ["totalDsuPatients", "Total DSU Patients"], ["expected3FPatients", "Expected 3F Patients"],
        ["expected3DPatients", "Expected 3D Patients"],
        ["patients", "Patients on ward"], ["emptyBeds", "Empty beds"],
        ["amber", "Amber Patients"], ["queryDischarge", "Query Discharge"], ["confirmDischarge", "Confirm Discharge"],
        ["staffing", "Staffing / skill mix concerns"],
      ],
    },
    { title: "NEWS SCORE / DETERIORATING & PATIENT REQUIRING ATTENTION", fields: [["news", "Bed number, NEWS score and action"]] },
    {
      title: "CLINICAL & SAFEGUARDING CONCERNS",
      fields: [["concerns", "Active concerns"], ["clinicalConcerns", "Clinical concerns"]],
    },
    {
      title: "EQUIPMENT & SAFETY CHECKS",
      fields: [
        ["equipmentUsed", "Resuscitation trolley used"], ["equipmentChecked", "Trolley checked and sealed"],
        ["equipmentNotes", "Equipment issue / location"], ["checksFrequency", "Checks frequency"],
      ],
    },
    {
      title: "APPOINTMENTS & TRANSPORT",
      fields: [
        ["appointments", "Internal appointment"], ["appointmentNote", "Internal appointment note"],
        ["externalAppointments", "External appointment"], ["externalAppointmentNote", "External appointment note"],
        ["transport", "Transport required"], ["transportReference", "Transport reference"],
        ["escorts", "Escorts required"], ["escortCategories", "Escort categories"], ["transportDetails", "Transport details"],
      ],
    },
    { title: "MOBILITY & SURGICAL INSTRUCTIONS", fields: [["mobility", "Mobility"], ["mobilityDetails", "Mobility details"]] },
    { title: "PRE & POST SURGERY", fields: [["surgicalDetails", "Surgical instructions"]] },
    { title: "LABS & INFUSION", fields: [["labDetails", "Laboratory and infusion details"]] },
    { title: "GOVERNANCE & SAFETY", fields: [["governanceDetails", "Governance details"]] },
    { title: "EXTERNAL FEED", fields: [["feedDetails", "External feed details"]] },
    { title: "VASCULAR ACCESS", fields: [["vascularDetails", "Vascular access details"]] },
    {
      title: "MEDICATIONS & CD AND SCHEDULES 3",
      fields: [["medicationDetails", "Medication details"], ["tta", "TTAs outstanding"], ["specificInstructions", "Specific instructions"]],
    },
    {
      title: "ADDITIONAL HANDOVER NOTES",
      fields: [["flap", "Flap"], ["additional", "Additional notes"]],
    },
  ];
  const usedKeys = new Set([
    "date", "shift", "nic", "checks", "formConfigSnapshot", "concernNotes",
    "incomingEmail", "incomingPassword", "outgoingSigner", "outgoingSignerRole",
    "incomingSigner", "incomingSignerRole", "signedOffAt", "incomingNotes",
    ...sections.flatMap((section) => section.fields.map(([key]) => key)),
  ]);
  const rowsForValue = (value, label, rows) => {
    if (value === null || value === undefined || value === "") return;
    if (typeof value === "boolean" || typeof value === "number" || typeof value === "string") {
      rows.push({ label, value: typeof value === "boolean" ? (value ? "Yes" : "No") : String(value) });
      return;
    }
    if (Array.isArray(value)) {
      if (value.length) rows.push({ label, value: value.map((item) => String(item)).join(", ") });
      return;
    }
    if (typeof value === "object") {
      Object.entries(value).forEach(([key, item]) => {
        if (item === null || item === undefined || item === "") return;
        const fieldLabel = ({
          emergencyTheatre: "Awaiting Theatre",
          hospitalTransport: "Transport Discharge",
          cdSchedule3: "Patients CD and Schedules 3",
          tciName: "TCI Name",
          tciMrn: "TCI MRN",
        })[key] || key.replace(/([A-Z])/g, " $1").replace(/^./, (letter) => letter.toUpperCase());
        rowsForValue(item, `${label} - ${fieldLabel}`, rows);
      });
    }
  };
  const dataSections = sections.map((section) => {
    const rows = [];
    section.fields.forEach(([key, label]) => {
      if (key === "concerns") {
        Object.entries(payload.concerns || {}).forEach(([concern, entry]) => {
          if (entry !== true && entry?.enabled !== true) return;
          const note = typeof entry === "object" && entry
            ? entry.note || entry.action || payload.concernNotes?.[concern]
            : payload.concernNotes?.[concern];
          rows.push({ label: concern, value: note || "Flagged" });
        });
        return;
      }
      rowsForValue(payload[key], label, rows);
    });
    return { title: section.title, rows };
  }).filter((section) => section.rows.length);
  const otherRows = [];
  Object.entries(payload).forEach(([key, value]) => {
    if (usedKeys.has(key)) return;
    const label = key.replace(/([A-Z])/g, " $1").replace(/^./, (letter) => letter.toUpperCase());
    rowsForValue(value, label, otherRows);
  });
  if (otherRows.length) dataSections.push({ title: "OTHER HANDOVER DETAILS", rows: otherRows });

  const date = new Date(record.handoverDate);
  const dateLabel = Number.isNaN(date.getTime()) ? "Not recorded" : date.toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric", timeZone: "UTC" });
  const signedOffAt = record.signedOffAt ? new Date(record.signedOffAt) : null;
  const signedOffLabel = signedOffAt && !Number.isNaN(signedOffAt.getTime())
    ? signedOffAt.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })
    : "Not recorded";
  const checkLabels = {
    newsPatientsDiscussed: "NEWS patients discussed",
    dnarAndPalliativeConfirmed: "DNAR and palliative patients confirmed",
    safeguardingHandedOver: "Safeguarding concerns handed over",
    resusTrolleyChecked: "Resuscitation trolley checked and sealed",
    controlledDrugsChecked: "Controlled drugs checked",
    ttasAndTransportNoted: "Outstanding TTAs and transport noted",
  };
  const checkRows = Object.entries(checks).map(([key, checked]) => ({
    label: checkLabels[key] || key.replace(/([A-Z])/g, " $1").replace(/^./, (letter) => letter.toUpperCase()),
    value: checked === true ? "Complete" : checked === "NA" ? "Not applicable" : "Outstanding",
  }));
  const signerRows = [
    { label: payload.outgoingSignerRole === "Ward staff" ? "Outgoing nurse" : "Outgoing NIC", value: record.outgoingNicName || payload.outgoingSigner || "Not recorded" },
    { label: payload.incomingSignerRole === "Ward staff" ? "Incoming nurse" : "Incoming NIC", value: record.incomingNicName || payload.incomingSigner || "Not recorded" },
    { label: "Sign-off time", value: signedOffLabel },
  ];

  const pages = [];
  let page;
  let cursor;
  const color = (hex) => hex.slice(1).match(/.{2}/g).map((part) => (parseInt(part, 16) / 255).toFixed(3)).join(" ");
  const rectangle = (commands, x, top, width, height, fill, stroke) => {
    const bottom = pageHeight - top - height;
    if (fill) commands.push(`${color(fill)} rg`, `${x} ${bottom} ${width} ${height} re f`);
    if (stroke) commands.push(`${color(stroke)} RG`, `${x} ${bottom} ${width} ${height} re S`);
  };
  const line = (commands, x1, top1, x2, top2, stroke = pdfColors.border, thickness = 0.6) => {
    commands.push(`${color(stroke)} RG`, `${thickness} w`, `${x1} ${pageHeight - top1} m ${x2} ${pageHeight - top2} l S`);
  };
  const text = (commands, value, x, top, size, font = "F1", fill = pdfColors.ink) => {
    commands.push(`${color(fill)} rg`, `BT /${font} ${size} Tf 1 0 0 1 ${x} ${pageHeight - top - size} Tm (${printableText(value)}) Tj ET`);
  };
  const wrapPdfText = (value, width, size) => {
    const maxLength = Math.max(1, Math.floor(width / (size * 0.52)));
    const result = [];
    String(value).split(/\r?\n/).forEach((paragraph) => {
      const words = paragraph.split(/\s+/).filter(Boolean);
      if (!words.length) {
        result.push("");
        return;
      }
      let current = "";
      words.forEach((word) => {
        if (word.length > maxLength) {
          if (current) result.push(current);
          current = "";
          for (let index = 0; index < word.length; index += maxLength) result.push(word.slice(index, index + maxLength));
        } else if (current && `${current} ${word}`.length > maxLength) {
          result.push(current);
          current = word;
        } else {
          current = current ? `${current} ${word}` : word;
        }
      });
      if (current) result.push(current);
    });
    return result;
  };
  const drawHeader = (commands, pageNumber) => {
    rectangle(commands, 0, 0, pageWidth, 7, pdfColors.red);
    rectangle(commands, 0, 7, pageWidth, 70, pdfColors.navy);
    text(commands, "BARTS HEALTH", pageMargin, 16, 13, "F2", pdfColors.white);
    text(commands, "NHS TRUST  |  WARD 3D", pageMargin, 34, 8, "F1", "#D7E3F3");
    text(commands, "CLINICAL HANDOVER RECORD", pageWidth - pageMargin - 153, 17, 8, "F2", "#D7E3F3");
    text(commands, `PAGE ${pageNumber}`, pageWidth - pageMargin - 54, 34, 8, "F1", "#D7E3F3");
    text(commands, "SAFETY BRIEFING & HANDOVER", pageMargin, 52, 12, "F2", pdfColors.white);
    text(commands, `${dateLabel}  |  ${record.shift || "Shift not recorded"}`, pageWidth - pageMargin - 153, 52, 7.5, "F1", "#D7E3F3");
  };
  const startPage = () => {
    page = { commands: [] };
    pages.push(page);
    drawHeader(page.commands, pages.length);
    cursor = 91;
  };
  const drawSectionHeading = (title) => {
    rectangle(page.commands, pageMargin, cursor, contentWidth, 22, pdfColors.pale);
    rectangle(page.commands, pageMargin, cursor, 4, 22, pdfColors.red);
    text(page.commands, title, pageMargin + 12, cursor + 6, 9, "F2", pdfColors.navy);
    cursor += 26;
  };
  const drawRows = (title, rows) => {
    if (!rows.length) return;
    if (!page || cursor + 48 > contentBottom) startPage();
    drawSectionHeading(title);
    rows.forEach(({ label, value }, index) => {
      const labelSize = 7.5;
      const valueSize = 8.5;
      const valueX = pageMargin + 166;
      const valueWidth = contentWidth - 180;
      let valueLines = wrapPdfText(value, valueWidth, valueSize);
      let segment = 0;
      while (valueLines.length) {
        if (cursor + 25 > contentBottom) {
          startPage();
          drawSectionHeading(`${title} (CONTINUED)`);
        }
        const availableLines = Math.max(1, Math.floor((contentBottom - cursor - 10) / 11));
        const currentLines = valueLines.slice(0, availableLines);
        const rowHeight = Math.max(25, 10 + currentLines.length * 11);
        if (index % 2 === 0) rectangle(page.commands, pageMargin, cursor, contentWidth, rowHeight, "#FAFBFD");
        text(page.commands, segment ? `${label} (continued)` : label, pageMargin + 10, cursor + 7, labelSize, "F2", pdfColors.muted);
        currentLines.forEach((valueLine, lineIndex) => {
          text(page.commands, valueLine, valueX, cursor + 6 + lineIndex * 11, valueSize, "F1", pdfColors.ink);
        });
        line(page.commands, pageMargin, cursor + rowHeight, pageWidth - pageMargin, cursor + rowHeight);
        cursor += rowHeight;
        valueLines = valueLines.slice(currentLines.length);
        segment += 1;
        if (valueLines.length) {
          startPage();
          drawSectionHeading(`${title} (CONTINUED)`);
        }
      }
    });
    cursor += 8;
  };

  startPage();
  const metaItems = [
    ["DATE", dateLabel],
    ["SHIFT", record.shift || "Not recorded"],
    ["NURSE IN CHARGE", record.nurseInChargeName || payload.nic || "Not recorded"],
    ["STATUS", record.status === "SIGNED_OFF" ? "SIGNED OFF" : record.status || "Not recorded"],
  ];
  const metaWidths = [118, 79, 190, contentWidth - 387];
  let metaX = pageMargin;
  metaItems.forEach(([label, value], index) => {
    const width = metaWidths[index];
    rectangle(page.commands, metaX, 88, width, 54, pdfColors.pale, pdfColors.border);
    text(page.commands, label, metaX + 8, 97, 6.5, "F2", pdfColors.muted);
    const valueLines = wrapPdfText(value, width - 16, 8.5).slice(0, 2);
    valueLines.forEach((valueLine, lineIndex) => text(page.commands, valueLine, metaX + 8, 110 + lineIndex * 10, 8.5, "F2", pdfColors.ink));
    metaX += width;
  });
  cursor = 155;
  text(page.commands, "Use bed numbers only. This record contains confidential clinical information.", pageMargin, cursor, 8, "F2", pdfColors.red);
  cursor += 15;

  dataSections.forEach((section) => drawRows(section.title, section.rows));
  if (checkRows.length) drawRows("CHECKS BEFORE SIGN-OFF", checkRows);
  drawRows("HANDOVER & SIGN-OFF", signerRows);

  pages.forEach((pdfPage, index) => {
    line(pdfPage.commands, pageMargin, 808, pageWidth - pageMargin, 808, pdfColors.border, 0.8);
    text(pdfPage.commands, "CONFIDENTIAL - handle in accordance with Trust policy", pageMargin, 817, 7, "F1", pdfColors.muted);
    text(pdfPage.commands, `Ward 3D  |  Page ${index + 1} of ${pages.length}`, pageWidth - pageMargin - 130, 817, 7, "F1", pdfColors.muted);
  });

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${pages.map((_, index) => `${5 + index * 2} 0 R`).join(" ")}] /Count ${pages.length} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
  ];
  pages.forEach((pdfPage, index) => {
    const pageObject = 5 + index * 2;
    const streamObject = pageObject + 1;
    const stream = pdfPage.commands.join("\n");
    objects.push(`<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Contents ${streamObject} 0 R >>`);
    objects.push(`<< /Length ${Buffer.byteLength(stream, "ascii")} >>\nstream\n${stream}\nendstream`);
  });

  let output = `%PDF-1.4\n${HANDOVER_PDF_LAYOUT_MARKER}\n`;
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(output, "ascii"));
    output += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(output, "ascii");
  output += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => { output += `${String(offset).padStart(10, "0")} 00000 n \n`; });
  output += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(output, "ascii");
}
