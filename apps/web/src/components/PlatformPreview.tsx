"use client";

import { useState, useMemo } from "react";

export interface CategoryDto {
  categoryId: string;
  categoryName: string;
  description: string | null;
  approvalStatus: string;
}

export interface StageMapDto {
  categoryId: string;
  stageId: string;
  stageName: string;
  defaultOrder: number;
}

export interface RoleDto {
  roleId: string;
  roleName: string;
  canViewBudget: boolean;
  canApproveVariations: boolean;
  canViewDrawings: string;
}

interface Props {
  categories: CategoryDto[];
  stageMaps: StageMapDto[];
  roles: RoleDto[];
}

export function PlatformPreview({ categories, stageMaps, roles }: Props) {
  const approvedCategories = categories.filter((c) => c.approvalStatus === "Approved");
  const draftCategories = categories.filter((c) => c.approvalStatus !== "Approved");

  const [selectedCats, setSelectedCats] = useState<string[]>(["CAT_EXT", "CAT_KIT"]);
  const [activeRoleId, setActiveRoleId] = useState<string>("ROLE_HOME_OWNER");

  const toggleCategory = (id: string) => {
    setSelectedCats((prev) =>
      prev.includes(id) ? (prev.length > 1 ? prev.filter((x) => x !== id) : prev) : [...prev, id]
    );
  };

  const mergedStages = useMemo(() => {
    const map = new Map<string, StageMapDto>();
    for (const m of stageMaps) {
      if (selectedCats.includes(m.categoryId) && !map.has(m.stageId)) {
        map.set(m.stageId, m);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.defaultOrder - b.defaultOrder);
  }, [selectedCats, stageMaps]);

  const activeRole = roles.find((r) => r.roleId === activeRoleId) ?? roles[0];

  return (
    <div className="grid" style={{ gap: 20 }}>
      {/* Role Switcher */}
      <div className="card" style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <div style={{ fontSize: 13, color: "#475569", fontWeight: 600 }}>RBAC Permission Preview (WP13)</div>
          <div style={{ fontSize: 15, fontWeight: 700, marginTop: 2 }}>
            Viewing as: {activeRole?.roleName}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {roles.map((r) => (
            <button
              key={r.roleId}
              onClick={() => setActiveRoleId(r.roleId)}
              style={{
                padding: "8px 14px",
                borderRadius: 8,
                border: r.roleId === activeRoleId ? "1.5px solid #2563eb" : "1px solid #cbd5e1",
                background: r.roleId === activeRoleId ? "#eff6ff" : "#ffffff",
                color: r.roleId === activeRoleId ? "#1e3a8a" : "#334155",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {r.roleName}
            </button>
          ))}
        </div>
      </div>

      {/* Onboarding & Deduplication */}
      <div className="grid grid-3">
        <div className="card">
          <h2 style={{ margin: "0 0 8px", fontSize: 17 }}>1. Select Project Scope (WP01 Approved)</h2>
          <p style={{ margin: "0 0 12px", fontSize: 13, color: "#475569" }}>
            Only <strong>Approved</strong> categories appear to customers. Select multiple to test automatic stage deduplication:
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {approvedCategories.map((c) => {
              const checked = selectedCats.includes(c.categoryId);
              return (
                <label
                  key={c.categoryId}
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 10,
                    padding: 10,
                    borderRadius: 8,
                    border: checked ? "1.5px solid #2563eb" : "1px solid #e2e8f0",
                    background: checked ? "#eff6ff" : "#fff",
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleCategory(c.categoryId)}
                    style={{ marginTop: 3 }}
                  />
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{c.categoryName}</div>
                    <div style={{ fontSize: 12, color: "#475569" }}>{c.description}</div>
                  </div>
                </label>
              );
            })}
          </div>
          <div style={{ marginTop: 14, fontSize: 12, color: "#64748b" }}>
            <span className="badge badge-amber">{draftCategories.length} Draft Categories</span> hidden from live onboarding until approved.
          </div>
        </div>

        <div className="card">
          <h2 style={{ margin: "0 0 8px", fontSize: 17 }}>2. Coordinated Project Stages</h2>
          <p style={{ margin: "0 0 12px", fontSize: 13, color: "#475569" }}>
            Merged &amp; deduplicated stages generated from WP01 mappings:
          </p>
          <ol style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 6 }}>
            {mergedStages.map((s) => (
              <li key={s.stageId} style={{ fontSize: 14 }}>
                <strong>{s.stageName}</strong>{" "}
                <span style={{ fontSize: 12, color: "#64748b" }}>({s.stageId})</span>
              </li>
            ))}
          </ol>
        </div>

        <div className="card">
          <h2 style={{ margin: "0 0 8px", fontSize: 17 }}>3. Financial &amp; Permission Gate</h2>
          {activeRole?.canViewBudget ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>Original Budget:</span>
                <strong>£85,000.00</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>Approved Variations:</span>
                <strong>£1,250.00</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>Contingency Remaining:</span>
                <strong>£8,500.00</strong>
              </div>
              <div style={{ marginTop: 6 }}>
                <span className="badge badge-green">Variation Approval: Enabled</span>
              </div>
            </div>
          ) : (
            <div style={{ padding: 12, borderRadius: 8, background: "#fef2f2", border: "1px solid #fecaca", color: "#991b1b", fontSize: 13 }}>
              <strong>Server-Side RBAC Enforced:</strong> Private homeowner budget and contingency figures are hidden for <em>{activeRole?.roleName}</em>.
              <div style={{ marginTop: 8, color: "#334155" }}>
                Drawings Access: <span className="badge badge-blue">{activeRole?.canViewDrawings}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
