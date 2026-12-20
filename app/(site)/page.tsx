import { Suspense } from "react";
import { headers } from "next/headers";
import HeroBanner from "@/src/components/home/HeroBanner";
import CarModelsSlider from "@/src/components/home/CarModelsSlider";
import BrandsSlider from "@/src/components/home/BrandsSlider";
import NewArrivalsSlider from "@/src/components/home/NewArrivalsSlider";
import SpecialOffersSlider from "@/src/components/home/SpecialOffersSlider";
import CategoriesSlider from "@/src/components/home/CategoriesSlider";
import AndroidAppDownload from "@/src/components/home/AndroidAppDownload";
import AnimatedSection from "@/src/components/ui/AnimatedSection";
import { getCarBrands, getCarModels, getPartsBrandsHome } from "@/actions/brands";
import { getHeroBanners, getHeroContent } from "@/actions/hero-banners";
import { getPublicSiteSettings } from '@/actions/site-settings';
import { brandText } from '@/src/lib/storefront';
import { requestSiteUrl, requestStore } from '@/src/lib/request-store';
import { isAndroidAppUserAgent } from "@/src/lib/native-app";

export async function generateMetadata() {
  const siteUrl = await requestSiteUrl();
  return { alternates: { canonical: siteUrl('/') } };
}

async function WholesaleAndroidAppDownload() {
  if (isAndroidAppUserAgent((await headers()).get("user-agent"))) return null;

  if (await requestStore() !== 'WHOLESALE') return null;

  return (
    <AnimatedSection delay={40}>
      <AndroidAppDownload />
    </AnimatedSection>
  );
}

export default async function HomePage() {
  const { siteName } = await getPublicSiteSettings();
  const [spareBrands, carModels, partsBrands, heroContent, heroImages] = await Promise.all([
    getCarBrands(),
    getCarModels(),
    getPartsBrandsHome(),
    getHeroContent(),
    getHeroBanners(),
  ]);

  return (
    <>
      {/* Hero runs its own CSS entrance — no wrapper needed */}
      <HeroBanner
        content={{
          ...heroContent,
          title: brandText(heroContent.title, siteName),
          description: brandText(heroContent.description, siteName),
          button1Text: brandText(heroContent.button1Text, siteName),
          button2Text: brandText(heroContent.button2Text, siteName),
        }}
        images={heroImages}
      />
      
      <Suspense fallback={null}>
        <WholesaleAndroidAppDownload />
      </Suspense>

      <AnimatedSection delay={40}>
        <NewArrivalsSlider />
      </AnimatedSection>

      <AnimatedSection delay={60}>
        <BrandsSlider brands={partsBrands} />
      </AnimatedSection>

      <AnimatedSection delay={40}>
        <SpecialOffersSlider />
      </AnimatedSection>

      <AnimatedSection delay={60}>
        <CategoriesSlider />
      </AnimatedSection>

      <AnimatedSection>
        <CarModelsSlider spareBrands={spareBrands} carModels={carModels} />
      </AnimatedSection>
    </>
  );
}
