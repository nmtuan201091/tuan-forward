import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "../lib/i18n";

export function PublicSitePage() {
  const { t } = useI18n();
  useEffect(() => {
    document.title = "TunForwarder — Logistics & customs";
    let meta = document.querySelector('meta[name="description"]');
    if (!meta) { meta = document.createElement("meta"); meta.setAttribute("name", "description"); document.head.appendChild(meta); }
    meta.setAttribute("content", "TunForwarder — báo giá vận tải, chứng từ, thông quan và công cụ hải quan cho doanh nghiệp xuất nhập khẩu.");
  }, []);
  return (
    <div className="public-shell">
      <header className="public-header">
        <strong>TunForwarder</strong>
        <nav><Link to="/quote-request">{t("Yêu cầu báo giá", "Request a quote")}</Link><Link to="/login">{t("Đăng nhập", "Sign in")}</Link></nav>
      </header>
      <main className="public-main">
        <section className="public-hero">
          <h1>{t("Vận tải quốc tế minh bạch, chứng từ đúng ngay từ đầu.", "Transparent international freight, documents right from day one.")}</h1>
          <p>{t("Báo giá đa tiền tệ, gợi ý C/O Form D/E theo tuyến, theo dõi lô và công cụ hải quan trong một nền tảng.", "Multi-currency quotes, route-based C/O Form D/E suggestions, shipment tracking and customs tools in one platform.")}</p>
          <div className="page-actions"><Link className="btn btn-primary" to="/quote-request">{t("Gửi yêu cầu báo giá", "Request a quote")}</Link></div>
        </section>
        <section className="public-features">
          <div className="card"><h2>{t("Báo giá nhanh", "Fast quotations")}</h2><p>{t("FCL/LCL/AIR/ROAD, Incoterms, chiết khấu, VAT, tỷ giá và phiên bản báo giá.", "FCL/LCL/AIR/ROAD, Incoterms, discount, VAT, FX and quote versions.")}</p></div>
          <div className="card"><h2>{t("Chứng từ theo tuyến", "Route-based documents")}</h2><p>{t("Gợi ý C/O Form D (ATIGA), Form E (ACFTA), invoice, packing list, B/L…", "Suggest C/O Form D (ATIGA), Form E (ACFTA), invoice, packing list, B/L…")}</p></div>
          <div className="card"><h2>{t("Công cụ hải quan", "Customs tools")}</h2><p>{t("Tra HS, tính thuế landed, kiểm tra rủi ro và trích xuất Invoice/Packing List.", "HS lookup, landed tax, risk check and Invoice/Packing List extraction.")}</p></div>
        </section>
      </main>
      <footer className="public-footer">© 2027 TunForwarder · {t("Kết quả tham khảo, cần đối chiếu quy định hiện hành.", "Reference results; verify current regulations.")}</footer>
    </div>
  );
}
