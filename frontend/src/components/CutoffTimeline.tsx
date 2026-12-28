import type { CutOffDeadline } from "../api/types";
import { cutoffMinutes } from "../lib/format";
import { useI18n } from "../lib/i18n";

const START = 6 * 60;
const END = 24 * 60;
const TICKS = [6, 9, 12, 15, 18, 21, 24];

const pct = (mins: number) => Math.max(0, Math.min(100, ((mins - START) / (END - START)) * 100));

/**
 * Trục giờ cut-off 06:00–24:00 (hướng C, palette Theme B).
 * Mỗi dòng = 1 lô: mốc CFS (hình thoi teal), SI (vạch amber; đỏ nếu chứng từ chưa cập nhật).
 */
export function CutoffTimeline({ entries }: { entries: CutOffDeadline[] }) {
  const { t } = useI18n();
  if (entries.length === 0) {
    return (
      <section className="card ops-timeline" id="cutoffTimelineCard" aria-labelledby="cutoffTitle">
        <header className="card-header">
          <h2 className="card-title" id="cutoffTitle">
            Cut-off 06:00 – 24:00
          </h2>
        </header>
        <div className="card-body">
          <p className="ot-empty">{t("Chưa có mốc cut-off cho mảng này.", "No cut-off milestones for this operating area.")}</p>
        </div>
      </section>
    );
  }

  return (
    <section className="card ops-timeline" id="cutoffTimelineCard" aria-labelledby="cutoffTitle">
      <header className="card-header">
        <h2 className="card-title" id="cutoffTitle">
          Cut-off 06:00 – 24:00 <span className="badge badge-neutral">{entries.length} {t("mốc", "milestones")}</span>
        </h2>
        <div className="ot-legend" aria-label={t("Chú thích", "Legend")}>
          <span className="lg">
            <i className="ot-mark cfs" />
            CFS cut-off
          </span>
          <span className="lg">
            <i className="ot-mark si" />
            SI cut-off
          </span>
          <span className="lg">
            <i className="ot-mark si red" />
            {t("SI chưa cập nhật", "SI not updated")}
          </span>
        </div>
      </header>

      <div className="ot-scroll" id="cutoffTimeline">
        <div className="ot-inner">
          <div className="ot-axis">
            <div />
            <div className="ot-track">
              {TICKS.map((h) => (
                <span
                  key={h}
                  className={`ot-tick${h === 24 ? " end" : ""}`}
                  style={{ left: `${pct(h * 60)}%` }}
                >
                  <span>{String(h).padStart(2, "0")}:00</span>
                </span>
              ))}
            </div>
            <div />
          </div>

          {entries.map((c) => {
            const cfs = cutoffMinutes(c.cfsCutoff);
            const si = cutoffMinutes(c.siCutoff);
            const hasBoth = cfs !== null && si !== null;
            const docText = c.docsUpdated
              ? t("Đã cập nhật", "Updated")
              : `${t("Chưa cập nhật", "Not updated")}${c.docsNote ? `: ${c.docsNote}` : ""}`;
            return (
              <div className="ot-row" key={c.id} data-cut-id={c.id} data-cut-ship={c.shipmentId}>
                <div className="ot-label">
                  <span className="id">{c.shipmentId}</span>
                  <span className="cust">{c.customer}</span>
                </div>
                <div className="ot-track">
                  {TICKS.map((h) => (
                    <span key={h} className="ot-g" style={{ left: `${pct(h * 60)}%` }} />
                  ))}
                  <span className="base" />
                  {cfs !== null && (
                    <span
                      className="mark cfs"
                      style={{ left: `${pct(cfs)}%` }}
                      title={`CFS cut-off ${c.cfsCutoff}`}
                    />
                  )}
                  {si !== null && (
                    <span
                      className={`mark si${c.docsUpdated ? "" : " red"}`}
                      style={{ left: `${pct(si)}%` }}
                      title={`SI cut-off ${c.siCutoff}${c.docsUpdated ? "" : ` — ${t("chứng từ chưa cập nhật", "documents not updated")}`}`}
                    />
                  )}
                  {!hasBoth && <span className="ot-none">{t("Không có mốc", "No milestone")}</span>}
                </div>
                <div
                  className={c.docsUpdated ? "ot-doc" : "ot-doc missing"}
                  title={docText}
                >
                  {docText}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <p className="ot-foot-note">
        {t("Mốc cut-off theo dữ liệu mẫu. Trục giờ hiển thị 06:00–24:00; di chuột vào mốc để xem giờ chính xác.", "Cut-off milestones from sample data. The timeline spans 06:00–24:00; hover a milestone to see the exact time.")}
      </p>
    </section>
  );
}
