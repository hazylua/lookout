import type { ReactNode } from "react";

import { t } from "../../shared/i18n";
import { NavItem, part, TabBarItem, Wordmark, type Glyph } from "../../shared/self";

export type Place = { href: string; label: string; icon: Glyph };

type FrameProps = {
  places: readonly Place[];
  current: string;
  title: string;
  children: ReactNode;
};

export function Frame({ places, current, title, children }: FrameProps) {
  return (
    <div {...part("workbench-frame", "frame")}>
      <aside
        {...part("sidebar", "container")}
        data-look="list"
        data-held="workbench-frame.sidebar"
        aria-label={t("app.sidebar")}
      >
        <div {...part("sidebar", "panel")}>
          <div {...part("sidebar", "head")}>
            <div {...part("sidebar", "head-content")}>
              <Wordmark label={t("app.home")} />
            </div>
          </div>
          <nav {...part("sidebar", "navigation")} aria-label={t("app.navigation")}>
            <div {...part("sidebar", "places")}>
              {places.map((place) => (
                <NavItem
                  key={place.href}
                  href={place.href}
                  icon={place.icon}
                  current={place.href === current}
                >
                  {place.label}
                </NavItem>
              ))}
            </div>
          </nav>
        </div>
      </aside>
      <header {...part("workbench-frame", "phone-bar")}>
        <Wordmark held="workbench-frame.phone-wordmark" label={t("app.home")} />
      </header>
      <main {...part("workbench-frame", "main")}>
        <div {...part("workbench-frame", "page-head")}>
          <div {...part("workbench-frame", "heading")}>
            <h1 {...part("workbench-frame", "title")}>{title}</h1>
          </div>
        </div>
        {children}
      </main>
      <nav
        {...part("tab-bar", "container")}
        data-held="workbench-frame.tab-bar"
        aria-label={t("app.navigation")}
      >
        <div {...part("tab-bar", "items")}>
          {places.map((place) => (
            <TabBarItem
              key={place.href}
              href={place.href}
              icon={place.icon}
              current={place.href === current}
            >
              {place.label}
            </TabBarItem>
          ))}
        </div>
      </nav>
    </div>
  );
}
