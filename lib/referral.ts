// A partner's link is the website address with ?partner=<number>. The browser remembers it for 60 days,
// so a guest who opens the link today and books next week is still credited to that partner.
const KEY = "advenzaPartner";
const DAYS = 60;

export function rememberPartner() {
  try {
    const id = Number(new URLSearchParams(window.location.search).get("partner"));
    if (id > 0) localStorage.setItem(KEY, JSON.stringify({ id, at: Date.now() }));
  } catch { /* private mode etc. */ }
}

export function currentPartner(): number {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "null");
    if (v && v.id > 0 && Date.now() - v.at < DAYS * 86400000) return Number(v.id);
  } catch { /* ignore */ }
  return 0;
}
