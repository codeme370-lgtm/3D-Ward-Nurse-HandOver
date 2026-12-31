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

export const HANDOVER_PDF_LAYOUT_MARKER = "%WARD3D-HANDOVER-V4";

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
        ["patients", "Total Pts"], ["aAndEPatients", "A&E Pts (UEC)"],
        ["emptyBeds", "Empty Beds"], ["emptyBedsMale", "Empty Beds - Male"], ["emptyBedsFemale", "Empty Beds - Female"],
        ["confirmDischarge", "Definite Homes"], ["confirmDischargeMale", "Definite Homes - Male"], ["confirmDischargeFemale", "Definite Homes - Female"],
        ["queryDischarge", "Queries Homes"], ["queryDischargeMale", "Queries Homes - Male"], ["queryDischargeFemale", "Queries Homes - Female"],
        ["expected3DPatients", "Expected 3D Pts"], ["expected3FPatients", "Expected 3F Pts"],
        ["totalDsuPatients", "Total DSU Pts"], ["stepDown", "Step Down"],
        ["dsuInpatients", "DSU Inpatient Pts"], ["dsuInpatientsMale", "DSU Inpatient Pts - Male"], ["dsuInpatientsFemale", "DSU Inpatient Pts - Female"],
        ["amber", "Amber Patients"], ["staffing", "Staffing concerns or skill mix"],
      ],
    },
    { title: "NEWS SCORE / DETERIORATING & PATIENT REQUIRING ATTENTION", fields: [["news", "Bed number, NEWS score and action"]] },
    { title: "CLINICAL & SAFEGUARDING CONCERNS", fields: [["concerns", "Clinical and safeguarding concerns"]] },
    { title: "EQUIPMENT & SAFETY CHECKS", fields: [
      ["equipmentUsed", "Resuscitation trolley used"], ["equipmentChecked", "Checked and sealed"],
      ["equipmentNotes", "Other equipment issue / location"], ["equipmentReference", "Equipment Ref No"],
    ] },
    { title: "APPOINTMENTS & TRANSPORT", fields: [
      ["appointments", "Internal appointment"], ["appointmentNote", "Internal appointment note"],
      ["externalAppointments", "External appointment"], ["externalAppointmentNote", "External appointment note"],
      ["transport", "Transport required"], ["transportReference", "Transport reference"],
      ["escorts", "Escorts required"], ["escortCategories", "Escort categories"],
      [["transportDetails", "hospitalTransport"], "Transport Discharge"],
      [["transportDetails", "reference"], "Transport Discharge - Ref. No"],
    ] },
    { title: "MOBILITY / SURGICAL INSTRUCTIONS", fields: [
      ["mobility", "Mobility"], [["mobilityDetails", "bedRest"], "Bed Rest"],
      [["mobilityDetails", "levelDuration"], "Level / Duration"], [["mobilityDetails", "concern"], "Concern"],
    ] },
    { title: "CLINICAL & SURGICAL INSTRUCTIONS", fields: [
      ["flap", "FLAP - IGAP"], ["checksFrequency", "Checks Frequency"], ["clinicalConcerns", "Concerns"],
    ] },
    { title: "PRE & POST SURGERY", fields: [
      [["surgicalDetails", "nbm"], "NBM"], [["surgicalDetails", "imaging"], "Imaging"],
      [["surgicalDetails", "emergencyTheatre"], "Awaiting Theatre"], [["surgicalDetails", "tci"], "TCI (Day before Surgery)"],
      [["surgicalDetails", "tciName"], "Name"], [["surgicalDetails", "tciMrn"], "MRN"],
    ] },
    { title: "LABS & INFUSION", fields: [
      [["labDetails", "preOpBlood"], "Pre-Op Blood"], [["labDetails", "postOpBlood"], "Post-Op Blood"],
      [["labDetails", "generalBlood"], "General Blood"], [["labDetails", "bloodProduct"], "Blood Product"],
      [["labDetails", "ivInfusion"], "IV Infusion"],
    ] },
    { title: "GOVERNANCE & SAFETY", fields: [
      [["governanceDetails", "complaint"], "Complaint"], [["governanceDetails", "complaintNote"], "Complaint - Note"],
      [["governanceDetails", "incidentReport"], "Incident Report"], [["governanceDetails", "datixReference"], "Datix Ref No"],
      [["governanceDetails", "incidentNote"], "Incident Report - Note"],
      [["governanceDetails", "idhPoc"], "IDH & POC"], [["governanceDetails", "idhPocNote"], "IDH & POC - Note"],
    ] },
    { title: "EXTERNAL FEED", fields: [
      [["feedDetails", "ng"], "NG"], [["feedDetails", "nj"], "NJ"], [["feedDetails", "rig"], "RIG"],
      [["feedDetails", "tpn"], "TPN"], [["feedDetails", "peg"], "PEG"], [["feedDetails", "jTube"], "J-Tube"],
      [["feedDetails", "note"], "Note"],
    ] },
    { title: "VASCULAR ACCESS", fields: [
      [["vascularDetails", "cvc"], "CVC Line"], [["vascularDetails", "picc"], "PICC Line"],
      [["vascularDetails", "note"], "Note"],
    ] },
    { title: "MEDICATIONS/CD AND SCHEDULES 3", fields: [
      [["medicationDetails", "cdSchedule3"], "Patients CD and Schedules 3"],
      [["medicationDetails", "note"], "Note"], ["specificInstructions", "Specific instructions"],
    ] },
    { title: "TTA", fields: [
      ["patientCd", "Patient CD"], ["patientCdItems", "Patient CD checklist"],
      ["patientCdOtherNote", "Others note"], ["tta", "Other Outstanding Meds"],
    ] },
    { title: "ADDITIONAL HANDOVER NOTES", fields: [["additional", "Additional handover notes"]] },
  ];
  const humanize = (key) => key.replace(/([A-Z])/g, " $1").replace(/^./, (letter) => letter.toUpperCase());
  const usedKeys = new Set([
    "date", "shift", "nic", "checks", "formConfigSnapshot", "concernNotes",
    "incomingEmail", "incomingPassword", "outgoingSigner", "outgoingSignerRole",
    "incomingSigner", "incomingSignerRole", "signedOffAt", "incomingNotes", "concerns",
    ...sections.flatMap((section) => section.fields.map(([path]) => Array.isArray(path) ? path[0] : path)),
  ]);
  const rowsForValue = (value, label, rows) => {
    if (value === null || value === undefined || value === "") return;
    if (typeof value === "boolean" || typeof value === "number" || typeof value === "string") {
      rows.push({ label, value: typeof value === "boolean" ? (value ? "Yes" : "No") : String(value) });
      return;
    }
    if (Array.isArray(value)) {
      if (value.every((item) => typeof item !== "object" || item === null)) {
        rows.push({ label, value: value.map((item) => String(item)).join(", ") });
      } else {
        value.forEach((item, index) => rowsForValue(item, `${label} ${index + 1}`, rows));
      }
      return;
    }
    if (typeof value === "object") {
      Object.entries(value).forEach(([key, item]) => rowsForValue(item, `${label} - ${humanize(key)}`, rows));
    }
  };
  const concernDefinitions = Array.isArray(payload.formConfigSnapshot?.concerns)
    ? payload.formConfigSnapshot.concerns.filter((concern) => concern?.enabled !== false).map((concern) => concern.label).filter(Boolean)
    : [];
  const concernValues = payload.concerns && typeof payload.concerns === "object" ? payload.concerns : {};
  const concernNotes = payload.concernNotes && typeof payload.concernNotes === "object" ? payload.concernNotes : {};
  const concernLabels = [...new Set([...concernDefinitions, ...Object.keys(concernValues), ...Object.keys(concernNotes)])];
  const concernRows = concernLabels.map((concern) => {
    const entry = concernValues[concern];
    const enabled = entry === true || entry?.enabled === true;
    const note = (typeof entry === "object" && entry ? entry.note || entry.action : "") || concernNotes[concern];
    return { label: concern, value: `${enabled ? "Flagged" : "Not flagged"}${note ? ` - ${note}` : ""}` };
  });
  const sectionRows = new Map();
  sections.forEach((section) => {
    const rows = [];
    section.fields.forEach(([path, label]) => {
      if (label === "Clinical and safeguarding concerns") {
        rows.push(...concernRows);
        return;
      }
      const value = (Array.isArray(path) ? path : [path]).reduce((current, key) => current?.[key], payload);
      rowsForValue(value, label, rows);
    });
    sectionRows.set(section.title, rows);
  });
  const configuredSections = Array.isArray(payload.formConfigSnapshot?.sections) ? payload.formConfigSnapshot.sections : [];
  const orderedSections = [];
  const sectionAliases = new Map([
    ["unwell / deteriorating (news)", "NEWS SCORE / DETERIORATING & PATIENT REQUIRING ATTENTION"],
    ["appointments / transport", "APPOINTMENTS & TRANSPORT"],
  ]);
  configuredSections.forEach((configured) => {
    const normalized = String(configured?.label || "").trim().toLowerCase();
    const title = (sectionAliases.get(normalized) || normalized).toLowerCase();
    const match = sections.find((section) => section.title.toLowerCase() === title);
    if (match && !orderedSections.includes(match)) orderedSections.push(match);
  });
  sections.forEach((section, index) => {
    if (orderedSections.includes(section)) return;
    const insertAt = orderedSections.findIndex((existing) => sections.indexOf(existing) > index);
    if (insertAt < 0) orderedSections.push(section);
    else orderedSections.splice(insertAt, 0, section);
  });
  const dataSections = orderedSections
    .map((section) => ({ title: section.title, rows: sectionRows.get(section.title) || [] }))
    .filter((section) => section.rows.length);
  const otherRows = [];
  Object.entries(payload).forEach(([key, value]) => {
    if (usedKeys.has(key)) return;
    rowsForValue(value, humanize(key), otherRows);
  });
  if (otherRows.length) dataSections.push({ title: "OTHER HANDOVER DETAILS", rows: otherRows });

  const date = new Date(record.handoverDate);
  const dateLabel = Number.isNaN(date.getTime()) ? "Not recorded" : date.toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric", timeZone: "UTC" });
  const signedOffAt = record.signedOffAt ? new Date(record.signedOffAt) : null;
  const signedOffLabel = signedOffAt && !Number.isNaN(signedOffAt.getTime())
    ? signedOffAt.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })
    : "Not recorded";
  const wardUnit = record.wardUnit || "3D";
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
    ...(payload.incomingNotes ? [{ label: "Incoming notes", value: payload.incomingNotes }] : []),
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
    text(commands, `NHS TRUST  |  WARD ${wardUnit}`, pageMargin, 34, 8, "F1", "#D7E3F3");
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
    const gap = 8;
    const halfWidth = (contentWidth - gap) / 2;
    const valueSize = 8.5;
    const labelSize = 6.8;
    const wrapField = (row, width) => ({
      ...row,
      labelLines: wrapPdfText(row.label, width - 16, labelSize),
      valueLines: wrapPdfText(row.value, width - 16, valueSize),
    });
    const cardHeight = (row) => Math.max(38, 19 + row.labelLines.length * 8 + row.valueLines.length * 10);
    const drawCard = (row, x, width, height, valueLines = row.valueLines, labelLines = row.labelLines) => {
      rectangle(page.commands, x, cursor, width, height, pdfColors.white, pdfColors.border);
      labelLines.forEach((lineValue, index) => text(page.commands, lineValue, x + 8, cursor + 6 + index * 8, labelSize, "F2", pdfColors.muted));
      const valueTop = cursor + 9 + labelLines.length * 8;
      valueLines.forEach((lineValue, index) => text(page.commands, lineValue, x + 8, valueTop + index * 10, valueSize, "F1", pdfColors.ink));
    };
    const nextPage = () => {
      startPage();
      drawSectionHeading(`${title} (CONTINUED)`);
    };

    for (let index = 0; index < rows.length;) {
      const first = wrapField(rows[index], halfWidth);
      const firstIsLong = first.valueLines.length > 2 || String(first.value).includes("\n") || first.labelLines.length > 2;
      if (!firstIsLong && index + 1 < rows.length) {
        const second = wrapField(rows[index + 1], halfWidth);
        const secondIsLong = second.valueLines.length > 2 || String(second.value).includes("\n") || second.labelLines.length > 2;
        if (!secondIsLong) {
          const height = Math.max(cardHeight(first), cardHeight(second));
          if (cursor + height > contentBottom) nextPage();
          drawCard(first, pageMargin, halfWidth, height);
          drawCard(second, pageMargin + halfWidth + gap, halfWidth, height);
          cursor += height + 6;
          index += 2;
          continue;
        }
      }

      if (!firstIsLong && index === rows.length - 1) {
        const height = cardHeight(first);
        if (cursor + height > contentBottom) nextPage();
        drawCard(first, pageMargin, halfWidth, height);
        cursor += height + 6;
        index += 1;
        continue;
      }

      const full = wrapField(rows[index], contentWidth);
      let remainingLines = full.valueLines;
      let firstChunk = true;
      if (cursor + 40 > contentBottom) nextPage();
      while (remainingLines.length || firstChunk) {
        const labelLines = firstChunk ? full.labelLines : wrapPdfText(`${full.label} (continued)`, contentWidth - 16, labelSize);
        let availableLines = Math.floor((contentBottom - cursor - 19 - labelLines.length * 8) / 10);
        if (availableLines < 1) {
          nextPage();
          availableLines = Math.floor((contentBottom - cursor - 19 - labelLines.length * 8) / 10);
        }
        const chunk = remainingLines.slice(0, Math.max(1, availableLines));
        const height = Math.max(38, 19 + labelLines.length * 8 + chunk.length * 10);
        if (cursor + height > contentBottom) nextPage();
        drawCard(full, pageMargin, contentWidth, height, chunk, labelLines);
        cursor += height + 6;
        remainingLines = remainingLines.slice(chunk.length);
        firstChunk = false;
        if (remainingLines.length) nextPage();
      }
      index += 1;
    }
    cursor += 2;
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
  const metaValues = metaItems.map(([, value], index) => wrapPdfText(value, metaWidths[index] - 16, 8.5));
  const metaHeight = Math.max(54, 29 + Math.max(...metaValues.map((lines) => lines.length)) * 10);
  metaItems.forEach(([label, value], index) => {
    const width = metaWidths[index];
    rectangle(page.commands, metaX, 88, width, metaHeight, pdfColors.pale, pdfColors.border);
    text(page.commands, label, metaX + 8, 97, 6.5, "F2", pdfColors.muted);
    const valueLines = metaValues[index];
    valueLines.forEach((valueLine, lineIndex) => text(page.commands, valueLine, metaX + 8, 110 + lineIndex * 10, 8.5, "F2", pdfColors.ink));
    metaX += width;
  });
  cursor = 88 + metaHeight + 13;
  text(page.commands, "Use bed numbers only. This record contains confidential clinical information.", pageMargin, cursor, 8, "F2", pdfColors.red);
  cursor += 15;

  dataSections.forEach((section) => drawRows(section.title, section.rows));
  if (checkRows.length) drawRows("CHECKS BEFORE SIGN-OFF", checkRows);
  drawRows("HANDOVER & SIGN-OFF", signerRows);

  pages.forEach((pdfPage, index) => {
    line(pdfPage.commands, pageMargin, 808, pageWidth - pageMargin, 808, pdfColors.border, 0.8);
    text(pdfPage.commands, "CONFIDENTIAL - handle in accordance with Trust policy", pageMargin, 817, 7, "F1", pdfColors.muted);
    text(pdfPage.commands, `Ward ${wardUnit}  |  Page ${index + 1} of ${pages.length}`, pageWidth - pageMargin - 130, 817, 7, "F1", pdfColors.muted);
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
