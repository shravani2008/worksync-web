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
export function exportAttendanceToXlsx(records, fileName, periodTitle = '') {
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

  const { bytes } = buildFormattedXlsx({
    sheetName: 'Attendance Log',
    title: `Student Welfare Association • Workplace 360 Attendance Report (${periodTitle || fileName})`,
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

export function exportPayrollToXlsx(records, fileName, periodTitle = '') {
  const headers = [
    'Payroll ID',
    'Intern ID',
    'Student Name',
    'Department',
    'Period',
    'Total Days Worked',
    'Total Hours Worked',
    'Avg Hours / Day',
    'Effective Rate (₹)',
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
    const effRate = getDisplayPayrollRate(r);
    const rate = effRate !== null ? effRate : '-';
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
      rate,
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
    '',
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

  const { bytes } = buildFormattedXlsx({
    sheetName: 'Payroll Statement',
    title: `Student Welfare Association • Monthly Stipend Payroll Statement (${periodTitle || fileName})`,
    headers,
    rows,
    numericCols: [5, 6, 7, 8, 9, 10, 12],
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
export function generateIndividualPayslipPdf(record) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const monthName = getMonthName(record.month).toUpperCase();
  const avgHrs = calculateAverageDailyHours(record.totalWorkingHours, record.totalAttendanceDays);

  // Header Banner
  doc.setFillColor(30, 58, 138); // #1E3A8A
  doc.rect(0, 0, 595, 100, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('WORKPLACE 360 PAYSLIP', 40, 48);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text('Student Welfare Association • Digital Team Attendance & Payroll', 40, 72);

  // Period Box
  let y = 122;
  doc.setFillColor(243, 244, 246);
  doc.roundedRect(40, y, 515, 52, 6, 6, 'F');
  doc.setTextColor(31, 41, 55);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(`PAYSLIP FOR PERIOD: ${monthName} ${record.year}`, 55, y + 22);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Payroll ID: ${record.payrollId} | Status: ${record.payrollStatus}`, 55, y + 40);

  y += 82;
  doc.setTextColor(30, 58, 138);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('INTERN INFORMATION', 40, y);
  doc.setDrawColor(229, 231, 235);
  doc.line(40, y + 6, 555, y + 6);

  y += 24;
  doc.setTextColor(55, 65, 81);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.text(`Full Name: ${record.internName || 'N/A'}`, 40, y);
  doc.text(`Intern ID: ${record.internId || 'N/A'}`, 320, y);
  y += 18;
  const payslipRate = getDisplayPayrollRate(record);
  doc.text(`Department: ${record.departmentName || 'General'}`, 40, y);
  doc.text(`Effective Rate: ${payslipRate !== null ? `${fmtInrPdf(payslipRate)} / hr` : '-'}`, 320, y);

  y += 38;
  doc.setTextColor(30, 58, 138);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('ATTENDANCE & HOURS SUMMARY', 40, y);
  doc.line(40, y + 6, 555, y + 6);

  y += 24;
  doc.setTextColor(55, 65, 81);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.text(`Total Days Worked: ${record.totalAttendanceDays || 0} days`, 40, y);
  doc.text(`Approved Leaves: ${record.approvedLeaveDays || 0} days`, 320, y);
  y += 18;
  doc.text(`Total Working Hours: ${Number(record.totalWorkingHours || 0).toFixed(2)} hrs`, 40, y);
  doc.text(`Unpaid Leaves: ${record.unpaidLeaveDays || 0} days`, 320, y);
  y += 18;
  doc.text(`Avg Hours / Day: ${avgHrs.toFixed(2)} hrs`, 40, y);
  if (record.rateBreakdown) {
    y += 16;
    doc.setFontSize(9.5);
    doc.setTextColor(30, 58, 138);
    doc.text(`Work Breakdown: ${record.rateBreakdown}`, 40, y);
    doc.setFontSize(10.5);
    doc.setTextColor(55, 65, 81);
  }

  y += 36;
  doc.setTextColor(30, 58, 138);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('EARNINGS & REMUNERATION', 40, y);
  doc.line(40, y + 6, 555, y + 6);

  y += 24;
  doc.setTextColor(55, 65, 81);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.text('Gross Earnings (Hours x Rate):', 40, y);
  doc.text(fmtInrPdf(record.grossEarnings), 455, y);
  y += 18;
  const adjLabel = Number(record.adjustments || 0) >= 0
    ? 'Adjustments (Bonus/Incentive):'
    : 'Adjustments (Deduction):';
  doc.text(adjLabel, 40, y);
  doc.text(fmtInrPdf(record.adjustments), 455, y);

  if (record.adjustmentReason) {
    y += 16;
    doc.setFontSize(9);
    doc.setTextColor(107, 114, 128);
    doc.text(`Reason: ${record.adjustmentReason}`, 52, y);
  }

  y += 26;
  doc.setFillColor(220, 252, 231); // #DCFCE7
  doc.roundedRect(40, y, 515, 46, 6, 6, 'F');
  doc.setTextColor(21, 128, 61); // #15803D
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('NET PAYABLE REMUNERATION:', 55, y + 28);
  doc.setFontSize(15);
  doc.text(fmtInrPdf(record.finalPayableAmount), 420, y + 28);

  y += 72;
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
  doc.text('This is an electronically generated salary payslip by Workplace 360 Admin Portal.', 40, 780);
  doc.text('Official company record valid without manual signature.', 40, 794);

  doc.save(`Payslip_${record.payrollId}.pdf`);
}

export function generateAttendanceReportPdf(records, periodTitle) {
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

  doc.save(`AttendanceReport_${periodTitle.replaceAll(' ', '_')}.pdf`);
}

export function generatePayrollSummaryReportPdf(records, periodTitle) {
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
    head: [['Student (ID)', 'Days Worked', 'Total Hours', 'Avg Hrs/Day', 'Hourly Rate', 'Gross', 'Adj', 'Net Payable', 'Status']],
    body: records.map((r) => {
      const avgHrs = calculateAverageDailyHours(r.totalWorkingHours, r.totalAttendanceDays);
      const effRate = getDisplayPayrollRate(r);
      return [
        `${r.internName || 'Student'} (${r.internId || '-'})`,
        String(r.totalAttendanceDays || 0),
        `${Number(r.totalWorkingHours || 0).toFixed(2)}h`,
        `${avgHrs.toFixed(2)}h`,
        effRate !== null ? `Rs. ${effRate.toFixed(0)}` : '-',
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

  doc.save(`PayrollReport_${periodTitle.replaceAll(' ', '_')}.pdf`);
}
