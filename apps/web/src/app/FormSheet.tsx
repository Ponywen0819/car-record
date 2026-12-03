import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { IonModal } from '@ionic/react';
import type { FormRequest } from './formRequest';
import { FormHost } from './FormHost';
import { sheetPresentation } from './sheetPresentation';
import { useDiscardGuard } from './useDiscardGuard';
import { isDesktopNow, useIsDesktop } from '../hooks/useMediaQuery';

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
  const [openCount, setOpenCount] = useState(0);
  // A deep-link request opens on first render, so read the width directly here.
  const [expanded, setExpanded] = useState(() => sheetPresentation(isDesktopNow()).startExpanded);
  const dirty = useRef(false);
  const modal = useRef<HTMLIonModalElement>(null);
  const desktop = useIsDesktop();
  const confirmDiscard = useDiscardGuard(desktop);
  const pres = sheetPresentation(desktop);
  const startExpanded = useRef(pres.startExpanded);
  startExpanded.current = pres.startExpanded;

  const open = useCallback((r: FormRequest) => {
    dirty.current = false;
    setExpanded(startExpanded.current);
    setOpenCount((n) => n + 1);
    setRequest(r);
  }, []);

  const canDismiss = useCallback(
    async (_data?: unknown, role?: string): Promise<boolean> => {
      if (role === 'saved') return true;
      return confirmDiscard(dirty.current);
    },
    [confirmDiscard],
  );

  const onClose = useCallback((saved: boolean) => {
    void modal.current?.dismiss(undefined, saved ? 'saved' : 'cancel');
  }, []);
  const onExpand = useCallback(() => {
    if (!startExpanded.current) void modal.current?.setCurrentBreakpoint(1);
    setExpanded(true);
  }, []);
  const onDirtyChange = useCallback((d: boolean) => {
    dirty.current = d;
  }, []);

  const api = useMemo(() => ({ open }), [open]);

  return (
    <FormSheetContext.Provider value={api}>
      {props.children}
      <IonModal
        ref={modal}
        isOpen={request !== null}
        className={pres.cssClass}
        breakpoints={pres.breakpoints}
        initialBreakpoint={pres.initialBreakpoint}
        handleBehavior={pres.handleBehavior}
        expandToScroll={false}
        canDismiss={canDismiss}
        onIonBreakpointDidChange={(e) => setExpanded(e.detail.breakpoint === 1)}
        onDidDismiss={() => {
          dirty.current = false;
          setRequest(null);
        }}
      >
        {request ? (
          <FormHost
            key={openCount}
            request={request}
            chrome="sheet"
            expanded={expanded}
            onExpand={onExpand}
            onDirtyChange={onDirtyChange}
            onClose={onClose}
          />
        ) : null}
      </IonModal>
    </FormSheetContext.Provider>
  );
}
