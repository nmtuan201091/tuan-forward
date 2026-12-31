import { useState, type FormEvent } from "react";
import { useTrackContainer } from "../api/hooks";
import type { ContainerTracking } from "../api/types";
import { t, useI18n } from "../lib/i18n";
import { errorText } from "./ui";

const CONTAINER_RE = /^[A-Z]{4}\d{7}$/;
const LETTER_VALUES: Record<string, number> = Object.fromEntries(
  "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((ch, i) => [ch, [10, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 34, 35, 36, 37, 38][i]]),
);
function isValidContainerNumber(value: string): boolean {
  if (!CONTAINER_RE.test(value)) return false;
  let total = 0;
  for (let i = 0; i < 10; i += 1) {
    const ch = value[i];
    total += (Number.isNaN(Number(ch)) ? LETTER_VALUES[ch] : Number(ch)) * 2 ** i;
  }
  return total % 11 % 10 === Number(value[10]);
}
const SEALINE_RE = /^[A-Z]{4}$/;
const SEALINE_OPTIONS = [
  { code: "MAEU", name: "Maersk" },
  { code: "MSCU", name: "MSC" },
  { code: "CMDU", name: "CMA CGM" },
  { code: "HLCU", name: "Hapag-Lloyd" },
  { code: "COSU", name: "COSCO" },
  { code: "EGLV", name: "Evergreen" },
  { code: "ONEY", name: "ONE" },
  { code: "YMLU", name: "Yang Ming" },
  { code: "HDMU", name: "HMM" },
  { code: "ZIMU", name: "ZIM" },
];

function statusInfo(status: string): { cls: string; label: string } {
  switch (status) {
    case "DELIVERED":
      return { cls: "badge-success", label: t("Đã giao", "Delivered") };
    case "IN_TRANSIT":
      return { cls: "badge-info", label: t("Đang vận chuyển", "In transit") };
    case "ARRIVED":
      return { cls: "badge-info", label: t("Đã đến cảng", "Arrived at port") };
    case "EXCEPTION":
      return { cls: "badge-danger", label: t("Có sự cố", "Exception") };
    default:
      return { cls: "badge-warning", label: status || t("Chưa rõ", "Unknown") };
  }
}

function modeBadge(mode: string): string {
  if (mode === "live") return "LIVE · Traqo";
  if (mode === "sandbox") return "SANDBOX · Traqo";
  if (mode === "offline") return t("OFFLINE · mô phỏng", "OFFLINE · simulated");
  return mode === "mock" ? "MOCK" : mode.toUpperCase();
}

