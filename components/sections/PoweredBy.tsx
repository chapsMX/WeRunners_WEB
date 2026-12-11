import { useTranslations } from "next-intl";
import { BRANDS, BrandLogo } from "@/components/brand-logos";

// "We Runners powered by" + the device brands runners can connect.
export default function PoweredBy() {
  const t = useTranslations();

  return (
    <section id="powered-by" className="py-16 bg-surface-alt border-t border-line">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <p className="text-center text-muted text-sm uppercase tracking-widest font-medium mb-8">
          {t("poweredby.label")}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-x-14 gap-y-8 text-foreground">
          {BRANDS.map((brand) => (
            <BrandLogo key={brand} brand={brand} textHeight={22} />
          ))}
        </div>
      </div>
    </section>
  );
}
