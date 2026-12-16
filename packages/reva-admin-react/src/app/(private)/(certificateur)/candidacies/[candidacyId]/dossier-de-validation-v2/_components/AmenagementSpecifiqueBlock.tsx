import { useState } from "react";

import { FancyPreview } from "@/components/fancy-preview/FancyPreview";

interface Props {
  description: string;
  justificatif?: {
    name: string;
    url: string;
    previewUrl?: string | null;
  } | null;
}

const MAX_DESCRIPTION_LENGTH = 300;

export const AmenagementSpecifiqueBlock = ({
  description,
  justificatif,
}: Props) => {
  const [isDescriptionExpanded, setIsDescriptionExpanded] = useState(false);
  const [isOverflowing, _] = useState(
    description.length > MAX_DESCRIPTION_LENGTH,
  );

  return (
    <div
      className="flex flex-col gap-4 p-4 bg-white border border-dsfr-light-decisions-border-border-default-grey shadow-[0_2px_6px_rgba(0,0,18,0.16)]"
      data-testid="amenagement-specifique-block"
    >
      <p className="font-bold mb-0">
        Demande d’aménagement pour le passage devant le jury :
      </p>
      <p className="mb-0 whitespace-pre-line">
        {isOverflowing && !isDescriptionExpanded
          ? description.slice(0, MAX_DESCRIPTION_LENGTH) + "..."
          : description}
        {isOverflowing && (
          <span
            className={`${isDescriptionExpanded ? "w-full inline-block text-right" : ""}`}
          >
            <button
              type="button"
              className="fr-link ml-2 underline underline-offset-4"
              aria-expanded={isDescriptionExpanded}
              onClick={() => setIsDescriptionExpanded(!isDescriptionExpanded)}
            >
              {isDescriptionExpanded ? "Voir moins" : "En voir plus"}
            </button>
          </span>
        )}
      </p>
      {justificatif?.previewUrl && (
        <div>
          <FancyPreview
            key={justificatif.url}
            defaultDisplay={false}
            name={justificatif.name}
            src={justificatif.previewUrl}
            title="Justificatif"
          />
        </div>
      )}
    </div>
  );
};
