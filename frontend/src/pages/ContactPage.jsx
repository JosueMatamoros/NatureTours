import { useLocation } from "react-router-dom";
import ContactForm from "../components/contact/ContactForm";
import ContactInfoPanel from "../components/contact/ContactInfoPanel";
import Navbar from "../components/home/Navbar";
import Footer from "../components/home/Footer";
import { usePageSEO } from "../hooks/useSEO";
import { useLang, usePaths } from "../i18n/lang";

export default function ContactPage() {
  const location = useLocation();
  const initialMessage = location.state?.message || "";
  const es = useLang() === "es";
  const P = usePaths();
  usePageSEO("contact");

  return (
    <div>
      <Navbar variant="solid" />
      <main className="mx-auto w-[min(1100px,92%)] py-10">
        <div className="grid gap-6 lg:grid-cols-2 items-stretch">
          <div className="h-full">
            <ContactInfoPanel
              phoneDisplay="+506 8182 4352"
              phoneE164="50681824352"
              servicesHref={P.services}
              policiesHref="/policies"
              whatsappMessage={es ? "Hola, me gustaría más información sobre el tour." : "Hello, I would like more information about the tour."}
            />
          </div>

          <div className="h-full">
            <ContactForm
              initialMessage={initialMessage}
              onSubmit={(data) => {
                console.log("submit contact:", data);
              }}
            />
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
