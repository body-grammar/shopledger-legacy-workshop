const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const pricing = require('../lib/pricing');
const invoice = require('../lib/invoice');

describe('invoice calculation', function () {
  it('CORRECT BEHAVIOUR: invoice GST and total match the amount billed at order placement', function () {
    const items = [{ id: 1, sku: 'RICE-1', name: 'Rice', hsn: '1006', price: 100, qty: 1 }];
    const billed = pricing.computeTotals(items, '');
    const printed = invoice.computeInvoiceFigures({ items: items, coupon: '' });

    assert.equal(printed.tax, billed.tax);
    assert.equal(printed.cgst, billed.cgst);
    assert.equal(printed.sgst, billed.sgst);
    assert.equal(printed.total, billed.total);
  });

  it('uses the billed HSN slab for invoice GST when gstRate is absent', function () {
    // Mirrors the persisted order item shape created by routes/orders.js.
    const items = [{ id: 1, sku: 'RICE-1', name: 'Rice', hsn: '1006', price: 100, qty: 1 }];
    const billed = pricing.computeTotals(items, '');
    const printed = invoice.computeInvoiceFigures({ items: items, coupon: '' });

    assert.equal(billed.tax, 5);
    assert.equal(billed.total, 105);
    assert.equal(printed.rows[0].gstPercent, 5);
    assert.equal(printed.tax, billed.tax);
    assert.equal(printed.cgst, billed.cgst);
    assert.equal(printed.sgst, billed.sgst);
    assert.equal(printed.total, billed.total);
  });

  it('uses the same capped, pre-tax coupon math for billing and invoice', function () {
    const items = [{ id: 2, sku: 'BULK-1', name: 'Bulk goods', hsn: '0902', price: 3000, qty: 1 }];
    const billed = pricing.computeTotals(items, 'SAVE10');
    const printed = invoice.computeInvoiceFigures({ items: items, coupon: 'SAVE10' });

    assert.equal(billed.subtotal, 3000);
    assert.equal(billed.discount, 150); // 10% of subtotal, capped by SAVE10.maxDiscount
    assert.equal(billed.tax, 513); // 18% of the post-discount taxable amount
    assert.equal(billed.total, 3363);

    assert.equal(printed.subtotal, 3000);
    assert.equal(printed.tax, billed.tax);
    assert.equal(printed.discount, billed.discount);
    assert.equal(printed.total, billed.total);
  });

  it('does not apply a coupon in the invoice when the configured minimum subtotal is not met', function () {
    const items = [{ id: 3, sku: 'SMALL-1', name: 'Small order', hsn: '0902', price: 100, qty: 1 }];
    const billed = pricing.computeTotals(items, 'SAVE10');
    const printed = invoice.computeInvoiceFigures({ items: items, coupon: 'SAVE10' });

    assert.equal(billed.discount, 0); // SAVE10 minimum is ₹500
    assert.equal(billed.total, 118);
    assert.equal(printed.discount, billed.discount);
    assert.equal(printed.tax, billed.tax);
    assert.equal(printed.total, billed.total);
  });

  it('does not render a reconciliation warning when invoice and billed totals match', function () {
    const order = {
      id: 101,
      date: '01/01/2026',
      customer: 'In-memory customer',
      paymentMode: 'cash',
      status: 'completed',
      items: [{ id: 4, sku: 'RICE-1', name: 'Rice', hsn: '1006', price: 100, qty: 1 }],
      coupon: '',
      total: 105
    };
    const html = invoice.render(order);

    assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
    assert.match(html, /Invoice Total[\s\S]*₹105\.00/);
  });
});
