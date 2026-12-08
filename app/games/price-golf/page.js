import { SiteHeader, SiteFooter } from "../../../components/SiteChrome";
import PriceGolf from "../../../components/PriceGolf";
import "../../site-pages.css";
import "./price-golf.css";

const TITLE = "LI Price Golf | Guess the sold price";
const DESC = "9 holes, 9 real Long Island sales. Guess what each one sold for. The closer you are, the lower your score.";
// Preview: noindex until Lucas launches it. Not in the nav, footer or sitemap.
export const metadata = {
  title: TITLE,
  description: DESC,
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
  alternates: { canonical: "/games/price-golf" },
  openGraph: { url: "/games/price-golf", title: TITLE, description: DESC, siteName: "Dynamic Duo LI", type: "website", images: ["/og-image.png"] },
};

export default function PriceGolfPage() {
  return (
    <>
      <SiteHeader />
      <main className="pg" id="main">
        <PriceGolf />
      </main>
      <SiteFooter />
    </>
  );
}
