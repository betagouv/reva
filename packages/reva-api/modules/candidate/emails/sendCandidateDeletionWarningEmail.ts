import { formatDateWithoutTimestamp } from "@/modules/shared/date/formatDateWithoutTimestamp";
import { sendEmailUsingTemplate } from "@/modules/shared/email/sendEmailUsingTemplate";

export const sendCandidateDeletionWarningEmail = async ({
  email,
  candidateFullName,
  candidateDeletionDate,
}: {
  email: string;
  candidateFullName: string;
  candidateDeletionDate: Date;
}) =>
  sendEmailUsingTemplate({
    to: { email },
    templateId: 793,
    params: {
      candidateFullName,
      candidateEmail: email,
      candidateDeletionDate: formatDateWithoutTimestamp(candidateDeletionDate),
    },
  });
