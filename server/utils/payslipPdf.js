const PDFDocument = require('pdfkit');

function payslipLines(run, employee) {
  const date = value => {
    const parsed = value && new Date(value);
    return parsed && Number.isFinite(parsed.getTime()) ? parsed.toISOString().slice(0, 10) : 'Not recorded';
  };
  const amount = value => typeof value === 'number' && Number.isFinite(value)
    ? value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : 'Not recorded';
  const period = run.period || {};
  const deductions = run.deductions || {};
  const rates = run.payRates || {};
  const overtimePay = typeof employee.overtime === 'number' && typeof rates.overtimeRate === 'number'
    ? employee.overtime * rates.overtimeRate : undefined;
  const regularPay = typeof employee.regularHours === 'number' && typeof rates.regularRate === 'number'
    ? employee.regularHours * rates.regularRate : undefined;
  const currencySource = {
    pending_approval: 'when submitted for approval',
    approved: 'when approved',
    paid: 'when marked paid',
  }[run.currencySource];
  return [
    `Employee: ${employee.name || 'Not recorded'}`,
    `Department: ${employee.department || 'Not recorded'}`,
    `Payroll schedule: ${period.paymentSchedule || 'Not recorded'}`,
    `Period: ${date(period.startDate)} to ${date(period.endDate)}`,
    `Marked paid: ${date(run.paidAt)}`,
    `Currency: ${run.currency || 'Not recorded'}${currencySource ? ` (configured ${currencySource})` : ''}`,
    `Base salary: ${amount(employee.baseSalary)}`,
    ...(!(employee.baseSalary > 0) ? [`Regular hours: ${employee.regularHours ?? 'Not recorded'}`, `Regular pay: ${amount(regularPay)}`] : []),
    `Bonus: ${amount(employee.bonus)}`,
    `Allowances: ${amount(employee.allowances)}`,
    `Overtime pay (${employee.overtime ?? 'Not recorded'} hours): ${amount(overtimePay)}`,
    `Commission: ${amount(employee.commission)}`,
    `Gross pay: ${amount(employee.grossPay)}`,
    `Tax: ${amount(employee.taxAmount)}`,
    `Employee pension: ${amount(employee.pensionAmount)}`,
    `Health insurance: ${amount(deductions.healthInsurance)}`,
    `Other deductions: ${amount(deductions.otherDeductions)}`,
    `Personal deductions: ${amount(employee.personalDeductions)}`,
    `Salary advance repayment: ${amount(employee.advanceDeduction)}`,
    `Net pay: ${amount(employee.netPay)}`,
  ];
}

function createPayslipPdf(run, employee) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50 });
    const chunks = [];
    doc.on('data', chunk => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.fontSize(20).text('Payslip');
    doc.moveDown().fontSize(11);
    for (const line of payslipLines(run, employee)) doc.text(line).moveDown(0.35);
    doc.moveDown().fontSize(9).text('This payslip reflects the payroll run marked paid. Contact HR with any questions.');
    doc.end();
  });
}

module.exports = { payslipLines, createPayslipPdf };
