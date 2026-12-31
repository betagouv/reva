import Link from "next/link";
import { CSSProperties, ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { useCertificationsOfFormacodes } from "./certificationsTooltip.hook";

const OPENING_DELAY_IN_MS = 300;
const MAX_WIDTH = 384;
const MAX_HEIGHT = 240;
const WINDOW_MARGIN = 8;
const ARROW_SIZE = 8;
// 16px of cell padding, then half of the 16px checkbox
const CHECKBOX_CENTER = 24;

type Placement = {
  above: boolean;
  style: CSSProperties;
  arrowStyle: CSSProperties;
};

const computePlacement = (cell: HTMLElement): Placement => {
  const { top, bottom, left, right } = cell.getBoundingClientRect();
  const windowWidth = document.documentElement.clientWidth;

  const above = top > MAX_HEIGHT + WINDOW_MARGIN * 2;
  const spaceFromLeftEdge = windowWidth - left - WINDOW_MARGIN;
  const spaceFromRightEdge = right - WINDOW_MARGIN;
  const alignRight =
    spaceFromLeftEdge < MAX_WIDTH && spaceFromRightEdge > spaceFromLeftEdge;

  const arrowLeft = CHECKBOX_CENTER - ARROW_SIZE / 2;

  return {
    above,
    arrowStyle: alignRight
      ? { right: right - left - arrowLeft - ARROW_SIZE }
      : { left: arrowLeft },
    style: {
      top: (above ? top : bottom) + window.scrollY,
      transform: above ? "translateY(-100%)" : undefined,
      ...(alignRight ? { right: windowWidth - right } : { left }),
      maxWidth: Math.min(
        MAX_WIDTH,
        alignRight ? spaceFromRightEdge : spaceFromLeftEdge,
      ),
    },
  };
};

// The content is only mounted while open, so certifications are fetched on hover
export const CertificationsTooltip = ({
  formacodeIds,
  levels,
  children,
}: {
  formacodeIds: string[];
  levels: number[];
  children: ReactNode;
}) => {
  const cellRef = useRef<HTMLDivElement>(null);
  const openingTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [placement, setPlacement] = useState<Placement | null>(null);

  useEffect(() => () => clearTimeout(openingTimer.current), []);

  const open = () => {
    openingTimer.current = setTimeout(() => {
      if (cellRef.current) {
        setPlacement(computePlacement(cellRef.current));
      }
    }, OPENING_DELAY_IN_MS);
  };

  const close = () => {
    clearTimeout(openingTimer.current);
    setPlacement(null);
  };

  return (
    <div
      ref={cellRef}
      className="-m-4 p-4"
      onMouseEnter={open}
      onMouseLeave={close}
    >
      {children}
      {placement &&
        createPortal(
          <div
            data-testid="certifications-tooltip"
            className={`absolute z-10 w-max drop-shadow-[0_4px_6px_#00001229] ${placement.above ? "pb-1.5" : "pt-1.5"}`}
            style={placement.style}
          >
            <div
              className={`absolute rotate-45 bg-white ${placement.above ? "bottom-0.5" : "top-0.5"}`}
              style={{
                width: ARROW_SIZE,
                height: ARROW_SIZE,
                ...placement.arrowStyle,
              }}
            />
            <div
              className="relative overflow-y-auto p-2 bg-white border-0 border-b border-solid border-dsfr-light-decisions-border-border-default-grey text-xs leading-5 text-neutral-700"
              style={{ maxHeight: MAX_HEIGHT }}
            >
              <CertificationsList formacodeIds={formacodeIds} levels={levels} />
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};

const CertificationsList = ({
  formacodeIds,
  levels,
}: {
  formacodeIds: string[];
  levels: number[];
}) => {
  const { certifications, status } = useCertificationsOfFormacodes({
    formacodeIds,
    levels,
  });

  if (status === "pending") {
    return "Chargement…";
  }

  if (status === "error") {
    return "Impossible de charger les certifications.";
  }

  if (certifications.length === 0) {
    return "Aucune certification concernée par ce choix";
  }

  return (
    <>
      Certifications concernées par ce choix :
      <ul className="list-none m-0 p-0">
        {certifications.map(({ id, codeRncp, label }) => (
          <li key={id} className="p-0">
            <Link
              href={`/certification-details/${id}`}
              target="_blank"
              className="text-dsfr-blue-france-sun-113"
            >
              {codeRncp} - {label}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
};
