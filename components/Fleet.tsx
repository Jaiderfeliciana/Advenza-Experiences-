import Image, { type StaticImageData } from "next/image";
import suburban from "@/assets/images/fleet-suburban.jpg";
import transit from "@/assets/images/fleet-transit.jpg";
import county from "@/assets/images/fleet-county.jpg";
import type { VehicleName } from "@/lib/site";
import Dots from "./Dots";
import ReserveLink from "./ReserveLink";
import { Check, People } from "./icons";

type Package = { name: string; tag?: string; prices: [string, string][]; perks?: string[] };
type Vehicle = {
  name: VehicleName;
  badge: string;
  kind: string;
  passengers: number;
  desc: string;
  img: StaticImageData;
  alt: string;
  pos: string;
  packages: Package[];
};

const BAR_HOPPING: Package = { name: "Bar hopping", prices: [["3 hours", "$275"], ["4 hours", "$360"]] };

const FLEET: Vehicle[] = [
  {
    name: "Chevrolet Suburban",
    badge: "Executive",
    kind: "Luxury SUV",
    passengers: 6,
    desc: "Airport transfers, VIP rides, couples and small groups.",
    img: suburban,
    alt: "Advenza's black Chevrolet Suburban by the beach in Aruba",
    pos: "52% 58%",
    packages: [
      { name: "Transfer", prices: [["One way", "$70"], ["Round trip", "$135"]], perks: ["Cold bottled water included"] },
      { name: "VIP transfer", tag: "VIP", prices: [["One way", "$130"], ["Round trip", "$235"]], perks: ["Bottle of champagne for 2 included"] },
    ],
  },
  {
    name: "Ford Transit",
    badge: "Groups",
    kind: "Passenger van",
    passengers: 10,
    desc: "Families, friend groups, airport transfers and island tours.",
    img: transit,
    alt: "Advenza's black Ford Transit passenger van",
    pos: "60% 55%",
    packages: [
      {
        name: "Transfer",
        prices: [["One way", "$69"], ["Round trip", "$125"]],
        perks: ["Price covers up to 6 passengers", "$10 for each additional passenger"],
      },
      BAR_HOPPING,
    ],
  },
  {
    name: "Hyundai County",
    badge: "Parties",
    kind: "Group bus",
    passengers: 25,
    desc: "Airport Transfer Shuttle, Island Tours, Bar Hopping and the Pariba Experience.",
    img: county,
    alt: "Advenza's black Hyundai County bus",
    pos: "60% 55%",
    packages: [
      { name: "Island tour", prices: [["Per person", "$25"]], perks: ["Air-conditioned, up to 25 passengers"] },
      {
        name: "Private island & night tours",
        tag: "Private",
        prices: [["3 hours", "$390"], ["4 hours", "$480"]],
        perks: ["Water and milk popsicles by Boli Aruba included", "Own the bus — just for your family, with a history-teller driver"],
      },
      BAR_HOPPING,
    ],
  },
];

export default function Fleet() {
  return (
    <section id="fleet" aria-label="Our fleet" className="fleet sec-line">
      <Dots x="84%" y="14%" />
      <div className="container">
        <div className="fleet-head">
          <div>
            <div className="eyebrow" data-fx="up">Our fleet</div>
            <h2 className="h2">
              <span data-fx="fill">the right ride</span>
              <span data-fx="fill" className="red">for every group</span>
            </h2>
          </div>
          <p className="lead" data-fx="up" style={{ maxWidth: 380 }}>
            From a private executive SUV to a bus for the whole party — every vehicle comes with your own driver.
          </p>
        </div>

        <div className="fleet-grid">
          {FLEET.map((v, i) => (
            <article key={v.name} className="car" data-fx="card" data-i={i}>
              <div className="car-img" data-fx="cardimg">
                <Image src={v.img} alt={v.alt} fill sizes="(max-width: 700px) 100vw, 33vw" style={{ objectPosition: v.pos }} />
                <span className="car-badge">{v.badge}</span>
              </div>
              <div className="car-body">
                <div className="car-kind">{v.kind}</div>
                <h3>{v.name.toLowerCase()}</h3>
                <div className="car-cap"><People />Up to {v.passengers} passengers</div>
                <p className="car-desc">{v.desc}</p>
                <div className="rates">
                  <div className="rates-title">Rates &amp; packages · USD</div>
                  {v.packages.map((p, k) => (
                    <div key={p.name} style={{ display: "contents" }}>
                      {k > 0 && <div className="rates-sep" />}
                      <div className="pkg">
                        <div className="pkg-name">
                          {p.name}
                          {p.tag && <span className="pkg-tag">{p.tag}</span>}
                        </div>
                        {p.prices.map(([label, price]) => (
                          <div key={label} className="price"><span>{label}</span><span>{price}</span></div>
                        ))}
                        {p.perks?.map((perk) => (
                          <div key={perk} className="perk"><Check /><span>{perk}</span></div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
                <ReserveLink vehicle={v.name} />
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
