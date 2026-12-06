import type { ReactNode } from 'react';
import { buttonClass, MenuButton, SideNav as KitSideNav, SideNavLink } from '@ponywen0819/ui-kit';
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
  const current = props.vehicles.find((v) => v.id === props.currentId);

  const addItems = [
    { label: props.ev ? '⚡ 充電' : '⛽ 加油', shortcut: 'N', onSelect: () => props.onAdd('fuel') },
    { label: '🔧 保養維修', onSelect: () => props.onAdd('maintenance') },
    { label: '🧾 其他費用', onSelect: () => props.onAdd('expense') },
  ];

  return (
    <KitSideNav
      label="主要導覽"
      header={
        <>
          <div className="side-nav-brand">車輛記錄</div>

          <div className="side-nav-vehicle">
            {props.vehicles.length > 1 ? (
              <select
                className="ui-input"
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

          <div className="side-nav-add">
            <MenuButton
              label="新增紀錄"
              items={addItems}
              buttonClassName={buttonClass('primary', { block: true })}
              title="新增紀錄（N：直接記加油）"
            >
              ＋ 新增紀錄
            </MenuButton>
          </div>
        </>
      }
      footer={props.footer}
    >
      {NAV_ITEMS.map((n) => (
        <SideNavLink
          key={n.key}
          href={n.path}
          icon={n.icon}
          current={props.active === n.key}
          shortcut={`G ${n.shortcut.toUpperCase()}`}
          title={`${n.label}（G ${n.shortcut.toUpperCase()}）`}
          onNavigate={props.onNavigate}
        >
          {n.label}
        </SideNavLink>
      ))}
    </KitSideNav>
  );
}
