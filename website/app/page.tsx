import Board from "@/components/Board";
import FinalCta from "@/components/FinalCta";
import Hero from "@/components/Hero";
import MapDemo from "@/components/MapDemo";
import { Compat, DataSources, Faq, Features, Manifesto, Marquee, Outputs, Resilience } from "@/components/Sections";
import Terminal from "@/components/Terminal";

export default function Home() {
  return (
    <>
      <Hero />
      <Marquee />
      <Manifesto />
      <Terminal />
      <Outputs />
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
