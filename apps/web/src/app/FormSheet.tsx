import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { Sheet } from '@ponywen0819/ui-kit';
import { FORM_TITLE_ID, type FormRequest } from './formRequest';
import { FormHost } from './FormHost';
import { sheetPresentation } from './sheetPresentation';
import { useDiscardGuard } from './useDiscardGuard';
import { isDesktopNow, useIsDesktop } from '../hooks/useMediaQuery';

export { FORM_TITLE_ID };

interface FormSheetApi {
  open: (request: FormRequest) => void;
}

const FormSheetContext = createContext<FormSheetApi | null>(null);

export function useFormSheet(): FormSheetApi {
  const api = useContext(FormSheetContext);
  if (!api) throw new Error('useFormSheet must be used inside <FormSheetProvider>');
  return api;
}

/**
 * Add/edit forms as an iOS bottom sheet (SPEC §5.2): drag down to close (asks first when
 * there are unsaved changes), drag up / tap the handle / "more fields" to go full screen.
 * On desktop (≥ 992px) the same forms open as a centred dialog with every field shown.
 */
export function FormSheetProvider(props: { children: ReactNode; initialRequest?: FormRequest | null }) {
  const [request, setRequest] = useState<FormRequest | null>(props.initialRequest ?? null);
  const [visible, setVisible] = useState(() => props.initialRequest != null);
  const [openCount, setOpenCount] = useState(0);
  // A deep-link request opens on first render, so read the width directly here.
  const [expanded, setExpanded] = useState(() => sheetPresentation(isDesktopNow()).startExpanded);
  const dirty = useRef(false);
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const desktop = useIsDesktop();
  const guard = useDiscardGuard(desktop);
  const startExpanded = useRef(sheetPresentation(desktop).startExpanded);
  startExpanded.current = sheetPresentation(desktop).startExpanded;

  const openNow = useCallback((r: FormRequest) => {
    dirty.current = false;
    setExpanded(startExpanded.current);
    setOpenCount((n) => n + 1);
    setRequest(r);
    setVisible(true);
  }, []);

  const open = useCallback(
    (r: FormRequest) => {
      if (visibleRef.current && dirty.current) {
        void guard(true).then((ok) => {
          if (ok) openNow(r);
        });
        return;
      }
      openNow(r);
    },
    [guard, openNow],
  );

  const closeNow = useCallback(() => {
    dirty.current = false;
    setVisible(false);
  }, []);

  const canClose = useCallback(() => guard(dirty.current), [guard]);
  const onHostClose = useCallback(
    (saved: boolean) => {
      if (saved) {
        closeNow();
        return;
      }
      void guard(dirty.current).then((ok) => {
        if (ok) closeNow();
      });
    },
    [closeNow, guard],
  );
  const onExpand = useCallback(() => setExpanded(true), []);
  const onDirtyChange = useCallback((d: boolean) => {
    dirty.current = d;
  }, []);

  const api = useMemo(() => ({ open }), [open]);

  return (
    <FormSheetContext.Provider value={api}>
      {props.children}
      <Sheet
        open={visible}
        labelledBy={FORM_TITLE_ID}
        presentation={desktop ? 'dialog' : 'sheet'}
        detent={expanded ? 'full' : 'large'}
        onDetentChange={(d) => setExpanded(d === 'full')}
        canClose={canClose}
        onClose={closeNow}
      >
        {request ? (
          <FormHost
            key={openCount}
            request={request}
            chrome="sheet"
            expanded={expanded}
            onExpand={onExpand}
            onDirtyChange={onDirtyChange}
            onClose={onHostClose}
          />
        ) : null}
      </Sheet>
    </FormSheetContext.Provider>
  );
}
