import { useState } from "react";
import { useComplianceCheck, useExtractInvoice, useImportHsCodes, useLandedTax } from "../api/hooks";
import { useAuth } from "../auth/AuthContext";
import type { ComplianceCheckResult, InvoiceExtractResult, LandedTaxResult } from "../api/types";
import { errorText } from "../components/ui";
import { formatVnd } from "../lib/format";
import { useI18n } from "../lib/i18n";

export function ToolsPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const importHs = useImportHsCodes();
  const [hsFile, setHsFile] = useState<File | null>(null);
  const [hsImportMsg, setHsImportMsg] = useState<string | null>(null);
  const landedTax = useLandedTax();
  const compliance = useComplianceCheck();
  const extract = useExtractInvoice();
  const [hs, setHs] = useState("8544.42.00");
  const [value, setValue] = useState(1000000);
  const [origin, setOrigin] = useState("Trung Quốc");
  const [coForm, setCoForm] = useState("E");
  const [originCriteria, setOriginCriteria] = useState("RVC40");
  const [adRate, setAdRate] = useState(0);
  const [safeguardRate, setSafeguardRate] = useState(0);
  const [taxResult, setTaxResult] = useState<LandedTaxResult | null>(null);
  const [productName, setProductName] = useState("Dây cáp điện có đầu nối");
  const [providedDocs, setProvidedDocs] = useState("");
  const [complianceResult, setComplianceResult] = useState<ComplianceCheckResult | null>(null);
  const [invoiceText, setInvoiceText] = useState("Invoice No: INV-123\nInvoice Date: 01/01/2027\nSeller: ABC Co\nBuyer: XYZ Ltd\nTotal: 12,500 USD\nGross Weight: 1,200 kg\nHS Code: 8544.42.00");
  const [extractResult, setExtractResult] = useState<InvoiceExtractResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const runTax = async () => {
    setError(null); setBusy(true);
    try { setTaxResult(await landedTax.mutateAsync({ hsCode: hs, customsValueVnd: value, origin, destination: "Việt Nam", coForm, quantity: 1, originCriteria, adRate, safeguardRate })); }
    catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  };
  const runCompliance = async () => {
    setError(null); setBusy(true);
    try {
      setComplianceResult(await compliance.mutateAsync({ hsCode: hs, productName, providedDocuments: providedDocs.split(",").map((x) => x.trim()).filter(Boolean) }));
    } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  };
  const runExtract = async () => {
    setError(null); setBusy(true);
    try { setExtractResult(await extract.mutateAsync(invoiceText)); }
    catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  };

  return (
    <div className="page">
      <div className="page-head"><div><h1 className="page-title">{t("Công cụ hải quan", "Customs tools")}</h1><p className="page-sub">{t("Tính thuế land, kiểm tra rủi ro thông quan và trích xuất Invoice/Packing List local.", "Landed tax, customs risk check and local Invoice/Packing List extraction.")}</p></div></div>
      {error && <div className="banner banner-danger" role="alert">{error}</div>}
      <div className="tools-grid">
        <div className="card">
          <h2 className="sub-title">{t("Máy tính thuế landed", "Landed tax calculator")}</h2>
          <div className="form-grid">
            <label className="field"><span>HS Code</span><input className="input" aria-label="HS Code" value={hs} onChange={(e) => setHs(e.target.value)} /></label>
            <label className="field"><span>{t("Trị giá tính thuế (VND)", "Customs value (VND)")}</span><input className="input" aria-label="Customs value" type="number" min={0} value={value} onChange={(e) => setValue(Number(e.target.value))} /></label>
            <label className="field"><span>{t("Xuất xứ", "Origin")}</span><input className="input" aria-label="Origin" value={origin} onChange={(e) => setOrigin(e.target.value)} /></label>
            <label className="field"><span>C/O</span><select className="input" aria-label="C/O form" value={coForm} onChange={(e) => setCoForm(e.target.value)}><option value="">MFN</option><option value="D">Form D (ATIGA)</option><option value="E">Form E (ACFTA)</option><option value="RCEP">RCEP</option></select></label>
            <label className="field"><span>{t("Tiêu chí xuất xứ", "Origin criteria")}</span><input className="input" aria-label="Origin criteria" value={originCriteria} onChange={(e) => setOriginCriteria(e.target.value)} placeholder="RVC40" /></label>
            <label className="field"><span>AD %</span><input className="input" aria-label="Anti-dumping rate" type="number" min={0} value={adRate} onChange={(e) => setAdRate(Number(e.target.value))} /></label>
            <label className="field"><span>Safeguard %</span><input className="input" aria-label="Safeguard rate" type="number" min={0} value={safeguardRate} onChange={(e) => setSafeguardRate(Number(e.target.value))} /></label>
          </div>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void runTax()}>{t("Tính thuế", "Calculate")}</button>
          {taxResult && (
            <div className="tool-result">
              <div className="mini-stats">
                <div><span>{t("Thuế NK", "Import duty")} ({taxResult.dutyRate}%)</span><strong>{formatVnd(taxResult.importDutyVnd)}</strong></div>
                <div><span>AD ({taxResult.adRate}%)</span><strong>{formatVnd(taxResult.adDutyVnd)}</strong></div>
                <div><span>Safeguard ({taxResult.safeguardRate}%)</span><strong>{formatVnd(taxResult.safeguardDutyVnd)}</strong></div>
                <div><span>{t("Thuế TTĐB", "Excise")}</span><strong>{formatVnd(taxResult.exciseTaxVnd)}</strong></div>
                <div><span>VAT ({taxResult.vatRate}%)</span><strong>{formatVnd(taxResult.vatVnd)}</strong></div>
                <div><span>{t("Tổng landed", "Total landed")}</span><strong>{formatVnd(taxResult.totalLandedVnd)}</strong></div>
              </div>
              <p className="cell-sub">{taxResult.ftaApplied.toUpperCase()} · C/O valid: {taxResult.coValid ? "yes" : "no"} · {taxResult.coReason}</p>
              {taxResult.tradeRemedyNotes.map((n) => <div key={n} className="banner banner-warn">{n}</div>)}
              <p className="cell-sub">{taxResult.disclaimer}</p>
              {taxResult.warnings.map((w) => <div key={w} className="banner banner-warn">{w}</div>)}
            </div>
          )}
        </div>
        <div className="card">
          <h2 className="sub-title">{t("Kiểm tra rủi ro thông quan", "Customs risk check")}</h2>
          <div className="form-grid">
            <label className="field"><span>HS Code</span><input className="input" aria-label="HS Code compliance" value={hs} onChange={(e) => setHs(e.target.value)} /></label>
            <label className="field"><span>{t("Tên hàng", "Product name")}</span><input className="input" aria-label="Product name" value={productName} onChange={(e) => setProductName(e.target.value)} /></label>
            <label className="field"><span>{t("Chứng từ đã có (mã, cách nhau dấu phẩy)", "Provided documents (codes, comma separated)")}</span><input className="input" aria-label="Provided documents" value={providedDocs} onChange={(e) => setProvidedDocs(e.target.value)} /></label>
          </div>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void runCompliance()}>{t("Kiểm tra", "Check")}</button>
          {complianceResult && (
            <div className="tool-result">
              <p><span className={`badge ${complianceResult.riskLevel === "high" ? "badge-danger" : complianceResult.riskLevel === "medium" ? "badge-warn" : "badge-ok"}`}>{complianceResult.riskLevel}</span> {complianceResult.descriptionVi}</p>
              <p className="cell-sub">{complianceResult.policyVi}</p>
              {complianceResult.missingDocuments.length > 0 && <div className="banner banner-warn">{t("Thiếu:", "Missing:")} {complianceResult.missingDocuments.map((d) => d.nameVi || d.nameEn).join(", ")}</div>}
              {complianceResult.warnings.map((w) => <div key={w} className="banner banner-warn">{w}</div>)}
            </div>
          )}
        </div>
        <div className="card">
          <h2 className="sub-title">{t("Trích xuất Invoice / Packing List", "Extract Invoice / Packing List")}</h2>
          <label className="field"><span>{t("Dán nội dung text", "Paste text content")}</span><textarea className="input" rows={7} aria-label="Invoice text" value={invoiceText} onChange={(e) => setInvoiceText(e.target.value)} /></label>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void runExtract()}>{t("Trích xuất", "Extract")}</button>
          {extractResult && (
            <div className="tool-result">
              <ul>{extractResult.fields.map((f) => <li key={f.label}><strong>{f.label}:</strong> {f.value} <span className="cell-sub">({Math.round(f.confidence * 100)}%)</span></li>)}</ul>
              <div className="cell-sub">{extractResult.warning}</div>
            </div>
          )}
        </div>
        <div className="card">
          <h2 className="sub-title">{t("Import danh mục HS (ECUS)", "Import HS catalog (ECUS)")}</h2>
          <p className="cell-sub">{t("Chỉ admin. Nhập CSV/TSV/JSON/XLSX xuất từ ECUS/Biểu thuế để mở rộng danh mục HS; repo không kèm dữ liệu 12k mã.", "Admin only. Import CSV/TSV/JSON/XLSX from ECUS/Tariff to extend HS catalog; repo does not bundle the 12k-code dataset.")}</p>
          {isAdmin ? (
            <>
              <input type="file" aria-label="HS import file" accept=".csv,.tsv,.json,.xlsx" onChange={(e) => setHsFile(e.target.files?.[0] ?? null)} />
              <div className="page-actions"><button type="button" className="btn btn-primary" disabled={!hsFile || importHs.isPending} onClick={() => { if (hsFile) void importHs.mutateAsync(hsFile).then((r) => setHsImportMsg(t("Đã nhập {n} mã mới, cập nhật {u}; tổng {total}.", "Imported {n} new, updated {u}; total {total}.", { n: r.imported, u: r.updated, total: r.total }))).catch((err) => setHsImportMsg(errorText(err))); }}>{t("Import HS", "Import HS")}</button></div>
              {hsImportMsg && <div className="banner banner-info">{hsImportMsg}</div>}
            </>
          ) : <div className="banner banner-info">{t("Chỉ Quản trị được import danh mục HS.", "Only admins can import the HS catalog.")}</div>}
        </div>
      </div>
    </div>
  );
}
