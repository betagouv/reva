import { format } from "date-fns";

import { sendEmailUsingTemplate } from "@/modules/shared/email/sendEmailUsingTemplate";

export const sendAccountAnonymizationWarningEmail = async ({
  email,
  accountFullName,
  accountDisabledDate,
  accountAnonymizationDate,
}: {
  email: string;
  accountFullName: string;
  accountDisabledDate: Date;
  accountAnonymizationDate: Date;
}) =>
  sendEmailUsingTemplate({
    to: { email },
    templateId: 792,
    params: {
      accountFullName,
      accountEmail: email,
      accountDisabledDate: format(accountDisabledDate, "dd/MM/yyyy"),
      accountAnonymizationDate: format(accountAnonymizationDate, "dd/MM/yyyy"),
    },
  });
