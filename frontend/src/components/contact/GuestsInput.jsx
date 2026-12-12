import { useLang } from "../../i18n/lang";

export default function GuestsInput({ value = 1, onChange, min = 1, max = 40 }) {
  const es = useLang() === "es";
  const decrease = () => {
    if (value > min) onChange(value - 1);
  };

  const increase = () => {
    if (value < max) onChange(value + 1);
  };

  return (
    <div className="rounded-2xl flex items-center mt-2 w-min ">
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={decrease}
          disabled={value <= min}
          aria-label={es ? "Una persona menos" : "One person less"}
          className="h-11 w-11 rounded-xl bg-[#F5F5F0] flex items-center justify-center text-xl text-emerald-800 transition disabled:opacity-40 hover:bg-emerald-50 active:scale-95"
        >
          −
        </button>

        <span className="w-6 text-center font-semibold text-gray-900">
          {value}
        </span>

        <button
          type="button"
          onClick={increase}
          disabled={value >= max}
          aria-label={es ? "Una persona más" : "One person more"}
          className="h-11 w-11 rounded-xl bg-[#F5F5F0] flex items-center justify-center text-xl text-emerald-800 transition disabled:opacity-40 hover:bg-emerald-50 active:scale-95"
        >
          +
        </button>
      </div>
    </div>
  );
}
