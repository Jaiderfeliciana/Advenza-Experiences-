import { CONTACT, CREATED_BY } from "@/lib/site";
import Dots from "./Dots";
import { Card, Facebook, Instagram, Mail, Phone, Pin, TikTok, WhatsAppRing } from "./icons";

export default function Footer() {
  const items = [
    { href: CONTACT.phoneHref, icon: <Phone />, label: "Phone", value: CONTACT.phoneDisplay },
    { href: CONTACT.whatsapp, icon: <WhatsAppRing />, label: "WhatsApp", value: CONTACT.phoneDisplay },
    { href: CONTACT.pay, icon: <Card />, label: "Pay online", value: "Card payment", external: true },
    { href: `mailto:${CONTACT.email}`, icon: <Mail size={22} color="#E3262B" width={1.8} />, label: "Email", value: CONTACT.email },
    { href: CONTACT.facebook, icon: <Facebook />, label: "Facebook", value: "Advenza Experience" },
    { href: CONTACT.instagram, icon: <Instagram />, label: "Instagram", value: CONTACT.instagramHandle },
    { href: CONTACT.tiktok, icon: <TikTok />, label: "TikTok", value: CONTACT.tiktokHandle },
  ];

  return (
    <footer id="contact" className="footer">
      <Dots x="80%" y="24%" />
      <div className="container">
        <div className="footer-cta">
          <h2 className="h2" data-fx="grow">
            <span>let&apos;s plan</span>
            <span className="red">your aruba</span>
          </h2>
          <a href={CONTACT.whatsapp} className="btn-white" data-fx="mag">Start your reservation</a>
        </div>

        <div className="contacts">
          {items.map((c, i) => (
            <a key={c.label} href={c.href} {...("external" in c ? { target: "_blank", rel: "noopener" } : {})} className="contact" data-fx="up" data-delay={i * 90}>
              <span className="contact-icon">{c.icon}</span>
              <span className="contact-text"><span>{c.label}</span><span>{c.value}</span></span>
            </a>
          ))}
          <div className="contact" data-fx="up" data-delay={540}>
            <span className="contact-icon"><Pin /></span>
            <span className="contact-text">
              <span>Location</span><span>{CONTACT.location}</span><span>{CONTACT.hours}</span>
            </span>
          </div>
        </div>

        <div className="legal">
          <span>© {new Date().getFullYear()} Advenza Experience</span>
          <span>Premium Transport Experience</span>
          {CREATED_BY.name && (
            <span className="credit">
              Made &amp; powered by{" "}
              {CREATED_BY.url ? <a href={CREATED_BY.url} target="_blank" rel="noopener">{CREATED_BY.name}</a> : CREATED_BY.name}
            </span>
          )}
        </div>
      </div>
    </footer>
  );
}
