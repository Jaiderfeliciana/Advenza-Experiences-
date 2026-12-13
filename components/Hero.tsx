import Image from "next/image";
import heroImg from "@/assets/images/hero-suburban-night.jpg";
import logo from "@/assets/images/logo.png";
import { CONTACT } from "@/lib/site";
import { WhatsAppOutline } from "./icons";

export default function Hero() {
  return (
    <section id="top" className="hero" aria-label="Arrive like a VIP" data-fx="hero">
      <div className="hero-stage">
        <Image
          src={heroImg}
          alt="Advenza's black Chevrolet Suburban with its headlights on, on a wet street at night"
          fill
          priority
          sizes="100vw"
          className="hero-img"
          data-fx="hero-img"
        />
        <div className="hero-shade" aria-hidden="true" data-fx="hero-shade" />
        <div className="hero-fade" aria-hidden="true" data-fx="hero-fade" />

        <header className="site-header">
          <a href="#top" aria-label="Advenza Experience home" className="logo">
            <Image src={logo} alt="Advenza" width={132} height={132} priority />
          </a>
          <nav aria-label="Main" className="nav">
            <a href="#fleet">Fleet</a>
            <a href="#booking">Book</a>
            <a href="#partner">Partners</a>
            <a href="#contact">Contact</a>
            <a href={CONTACT.pay} target="_blank" rel="noopener">Pay</a>
            <a href={CONTACT.whatsapp} className="nav-wa">
              <WhatsAppOutline />
              WhatsApp
            </a>
          </nav>
        </header>

        <div className="hero-text" data-fx="hero-text">
          <div className="eyebrow">Advenza Experience · Aruba</div>
          <h1>
            <span className="ln"><span>arrive</span></span>
            <span className="ln d2 red"><span>like a vip</span></span>
          </h1>
          <p className="hero-lead fu">
            Private transport across Aruba in a Chevrolet Suburban, Ford Transit or Hyundai County bus. Airport
            transfers, island tours and nights out.
          </p>
          <div className="hero-ctas fu2">
            <a href="#booking" className="btn btn-red" data-fx="mag">Book your ride</a>
            <a href="#fleet" className="btn btn-ghost">See the fleet</a>
          </div>
        </div>

        <div className="hero-cue" aria-hidden="true" data-fx="hero-cue">Scroll</div>
      </div>
    </section>
  );
}
