export type SubDomainRow = {
  id: string;
  label: string;
  degrees: { id: string; level: number; checked: boolean }[];
};

export type SelectionState = "all" | "partial" | "none";

export const selectionState = (
  degrees: { checked: boolean }[],
): SelectionState => {
  if (!degrees.some((degree) => degree.checked)) {
    return "none";
  }
  return degrees.every((degree) => degree.checked) ? "all" : "partial";
};

// Omitting an id targets every sub-domain or every degree
export const setChecked = (
  rows: SubDomainRow[],
  { subDomainId, degreeId }: { subDomainId?: string; degreeId?: string },
  checked: boolean,
): SubDomainRow[] =>
  rows.map((row) =>
    subDomainId && row.id !== subDomainId
      ? row
      : {
          ...row,
          degrees: row.degrees.map((degree) =>
            degreeId && degree.id !== degreeId
              ? degree
              : { ...degree, checked },
          ),
        },
  );
