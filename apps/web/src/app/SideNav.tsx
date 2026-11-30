import { useEffect, useRef, useState, type ReactNode } from 'react';
import { IonIcon } from '@ionic/react';
import { NAV_ITEMS, type NavKey } from './navigation';
import type { AddKind } from './deepLink';

export interface SideNavProps {
  vehicles: { id: string; name: string }[];
  currentId: string;
  onSelectVehicle: (id: string) => void;
  active: NavKey | null;
  onNavigate: (path: string) => void;
  onAdd: (kind: AddKind) => void;
  ev: boolean;
  /** Bottom of the nav, e.g. the sync chip. */
  footer?: ReactNode;
}

/** Desktop navigation column (≥ 992px), replacing the phone's bottom tab bar. */
export function SideNav(props: SideNavProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const addRef = useRef<HTMLDivElement>(null);
  const current = props.vehicles.find((v) => v.id === props.currentId);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    const onDown = (e: PointerEvent) => {
      if (!addRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [menuOpen]);

  const add = (kind: AddKind) => {
    setMenuOpen(false);
    props.onAdd(kind);
  };

  const kinds: { kind: AddKind; label: string; key?: string }[] = [
    { kind: 'fuel', label: props.ev ? '⚡ 充電' : '⛽ 加油', key: 'N' },
    { kind: 'maintenance', label: '🔧 保養維修' },
    { kind: 'expense', label: '🧾 其他費用' },
  ];

  return (
    <nav className="side-nav" aria-label="主要導覽">
      <div className="side-nav-brand">車輛記錄</div>

      <div className="side-nav-vehicle">
        {props.vehicles.length > 1 ? (
          <select
            className="input"
            aria-label="目前車輛"
            value={props.currentId}
            onChange={(e) => props.onSelectVehicle(e.target.value)}
          >
            {props.vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        ) : (
          <span className="side-nav-vehicle-name">{current?.name}</span>
        )}
      </div>

      <div className="side-nav-add" ref={addRef}>
        <button
          type="button"
          className="side-nav-add-button"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          title="新增紀錄（N：直接記加油）"
          onClick={() => setMenuOpen((o) => !o)}
        >
          ＋ 新增紀錄
        </button>
        {menuOpen ? (
          <div className="side-nav-menu" role="menu" aria-label="新增紀錄">
            {kinds.map((k) => (
              <button key={k.kind} type="button" role="menuitem" onClick={() => add(k.kind)}>
                <span>{k.label}</span>
                {k.key ? <kbd>{k.key}</kbd> : null}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <ul className="side-nav-links">
        {NAV_ITEMS.map((n) => (
          <li key={n.key}>
            <a
              href={n.path}
              aria-current={props.active === n.key ? 'page' : undefined}
              title={`${n.label}（G ${n.shortcut.toUpperCase()}）`}
              onClick={(e) => {
                if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
                e.preventDefault();
                props.onNavigate(n.path);
              }}
            >
              <IonIcon icon={n.icon} aria-hidden="true" />
              <span>{n.label}</span>
              <kbd aria-hidden="true">G {n.shortcut.toUpperCase()}</kbd>
            </a>
          </li>
        ))}
      </ul>

      {props.footer ? <div className="side-nav-footer">{props.footer}</div> : null}
    </nav>
  );
}
