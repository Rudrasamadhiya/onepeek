import Board from "@/components/Board";
import FinalCta from "@/components/FinalCta";
import Hero from "@/components/Hero";
import MapDemo from "@/components/MapDemo";
import { Compat, DataSources, Faq, Features, Manifesto, Marquee, Resilience } from "@/components/Sections";
import Terminal from "@/components/Terminal";

export default function Home() {
  return (
    <>
      <Hero />
      <Marquee />
      <Manifesto />
      <Terminal />
      <MapDemo />
      <Features />
      <Resilience />
      <DataSources />
      <Board />
      <Compat />
      <Faq />
      <FinalCta />
    </>
  );
}
