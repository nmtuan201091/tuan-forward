import type { QuoteIncotermMatrix as Matrix } from "../api/types";
import { useI18n } from "../lib/i18n";

const LABEL: Record<string, string> = { origin: "Origin", freight: "Freight", destination: "Destination" };

export function QuoteIncotermMatrix({ matrix }: { matrix: Matrix | undefined }) {
  const { t } = useI18n();
  if (!matrix) return null;
  const render = (segments: string[], who: "seller" | "buyer") => (
    <ul className="incoterm-list">
      {["origin", "freight", "destination"].map((segment) => {
        const included = segments.includes(segment);
        return (
          <li key={`${who}-${segment}`}>
            <span className={`badge ${included ? "badge-ok" : "badge-info"}`}>{included ? t("Seller chịu", "Seller pays") : t("Buyer chịu", "Buyer pays")}</span>
            {LABEL[segment]}
          </li>
        );
      })}
    </ul>
  );
  return (
    <div className="card no-print quote-incoterm-matrix">
      <h2 className="sub-title">{t("Phân bổ trách nhiệm Incoterm", "Incoterm responsibility matrix")} · {matrix.incoterm}</h2>
      <div className="incoterm-matrix-grid">
        <div><strong>{t("Seller", "Seller")}</strong>{render(matrix.seller, "seller")}</div>
        <div><strong>{t("Buyer", "Buyer")}</strong>{render(matrix.buyer, "buyer")}</div>
        <div><strong>{t("Bảo hiểm", "Insurance")}</strong><p>{matrix.insurance === "seller" ? t("Seller mua bảo hiểm", "Seller arranges insurance") : t("Buyer tự sắp xếp", "Buyer arranges")}</p><p className="cell-sub">{matrix.riskTransfer}</p></div>
      </div>
    </div>
  );
}
