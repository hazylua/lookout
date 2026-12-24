import { t } from "../text";
import { EmptyState } from "../self";

export function StreamsPage() {
  return <EmptyState icon="cctv" title={t("streams.empty")} />;
}
