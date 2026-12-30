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
import { ShipmentDetailPanel } from "../components/ShipmentDetailPanel";
import { ShipmentFormModal } from "../components/ShipmentFormModal";
import { Banner, LoadingCard, Modal, PageHeader, errorText } from "../components/ui";
import type { AppOutletContext } from "../layout/AppLayout";
import { formatVnd } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { STAGE_OPTIONS, stageBadgeClass, stageLabel } from "../lib/shipment";

type FormState = { mode: "create" } | { mode: "edit"; shipment: Shipment } | null;

const PAGE_SIZE = 30;

export function ShipmentsPage() {
  const { t } = useI18n();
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
      header: t("Mã lô", "Shipment ID"),
      size: 120,
      cell: ({ row }) => <span className="mono fw-600">{row.original.id}</span>,
    },
    {
      accessorKey: "customer",
      header: t("Khách hàng", "Customer"),
      size: 170,
      cell: ({ row }) => row.original.customer,
    },
    {
      accessorKey: "route",
      header: t("Tuyến / Phương thức", "Route / Mode"),
      size: 200,
      cell: ({ row }) => (
        <>
          <div>{row.original.route}</div>
          <div className="cell-sub">
            {row.original.modeSummary || row.original.mode}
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
      header: t("Chặng", "Stage"),
      size: 130,
      cell: ({ row }) => (
        <span className={`badge ${stageBadgeClass(row.original.stage)}`}>{stageLabel(row.original.stage)}</span>
      ),
    },
    {
      accessorKey: "invoiceAmount",
      header: t("Hoá đơn", "Invoice"),
      size: 145,
      cell: ({ row }) => (
        <>
          <div className="tabular fw-600">{formatVnd(row.original.invoiceAmount)}</div>
          <div className="cell-sub">{t("Đã thu:", "Paid:")} {formatVnd(row.original.paidAmount)}</div>
        </>
      ),
    },
    {
      accessorKey: "owner",
      header: t("Phụ trách", "Owner"),
      size: 110,
      cell: ({ row }) => row.original.owner,
    },
    {
      id: "actions",
      header: t("Thao tác", "Actions"),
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
            {t("Sửa", "Edit")}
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
              {t("Xoá", "Delete")}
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

  // Điều hướng bảng bằng bàn phím: ↑/↓ chọn dòng, Home/End tới đầu/cuối (mở hồ sơ lô bên dưới).
  const handleTableKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (rows.length === 0) return;
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const currentIndex = rows.findIndex((r) => r.original.id === selectedId);
    let nextIndex = currentIndex;
    if (e.key === "ArrowDown") nextIndex = currentIndex < 0 ? 0 : Math.min(rows.length - 1, currentIndex + 1);
    else if (e.key === "ArrowUp") nextIndex = currentIndex < 0 ? 0 : Math.max(0, currentIndex - 1);
    else if (e.key === "Home") nextIndex = 0;
    else if (e.key === "End") nextIndex = rows.length - 1;
    const target = rows[nextIndex];
    if (!target) return;
    setSelectedId(target.original.id);
    rowVirtualizer.scrollToIndex(nextIndex, { align: "auto" });
  };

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
        setBanner(t("Đã cập nhật lô {id}.", "Shipment {id} updated.", { id: formState.shipment.id }));
      } else {
        const created = await createShipment.mutateAsync(payload);
        setBanner(t("Đã tạo lô {id} ({customer}).", "Shipment {id} created ({customer}).", { id: created.id, customer: created.customer }));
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
      setBanner(t("Đã xoá lô {id}.", "Shipment {id} deleted.", { id }));
    } catch (err) {
      setActionError(errorText(err));
    }
  };

  if (shipmentsQuery.isLoading) return <LoadingCard text={t("Đang tải danh sách lô hàng…", "Loading shipments…")} />;
  if (shipmentsQuery.isError && rowsData.length === 0) {
    return (
      <div className="page">
        <Banner kind="error">{errorText(shipmentsQuery.error)}</Banner>
        <button type="button" className="btn btn-outline" onClick={() => void shipmentsQuery.refetch()}>
          {t("Thử lại", "Retry")}
        </button>
      </div>
    );
  }

  const pending = createShipment.isPending || updateShipment.isPending;
  const remaining = Math.max(0, total - rows.length);

  return (
    <div className="page">
      <PageHeader
        title={t("Lô hàng & Booking", "Shipments & Booking")}
        subtitle={t("Danh sách lô theo mảng vận hành đang chọn — phân trang/lọc/sắp xếp phía server (TanStack Query infinite), bảng ảo hoá (TanStack Table + Virtual), sửa/tạo/xoá bằng form có kiểm tra dữ liệu.", "Shipments for the selected operating area — server-side paging/filtering/sorting (TanStack Query infinite), virtualized table (TanStack Table + Virtual), and validated create/edit/delete forms.")}
        actions={
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            {t("+ Thêm lô hàng", "+ Add shipment")}
          </button>
        }
      />

      {banner && <Banner kind="success">{banner}</Banner>}

      <section className="card" aria-labelledby="shipTableTitle">
        <header className="card-header">
          <h2 className="card-title" id="shipTableTitle">
            {t("Danh sách lô hàng", "Shipments")}{" "}
            <span className="badge badge-neutral">
              {rows.length}/{total}
            </span>
          </h2>
          <span className="cell-sub">{t("Bảng ảo hoá — cuộn dọc để tải thêm · phím ↑/↓ chọn lô", "Virtualized table — scroll to load more · ↑/↓ selects a shipment")}</span>
        </header>

        <div className="toolbar">
          <input
            type="search"
            className="input toolbar-search"
            placeholder={t("Tìm mã lô, khách hàng, tuyến, phụ trách, booking, hoá đơn…", "Search shipment ID, customer, route, owner, booking, invoice…")}
            aria-label={t("Tìm lô hàng", "Search shipments")}
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
          <select
            className="input"
            aria-label={t("Lọc theo chặng", "Filter by stage")}
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
          >
            <option value="">{t("Tất cả chặng", "All stages")}</option>
            {STAGE_OPTIONS.map((s) => (
              <option key={s.id} value={s.id}>
                {stageLabel(s.id)}
              </option>
            ))}
          </select>
          <span className="toolbar-note">
            {t("Tổng {total} lô · trang {loaded}/{pages}", "Total {total} shipments · page {loaded}/{pages}", { total, loaded: loadedPages, pages: pagesCount || 1 })}
            {shipmentsQuery.isFetching && !isFetchingNextPage ? ` · ${t("đang tải…", "loading…")}` : ""}
          </span>
        </div>

        <div
          className="vt-scroll"
          ref={scrollRef}
          tabIndex={0}
          aria-label={t("Bảng lô hàng — dùng phím mũi tên Lên/Xuống để chọn lô, cuộn dọc để xem thêm", "Shipments table — use Up/Down arrow keys to select a shipment, scroll to see more")}
          onKeyDown={handleTableKeyDown}
        >
          <div className="vt-table" style={{ minWidth: totalWidth }}>
            <div className="vt-head" style={{ gridTemplateColumns: gridTemplate }} role="row">
              {table.getHeaderGroups()[0]?.headers.map((header) => (
                <div key={header.id} className="vt-th" role="columnheader">
                  {header.column.getCanSort() ? (
                    <button
                      type="button"
                      className={`sort-btn${header.column.getIsSorted() ? " is-active" : ""}`}
                      onClick={header.column.getToggleSortingHandler()}
                      aria-label={t("Sắp xếp theo {column}", "Sort by {column}", { column: typeof header.column.columnDef.header === "string" ? header.column.columnDef.header : header.column.id })}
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
                    id={`ship-row-${row.original.id}`}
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
            {t("Hiển thị {shown}/{total} lô · trang {loaded}/{pages}", "Showing {shown}/{total} shipments · page {loaded}/{pages}", { shown: rows.length, total, loaded: loadedPages, pages: pagesCount || 1 })}
            {isFetchingNextPage ? ` · ${t("đang tải thêm…", "loading more…")}` : ""}
          </span>
          {hasNextPage ? (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={isFetchingNextPage}
              onClick={() => void fetchNextPage()}
            >
              {t("Tải thêm {count} lô", "Load {count} more", { count: remaining > PAGE_SIZE ? PAGE_SIZE : remaining })}
            </button>
          ) : rows.length > 0 ? (
            <span className="cell-sub">{t("Đã tải hết {total} lô", "Loaded all {total} shipments", { total })}</span>
          ) : null}
        </div>
        {rows.length === 0 && <p className="empty-note">{t("Không có lô phù hợp bộ lọc hiện tại.", "No shipments match the current filters.")}</p>}
      </section>

      {selected && (
        <ShipmentDetailPanel
          key={selected.id}
          shipmentId={selected.id}
          onClose={() => setSelectedId(null)}
          onEdit={(ship) => {
            setFormError(null);
            setFormState({ mode: "edit", shipment: ship });
          }}
        />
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
        title={t("Xoá lô hàng", "Delete shipment")}
        onClose={() => setPendingDelete(null)}
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setPendingDelete(null)} disabled={deleteShipment.isPending}>
              {t("Huỷ", "Cancel")}
            </button>
            <button type="button" className="btn btn-danger" onClick={() => void handleDelete()} disabled={deleteShipment.isPending}>
              {deleteShipment.isPending ? t("Đang xoá…", "Deleting…") : t("Xoá lô", "Delete shipment")}
            </button>
          </>
        }
      >
        <p>
          {t("Bạn chắc chắn muốn xoá lô", "Are you sure you want to delete shipment")} <strong className="mono">{pendingDelete?.id}</strong> ({pendingDelete?.customer})?
          {" "}{t("Hành động này không hoàn tác.", "This action cannot be undone.")}
        </p>
        {actionError && (
          <p className="form-error" role="alert">
            {actionError}
          </p>
        )}
      </Modal>

      <p className="page-footnote">
        {t("Dữ liệu lấy từ", "Data comes from")} <code>GET /shipments?opsId&amp;stage&amp;q&amp;sort&amp;order&amp;page&amp;pageSize</code> ({t("phân trang server", "server-side paging")}); {t("tạo/sửa/xoá qua", "create/edit/delete via")} <code>POST/PATCH/DELETE /shipments</code> (TanStack Query mutation + invalidate). {t("Xoá yêu cầu vai trò Quản trị.", "Deleting requires the Admin role.")}
      </p>
    </div>
  );
}
