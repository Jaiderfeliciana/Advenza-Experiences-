import { getSettings, listCommissions, listPartners } from "@/lib/db";
import { requireAdmin, Shell } from "../ui";
import Sheets from "./Sheets";

export const dynamic = "force-dynamic";
export const metadata = { title: "Partners and commissions" };

export default async function PartnersPage() {
  await requireAdmin();
  const [partners, rows, settings] = await Promise.all([listPartners(), listCommissions(), getSettings()]);
  const rate = Number(settings.commission_rate?.v ?? 15);
  return (
    <Shell signedIn>
      <Sheets
        initialRate={Number.isFinite(rate) ? rate : 15}
        initialRows={rows}
        initialPartners={partners.map((p) => ({ id: p.id, name: p.name, last_name: p.last_name, company: p.company, phone: p.phone, email: p.email, rate: p.rate }))}
      />
    </Shell>
  );
}
