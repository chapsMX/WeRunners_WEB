import { useTranslations } from "next-intl";
import { BRANDS, BrandLogo } from "@/components/brand-logos";

// "We Runners powered by" + the device brands runners can connect. Sits right
// under How it works (same background, no divider), so it reads as its close.
export default function PoweredBy() {
  const t = useTranslations();

  return (
    <section id="powered-by" className="pb-24 bg-surface-alt">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <p className="text-center text-muted text-sm uppercase tracking-widest font-medium mb-10">
          {t("poweredby.label")}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-x-16 gap-y-10 text-foreground">
          {BRANDS.map((brand) => (
            <span key={brand}>
              <span className="sm:hidden">
                <BrandLogo brand={brand} textHeight={30} />
              </span>
              <span className="hidden sm:block">
                <BrandLogo brand={brand} textHeight={44} />
              </span>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
