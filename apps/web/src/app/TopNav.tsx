import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { buttonClass, MenuButton, SiteHeader } from '@ponywen0819/ui-kit';
import { NAV_ITEMS, PORTAL } from './navigation';
import type { AddKind } from './deepLink';

export interface TopNavProps {
  vehicles: { id: string; name: string }[];
  currentId: string;
  onSelectVehicle: (id: string) => void;
  onAdd: (kind: AddKind) => void;
  ev: boolean;
  /** Sync chip, left of the vehicle and the add button. */
  status?: ReactNode;
}

/** Desktop top navigation (≥ 992px), replacing the phone's bottom tab bar. */
export function TopNav(props: TopNavProps) {
  const current = props.vehicles.find((v) => v.id === props.currentId);

  const addItems = [
    { label: props.ev ? '⚡ 充電' : '⛽ 加油', shortcut: 'N', onSelect: () => props.onAdd('fuel') },
    { label: '🔧 保養維修', onSelect: () => props.onAdd('maintenance') },
    { label: '🧾 其他費用', onSelect: () => props.onAdd('expense') },
  ];

  return (
    <SiteHeader
      portal={PORTAL}
      brand="車輛記錄"
      navLabel="主要導覽"
      nav={NAV_ITEMS.map((n) => (
        <NavLink key={n.key} to={n.path} title={`${n.label}（G ${n.shortcut.toUpperCase()}）`}>
          {n.label}
        </NavLink>
      ))}
      end={
        <>
          {props.status}
          {props.vehicles.length > 1 ? (
            <select
              className="ui-select"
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
            <span className="nav-vehicle">{current?.name}</span>
          )}
          <MenuButton
            label="新增紀錄"
            items={addItems}
            align="end"
            buttonClassName={buttonClass('primary', { className: 'nav-add' })}
            title="新增紀錄（N：直接記加油）"
          >
            新增紀錄
          </MenuButton>
        </>
      }
    />
  );
}
