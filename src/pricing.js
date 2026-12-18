// Preview of the server's price rules, so the POS can show discounts (also offline). The server re-prices every sale itself,
// so the receipt number and totals from the server are the ones that count.
const kobo = (n) => Math.round(n * 100) / 100;

export function discountAmount(price, qty, type, value) {
  const gross = price * qty;
  const raw = type === 'percent' ? (gross * Math.min(value, 100)) / 100
    : type === 'fixed' ? Math.min(value, price) * qty
    : type === 'amount' ? value : 0;
  return kobo(Math.min(Math.max(raw, 0), gross));
}

const live = (p, now) => (!p.starts_at || new Date(p.starts_at) <= now) && (!p.ends_at || new Date(p.ends_at) >= now);

export function bestPromotion(product, qty, now = new Date()) {
  let best = null;
  for (const p of product.promotions || []) {
    if (!live(p, now)) continue;
    const amount = discountAmount(product.selling_price, qty, p.type, Number(p.value));
    if (amount > 0 && (!best || amount > best.amount)) best = { amount, label: promoLabel(p), type: p.type, value: Number(p.value) };
  }
  return best;
}

export const promoLabel = (p) => `${p.name} (${p.type === 'percent' ? `${Number(p.value)}% off` : `₦${Number(p.value)} off each`})`;

/** One cart line -> { gross, discount, net, label, source }. line.manual = {type, value} overrides promotions. */
export function priceLine(line) {
  const gross = kobo(line.selling_price * line.qty);
  if (line.manual?.value > 0) {
    const amount = discountAmount(line.selling_price, line.qty, line.manual.type, Number(line.manual.value));
    return { gross, discount: amount, net: kobo(gross - amount), label: 'Discount', source: 'manual' };
  }
  const best = bestPromotion(line, line.qty);
  return best ? { gross, discount: best.amount, net: kobo(gross - best.amount), label: best.label, source: 'promotion' } : { gross, discount: 0, net: gross };
}
