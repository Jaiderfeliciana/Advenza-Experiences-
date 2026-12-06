import Image, { type StaticImageData } from "next/image";
import premium from "@/assets/images/svc-premium.jpg";
import airport from "@/assets/images/svc-airport.jpg";
import barHopping from "@/assets/images/svc-bar-hopping.jpg";
import island from "@/assets/images/svc-island.jpg";
import privateTours from "@/assets/images/svc-private-tours.jpg";

const SERVICES: { name: string; img: StaticImageData; alt: string; pos: string }[] = [
  { name: "premium transportation", img: premium, alt: "Black luxury SUV waiting outside a lit-up resort at night", pos: "60% 70%" },
  { name: "airport transfers", img: airport, alt: "Black passenger van at the airport terminal with travelers and luggage", pos: "55% 75%" },
  { name: "bar hopping", img: barHopping, alt: "Party bus full of guests on a lit-up nightlife street", pos: "45% 55%" },
  { name: "island adventures", img: island, alt: "Black SUV by a divi-divi tree, cacti and turquoise sea", pos: "55% 65%" },
  { name: "private tours", img: privateTours, alt: "Guests and a guide by a black SUV at the lighthouse at sunset", pos: "70% 65%" },
];

export default function Services() {
  return (
    <section aria-label="Services" className="sec-line">
      <div className="svc-grid">
        {SERVICES.map((s, i) => (
          <div key={s.name} className="svc-card" data-fx="up" data-delay={i * 90}>
            <Image src={s.img} alt={s.alt} fill sizes="(max-width: 640px) 50vw, 20vw" style={{ objectPosition: s.pos }} />
            <div className="svc-label">
              <div className="svc-num">{String(i + 1).padStart(2, "0")}</div>
              <div className="svc-name">{s.name}</div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
