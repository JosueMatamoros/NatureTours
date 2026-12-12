import { FaLeaf, FaCoffee } from "react-icons/fa";
import { useCopy } from "../../i18n/lang";

const COPY = {
  en: {
    kicker: "Refreshments", title: "Local Flavors",
    intro: "Depending on availability, we offer a selection of local refreshments to enhance your experience. Enjoy the authentic taste of Costa Rica during your adventure.",
    fruits: ["Fresh Tropical Fruits", "Seasonal fruits harvested locally, including mango, papaya, and pineapple."],
    drinks: ["Beverages", "Homemade natural fruit drinks, sugarcane juice, or coconut water."],
    note: ["Note:", "Refreshments are offered based on availability and are not guaranteed. Please bring water if you prefer."],
    alt: "Fresh tropical fruits from Costa Rica",
  },
  es: {
    kicker: "Refrigerio", title: "Sabores locales",
    intro: "Según la disponibilidad, ofrecemos una selección de refrigerios locales para completar tu experiencia. Disfruta el sabor auténtico de Costa Rica durante tu aventura.",
    fruits: ["Frutas tropicales frescas", "Frutas de temporada cosechadas en la zona, como mango, papaya y piña."],
    drinks: ["Bebidas", "Refrescos naturales caseros, jugo de caña o agua de pipa."],
    note: ["Nota:", "Los refrigerios dependen de la disponibilidad y no están garantizados. Si prefieres, trae tu propia agua."],
    alt: "Frutas tropicales frescas de Costa Rica",
  },
};

export default function LocalFlavors() {
  const c = useCopy(COPY);
  return (
    <section className="w-full">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:py-10 sm:px-6 lg:px-8">
        {/* Header */}
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-emerald-600">
            {c.kicker}
          </p>
          <h2 className=" text-4xl font-extrabold text-gray-900">
            {c.title}
          </h2>
          <p className="mt-4 max-w-3xl text-lg text-gray-600 leading-relaxed">
            {c.intro}
          </p>
        </div>
        <div className="flex flex-col md:flex-row items-stretch gap-6 my-6">
          {/* Texto */}
          <div className="space-y-4 flex-1">
            <div className="flex items-start gap-4 rounded-2xl border border-gray-200 p-6">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <FaLeaf size={20} />
              </div>
              <div>
                <h3 className="text-xl font-extrabold text-gray-900">
                  {c.fruits[0]}
                </h3>
                <p className="mt-1 text-gray-600">
                  {c.fruits[1]}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4 rounded-2xl border border-gray-200 p-6">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <FaCoffee size={20} />
              </div>
              <div>
                <h3 className="text-xl font-extrabold text-gray-900">
                  {c.drinks[0]}
                </h3>
                <p className="mt-1 text-gray-600">
                  {c.drinks[1]}
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-emerald-50 p-5 text-sm text-emerald-900">
              <span className="font-semibold">{c.note[0]}</span> {c.note[1]}
            </div>
          </div>

          {/* Imagen */}
          <div className="flex-1">
            <img
              src="/resources/fruits.webp"
              alt={c.alt}
              className="h-full w-full object-cover rounded-3xl"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
