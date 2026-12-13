export const CONTACT = {
  phoneDisplay: "+297 699 1222",
  phoneHref: "tel:+2976991222",
  whatsapp: "https://wa.me/2976991222",
  email: "advenzaexperiences@gmail.com",
  facebook: "https://www.facebook.com/share/1cypxf6fBp/",
  instagram: "https://www.instagram.com/advenzaruba/",
  instagramHandle: "@advenzaruba",
  tiktok: "https://www.tiktok.com/@advenzaexperiences1",
  tiktokHandle: "@advenzaexperiences1",
  location: "Hyatt Place Aruba, Oranjestad",
  hours: "Open 24 hours, 7 days a week",
  /** Online payment page (card). */
  pay: "https://quickclick.com/r/siu9k",
};

export type VehicleName = "Chevrolet Suburban" | "Ford Transit" | "Hyundai County";

export const VEHICLE_CAPACITY: Record<VehicleName, number> = {
  "Chevrolet Suburban": 6,
  "Ford Transit": 10,
  "Hyundai County": 25,
};

export const VEHICLE_OPTIONS = [
  "Chevrolet Suburban",
  "Ford Transit",
  "Hyundai County",
  "Not sure — recommend one",
] as const;

export const ALL_SERVICES = [
  "Premium Transportation",
  "Airport Transfer",
  "Island Tour",
  "Private Tour",
  "Bar Hopping",
  "Pariba Experience",
];

export const BUS_SERVICES = ["Airport Transfer", "Island Tour", "Bar Hopping", "Pariba Experience"];

export const TOUR_STOPS: { title: string; items: string[] }[] = [
  {
    title: "Sights & landmarks",
    items: [
      "California Lighthouse", "Alto Vista Chapel", "Bushiribana Gold Mill Ruins", "Casibari Rock Formations",
      "Ayo Rock Formations", "Hooiberg", "Arikok Park – Fontein & Quadirikiri Caves", "Downtown Oranjestad & Main Street",
      "Fort Zoutman & Willem III Tower", "San Nicolas Street Art", "Butterfly Farm", "Donkey Sanctuary",
      "Philip's Animal Garden", "Aruba Aloe Factory", "Balashi Brewery",
    ],
  },
  {
    title: "Beaches",
    items: ["Eagle Beach", "Palm Beach", "Arashi Beach", "Malmok Beach", "Boca Catalina", "Mangel Halto", "Baby Beach", "Druif Beach", "Surfside Beach"],
  },
  {
    title: "Restaurants",
    items: [
      "Zeerovers", "Flying Fishbone", "Gasparito", "Madame Janette", "Elements", "Quinta del Carmen",
      "L.G. Smith's Steak & Chop House", "Hostaria Da' Vittorio", "Aqua Grill", "2 Fools and a Bull", "Barefoot",
      "Gaia House of Grill", "Bogart's Aruba", "Nusa Harbour", "Cheflife", "Bohemian", "The West Deck",
      "The Dutch Pancake House", "Battata Beach Bar",
    ],
  },
  {
    title: "Bars, nightclubs & casinos",
    items: [
      "Gusto Nightclub", "MooMba Beach Bar", "Bugaloe Beach Bar & Grill", "Baru (ex Sandbar)", "South Beach Lounge",
      "Kalibra Aruba", "Sopranos Piano Bar", "Nos Clubhuis", "Pelican's Nest", "Zombie Room", "Vudú Room", "Alfie's",
      "Apotek Speakeasy", "Surfside Beach Bar", "Rum's Reef", "Stellaris Casino",
    ],
  },
];

export const AIRLINES = [
  "American Airlines", "JetBlue", "Delta Air Lines", "United Airlines", "Southwest Airlines", "Sun Country Airlines",
  "Air Canada", "WestJet", "Air Transat", "Porter Airlines", "KLM Royal Dutch Airlines", "TUI", "Copa Airlines",
  "LATAM Airlines", "Avianca", "Wingo", "Arajet", "Divi Divi Air", "EZAir", "Winair", "Surinam Airways",
];

