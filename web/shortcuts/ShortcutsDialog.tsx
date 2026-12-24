import { Dialog } from "../self";
import { t } from "../text";

const GROUPS = [
  {
    title: t("shortcuts.everywhere"),
    shortcuts: [
      { keys: ["M"], does: t("shortcuts.mute") },
      { keys: ["?"], does: t("shortcuts.show") },
    ],
  },
  {
    title: t("shortcuts.stream"),
    shortcuts: [
      { keys: ["E"], does: t("shortcuts.edit") },
      { keys: ["P"], does: t("shortcuts.polygon") },
      { keys: ["R"], does: t("shortcuts.rectangle") },
    ],
  },
  {
    title: t("shortcuts.drawing"),
    shortcuts: [
      { keys: ["Enter"], does: t("shortcuts.finish") },
      { keys: ["Backspace"], does: t("shortcuts.removeLast") },
      { keys: ["Esc"], does: t("shortcuts.cancel") },
    ],
  },
  {
    title: t("shortcuts.selected"),
    shortcuts: [
      { keys: ["←", "↑", "↓", "→"], does: t("shortcuts.move") },
      { keys: ["Shift", "←", "↑", "↓", "→"], does: t("shortcuts.moveFar") },
      { keys: ["Delete"], does: t("shortcuts.delete") },
      { keys: ["Esc"], does: t("shortcuts.deselect") },
    ],
  },
  {
    title: t("shortcuts.alert"),
    shortcuts: [
      { keys: ["←"], does: t("events.newer") },
      { keys: ["→"], does: t("events.older") },
    ],
  },
] as const;

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog
      title={t("shortcuts.title")}
      size="wide"
      closeLabel={t("shared.close")}
      onClose={onClose}
    >
      <div className="shortcut-groups">
        {GROUPS.map(({ title, shortcuts }) => (
          <section key={title}>
            <h3>{title}</h3>
            <dl>
              {shortcuts.map(({ keys, does }) => (
                <div key={does} className="shortcut">
                  <dt>{does}</dt>
                  <dd>
                    {keys.map((key) => (
                      <kbd key={key}>{key}</kbd>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Dialog>
  );
}
