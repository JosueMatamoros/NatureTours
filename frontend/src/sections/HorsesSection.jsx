import HorseCard from "../components/aboutUs/HorseCard";
import { FiHeart, FiUsers } from "react-icons/fi";
import { GiPawPrint, GiHorseHead } from "react-icons/gi";
import { useLang } from "../i18n/lang";

// Saludo de cada caballo en español (por id).
const GREETING_ES = {
  1: "¡Hola! Soy Careta, me llamo así por mi carita.",
  2: "¡Hola! Soy Lucero y tengo una marquita en la frente.",
  3: "Hola, soy Mamona y siempre tengo sueño.",
  4: "¡Hola! Soy Rojita y estoy un poquito loca.",
  5: "¡Hey! Soy Mora. También soy blanca, pero de pelo negro.",
  6: "¡Hola! Soy Canela y me encanta comer.",
  7: "¡Hola! Soy Colita y tengo manchas negras por todo el cuerpo.",
  8: "¡Hola! Soy Cola Larga y me llevo muy bien con los niños.",
  9: "¡Saludos! Soy Josefina, la más joven de la familia.",
};

const HORSES = [
  {
    id: 1,
    name: "Careta",
    image: "/horses/caballo1.webp",
    greeting: "Hey there! I'm Careta, named after my little face.",
    centerX: 50,
  },
  {
    id: 2,
    name: "Lucero",
    image: "/horses/caballo2.webp",
    greeting: "Hi! I'm Lucero, and I have a little mark on my forehead.",
    centerX: 50,
  },
  {
    id: 3,
    name: "Mamona",
    image: "/horses/caballo5.webp",
    greeting: "Hi, I'm Mamona, and I'm always feeling sleepy.",
    centerX: 50,
  },
  {
    id: 4,
    name: "Rojita",
    image: "/horses/caballo13.webp",
    greeting: "Hello! I'm Rojita, and I'm a little bit crazy.",
    centerX: 50,
  },
  {
    id: 5,
    name: "Mora",
    image: "/horses/caballo6.webp",
    greeting: "Hey! I'm Mora. I'm also white, but with black hair.",
    centerX: 50,
  },
  {
    id: 6,
    name: "Canela",
    image: "/horses/caballo7.webp",
    greeting: "Hi there! I'm Canela, and I love to eat.",
    centerX: 50,
  },
  {
    id: 7,
    name: "Colita",
    image: "/horses/caballo10.webp",
    greeting: "Hello! I'm Colita, and I have black spots all over my body.",
    centerX: 50,
  },
  {
    id: 8,
    name: "Cola Larga",
    image: "/horses/caballo14.webp",
    greeting: "Hi! I'm Cola Larga, and I'm great with kids.",
    centerX: 20,
  },
  {
    id: 9,
    name: "Josefina",
    image: "/horses/caballo9.webp",
    greeting: "Greetings! I'm Josefina, the youngest in the family.",
    centerX: 50,
  },
];

const CardWrap = ({ children }) => (
  <div className="w-full lg:w-[340px] xl:w-[360px]">{children}</div>
);

export default function HorsesSection({ limit }) {
  const hasLimit = typeof limit === "number" && limit > 0;

  const es = useLang() === "es";
  const horses = es ? HORSES.map((h) => ({ ...h, greeting: GREETING_ES[h.id] ?? h.greeting })) : HORSES;
  const horsesToShow = hasLimit ? horses.slice(0, limit) : horses;

  return (
    <section
      id="horses"
      className="mx-auto max-w-6xl px-6 mt-4 sm:mt-8"
    >
      {/* Header */}
      <div className="text-center">
        <h2 className="text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-6xl">
          {es ? "Conoce a nuestros caballos" : "Meet our horses"}
        </h2>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <span className="inline-flex items-center gap-2 rounded-full bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700 ring-1 ring-rose-100">
            <FiHeart className="h-4 w-4" />
            {es ? "15 corazones" : "15 hearts"}
          </span>

          <span className="hidden sm:inline-block h-1 w-1 rounded-full bg-slate-300" />

          <span className="inline-flex items-center gap-2 rounded-full bg-amber-50 px-4 py-2 text-sm font-medium text-amber-700 ring-1 ring-amber-100">
            <GiPawPrint className="h-4 w-4" />
            {es ? "60 patas" : "60 paws"}
          </span>

          <span className="hidden sm:inline-block h-1 w-1 rounded-full bg-slate-300" />

          <span className="inline-flex items-center gap-2 rounded-full bg-sky-50 px-4 py-2 text-sm font-medium text-sky-700 ring-1 ring-sky-100">
            <FiUsers className="h-4 w-4" />
            {es ? "una familia" : "one family"}
          </span>
        </div>

        <div className="mx-auto mt-6 h-1 w-20 rounded-full bg-slate-200" />
      </div>

      {/* Grid principal */}
      <div className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-3 justify-items-center">
        {horsesToShow.map((horse) => (
          <CardWrap key={horse.id}>
            <HorseCard horse={horse} />
          </CardWrap>
        ))}
      </div>

      {/* La familia sigue creciendo (hay más caballos que fotos) */}
      {!hasLimit && (
        <div className="relative mx-auto mt-12 overflow-hidden rounded-2xl bg-emerald-900 px-6 py-5 text-white shadow-[0_14px_40px_-18px_rgba(6,78,59,0.6)] sm:px-10">
          <GiHorseHead className="pointer-events-none absolute -right-4 -bottom-6 h-36 w-36 text-white/[0.06]" />
          <div className="relative flex flex-col items-center gap-3 text-center sm:flex-row sm:justify-between sm:text-left">
            <div className="flex items-center gap-4">
              <span className="hidden h-11 w-11 shrink-0 place-items-center rounded-full bg-white/10 ring-1 ring-white/20 sm:grid">
                <FiHeart className="h-5 w-5 text-amber-300" />
              </span>
              <div>
                <p className="text-xl font-bold tracking-tight sm:text-2xl">{es ? "…y la familia sigue creciendo" : "…and our family keeps growing"}</p>
                <p className="mt-0.5 text-sm text-emerald-100/80">{es ? "Llegaron caballos nuevos a la manada. Sus fotos vienen en camino." : "New horses have joined the herd. Their photos are on the way."}</p>
              </div>
            </div>
            <span className="shrink-0 rounded-full bg-amber-300 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-emerald-950">
              {es ? "Ven a conocerlos" : "Come meet them"}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
