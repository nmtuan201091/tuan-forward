export function PlaceholderPage({ title, description }: { title: string; description: string }) {
  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1 className="page-title">{title}</h1>
          <p className="page-subtitle">{description}</p>
        </div>
        <span className="badge badge-neutral">Đang xây dựng</span>
      </header>
      <section className="card placeholder-card">
        <div className="card-body">
          <p>
            Màn này sẽ được chuyển sang React + TanStack Query ở bước tiếp theo, gọi API thật từ
            backend FastAPI/NestJS thay vì dữ liệu mẫu.
          </p>
          <p className="placeholder-note">
            Trong lúc đó, bản demo tĩnh đầy đủ 8 màn vẫn nằm ở <code>../redesigned/index.html</code>.
          </p>
        </div>
      </section>
    </div>
  );
}
