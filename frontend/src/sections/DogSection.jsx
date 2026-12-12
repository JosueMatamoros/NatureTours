// Muñeca, la perrita que acompaña las cabalgatas. Tarjeta tipo "perfil":
// foto grande + dos pequeñas, con datos divertidos al lado.
import { GiPawPrint } from "react-icons/gi";
import { FiHeart } from "react-icons/fi";
import { useCopy } from "../i18n/lang";

const COPY = {
  en: {
    facts: [["Job", "Trail buddy"], ["Favorite", "River crossings"], ["Rides joined", "Almost all"]],
    alts: [
      "Muñeca, the Nature Tours dog, sitting at the ranch in La Fortuna",
      "Muñeca swimming in the river during a horseback tour",
      "Muñeca the dog walking through the rainforest in La Fortuna",
    ],
    pill: "Not a horse, but family", title: "Meet Muñeca", name: "Her name means “Doll”",
    text: "She isn't a horse, but she always joins us on our adventures: running ahead on the trail, splashing in the river and making friends with every rider.",
    hi: "Say hi to her on your ride!",
  },
  es: {
    facts: [["Trabajo", "Compañera de sendero"], ["Favorito", "Cruzar ríos"], ["Cabalgatas", "Casi todas"]],
    alts: [
      "Muñeca, la perrita de Nature Tours, sentada en la finca en La Fortuna",
      "Muñeca nadando en el río durante una cabalgata",
      "La perrita Muñeca caminando por el bosque en La Fortuna",
    ],
    pill: "No es un caballo, pero es familia", title: "Conoce a Muñeca", name: "La que nunca se pierde un paseo",
    text: "No es un caballo, pero siempre nos acompaña en nuestras aventuras: corre adelante en el sendero, se tira al río y se hace amiga de cada jinete.",
    hi: "¡Salúdala en tu cabalgata!",
  },
};

export default function DogSection() {
  const c = useCopy(COPY);
  return (
    <section className="mx-auto max-w-6xl px-6 py-16">
      <div className="overflow-hidden rounded-[2rem] bg-[#F5F0E6] ring-1 ring-amber-900/5">
        <div className="grid items-center gap-8 p-5 sm:p-8 lg:grid-cols-[1.15fr_1fr] lg:gap-12 lg:p-10">
          {/* Fotos */}
          <div className="grid grid-cols-3 grid-rows-2 gap-2.5 sm:gap-3">
            <figure className="col-span-2 row-span-2 overflow-hidden rounded-2xl">
              <img
                src="/dog/muneca-sentada.webp"
                alt={c.alts[0]}
                className="h-full w-full object-cover object-[50%_40%] transition duration-700 hover:scale-105"
                loading="lazy"
              />
            </figure>
            <figure className="overflow-hidden rounded-2xl">
              <img
                src="/dog/dog1.webp"
                alt={c.alts[1]}
                className="aspect-square h-full w-full object-cover transition duration-700 hover:scale-105"
                loading="lazy"
              />
            </figure>
            <figure className="overflow-hidden rounded-2xl">
              <img
                src="/dog/dog2.webp"
                alt={c.alts[2]}
                className="aspect-square h-full w-full object-cover transition duration-700 hover:scale-105"
                loading="lazy"
              />
            </figure>
          </div>

          {/* Texto */}
          <div className="relative">
            <GiPawPrint className="pointer-events-none absolute -top-4 right-0 h-20 w-20 rotate-12 text-amber-900/[0.07]" />

            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-amber-800 ring-1 ring-amber-900/10">
              <GiPawPrint className="h-3.5 w-3.5" />
              {c.pill}
            </span>

            <h3 className="mt-4 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
              {c.title}
            </h3>
            <p className="mt-1 text-sm font-medium text-amber-800/80">
              {c.name}
            </p>

            <p className="mt-4 max-w-md text-base leading-relaxed text-slate-600">
              {c.text}
            </p>

            <dl className="mt-6 grid grid-cols-3 gap-2.5">
              {c.facts.map(([label, value]) => (
                <div key={label} className="rounded-2xl bg-white px-3 py-3 text-center shadow-sm ring-1 ring-amber-900/5">
                  <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{label}</dt>
                  <dd className="mt-1 text-[13px] font-bold leading-tight text-slate-800">{value}</dd>
                </div>
              ))}
            </dl>

            <p className="mt-5 inline-flex items-center gap-2 text-sm text-slate-500">
              <FiHeart className="h-4 w-4 text-rose-500" />
              {c.hi}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
