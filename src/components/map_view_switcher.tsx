import { Tab, Tabs } from "@heroui/react";
import type { Key } from "react";
import { useTranslation } from "react-i18next";
import { TbMap, TbPhotoPin } from "react-icons/tb";
import { useNavigate } from "react-router-dom";

export type MapView = "regions" | "photos";

export interface MapViewSwitcherProps {
  view: MapView;
  isHidden?: boolean;
}

// The floating regions ⇄ photos switcher for /map: a stock HeroUI Tabs whose
// tabList borrows the sidebar card's blur treatment. It is rendered by the
// map shell, outside the cross-fading views, so it stays put while they swap.
// Switching only rewrites ?view= — ?country= (kept fresh by the views
// themselves) rides along untouched.
export default function MapViewSwitcher({ view, isHidden = false }: MapViewSwitcherProps) {
  const navigate = useNavigate();
  const { t } = useTranslation();

  const switchView = (key: Key) => {
    if (key === view) return;
    const params = new URLSearchParams(window.location.search);
    if (key === "photos") params.set("view", "photos");
    else params.delete("view");
    const search = params.toString();
    navigate({ pathname: "/map", search: search ? `?${search}` : "" });
  };

  return (
    <div
      // visibility rides the same transition: it flips only after the fade-out
      // finishes (and instantly on fade-in), taking the hidden control out of
      // the tab order and the accessibility tree — opacity alone leaves an
      // invisible tablist that arrow keys can still "select" into navigation
      className={`pointer-events-none fixed inset-x-0 bottom-[calc(1.5rem+env(safe-area-inset-bottom))] z-30 flex justify-center transition-[opacity,visibility] duration-300 ${
        isHidden ? "invisible opacity-0" : "visible opacity-100"
      }`}
    >
      <Tabs
        aria-label={t("map.view_switcher")}
        selectedKey={view}
        onSelectionChange={switchView}
        size="lg"
        radius="lg"
        classNames={{
          base: isHidden ? "pointer-events-none" : "pointer-events-auto",
          tabList: "bg-content1/80 shadow-medium backdrop-blur-md",
        }}
      >
        <Tab
          key="regions"
          titleValue={t("map.view.regions")}
          title={
            <span className="flex items-center gap-1.5">
              <TbMap aria-hidden="true" size={17}/>
              <span>{t("map.view.regions")}</span>
            </span>
          }
        />
        <Tab
          key="photos"
          titleValue={t("map.view.photos")}
          title={
            <span className="flex items-center gap-1.5">
              <TbPhotoPin aria-hidden="true" size={17}/>
              <span>{t("map.view.photos")}</span>
            </span>
          }
        />
      </Tabs>
    </div>
  );
}
