import { Table } from "@codegouvfr/react-dsfr/Table";
import { useId } from "react";

import {
  SelectionState,
  selectionState,
  setChecked,
  SubDomainRow,
} from "./formacodesDegreesSelection";

export const FormacodesDegreesTable = ({
  value,
  onChange,
  className = "",
}: {
  value: SubDomainRow[];
  onChange: (value: SubDomainRow[]) => void;
  className?: string;
}) => {
  const columns = value[0]?.degrees ?? [];

  const headers = [
    <SelectionCheckbox
      key="all"
      label="Tout sélectionner"
      state={selectionState(value.flatMap((row) => row.degrees))}
      onChange={(checked) => onChange(setChecked(value, {}, checked))}
    />,
    ...columns.map(({ id: degreeId, level }) => (
      <SelectionCheckbox
        key={degreeId}
        ariaLabel={`Tout sélectionner, niveau ${level}`}
        state={selectionState(
          value.flatMap((row) =>
            row.degrees.filter((degree) => degree.id === degreeId),
          ),
        )}
        onChange={(checked) =>
          onChange(setChecked(value, { degreeId }, checked))
        }
      />
    )),
  ];

  const data = value.map((row) => [
    <SelectionCheckbox
      key={row.id}
      label={row.label}
      state={selectionState(row.degrees)}
      onChange={(checked) =>
        onChange(setChecked(value, { subDomainId: row.id }, checked))
      }
    />,
    ...row.degrees.map((degree) => (
      <SelectionCheckbox
        key={degree.id}
        label={degree.level}
        ariaLabel={`${row.label}, niveau ${degree.level}`}
        state={selectionState([degree])}
        onChange={(checked) =>
          onChange(
            setChecked(
              value,
              { subDomainId: row.id, degreeId: degree.id },
              checked,
            ),
          )
        }
      />
    )),
  ]);

  return <Table bordered headers={headers} data={data} className={className} />;
};

const SelectionCheckbox = ({
  label,
  ariaLabel,
  state,
  onChange,
}: {
  label?: React.ReactNode;
  ariaLabel?: string;
  state: SelectionState;
  onChange: (checked: boolean) => void;
}) => {
  const id = useId();

  return (
    <div
      className={`fr-checkbox-group fr-checkbox-group--sm ${state === "partial" ? "checkbox-partial" : ""}`}
    >
      <input
        id={id}
        type="checkbox"
        aria-label={ariaLabel}
        checked={state === "all"}
        ref={(input) => {
          if (input) {
            input.indeterminate = state === "partial";
          }
        }}
        onChange={() => onChange(state !== "all")}
      />
      <label className="fr-label min-h-6 min-w-4" htmlFor={id}>
        {label}
      </label>
    </div>
  );
};
