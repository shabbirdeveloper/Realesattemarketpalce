import PropertyBrowser from "./PropertyBrowser.jsx";

/** Properties page — same search + filters + grid as Home, without the hero. */
export default function ListingsPage() {
  return <PropertyBrowser withHero={false} syncUrl title="All Properties" />;
}