export function ContainerTrackingCard() {
  const { t: tr } = useI18n();
  const track = useTrackContainer();
  const [container, setContainer] = useState("");
  const [sealine, setSealine] = useState("MAEU");
  const [localError, setLocalError] = useState<string | null>(null);
  const [result, setResult] = useState<ContainerTracking | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setError(null);
    setResult(null);
    const number = container.trim().toUpperCase();
    const code = sealine.trim().toUpperCase();
    if (!isValidContainerNumber(number)) {
      setLocalError(tr("Số container phải theo chuẩn ISO 6346: 4 chữ cái + 7 chữ số kèm check digit hợp lệ (vd MRSU6859427).", "Container number must follow ISO 6346: 4 letters + 7 digits with a valid check digit (e.g. MRSU6859427)."));
      return;
    }
    if (code && !SEALINE_RE.test(code)) {
      setLocalError(tr("Mã hãng tàu (sealine/SCAC) phải gồm 4 chữ cái, vd MAEU.", "Carrier code (sealine/SCAC) must contain 4 letters, e.g. MAEU."));
      return;
    }
    try {
      const res = await track.mutateAsync({ container: number, sealine: code });
      setResult(res);
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <section className="card tracking-card" aria-labelledby="trackingTitle">
      <header className="card-header">
        <h2 className="card-title" id="trackingTitle">
          {tr("Theo dõi container", "Container tracking")}{" "}
          <span className="badge badge-neutral">Traqo Ocean</span>
        </h2>
        <span className="cell-sub">{tr("Nguồn ngoài: traqocontainer.com · sandbox không cần key · live cần TRAQO_API_KEY", "External source: traqocontainer.com · sandbox requires no key · live requires TRAQO_API_KEY")}</span>
      </header>
      <form className="tracking-form" onSubmit={(e) => void submit(e)} noValidate>
        <div className="field">
          <label htmlFor="track-container">{tr("Số container", "Container number")}</label>
          <input
            id="track-container"
            className="input mono"
            type="text"
            value={container}
            onChange={(e) => setContainer(e.target.value)}
            placeholder="MRSU6859427"
            autoComplete="off"
            spellCheck={false}
            aria-label={tr("Số container", "Container number")}
          />
        </div>
        <div className="field">
          <label htmlFor="track-sealine">{tr("Hãng tàu (sealine/SCAC — tuỳ chọn)", "Carrier (sealine/SCAC — optional)")}</label>
          <input
            id="track-sealine"
            className="input mono"
            type="text"
            list="sealine-options"
            value={sealine}
            onChange={(e) => setSealine(e.target.value)}
            placeholder="MAEU"
            autoComplete="off"
            spellCheck={false}
            aria-label={tr("Hãng tàu sealine", "Carrier sealine")}
          />
          <datalist id="sealine-options">
            {SEALINE_OPTIONS.map((o) => (
              <option key={o.code} value={o.code}>
                {o.name}
              </option>
            ))}
          </datalist>
        </div>
        <button type="submit" className="btn btn-primary tracking-submit" disabled={track.isPending}>
          {track.isPending ? tr("Đang tra cứu…", "Looking up…") : tr("Theo dõi container", "Track container")}
        </button>
      </form>

      {(localError || error) && (
        <p className="form-error" role="alert">
          {localError || error}
        </p>
      )}

      {result && (
        <div className="tracking-result" aria-live="polite">
          <div className="tracking-result-head">
            <div>
              <strong className="mono tracking-number">{result.containerNumber}</strong>
              <span className="tracking-carrier">
                {result.sealineName} {result.sealine ? `(${result.sealine})` : ""}
              </span>
            </div>
            <div className="tracking-badges">
              <span className={`badge ${statusInfo(result.status).cls}`}>{statusInfo(result.status).label}</span>
              <span className={`badge ${result.mode === "live" ? "badge-success" : result.mode === "sandbox" ? "badge-warning" : "badge-neutral"}`}>
                {modeBadge(result.mode)}
              </span>
              {result.cached && <span className="badge badge-neutral">cache</span>}
              {result.isDelayed && <span className="badge badge-danger">{tr("Trễ hạn", "Delayed")}</span>}
            </div>
          </div>

          <div className="tracking-grid">
            <div>
              <span className="cell-sub">{tr("Tuyến", "Route")}</span>
              <strong>
                {result.origin || "—"} → {result.destination || "—"}
              </strong>
            </div>
            <div>
              <span className="cell-sub">ETA / ATA</span>
              <strong>
                {result.eta || "—"} / {result.ata || "—"}
              </strong>
            </div>
            <div>
              <span className="cell-sub">{tr("Tổng ngày / còn lại", "Total days / remaining")}</span>
              <strong>
                {result.totalDays ?? "—"} / {result.remainingDays ?? "—"} {tr("ngày", "days")}
              </strong>
            </div>
            <div>
              <span className="cell-sub">{tr("Cập nhật gần nhất", "Last updated")}</span>
              <strong>{result.lastUpdatedAt || "—"}</strong>
            </div>
          </div>

          {result.note && <p className="tracking-note cell-sub">{result.note}</p>}

          <div className="tracking-details">
            <div>
              <h3 className="sub-title">Container ({result.containers.length})</h3>
              {result.containers.length === 0 ? (
                <p className="empty-note">{tr("Không có thông tin container.", "No container information.")}</p>
              ) : (
                <ul className="tracking-list">
                  {result.containers.map((c, idx) => (
                    <li key={idx}>
                      <strong className="mono">{c.containerNumber}</strong> · {c.sizeType || "—"} · {c.isoCode || "—"}{" "}
                      <span className="cell-sub">{c.description}</span>
                    </li>
                  ))}
                </ul>
              )}
              <h3 className="sub-title">{tr("Địa điểm", "Locations")} ({result.locations.length})</h3>
              {result.locations.length === 0 ? (
                <p className="empty-note">{tr("Chưa có địa điểm.", "No locations yet.")}</p>
              ) : (
                <ul className="tracking-list">
                  {result.locations.map((loc, idx) => (
                    <li key={idx}>
                      <strong>{loc.name}</strong> <span className="cell-sub">{loc.locode} · {loc.country}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3 className="sub-title">{tr("Hành trình tàu", "Voyage plan")} ({result.voyagePlan.length} {tr("chặng", "legs")})</h3>
              {result.voyagePlan.length === 0 ? (
                <p className="empty-note">{tr("Chưa có voyage plan.", "No voyage plan yet.")}</p>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>{tr("Cảng", "Port")}</th>
                        <th>{tr("Tàu / Chuyến", "Vessel / Voyage")}</th>
                        <th>ATD</th>
                        <th>{tr("Ngày dự kiến", "Scheduled date")}</th>
                        <th>{tr("Chặng", "Leg")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.voyagePlan.map((v, idx) => (
                        <tr key={idx}>
                          <td>
                            {v.port} <span className="cell-sub mono">{v.locode}</span>
                          </td>
                          <td>
                            {v.vessel || "—"} <span className="cell-sub mono">{v.voyage}</span>
                          </td>
                          <td className="tabular">{v.atd || "—"}</td>
                          <td className="tabular">{v.date || "—"}</td>
                          <td>{v.leg || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
