import test from 'node:test';
import assert from 'node:assert/strict';
import { currentJalaliYearMonth, jalaliMonthRange } from './admin-reports-query';
import { siteSalesWhere, salesChannel } from './site-sales';

test('monthly report only selects site sales, including unpaid and awaiting approval', () => {
  const { start, end } = jalaliMonthRange(1405, 10)!;
  assert.deepEqual(siteSalesWhere(start, end), {
    source: 'ONLINE',
    invoiceType: 0,
    createdAt: { gte: start, lt: end },
    status: { notIn: ['CANCELLED_BY_CUSTOMER', 'CANCELLED_BY_MANAGER', 'ARCHIVED'] },
    paymentStatus: { notIn: ['FAILED', 'REFUNDED'] },
  });
});

test('channel uses the recorded storefront, falling back only for historic nulls', () => {
  assert.deepEqual(salesChannel('WHOLESALE'), { OR: [
    { storefront: 'WHOLESALE' },
    { storefront: null, user: { role: { in: ['WHOLESALE', 'WHOLESALE_PENDING'] } } },
  ] });
  assert.deepEqual(salesChannel('RETAIL'), { OR: [
    { storefront: 'RETAIL' },
    { storefront: null, user: { role: { notIn: ['WHOLESALE', 'WHOLESALE_PENDING'] } } },
  ] });
});

test('Tehran month boundary includes the first hours and excludes next midnight', () => {
  const { start, end } = jalaliMonthRange(1405, 10)!;
  assert.equal(start.toISOString(), '2026-12-21T20:30:00.000Z');
  assert.equal(end.toISOString(), '2027-01-20T20:30:00.000Z');
  assert.deepEqual(currentJalaliYearMonth(new Date(+start - 1)), { year: 1405, month: 9 });
  assert.deepEqual(currentJalaliYearMonth(start), { year: 1405, month: 10 });
  assert.deepEqual(currentJalaliYearMonth(end), { year: 1405, month: 11 });
});

test('all displayed month ranges join across years, including old Iran summer time', () => {
  assert.equal(jalaliMonthRange(1401, 4)!.start.getUTCHours(), 19);
  for (let year = 1400; year <= 1405; year++) {
    for (let month = 1; month <= 12; month++) {
      const { start, end } = jalaliMonthRange(year, month)!;
      const next = jalaliMonthRange(month === 12 ? year + 1 : year, month % 12 + 1)!;
      assert.equal(+end, +next.start);
      assert.deepEqual(currentJalaliYearMonth(start), { year, month });
      assert.deepEqual(currentJalaliYearMonth(new Date(+end - 1)), { year, month });
    }
  }
});
