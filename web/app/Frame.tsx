import type { ReactNode } from "react";

import { t } from "../text";
import { NavItem, part, TabBarItem, ToolIcon, Wordmark, type Glyph } from "../self";
import { TOOL_ICON } from "./tool-icon";

export type Place = { href: string; label: string; icon: Glyph };

type FrameProps = {
  places: readonly Place[];
  current: string;
  tools: { labeled: ReactNode; icon: ReactNode };
  children: ReactNode;
};

export function Frame({ places, current, tools, children }: FrameProps) {
  return (
    <div {...part("workbench-frame", "frame")}>
      <aside {...part("sidebar", "container")} data-look="list" data-held="workbench-frame.sidebar">
        <div {...part("sidebar", "panel")}>
          <div {...part("sidebar", "head")}>
            <div {...part("sidebar", "head-content")}>
              <Wordmark size="sidebar" label={t("app.home")} />
              <ToolIcon {...TOOL_ICON} />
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
          <div {...part("sidebar", "foot")}>{tools.labeled}</div>
        </div>
      </aside>
      <header {...part("workbench-frame", "phone-bar")}>
        <Wordmark held="workbench-frame.phone-wordmark" label={t("app.home")} />
        <div {...part("workbench-frame", "phone-end")}>{tools.icon}</div>
      </header>
      <main {...part("workbench-frame", "main")}>{children}</main>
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
