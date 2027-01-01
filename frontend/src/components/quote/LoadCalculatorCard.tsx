import { useState } from "react";
import type { QuoteInput } from "../../api/types";
import { useI18n } from "../../lib/i18n";

type SetField = <K extends keyof QuoteInput>(key: K, value: QuoteInput[K]) => void;

export function LoadCalculatorCard({ setField }: { setField: SetField }) {
  const { t } = useI18n();
  const [length, setLength] = useState(60);
  const [width, setWidth] = useState(40);
  const [height, setHeight] = useState(40);
  const [cartons, setCartons] = useState(1);
  const [kgPerCarton, setKgPerCarton] = useState(10);
  const [result, setResult] = useState<{ cbm: number; weight: number; volumetric: number; container: string } | null>(null);
  const calc = () => {
    const cbmPer = (length * width * height) / 1_000_000;
    const cbm = Math.round(cbmPer * cartons * 100) / 100;
    const weight = Math.round(kgPerCarton * cartons * 100) / 100;
    const volumetric = Math.round((length * width * height * cartons) / 6000 * 100) / 100;
    const container = cbm <= 28 ? "20DC" : cbm <= 68 ? "40HC" : "Nhiều container / LCL";
    setResult({ cbm, weight, volumetric, container });
  };
  const apply = () => {
    if (!result) return;
    setField("cbm", result.cbm);
    setField("grossWeight", result.weight);
  };
  return (
    <div className="card no-print">
      <h2 className="sub-title">{t("Tính xếp hàng / Load", "Load calculator")}</h2>
      <div className="form-grid">
        <label className="field"><span>Dài (cm)</span><input className="input" aria-label="Load length" type="number" min={0} value={length} onChange={(e) => setLength(Number(e.target.value))} /></label>
        <label className="field"><span>Rộng (cm)</span><input className="input" aria-label="Load width" type="number" min={0} value={width} onChange={(e) => setWidth(Number(e.target.value))} /></label>
        <label className="field"><span>Cao (cm)</span><input className="input" aria-label="Load height" type="number" min={0} value={height} onChange={(e) => setHeight(Number(e.target.value))} /></label>
        <label className="field"><span>{t("Số kiện", "Cartons")}</span><input className="input" aria-label="Load cartons" type="number" min={0} value={cartons} onChange={(e) => setCartons(Number(e.target.value))} /></label>
        <label className="field"><span>{t("Kg / kiện", "Kg / carton")}</span><input className="input" aria-label="Load kg per carton" type="number" min={0} value={kgPerCarton} onChange={(e) => setKgPerCarton(Number(e.target.value))} /></label>
      </div>
      <div className="page-actions"><button type="button" className="btn btn-sm" onClick={calc}>{t("Tính", "Calculate")}</button>{result && <button type="button" className="btn btn-sm" onClick={apply}>{t("Áp dụng vào form", "Apply to form")}</button>}</div>
      {result && <p className="cell-sub">CBM: <strong>{result.cbm}</strong> · Gross: <strong>{result.weight} kg</strong> · Volumetric: <strong>{result.volumetric} kg</strong> · Gợi ý: <strong>{result.container}</strong> · {t("Tham khảo, cần tính theo tải thực tế.", "Reference only; verify actual load.")}</p>}
    </div>
  );
}
