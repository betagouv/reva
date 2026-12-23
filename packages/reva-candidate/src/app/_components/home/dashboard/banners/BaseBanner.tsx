import Button from "@codegouvfr/react-dsfr/Button";
import Image from "next/image";

import defaultBannerImage from "@public/images/image-home-character-young-man-glasses.png";

import type { StaticImageData } from "next/image";

const DEFAULT_BANNER_IMAGE_ALT = "Homme portant des lunettes";

interface BannerActionButton {
  href: string;
  label: string;
  testId?: string;
}

interface BaseBannerProps {
  content: React.ReactNode;
  imageSrc?: StaticImageData;
  imageAlt?: string;
  actionButton?: BannerActionButton;
  testId?: string;
  topBadge?: React.ReactNode;
}

const BannerImage = ({ src, alt }: { src: StaticImageData; alt: string }) => (
  <div className="w-[131px] h-[153px] hidden lg:flex absolute -left-[65px]">
    <Image
      className="object-contain"
      src={src}
      alt={alt}
      fill
      sizes="131px"
      loading="eager"
    />
  </div>
);

const ActionButton = ({ href, label, testId }: BannerActionButton) => (
  <Button
    data-testid={testId}
    linkProps={{
      href,
    }}
  >
    {label}
  </Button>
);

export const BaseBanner = ({
  content,
  imageSrc = defaultBannerImage,
  imageAlt = DEFAULT_BANNER_IMAGE_ALT,
  actionButton,
  testId,
  topBadge,
}: BaseBannerProps) => {
  return (
    <div>
      {topBadge}
      <div className="flex flex-col">
        <div className="relative flex bg-white items-center border-b-[4px] border-b-[#FFA180] shadow-[0px_6px_18px_0px_rgba(0,0,18,0.16)] py-6 px-6 lg:ml-[65px] mt-12 lg:min-h-[96px]">
          <BannerImage src={imageSrc} alt={imageAlt} />
          <div className="my-0 lg:ml-16" data-testid={testId}>
            {content}
          </div>
        </div>
        {actionButton && (
          <div className="self-end mt-2">
            <ActionButton {...actionButton} />
          </div>
        )}
      </div>
    </div>
  );
};
