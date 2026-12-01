import { z } from "zod";

import { deserializeStringToPhoneNumberStructure } from "@/utils/deserializeStringToPhoneNumberStructure.util";
import {
  sanitizedEmail,
  sanitizedOptionalText,
  sanitizedPhone,
  sanitizedText,
} from "@/utils/input-sanitization";

const FRENCH_POSTAL_CODE = /^\d{5}$/;
const FOREIGN_POSTAL_CODE = /^[A-Za-z0-9](?:[A-Za-z0-9 -]{0,8}[A-Za-z0-9])?$/;

export const contactInformationSchema = ({
  franceId,
}: { franceId?: string } = {}) =>
  z
    .object({
      street: sanitizedText(),
      city: sanitizedText(),
      zip: z.string().trim(),
      phone: sanitizedPhone(),
      email: sanitizedEmail(),
      addressComplement: sanitizedOptionalText(),
      residenceCountryId: sanitizedText({
        invalid_type_error: "Ce champ est obligatoire",
      }),
    })
    .superRefine((data, ctx) => {
      const residenceIsFrance =
        !franceId || data.residenceCountryId === franceId;

      if (residenceIsFrance && !FRENCH_POSTAL_CODE.test(data.zip)) {
        ctx.addIssue({
          code: "custom",
          message: "Le code postal doit contenir 5 chiffres",
          path: ["zip"],
        });
      }

      if (!residenceIsFrance && !FOREIGN_POSTAL_CODE.test(data.zip)) {
        ctx.addIssue({
          code: "custom",
          message:
            "Le code postal doit contenir entre 1 et 10 lettres, chiffres, espaces ou tirets",
          path: ["zip"],
        });
      }

      const phoneNumberFormatted = deserializeStringToPhoneNumberStructure(
        data.phone,
      );

      if (
        phoneNumberFormatted.length >= 10 &&
        phoneNumberFormatted.length <= 14
      ) {
        data.phone = phoneNumberFormatted;
      } else {
        ctx.addIssue({
          code: "custom",
          message: "Le numéro de téléphone est invalide",
          path: ["phone"],
        });
      }
    });

export type FormContactInformationData = z.infer<
  ReturnType<typeof contactInformationSchema>
>;
