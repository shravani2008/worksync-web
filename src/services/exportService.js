import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { calculateAverageDailyHours, formatWorkTypeSummary, getDisplayPayrollRate } from '../domain/calculators';
import { formatDate, formatDateTime, formatTime, getMonthName } from '../utils/dateTimeUtils';
import { buildFormattedXlsx } from '../utils/xlsxBuilder';

function escapeCsv(field) {
  if (field === null || field === undefined) return '""';
  const str = String(field);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return `"${str}"`;
}

function downloadBlob(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// Note: jsPDF default Helvetica does not include the '₹' Unicode glyph reliably in all viewers;
// "Rs." renders cleanly in every PDF reader while UI/CSV retain '₹' and numbers cleanly.
function fmtInrPdf(val) {
  return `Rs. ${Number(val || 0).toFixed(2)}`;
}

// =====================================================================
// CSV EXPORTS (RFC-4180 matching CsvExporter.java)
// =====================================================================
export function exportAttendanceToCsv(records, fileName) {
  const header =
    'AttendanceID,InternID,InternName,Department,Date,CheckInTime,CheckOutTime,WorkingMinutes,WorkingHours,WorkType,HourlyRate,DailyPay,Status,ManualCorrection,CorrectionReason\n';
  const rows = records.map((r) => {
    const hrs = Number(r.totalMinutes || 0) / 60.0;
    const rate = Number(r.applicableHourlyRate || 0);
    return [
      escapeCsv(r.attendanceId),
      escapeCsv(r.internId),
      escapeCsv(r.internName),
      escapeCsv(r.departmentId),
      escapeCsv(r.date),
      escapeCsv(formatTime(r.checkInTime)),
      escapeCsv(formatTime(r.checkOutTime)),
      String(r.totalMinutes || 0),
      hrs.toFixed(2),
      escapeCsv(formatWorkTypeSummary(r)),
      rate.toFixed(2),
      (hrs * rate).toFixed(2),
      escapeCsv(r.status),
      String(Boolean(r.isCorrected)),
      escapeCsv(r.correctionReason),
    ].join(',');
  });

  downloadBlob('\uFEFF' + header + rows.join('\n') + '\n', `${fileName}.csv`, 'text/csv;charset=utf-8;');
}

export function exportPayrollToCsv(records, fileName) {
  const header =
    'PayrollID,InternID,InternName,Department,Year,Month,TotalDaysWorked,TotalWorkingMinutes,TotalWorkingHours,AverageHoursPerDay,ApprovedLeaves,UnpaidLeaves,HourlyRate,GrossEarnings,Adjustments,AdjustmentReason,FinalPayableAmount,PayrollStatus,PaymentStatus,PaymentReference,PaymentDate\n';

  const rows = records.map((r) => {
    const avgHrs = calculateAverageDailyHours(r.totalWorkingHours, r.totalAttendanceDays);
    const effRate = getDisplayPayrollRate(r);
    return [
      escapeCsv(r.payrollId),
      escapeCsv(r.internId),
      escapeCsv(r.internName),
      escapeCsv(r.departmentName),
      String(r.year || ''),
      String(r.month || ''),
      String(r.totalAttendanceDays || 0),
      String(r.totalWorkingMinutes || 0),
      Number(r.totalWorkingHours || 0).toFixed(2),
      avgHrs.toFixed(2),
      String(r.approvedLeaveDays || 0),
      String(r.unpaidLeaveDays || 0),
      effRate !== null ? effRate.toFixed(2) : '0.00',
      Number(r.grossEarnings || 0).toFixed(2),
      Number(r.adjustments || 0).toFixed(2),
      escapeCsv(r.adjustmentReason),
      Number(r.finalPayableAmount || 0).toFixed(2),
      escapeCsv(r.payrollStatus),
      escapeCsv(r.paymentStatus),
      escapeCsv(r.paymentReference),
      escapeCsv(r.paymentDate ? formatDate(r.paymentDate) : ''),
    ].join(',');
  });

  downloadBlob('\uFEFF' + header + rows.join('\n') + '\n', `${fileName}.csv`, 'text/csv;charset=utf-8;');
}

// =====================================================================
// AUTO-FITTED EXCEL (.XLSX) EXPORTS (Zero Overlapping / Clipping)
// =====================================================================
export function buildAttendanceSheetData(records, periodTitle = '') {
  const headers = [
    'Attendance ID',
    'Intern ID',
    'Student Name',
    'Department',
    'Date',
    'Check-In Time',
    'Check-Out Time',
    'Working Minutes',
    'Working Hours',
    'Work Type',
    'Hourly Rate (₹)',
    'Daily Pay (₹)',
    'Status',
    'Manual Correction',
    'Correction Reason',
  ];

  const rows = records.map((r) => {
    const hrs = Number((Number(r.totalMinutes || 0) / 60.0).toFixed(2));
    const rate = Number(r.applicableHourlyRate || 0);
    return [
      r.attendanceId || '',
      r.internId || '',
      r.internName || 'Student',
      r.departmentId || 'General',
      r.date || '',
      formatTime(r.checkInTime),
      formatTime(r.checkOutTime),
      Number(r.totalMinutes || 0),
      hrs,
      formatWorkTypeSummary(r),
      Number(rate.toFixed(2)),
      Number((hrs * rate).toFixed(2)),
      r.status || '',
      r.isCorrected ? 'Yes' : 'No',
      r.correctionReason || '-',
    ];
  });

  return {
    sheetName: 'Attendance Log',
    title: `Student Welfare Association • Workplace 360 Attendance Report (${periodTitle})`,
    headers,
    rows,
    totalsRow: null,
  };
}

export function exportAttendanceToXlsx(records, fileName, periodTitle = '') {
  const { sheetName, title, headers, rows } = buildAttendanceSheetData(records, periodTitle || fileName);
  const { bytes } = buildFormattedXlsx({
    sheetName,
    title,
    headers,
    rows,
    numericCols: [7, 8, 10, 11],
  });

  downloadBlob(
    bytes,
    `${fileName}.xlsx`,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
}

export function buildPayrollSheetData(records, periodTitle = '') {
  const headers = [
    'Payroll ID',
    'Intern ID',
    'Student Name',
    'Department',
    'Period',
    'Total Days Worked',
    'Total Hours Worked',
    'Avg Hours / Day',
    'Gross Earnings (₹)',
    'Adjustments (₹)',
    'Adjustment Reason',
    'Net Payable (₹)',
    'Payroll Status',
    'Payment Status',
    'Payment Reference',
    'Payment Date',
    'Work Type Breakdown',
  ];

  let sumDays = 0;
  let sumHours = 0;
  let sumGross = 0;
  let sumAdj = 0;
  let sumNet = 0;

  const rows = records.map((r) => {
    const days = Number(r.totalAttendanceDays || 0);
    const hours = Number(Number(r.totalWorkingHours || 0).toFixed(2));
    const avgHrs = calculateAverageDailyHours(hours, days);
    const gross = Number(Number(r.grossEarnings || 0).toFixed(2));
    const adj = Number(Number(r.adjustments || 0).toFixed(2));
    const net = Number(Number(r.finalPayableAmount || 0).toFixed(2));

    sumDays += days;
    sumHours += hours;
    sumGross += gross;
    sumAdj += adj;
    sumNet += net;

    return [
      r.payrollId || '',
      r.internId || '',
      r.internName || 'Student',
      r.departmentName || 'Digital Team',
      `${getMonthName(r.month)} ${r.year}`,
      days,
      hours,
      avgHrs,
      gross,
      adj,
      r.adjustmentReason || '-',
      net,
      String(r.payrollStatus || '').replaceAll('_', ' '),
      r.paymentStatus || 'UNPAID',
      r.paymentReference || '-',
      r.paymentDate ? formatDate(r.paymentDate) : '-',
      r.rateBreakdown || '-',
    ];
  });

  const avgTeamDaily = sumDays > 0 ? Number((sumHours / sumDays).toFixed(2)) : 0;
  const totalsRow = [
    'TOTAL',
    `${records.length} Students`,
    '',
    '',
    periodTitle,
    sumDays,
    Number(sumHours.toFixed(2)),
    avgTeamDaily,
    Number(sumGross.toFixed(2)),
    Number(sumAdj.toFixed(2)),
    '',
    Number(sumNet.toFixed(2)),
    '',
    '',
    '',
    '',
    '',
  ];

  return {
    sheetName: 'Payroll Statement',
    title: `Student Welfare Association • Workplace 360 Monthly Stipend Payroll Statement (${periodTitle})`,
    headers,
    rows,
    totalsRow,
  };
}

export function exportPayrollToXlsx(records, fileName, periodTitle = '') {
  const { sheetName, title, headers, rows, totalsRow } = buildPayrollSheetData(
    records,
    periodTitle || fileName
  );
  const { bytes } = buildFormattedXlsx({
    sheetName,
    title,
    headers,
    rows,
    numericCols: [5, 6, 7, 8, 9, 11],
    totalsRow,
  });

  downloadBlob(
    bytes,
    `${fileName}.xlsx`,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
}

// =====================================================================
// PDF EXPORTS (Exact parity with PdfGenerator.java)
// =====================================================================
export function buildIndividualPayslipPdf(record, monthAttendance = []) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const monthName = getMonthName(record.month).toUpperCase();
  const avgHrs = calculateAverageDailyHours(record.totalWorkingHours, record.totalAttendanceDays);

  // Header Banner
  doc.setFillColor(30, 58, 138); // #1E3A8A
  doc.rect(0, 0, 595, 90, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('WORKPLACE 360 PAYSLIP', 40, 44);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.text('Student Welfare Association • Digital Team Payroll Statement', 40, 68);

  // Period Box
  let y = 108;
  doc.setFillColor(243, 244, 246);
  doc.roundedRect(40, y, 515, 48, 6, 6, 'F');
  doc.setTextColor(31, 41, 55);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.text(`PAYSLIP FOR PERIOD: ${monthName} ${record.year}`, 55, y + 20);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Payroll ID: ${record.payrollId} | Status: ${record.payrollStatus}`, 55, y + 37);

  y += 68;
  doc.setTextColor(30, 58, 138);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text('INTERN INFORMATION', 40, y);
  doc.setDrawColor(229, 231, 235);
  doc.line(40, y + 5, 555, y + 5);

  y += 20;
  doc.setTextColor(55, 65, 81);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Full Name: ${record.internName || 'N/A'}`, 40, y);
  doc.text(`Intern ID: ${record.internId || 'N/A'}`, 320, y);
  y += 16;
  doc.text(`Department: ${record.departmentName || 'General'}`, 40, y);
  doc.text(`Period: ${getMonthName(record.month)} ${record.year}`, 320, y);

  y += 26;
  doc.setTextColor(30, 58, 138);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text('ATTENDANCE & HOURS SUMMARY', 40, y);
  doc.line(40, y + 5, 555, y + 5);

  y += 20;
  doc.setTextColor(55, 65, 81);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Total Days Worked: ${record.totalAttendanceDays || 0} days`, 40, y);
  doc.text(`Approved Leaves: ${record.approvedLeaveDays || 0} days`, 320, y);
  y += 16;
  doc.text(`Total Working Hours: ${Number(record.totalWorkingHours || 0).toFixed(2)} hrs`, 40, y);
  doc.text(`Unpaid Leaves: ${record.unpaidLeaveDays || 0} days`, 320, y);
  y += 16;
  doc.text(`Avg Hours / Day: ${avgHrs.toFixed(2)} hrs`, 40, y);
  if (record.rateBreakdown) {
    y += 15;
    doc.setFontSize(9);
    doc.setTextColor(30, 58, 138);
    doc.text(`Work Summary: ${record.rateBreakdown}`, 40, y);
  }

  // Daily 1..30/31 Day Table
  const safeYear = Number(record.year) || new Date().getFullYear();
  const safeMonth = Number(record.month) || 1;
  const daysInMonth = new Date(safeYear, safeMonth, 0).getDate();
  const attMap = new Map();
  for (const ar of monthAttendance || []) {
    if (ar?.date) attMap.set(ar.date, ar);
  }
  const shortMonth = getMonthName(safeMonth).slice(0, 3);
  const dailyRows = [];
  for (let day = 1; day <= daysInMonth; day++) {
    const isoDate = `${String(safeYear).padStart(4, '0')}-${String(safeMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const ar = attMap.get(isoDate);
    const dayDate = new Date(safeYear, safeMonth - 1, day);
    let workText = '-';
    let pay = 0;
    if (ar && Number(ar.totalMinutes || 0) > 0) {
      const hrs = Number(ar.totalMinutes) / 60.0;
      const rate = Number(ar.applicableHourlyRate || 70);
      pay = hrs * rate;
      workText = `${formatWorkTypeSummary(ar)} (${hrs.toFixed(2)}h)`;
    } else if (ar) {
      workText = `${formatWorkTypeSummary(ar)} (${ar.status || '-'})`;
    } else if (dayDate.getDay() === 0) {
      workText = 'Sunday (Off)';
    }
    dailyRows.push([
      `${String(day).padStart(2, '0')} ${shortMonth} ${safeYear}`,
      workText,
      fmtInrPdf(pay),
    ]);
  }

  y += 22;
  doc.setTextColor(30, 58, 138);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`DAILY PAYMENT STATEMENT (${monthName} ${safeYear})`, 40, y);

  autoTable(doc, {
    startY: y + 8,
    head: [['Date', 'Work Type & Hours', 'Daily Payment']],
    body: dailyRows,
    styles: { fontSize: 8, cellPadding: 3.5, textColor: [51, 65, 85] },
    headStyles: { fillColor: [226, 232, 240], textColor: [15, 23, 42], fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 90 },
      1: { cellWidth: 325 },
      2: { cellWidth: 100, halign: 'right' },
    },
    margin: { left: 40, right: 40 },
  });

  y = (doc.lastAutoTable?.finalY || y + 40) + 18;
  if (y > 650) {
    doc.addPage();
    y = 48;
  }

  doc.setTextColor(30, 58, 138);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text('TOTAL PAYMENT SUMMARY', 40, y);
  doc.line(40, y + 5, 555, y + 5);

  y += 22;
  doc.setTextColor(55, 65, 81);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Gross Daily Payment Total (${daysInMonth} Days):`, 40, y);
  doc.text(fmtInrPdf(record.grossEarnings), 455, y);
  y += 17;
  const adjLabel = Number(record.adjustments || 0) >= 0
    ? 'Adjustments (Bonus/Incentive):'
    : 'Adjustments (Deduction):';
  doc.text(adjLabel, 40, y);
  doc.text(fmtInrPdf(record.adjustments), 455, y);

  if (record.adjustmentReason) {
    y += 15;
    doc.setFontSize(9);
    doc.setTextColor(107, 114, 128);
    doc.text(`Reason: ${record.adjustmentReason}`, 52, y);
  }

  y += 20;
  doc.setFillColor(220, 252, 231); // #DCFCE7
  doc.roundedRect(40, y, 515, 44, 6, 6, 'F');
  doc.setTextColor(21, 128, 61); // #15803D
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.text('TOTAL PAYMENT (NET PAYABLE):', 55, y + 27);
  doc.setFontSize(14);
  doc.text(fmtInrPdf(record.finalPayableAmount), 430, y + 27);

  y += 64;
  if (record.paymentReference) {
    doc.setTextColor(55, 65, 81);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(`Payment Reference / UTR: ${record.paymentReference}`, 40, y);
    if (record.paymentDate) {
      doc.text(`Settlement Date: ${formatDateTime(record.paymentDate)}`, 40, y + 16);
    }
  }

  doc.setTextColor(156, 163, 175);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(9);
  doc.text('Student Welfare Association • Electronically generated Workplace 360 Payslip (valid without manual signature).', 40, 810);

  return { doc, fileName: `Payslip_${record.payrollId}.pdf`, dailyRows, daysInMonth };
}

export function generateIndividualPayslipPdf(record, monthAttendance = []) {
  const { doc, fileName } = buildIndividualPayslipPdf(record, monthAttendance);
  doc.save(fileName);
}

export function buildAttendanceReportPdf(records, periodTitle) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });

  doc.setFillColor(30, 58, 138);
  doc.rect(0, 0, 595, 78, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('WORKPLACE 360 ATTENDANCE REPORT', 32, 42);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.text(`Period: ${periodTitle} | Generated Records: ${records.length}`, 32, 62);

  autoTable(doc, {
    startY: 94,
    head: [['Date', 'Student (ID)', 'In', 'Out', 'Hours', 'Status']],
    body: records.map((r) => [
      r.date || '-',
      `${r.internName || 'Student'} (${r.internId || '-'})`,
      formatTime(r.checkInTime),
      formatTime(r.checkOutTime),
      (Number(r.totalMinutes || 0) / 60.0).toFixed(2),
      r.status || '-',
    ]),
    styles: { fontSize: 8.5, cellPadding: 5 },
    headStyles: { fillColor: [229, 231, 235], textColor: [15, 23, 42], fontStyle: 'bold' },
    margin: { left: 32, right: 32 },
  });

  return { doc, fileName: `AttendanceReport_${periodTitle.replaceAll(' ', '_')}.pdf` };
}

export function generateAttendanceReportPdf(records, periodTitle) {
  const { doc, fileName } = buildAttendanceReportPdf(records, periodTitle);
  doc.save(fileName);
}

export function buildPayrollSummaryReportPdf(records, periodTitle) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });

  const totalPayout = records.reduce((sum, r) => sum + Number(r.finalPayableAmount || 0), 0);

  doc.setFillColor(30, 58, 138);
  doc.rect(0, 0, 842, 78, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('MONTHLY STIPEND PAYROLL STATEMENT', 32, 40);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.text(`Student Welfare Association • Period: ${periodTitle} | Students: ${records.length}`, 32, 62);

  doc.setFillColor(220, 252, 231);
  doc.roundedRect(32, 90, 778, 32, 5, 5, 'F');
  doc.setTextColor(21, 128, 61);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text(`TOTAL TEAM STIPEND PAYABLE: ${fmtInrPdf(totalPayout)}`, 44, 110);

  autoTable(doc, {
    startY: 136,
    head: [['Student (ID)', 'Days Worked', 'Total Hours', 'Avg Hrs/Day', 'Gross', 'Adj', 'Net Payable', 'Status']],
    body: records.map((r) => {
      const avgHrs = calculateAverageDailyHours(r.totalWorkingHours, r.totalAttendanceDays);
      return [
        `${r.internName || 'Student'} (${r.internId || '-'})`,
        String(r.totalAttendanceDays || 0),
        `${Number(r.totalWorkingHours || 0).toFixed(2)}h`,
        `${avgHrs.toFixed(2)}h`,
        `Rs. ${Number(r.grossEarnings || 0).toFixed(2)}`,
        `${Number(r.adjustments || 0) >= 0 ? '+' : ''}${Number(r.adjustments || 0).toFixed(2)}`,
        fmtInrPdf(r.finalPayableAmount),
        String(r.payrollStatus || 'DRAFT').replaceAll('_', ' '),
      ];
    }),
    styles: { fontSize: 8.5, cellPadding: 5, overflow: 'linebreak' },
    headStyles: { fillColor: [229, 231, 235], textColor: [15, 23, 42], fontStyle: 'bold' },
    margin: { left: 32, right: 32 },
  });

  return { doc, fileName: `PayrollReport_${periodTitle.replaceAll(' ', '_')}.pdf` };
}

export function generatePayrollSummaryReportPdf(records, periodTitle) {
  const { doc, fileName } = buildPayrollSummaryReportPdf(records, periodTitle);
  doc.save(fileName);
}

export function createPdfBlobUrl(doc) {
  const blob = doc.output('blob');
  return URL.createObjectURL(blob);
}
