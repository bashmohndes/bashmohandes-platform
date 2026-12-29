// Pure subscription logic mirrored by SQL (submit_subscription / approve_payment /
// has_active_subscription / get_lesson) for local acceptance tests.
export const PRICE = 35000, DAYS = 30;
export function submitPayment({price=PRICE, amount, receipt, existing=[]}) {
  if (!receipt) return {error:"receipt_required"};
  if (amount !== price) return {error:"amount_mismatch", price};
  if (existing.some(s=>s.status==="pending")) return {error:"already_pending"};
  return {status:"pending", amount};
}
export function decidePayment(sub, approve, now=new Date(), activeExpires=null, days=DAYS) {
  if (!sub || sub.status!=="pending") return {error:"already_decided"};
  if (!approve) return {...sub, status:"rejected", decided_at:now.toISOString()};
  const base = activeExpires && new Date(activeExpires)>now ? new Date(activeExpires) : now;
  const expires = new Date(base.getTime()+days*86400000);
  return {...sub, status:"approved", decided_at:now.toISOString(), expires_at:expires.toISOString()};
}
export function hasActive(subs=[], now=new Date()) {
  return subs.some(s=>s.status==="approved" && s.expires_at && new Date(s.expires_at)>now);
}
export function canOpenLesson({isFree, subs=[], isAdmin=false, now=new Date()}) {
  return Boolean(isFree || isAdmin || hasActive(subs, now));
}
export function daysLeft(sub, now=new Date()) {
  if (!sub?.expires_at) return null;
  return Math.max(0, Math.ceil((new Date(sub.expires_at)-now)/86400000));
}
export const expiringSoon = (sub, now=new Date()) =>
  sub?.status==="approved" && hasActive([sub],now) && daysLeft(sub,now)<=3;
