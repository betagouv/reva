import { ReactNode } from "react";

import { useFeatureFlipping } from "@/components/feature-flipping/featureFlipping";

interface DashboardTilesSectionProps {
  title: string;
  icon: string;
  children: ReactNode;
  badge?: ReactNode;
  className?: string;
}

export const DashboardTilesSection = ({
  title,
  icon,
  children,
  badge,
  className,
}: DashboardTilesSectionProps) => {
  const { isFeatureActive } = useFeatureFlipping();
  const isAccompagnementV2Enabled = isFeatureActive("ACCOMPAGNEMENT_V2");

  return (
    <div
      className={`${
        isAccompagnementV2Enabled
          ? "shadow-[0_2px_6px_0_rgba(0,0,18,0.16)]"
          : "shadow-[0px_6px_18px_0px_rgba(0,0,18,0.16)]"
      } ${className || ""}`}
    >
      <div className="bg-white p-4 pl-6 border-b-2">
        <p className="text-xl font-bold my-0 leading-loose inline-block">
          <span className={icon} /> {title}
        </p>
        {badge && (
          <span className="align-middle inline-block ml-2">{badge}</span>
        )}
      </div>
      {children}
    </div>
  );
};
