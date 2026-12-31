import { Accordion } from "@codegouvfr/react-dsfr/Accordion";
import { ReactNode } from "react";

export const MainDomainAccordion = ({
  label,
  children,
}: {
  label: string;
  children: NonNullable<ReactNode>;
}) => (
  <Accordion
    label={label}
    className="border-0 border-b border-solid border-dsfr-light-decisions-border-border-default-grey before:hidden"
    classes={{
      title:
        "pb-1 [&>button]:min-h-10 [&>button]:px-0 [&>button]:py-1 [&>button]:text-xl [&>button]:leading-8 [&>button]:font-normal [&>button]:text-black [&>button:not(:hover)]:bg-transparent [&>button]:[--hover:inherit] [&>button]:after:mr-2 [&>button]:after:bg-dsfr-blue-france-sun-113 [&>button]:after:[--icon-size:1.5rem]",
    }}
  >
    {children}
  </Accordion>
);
