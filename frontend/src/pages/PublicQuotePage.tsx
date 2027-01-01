import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Link } from "react-router-dom";
import { useCreatePublicQuoteRequest } from "../api/hooks";
import { errorText } from "../components/ui";
import { useI18n } from "../lib/i18n";

const schema = z.object({
  company: z.string().trim().min(1, "Nhập tên công ty"),
  contactName: z.string().trim().min(1, "Nhập người liên hệ"),
  email: z.string().trim().email("Email không hợp lệ"),
  phone: z.string(),
  origin: z.string(),
  destination: z.string(),
  mode: z.string(),
  incoterm: z.string(),
  cargo: z.string(),
  grossWeight: z.number().min(0),
  cbm: z.number().min(0),
  message: z.string(),
  website: z.string(),
});
type FormValues = z.infer<typeof schema>;

export function PublicQuotePage() {
  const { t } = useI18n();
  const create = useCreatePublicQuoteRequest();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { company: "", contactName: "", email: "", phone: "", origin: "", destination: "", mode: "FCL", incoterm: "FOB", cargo: "", grossWeight: 0, cbm: 0, message: "", website: "" },
  });
  const onSubmit = handleSubmit(async (values) => {
    setError(null); setDone(null);
    try {
      const res = await create.mutateAsync(values);
      setDone(res.message);
    } catch (err) { setError(errorText(err)); }
  });
  return (
    <div className="public-shell">
      <header className="public-header"><Link to="/site"><strong>TunForwarder</strong></Link><nav><Link to="/site">{t("Trang chủ", "Home")}</Link><Link to="/login">{t("Đăng nhập", "Sign in")}</Link></nav></header>
      <main className="public-main narrow">
        <h1 className="page-title">{t("Yêu cầu báo giá", "Request a quote")}</h1>
        <p className="page-sub">{t("Để lại thông tin tuyến hàng, đội sales sẽ phản hồi báo giá.", "Leave your route details and our sales team will respond.")}</p>
        {done && <div className="banner banner-success" role="status">{done}</div>}
        {error && <div className="banner banner-danger" role="alert">{error}</div>}
        <form className="card form-grid" onSubmit={onSubmit}>
          <input type="text" className="hp-field" tabIndex={-1} autoComplete="off" aria-hidden="true" {...register("website")} />
          <label className="field"><span>{t("Công ty", "Company")} *</span><input className="input" {...register("company")} />{errors.company && <small className="field-error">{errors.company.message}</small>}</label>
          <label className="field"><span>{t("Người liên hệ", "Contact")} *</span><input className="input" {...register("contactName")} />{errors.contactName && <small className="field-error">{errors.contactName.message}</small>}</label>
          <label className="field"><span>Email *</span><input className="input" {...register("email")} />{errors.email && <small className="field-error">{errors.email.message}</small>}</label>
          <label className="field"><span>{t("Điện thoại", "Phone")}</span><input className="input" {...register("phone")} /></label>
          <label className="field"><span>{t("Điểm đi", "Origin")}</span><input className="input" {...register("origin")} /></label>
          <label className="field"><span>{t("Điểm đến", "Destination")}</span><input className="input" {...register("destination")} /></label>
          <label className="field"><span>Mode</span><select className="input" {...register("mode")}><option>FCL</option><option>LCL</option><option>AIR</option><option>ROAD</option><option>LTL</option></select></label>
          <label className="field"><span>Incoterm</span><select className="input" {...register("incoterm")}>{["EXW","FCA","FOB","CFR","CIF","CPT","CIP","DAP","DDP"].map((x) => <option key={x}>{x}</option>)}</select></label>
          <label className="field"><span>{t("Hàng hoá", "Cargo")}</span><input className="input" {...register("cargo")} /></label>
          <label className="field"><span>{t("Trọng lượng (kg)", "Weight (kg)")}</span><input className="input" type="number" min={0} {...register("grossWeight", { valueAsNumber: true })} /></label>
          <label className="field"><span>CBM</span><input className="input" type="number" min={0} step="0.01" {...register("cbm", { valueAsNumber: true })} /></label>
          <label className="field full"><span>{t("Yêu cầu chi tiết", "Message")}</span><textarea className="input" rows={4} {...register("message")} /></label>
          <div className="page-actions full"><button className="btn btn-primary" disabled={isSubmitting}>{t("Gửi yêu cầu", "Submit request")}</button><Link className="btn" to="/site">{t("Trang chủ", "Home")}</Link></div>
        </form>
      </main>
      <footer className="public-footer">© 2027 TunForwarder · {t("Chúng tôi sẽ liên hệ qua email/điện thoại.", "We will contact you by email/phone.")}</footer>
    </div>
  );
}
