import { useState, type ComponentType } from "react";
import { StatusSettingsPanel } from "./StatusSettingsPanel";

interface Props {
  onClose(): void;
}

interface Category {
  key: string;
  label: string;
  Component: ComponentType;
}

const CATEGORIES: Category[] = [{ key: "status", label: "ステータス", Component: StatusSettingsPanel }];

export function SettingsModal({ onClose }: Props) {
  const [active, setActive] = useState<string>(CATEGORIES[0].key);
  const activeCategory = CATEGORIES.find((c) => c.key === active);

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
          <div className="settings-detail">{activeCategory && <activeCategory.Component />}</div>
        </div>
      </div>
    </div>
  );
}
