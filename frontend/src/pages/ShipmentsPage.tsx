import {
  getCoreRowModel,
  flexRender,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useMemo, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { useCreateShipment, useDeleteShipment, useShipmentsInfinite, useUpdateShipment } from "../api/hooks";
import type { Shipment, ShipmentInput } from "../api/types";
import { ShipmentFormModal } from "../components/ShipmentFormModal";
import { Banner, LoadingCard, Modal, PageHeader, errorText } from "../components/ui";
import type { AppOutletContext } from "../layout/AppLayout";
import { formatMoneyM, formatVnd } from "../lib/format";
import { STAGE_OPTIONS, stageBadgeClass, stageIndex, stageLabel } from "../lib/shipment";

type FormState = { mode: "create" } | { mode: "edit"; shipment: Shipment } | null;

const PAGE_SIZE = 30;

export function ShipmentsPage() {
  const { opsId, operations } = useOutletContext<AppOutletContext>();
  const { user } = useAuth();
  const role = user?.role ?? "staff";
  const createShipment = useCreateShipment();
  const updateShipment = useUpdateShipment();
  const deleteShipment = useDeleteShipment();

  // Bộ lọc/sắp xếp phía server (debounce ô tìm kiếm 250ms)
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [stageFilter, setStageFilter] = useState("");
  const [sorting, setSorting] = useState<SortingState>([{ id: "id", desc: true }]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [formState, setFormState] = useState<FormState>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Shipment | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQ(searchInput.trim()), 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const sortId = sorting[0]?.id ?? "id";
  const sortOrder: "asc" | "desc" = sorting[0]?.desc ? "desc" : "asc";

  const shipmentsQuery = useShipmentsInfinite({
    opsId,
    stage: stageFilter || undefined,
    q: debouncedQ || undefined,
    sort: sortId,
    order: sortOrder,
    pageSize: PAGE_SIZE,
  });

  const pages = shipmentsQuery.data?.pages;
  const rowsData = useMemo(() => (pages ?? []).flatMap((p) => p.items), [pages]);
  const total = pages?.[0]?.total ?? 0;
  const pagesCount = pages?.[0]?.pages ?? 0;
  const loadedPages = pages?.length ?? 0;
  const selected = useMemo(() => rowsData.find((s) => s.id === selectedId) ?? null, [rowsData, selectedId]);

  const columns: ColumnDef<Shipment>[] = [
    {
      accessorKey: "id",
      header: "Mã lô",
      size: 120,
      cell: ({ row }) => <span className="mono fw-600">{row.original.id}</span>,
    },
    {
      accessorKey: "customer",
      header: "Khách hàng",
      size: 170,
      cell: ({ row }) => row.original.customer,
    },
    {
      accessorKey: "route",
      header: "Tuyến / Phương thức",
      size: 200,
      cell: ({ row }) => (
        <>
          <div>{row.original.route}</div>
          <div className="cell-sub">
            {row.original.mode}
            {row.original.service ? ` · ${row.original.service}` : ""}
          </div>
        </>
      ),
    },
    {
      accessorKey: "etd",
      header: "ETD / ETA",
      size: 140,
      cell: ({ row }) => (
        <span className="tabular">
          {row.original.etd} → {row.original.eta}
        </span>
      ),
    },
    {
      accessorKey: "stage",
      header: "Chặng",
      size: 130,
      cell: ({ row }) => (
        <span className={`badge ${stageBadgeClass(row.original.stage)}`}>{stageLabel(row.original.stage)}</span>
      ),
    },
    {
      accessorKey: "invoiceAmount",
      header: "Hoá đơn",
      size: 145,
      cell: ({ row }) => (
        <>
          <div className="tabular fw-600">{formatVnd(row.original.invoiceAmount)}</div>
          <div className="cell-sub">Đã thu: {formatVnd(row.original.paidAmount)}</div>
        </>
      ),
    },
    {
      accessorKey: "owner",
      header: "Phụ trách",
      size: 110,
      cell: ({ row }) => row.original.owner,
    },
    {
      id: "actions",
      header: "Thao tác",
      size: 140,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="row-actions">
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={(e) => {
              e.stopPropagation();
              setFormError(null);
              setFormState({ mode: "edit", shipment: row.original });
            }}
          >
            Sửa
          </button>
          {role === "admin" && (
            <button
              type="button"
              className="btn btn-soft-danger btn-sm"
              onClick={(e) => {
                e.stopPropagation();
                setActionError(null);
                setPendingDelete(row.original);
              }}
            >
              Xoá
            </button>
          )}
        </div>
      ),
    },
  ];

  // Sort/lọc/tìm do server làm (manualSorting) — bảng chỉ vẽ dữ liệu đã tải.
  const table = useReactTable({
    data: rowsData,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    manualSorting: true,
    getCoreRowModel: getCoreRowModel(),
  });

  const rows = table.getRowModel().rows;
  const leafColumns = table.getVisibleLeafColumns();
  const gridTemplate = leafColumns.map((c) => `${c.getSize()}px`).join(" ");
  const totalWidth = table.getTotalSize();

  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 50,
    overscan: 8,
  });

  const virtualItems = rowVirtualizer.getVirtualItems();
  const lastVirtualIndex = virtualItems[virtualItems.length - 1]?.index ?? -1;
  const { hasNextPage, isFetchingNextPage, fetchNextPage, isPlaceholderData } = shipmentsQuery;

  // Tự tải trang kế tiếp khi cuộn gần cuối danh sách ảo hoá.
  useEffect(() => {
    if (
      hasNextPage &&
      !isFetchingNextPage &&
      !isPlaceholderData &&
      rows.length > 0 &&
      lastVirtualIndex >= rows.length - 5
    ) {
      void fetchNextPage();
    }
  }, [hasNextPage, isFetchingNextPage, isPlaceholderData, rows.length, lastVirtualIndex, fetchNextPage]);

  const openCreate = () => {
    setFormError(null);
    setFormState({ mode: "create" });
  };

  const handleSubmit = async (values: ShipmentInput) => {
    setFormError(null);
    try {
      const payload: ShipmentInput = { ...values };
      if (formState?.mode === "edit") {
        await updateShipment.mutateAsync({ id: formState.shipment.id, patch: payload });
        setBanner(`Đã cập nhật lô ${formState.shipment.id}.`);
      } else {
        const created = await createShipment.mutateAsync(payload);
        setBanner(`Đã tạo lô ${created.id} (${created.customer}).`);
        setSelectedId(created.id);
      }
      setFormState(null);
    } catch (err) {
      setFormError(errorText(err));
    }
  };

  const handleDelete = async () => {
    if (!pendingDelete) return;
    setActionError(null);
    try {
      const id = pendingDelete.id;
      await deleteShipment.mutateAsync(id);
      if (selectedId === id) setSelectedId(null);
      setPendingDelete(null);
      setBanner(`Đã xoá lô ${id}.`);
    } catch (err) {
      setActionError(errorText(err));
    }
  };

  if (shipmentsQuery.isLoading) return <LoadingCard text="Đang tải danh sách lô hàng…" />;
  if (shipmentsQuery.isError && rowsData.length === 0) {
    return (
      <div className="page">
        <Banner kind="error">{errorText(shipmentsQuery.error)}</Banner>
        <button type="button" className="btn btn-outline" onClick={() => void shipmentsQuery.refetch()}>
          Thử lại
        </button>
      </div>
    );
  }

  const pending = createShipment.isPending || updateShipment.isPending;
  const remaining = Math.max(0, total - rows.length);

  return (
    <div className="page">
      <PageHeader
        title="Lô hàng & Booking"
        subtitle="Danh sách lô theo mảng vận hành đang chọn — phân trang/lọc/sắp xếp phía server (TanStack Query infinite), bảng ảo hoá (TanStack Table + Virtual), sửa/tạo/xoá bằng form có kiểm tra dữ liệu."
        actions={
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            + Thêm lô hàng
          </button>
        }
      />

      {banner && <Banner kind="success">{banner}</Banner>}

      <section className="card" aria-labelledby="shipTableTitle">
        <header className="card-header">
          <h2 className="card-title" id="shipTableTitle">
            Danh sách lô hàng{" "}
            <span className="badge badge-neutral">
              {rows.length}/{total}
            </span>
          </h2>
          <span className="cell-sub">Bảng ảo hoá — cuộn dọc trong khung để tải thêm</span>
        </header>

        <div className="toolbar">
          <input
            type="search"
            className="input toolbar-search"
            placeholder="Tìm mã lô, khách hàng, tuyến, phụ trách, booking, hoá đơn…"
            aria-label="Tìm lô hàng"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
          <select
            className="input"
            aria-label="Lọc theo chặng"
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
          >
            <option value="">Tất cả chặng</option>
            {STAGE_OPTIONS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
          <span className="toolbar-note">
            Tổng {total} lô · trang {loadedPages}/{pagesCount || 1}
            {shipmentsQuery.isFetching && !isFetchingNextPage ? " · đang tải…" : ""}
          </span>
        </div>

        <div className="vt-scroll" ref={scrollRef} tabIndex={0} aria-label="Bảng lô hàng, cuộn dọc để xem thêm">
          <div className="vt-table" style={{ minWidth: totalWidth }}>
            <div className="vt-head" style={{ gridTemplateColumns: gridTemplate }} role="row">
              {table.getHeaderGroups()[0]?.headers.map((header) => (
                <div key={header.id} className="vt-th" role="columnheader">
                  {header.column.getCanSort() ? (
                    <button
                      type="button"
                      className={`sort-btn${header.column.getIsSorted() ? " is-active" : ""}`}
                      onClick={header.column.getToggleSortingHandler()}
                      aria-label={`Sắp xếp theo ${typeof header.column.columnDef.header === "string" ? header.column.columnDef.header : header.column.id}`}
                    >
                      {flexRender(header.column.columnDef.header, header.getContext())}
                      <span className="sort-ind" aria-hidden="true">
                        {header.column.getIsSorted() === "asc" ? "▲" : header.column.getIsSorted() === "desc" ? "▼" : "↕"}
                      </span>
                    </button>
                  ) : (
                    flexRender(header.column.columnDef.header, header.getContext())
                  )}
                </div>
              ))}
            </div>

            <div className="vt-body" style={{ height: rowVirtualizer.getTotalSize() }}>
              {virtualItems.map((virtualRow) => {
                const row = rows[virtualRow.index];
                if (!row) return null;
                return (
                  <div
                    key={row.id}
                    className={`vt-row${selectedId === row.original.id ? " selected" : ""}`}
                    role="row"
                    style={{
                      transform: `translateY(${virtualRow.start}px)`,
                      height: `${virtualRow.size}px`,
                      gridTemplateColumns: gridTemplate,
                    }}
                    onClick={() => setSelectedId(row.original.id)}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <div key={cell.id} className="vt-td" role="cell">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="vt-footer">
          <span className="toolbar-note">
            Hiển thị {rows.length}/{total} lô · trang {loadedPages}/{pagesCount || 1}
            {isFetchingNextPage ? " · đang tải thêm…" : ""}
          </span>
          {hasNextPage ? (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={isFetchingNextPage}
              onClick={() => void fetchNextPage()}
            >
              Tải thêm {remaining > PAGE_SIZE ? PAGE_SIZE : remaining} lô
            </button>
          ) : rows.length > 0 ? (
            <span className="cell-sub">Đã tải hết {total} lô</span>
          ) : null}
        </div>
        {rows.length === 0 && <p className="empty-note">Không có lô phù hợp bộ lọc hiện tại.</p>}
      </section>

      {selected && (
        <section className="card" aria-labelledby="shipDetailTitle">
          <header className="card-header">
            <h2 className="card-title" id="shipDetailTitle">
              <span className="mono">{selected.id}</span> — {selected.customer}
            </h2>
            <div className="row-actions">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setFormError(null);
                  setFormState({ mode: "edit", shipment: selected });
                }}
              >
                Sửa lô
              </button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setSelectedId(null)}>
                Bỏ chọn
              </button>
            </div>
          </header>
          <div className="card-body">
            <div className="stepper" aria-label="Chặng của lô">
              {STAGE_OPTIONS.map((s, i) => {
                const idx = stageIndex(selected.stage);
                return (
                  <span
                    key={s.id}
                    className={`step${idx > i ? " done" : idx === i ? " current" : ""}`}
                    aria-current={idx === i ? "step" : undefined}
                  >
                    {s.label}
                  </span>
                );
              })}
            </div>
            <div className="detail-grid">
              <div><span>Tuyến</span><strong>{selected.route}</strong></div>
              <div><span>Phương thức / Dịch vụ</span><strong>{selected.mode}{selected.service ? ` · ${selected.service}` : ""}</strong></div>
              <div><span>Incoterm</span><strong>{selected.incoterm || "—"}</strong></div>
              <div><span>ETD / ETA</span><strong>{selected.etd} → {selected.eta}</strong></div>
              <div><span>Phụ trách</span><strong>{selected.owner}</strong></div>
              <div><span>Mặt hàng / HS Code</span><strong>{selected.cargo || "—"}{selected.hsCode ? ` · ${selected.hsCode}` : ""}</strong></div>
              <div><span>Kiện / Trọng lượng / CBM</span><strong>{selected.cartons} kiện · {selected.grossKg} kg · {selected.cbm} CBM</strong></div>
              <div><span>Booking / Hãng tàu</span><strong>{selected.bookingNo || "—"}{selected.carrier ? ` · ${selected.carrier}` : ""}{selected.vessel ? ` · ${selected.vessel} ${selected.voyage}` : ""}</strong></div>
              <div><span>Báo giá</span><strong>{formatMoneyM(selected.quoteAmount)} · {selected.quoteStatus || "—"}</strong></div>
              <div><span>Hải quan</span><strong>{selected.customsStatus || "—"}{selected.customsDecl ? ` · ${selected.customsDecl}` : ""}</strong></div>
              <div><span>Hoá đơn</span><strong>{selected.invoiceNo || "—"} · {formatVnd(selected.invoiceAmount)}</strong></div>
              <div><span>Đã thu</span><strong>{formatVnd(selected.paidAmount)}</strong></div>
            </div>
            {selected.note && <p className="detail-note">Ghi chú: {selected.note}</p>}
          </div>
        </section>
      )}

      <ShipmentFormModal
        open={formState !== null}
        opsId={opsId}
        operations={operations}
        shipment={formState?.mode === "edit" ? formState.shipment : null}
        pending={pending}
        error={formError}
        onClose={() => setFormState(null)}
        onSubmit={handleSubmit}
      />

      <Modal
        open={pendingDelete !== null}
        title="Xoá lô hàng"
        onClose={() => setPendingDelete(null)}
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setPendingDelete(null)} disabled={deleteShipment.isPending}>
              Huỷ
            </button>
            <button type="button" className="btn btn-danger" onClick={() => void handleDelete()} disabled={deleteShipment.isPending}>
              {deleteShipment.isPending ? "Đang xoá…" : "Xoá lô"}
            </button>
          </>
        }
      >
        <p>
          Bạn chắc chắn muốn xoá lô <strong className="mono">{pendingDelete?.id}</strong> ({pendingDelete?.customer})?
          Hành động này không hoàn tác.
        </p>
        {actionError && (
          <p className="form-error" role="alert">
            {actionError}
          </p>
        )}
      </Modal>

      <p className="page-footnote">
        Dữ liệu lấy từ <code>GET /shipments?opsId&amp;stage&amp;q&amp;sort&amp;order&amp;page&amp;pageSize</code> (phân trang
        server); tạo/sửa/xoá qua <code>POST/PATCH/DELETE /shipments</code> (TanStack Query mutation + invalidate). Xoá yêu cầu
        vai trò Quản trị.
      </p>
    </div>
  );
}
