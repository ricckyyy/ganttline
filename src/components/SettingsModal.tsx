import { useState } from "react";
import { StatusSettingsPanel } from "./StatusSettingsPanel";

interface Props {
  onClose(): void;
}

type CategoryKey = "status";

const CATEGORIES: { key: CategoryKey; label: string }[] = [{ key: "status", label: "ステータス" }];

export function SettingsModal({ onClose }: Props) {
  const [active, setActive] = useState<CategoryKey>("status");

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal settings-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>設定</h2>
          <button className="modal-close" aria-label="閉じる" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="settings-body">
          <div className="settings-sidebar">
            {CATEGORIES.map((c) => (
              <button
                key={c.key}
                className={c.key === active ? "active" : ""}
                onClick={() => setActive(c.key)}
              >
                {c.label}
              </button>
            ))}
          </div>
          <div className="settings-detail">{active === "status" && <StatusSettingsPanel />}</div>
        </div>
      </div>
    </div>
  );
}