export const PLACES = [
  "Queen Beatrix International Airport (AUA)", "Aruba Cruise Terminal – Oranjestad", "Hyatt Place Aruba Airport",
  "Renaissance Wind Creek Aruba Resort – Oranjestad", "Brickell Bay Beach Club – Palm Beach", "Montana Eco Resort Aruba",
  "Hilton Aruba Caribbean Resort & Casino – Palm Beach", "Hyatt Regency Aruba Resort, Spa & Casino – Palm Beach",
  "Aruba Marriott Resort & Stellaris Casino – Palm Beach", "Marriott's Aruba Ocean Club – Palm Beach",
  "Marriott's Aruba Surf Club – Palm Beach", "The Ritz-Carlton, Aruba – Palm Beach", "Holiday Inn Resort Aruba – Palm Beach",
  "Barceló Aruba – Palm Beach", "Riu Palace Aruba – Palm Beach", "Riu Palace Antillas – Palm Beach",
  "Playa Linda Beach Resort – Palm Beach", "Radisson Blu Aruba – Palm Beach", "Embassy Suites by Hilton Aruba – Palm Beach",
  "Courtyard by Marriott Aruba Resort – Palm Beach", "Divi Aruba Phoenix Beach Resort – Palm Beach",
  "Boardwalk Small Hotel – Palm Beach", "Blue Residences – Palm Beach", "Azure Beach Residences – Palm Beach",
  "Las Islas Condominiums – Palm Beach", "Palm Aruba Condos – Palm Beach", "The Cove Aruba – Palm Beach",
  "Bucuti & Tara Beach Resort – Eagle Beach", "Amsterdam Manor Beach Resort – Eagle Beach", "La Cabana Beach Resort – Eagle Beach",
  "Costa Linda Beach Resort – Eagle Beach", "Casa del Mar Beach Resort – Eagle Beach", "Aruba Beach Club – Eagle Beach",
  "Manchebo Beach Resort & Spa – Eagle Beach", "MVC Eagle Beach – Eagle Beach", "Eagle Aruba Resort – Eagle Beach",
  "Oceania Residences – Eagle Beach", "The Pearl Aruba – Eagle Beach", "Arena Condos – Eagle Beach",
  "Aruba Breeze Condominiums – Eagle Beach", "Windows on Aruba – Eagle Beach", "Divi Aruba All Inclusive – Druif Beach",
  "Tamarijn Aruba All Inclusive – Druif Beach", "Divi Village Golf & Beach Resort – Druif", "Divi Dutch Village Beach Resort – Druif",
  "Tierra del Sol Resort – Malmok", "Gold Coast Aruba – Malmok",
];

/** Hotels and resorts to pick from in the partner sign-up (the places list, without the area or the airport). */
export const PARTNER_COMPANIES = [...new Set(
  PLACES.filter((p) => !/Airport|Cruise Terminal/.test(p)).map((p) => p.split(" – ")[0]),
)].sort((a, b) => a.localeCompare(b));

export const TIMES: { value: string; label: string }[] = (() => {
  const out: { value: string; label: string }[] = [];
  for (let m = 0; m < 24 * 60; m += 30) {
    const h24 = Math.floor(m / 60);
    const h = h24 % 12 === 0 ? 12 : h24 % 12;
    const value = `${h}:${m % 60 === 0 ? "00" : "30"} ${h24 < 12 ? "AM" : "PM"}`;
    const label = m === 0 ? `${value} (midnight)` : m === 720 ? `${value} (noon)` : value;
    out.push({ value, label });
  }
  return out;
})();

/** The owner's booking planner (a private page on claude.ai; only people it is shared with can open it). */
/** Emails from these addresses are booking requests: the Google script adds each one to the admin panel. */
/** "Made & powered by" tag at the bottom of the website and the admin panel. Hidden while the name is empty. */
export const CREATED_BY = { name: "Jaider Feliciana", url: "https://www.jaiderfeliciana.com" };

export const BOOKING_EMAIL_SENDERS = ["natovdbiezen@gmail.com"];

export const PLANNER_URL = "https://claude.ai/artifact/WzduFtQcgaXDHtu7Ru8tv8";
