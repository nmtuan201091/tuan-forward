import { useState, type FormEvent } from "react";
import { useTrackContainer } from "../api/hooks";
import type { ContainerTracking } from "../api/types";
import { errorText } from "./ui";

const CONTAINER_RE = /^[A-Z]{4}\d{7}$/;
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
      return { cls: "badge-success", label: "Đã giao" };
    case "IN_TRANSIT":
      return { cls: "badge-info", label: "Đang vận chuyển" };
    case "ARRIVED":
      return { cls: "badge-info", label: "Đã đến cảng" };
    case "EXCEPTION":
      return { cls: "badge-danger", label: "Có sự cố" };
    default:
      return { cls: "badge-warning", label: status || "Chưa rõ" };
  }
}

function modeBadge(mode: string): string {
  if (mode === "live") return "LIVE · Traqo";
  if (mode === "sandbox") return "SANDBOX · Traqo";
  if (mode === "offline") return "OFFLINE · mô phỏng";
  return mode === "mock" ? "MOCK" : mode.toUpperCase();
}

export function ContainerTrackingCard() {
  const track = useTrackContainer();
  const [container, setContainer] = useState("MRSU6859427");
  const [sealine, setSealine] = useState("MAEU");
  const [localError, setLocalError] = useState<string | null>(null);
  const [result, setResult] = useState<ContainerTracking | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setError(null);
    const number = container.trim().toUpperCase();
    const code = sealine.trim().toUpperCase();
    if (!CONTAINER_RE.test(number)) {
      setLocalError("Số container phải theo chuẩn ISO 6346: 4 chữ cái + 7 chữ số (vd MRSU6859427).");
      return;
    }
    if (code && !SEALINE_RE.test(code)) {
      setLocalError("Mã hãng tàu (sealine/SCAC) phải gồm 4 chữ cái, vd MAEU.");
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
          Theo dõi container{" "}
          <span className="badge badge-neutral">Traqo Ocean</span>
        </h2>
        <span className="cell-sub">Nguồn ngoài: traqocontainer.com · sandbox không cần key · live cần TRAQO_API_KEY</span>
      </header>
      <form className="tracking-form" onSubmit={(e) => void submit(e)} noValidate>
        <div className="field">
          <label htmlFor="track-container">Số container</label>
          <input
            id="track-container"
            className="input mono"
            type="text"
            value={container}
            onChange={(e) => setContainer(e.target.value)}
            placeholder="MRSU6859427"
            autoComplete="off"
            spellCheck={false}
            aria-label="Số container"
          />
        </div>
        <div className="field">
          <label htmlFor="track-sealine">Hãng tàu (sealine/SCAC — tuỳ chọn)</label>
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
            aria-label="Hãng tàu sealine"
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
          {track.isPending ? "Đang tra cứu…" : "Theo dõi container"}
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
              {result.isDelayed && <span className="badge badge-danger">Trễ hạn</span>}
            </div>
          </div>

          <div className="tracking-grid">
            <div>
              <span className="cell-sub">Tuyến</span>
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
              <span className="cell-sub">Tổng ngày / còn lại</span>
              <strong>
                {result.totalDays ?? "—"} / {result.remainingDays ?? "—"} ngày
              </strong>
            </div>
            <div>
              <span className="cell-sub">Cập nhật gần nhất</span>
              <strong>{result.lastUpdatedAt || "—"}</strong>
            </div>
          </div>

          {result.note && <p className="tracking-note cell-sub">{result.note}</p>}

          <div className="tracking-details">
            <div>
              <h3 className="sub-title">Container ({result.containers.length})</h3>
              {result.containers.length === 0 ? (
                <p className="empty-note">Không có thông tin container.</p>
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
              <h3 className="sub-title">Địa điểm ({result.locations.length})</h3>
              {result.locations.length === 0 ? (
                <p className="empty-note">Chưa có địa điểm.</p>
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
              <h3 className="sub-title">Hành trình tàu ({result.voyagePlan.length} chặng)</h3>
              {result.voyagePlan.length === 0 ? (
                <p className="empty-note">Chưa có voyage plan.</p>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Cảng</th>
                        <th>Tàu / Chuyến</th>
                        <th>ATD</th>
                        <th>Chặng</th>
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
