import { useRef } from 'react';
import { ListItem, useActionSheet } from '@ponywen0819/ui-kit';
import { CSV_COLUMNS, TABLE_LABELS } from './exportModel';
import { useExporters, type CsvTable } from './useExporters';

export function DataSection() {
  const exporters = useExporters();
  const presentSheet = useActionSheet();
  const importInput = useRef<HTMLInputElement>(null);

  const chooseCsv = () =>
    void presentSheet({
      header: '匯出 CSV',
      buttons: [
        ...(Object.keys(CSV_COLUMNS) as CsvTable[]).map((t) => ({
          text: TABLE_LABELS[t],
          handler: () => void exporters.exportCsv(t),
        })),
        { text: '取消', role: 'cancel' },
      ],
    });

  return (
    <>
      <h2>資料匯出／匯入</h2>
      <ul className="ui-list">
        <ListItem title="匯出備份（JSON）" subtitle="所有車輛與紀錄" detail onClick={() => void exporters.exportJson()} />
        <ListItem title="匯出 CSV" subtitle="可用 Excel／Numbers 開啟" detail onClick={chooseCsv} />
        <ListItem title="提醒加入行事曆（.ics）" subtitle="由 iOS 行事曆負責通知" detail onClick={() => void exporters.exportIcs()} />
        <ListItem
          title="從 JSON 備份匯入"
          subtitle="匯入前會先顯示內容並確認"
          detail
          onClick={() => importInput.current?.click()}
        />
      </ul>
      <input
        ref={importInput}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void exporters.importJson(file);
        }}
      />
    </>
  );
}
