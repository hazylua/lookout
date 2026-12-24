import { t } from "../shared/i18n";
import { EmptyState } from "../shared/self";

export function StreamsPage() {
  return <EmptyState icon="cctv" title={t("streams.empty")} />;
}
