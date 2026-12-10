import { randomUUID } from "crypto";
import { readFileSync, unlinkSync, writeFileSync } from "fs";
import path from "path";

import {
  CandidacyLogUserProfile,
  DossierDeValidationStatus,
  JuryResult,
  Prisma,
} from "@prisma/client";

import { prismaClient } from "@/prisma/client";

const USAGE = `Usage: npx tsx scripts/cancelDepotDvJurySousReserve.ts [--dry-run | --apply]

Lit scripts/asp-sous-reserve-redepot.json.
Sans --apply, le script fait un dry run et n'écrit rien.
--apply écrit d'abord un fichier SQL de rollback, puis supprime le dernier
dépôt de dossier de validation des candidatures qui remplissent les trois
conditions, réactive le dépôt précédent, réactive le jury inactif concerné,
puis écrit un log ADMIN_CUSTOM_ACTION.
Le fichier de rollback est supprimé si la transaction échoue.
ASP_IMPORT_ADMIN_KEYCLOAK_ID et ASP_IMPORT_ADMIN_EMAIL sont requis pour --apply.`;

const CANCELLATION_LOG_MESSAGE =
  "dépôt dv annulé suite à résultat jury sous réserve en attente AFGSU";

const INPUT_PATH = path.join(__dirname, "asp-sous-reserve-redepot.json");
const PARIS_TIME_ZONE = "Europe/Paris";
const FRENCH_DATE = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const parisDayFormatter = new Intl.DateTimeFormat("fr-FR", {
  timeZone: PARIS_TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

type DbClient = Prisma.TransactionClient | typeof prismaClient;

type InputRow = {
  candidature: string;
  resultat_sous_reserve_le: string;
  dv_redepose_le: string;
};

type JurySnapshot = {
  id: string;
  isActive: boolean;
  result: JuryResult | null;
  dateOfResult: Date | null;
  createdAt: Date;
};

type DossierSnapshot = {
  id: string;
  isActive: boolean;
  decision: string;
  dossierDeValidationSentAt: Date | null;
  createdAt: Date;
};

type CandidacySnapshot = {
  id: string;
  juries: JurySnapshot[];
  dossiersDeValidation: DossierSnapshot[];
};

type Failure = {
  label: string;
  detail: string;
};

type Match = {
  candidacyId: string;
  juryId: string;
  resultDate: string;
  dossierDeValidationId: string;
  submissionDate: string;
  previousDossierDeValidationId: string;
  previousSubmissionDate: string | null;
  previousDecision: string;
};

type Rejection = {
  candidacyId: string;
  failures: Failure[];
};

class ScriptError extends Error {}

const toParisDay = (date: Date): string => {
  const parts = parisDayFormatter.formatToParts(date);
  const day = parts.find((part) => part.type === "day")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const year = parts.find((part) => part.type === "year")?.value;
  const formatted = `${day}/${month}/${year}`;

  if (!FRENCH_DATE.test(formatted)) {
    throw new ScriptError(
      `Impossible de formater ${date.toISOString()} en jour ${PARIS_TIME_ZONE}.`,
    );
  }

  return formatted;
};

const isFrenchDate = (value: string): boolean => {
  const match = FRENCH_DATE.exec(value);
  if (!match) {
    return false;
  }

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));

  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
};

const byMostRecent = <T extends { createdAt: Date; id: string }>(
  left: T,
  right: T,
): number => {
  const createdAtDiff = right.createdAt.getTime() - left.createdAt.getTime();
  if (createdAtDiff !== 0) {
    return createdAtDiff;
  }

  return right.id.localeCompare(left.id);
};

const formatStoredDate = (date: Date): string =>
  `${toParisDay(date)} (${date.toISOString()}, ${PARIS_TIME_ZONE})`;

const isInputRow = (value: unknown): value is InputRow => {
  if (!value || typeof value !== "object") {
    return false;
  }

  const row = value as Record<string, unknown>;
  return (
    typeof row.candidature === "string" &&
    typeof row.resultat_sous_reserve_le === "string" &&
    typeof row.dv_redepose_le === "string"
  );
};

const parseArgs = (): { apply: boolean } | "help" => {
  const args = process.argv.slice(2);
  const unknown = args.filter(
    (arg) => arg !== "--apply" && arg !== "--dry-run" && arg !== "--help",
  );

  if (args.includes("--help") || unknown.length > 0) {
    console.log(USAGE);
    if (unknown.length > 0) {
      throw new ScriptError(`Argument inconnu: ${unknown.join(", ")}`);
    }
    return "help";
  }

  if (args.includes("--apply") && args.includes("--dry-run")) {
    throw new ScriptError("Utiliser soit --apply, soit --dry-run.");
  }

  return { apply: args.includes("--apply") };
};

const readRows = (): InputRow[] => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(INPUT_PATH, "utf8"));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new ScriptError(`Impossible de lire ${INPUT_PATH}: ${message}`);
  }

  if (!Array.isArray(parsed)) {
    throw new ScriptError("Le fichier JSON doit contenir un tableau.");
  }

  return parsed.map((row, index) => {
    if (!isInputRow(row)) {
      throw new ScriptError(
        `Ligne ${index + 1} invalide: candidature, resultat_sous_reserve_le et dv_redepose_le sont requis.`,
      );
    }

    return {
      candidature: row.candidature.trim(),
      resultat_sous_reserve_le: row.resultat_sous_reserve_le.trim(),
      dv_redepose_le: row.dv_redepose_le.trim(),
    };
  });
};

const loadCandidacies = async (
  candidacyIds: string[],
  db: DbClient,
): Promise<Map<string, CandidacySnapshot>> => {
  if (candidacyIds.length === 0) {
    return new Map();
  }

  const candidacies = await db.candidacy.findMany({
    where: { id: { in: candidacyIds } },
    select: {
      id: true,
      Jury: {
        select: {
          id: true,
          isActive: true,
          result: true,
          dateOfResult: true,
          createdAt: true,
        },
      },
      dossierDeValidation: {
        select: {
          id: true,
          isActive: true,
          decision: true,
          dossierDeValidationSentAt: true,
          createdAt: true,
        },
      },
    },
  });

  return new Map(
    candidacies.map((candidacy) => [
      candidacy.id,
      {
        id: candidacy.id,
        juries: candidacy.Jury,
        dossiersDeValidation: candidacy.dossierDeValidation,
      },
    ]),
  );
};

const failure = (label: string, detail: string): Failure => ({
  label,
  detail,
});

/**
 * A candidacy matches when all of the following are true:
 * - its latest inactive jury (most recent createdAt, isActive = false) result is
 *   PARTIAL_SUCCESS_PENDING_CONFIRMATION. Submitting a dossier de validation
 *   sets the previous jury to inactive, so that is the jury to check.
 * - that jury's result day equals resultat_sous_reserve_le
 * - its latest active dossier de validation submission day equals
 *   dv_redepose_le
 * Days are calendar days in Europe/Paris. A match also requires a previous
 * dossier that can be reactivated, and no jury already active. On apply, the
 * matching jury is set back to isActive = true.
 */
const evaluateCandidacy = (
  row: InputRow,
  candidacy: CandidacySnapshot | undefined,
): { match: Match | null; failures: Failure[] } => {
  const failures: Failure[] = [];

  if (!UUID_REGEX.test(row.candidature)) {
    failures.push(
      failure(
        "identifiant invalide",
        `identifiant de candidature invalide: ${row.candidature}`,
      ),
    );
  }

  const resultDateIsValid = isFrenchDate(row.resultat_sous_reserve_le);
  const submissionDateIsValid = isFrenchDate(row.dv_redepose_le);

  if (!resultDateIsValid) {
    failures.push(
      failure(
        "date de résultat invalide dans le fichier",
        `date de résultat invalide dans le fichier: ${row.resultat_sous_reserve_le}`,
      ),
    );
  }

  if (!submissionDateIsValid) {
    failures.push(
      failure(
        "date de dépôt invalide dans le fichier",
        `date de dépôt invalide dans le fichier: ${row.dv_redepose_le}`,
      ),
    );
  }

  if (!candidacy) {
    if (UUID_REGEX.test(row.candidature)) {
      failures.push(
        failure(
          "candidature introuvable",
          "aucune candidature avec cet identifiant",
        ),
      );
    }
    return { match: null, failures };
  }

  const inactiveJuries = candidacy.juries
    .filter((jury) => !jury.isActive)
    .sort(byMostRecent);

  let juryId: string | null = null;
  let resultDate: string | null = null;

  if (inactiveJuries.length === 0) {
    const latestJury = [...candidacy.juries].sort(byMostRecent)[0];
    failures.push(
      failure(
        "aucun jury inactif",
        latestJury
          ? `aucun jury inactif (jury le plus récent ${latestJury.id} actif, résultat ${latestJury.result ?? "absent"})`
          : "aucun jury",
      ),
    );
  } else {
    const latestJury = inactiveJuries[0];
    juryId = latestJury.id;

    const activeJuries = candidacy.juries.filter((jury) => jury.isActive);
    if (activeJuries.length > 0) {
      failures.push(
        failure(
          "un jury est déjà actif",
          `${activeJuries.length} jury(s) déjà actif(s): ${activeJuries
            .map((jury) => jury.id)
            .join(", ")}`,
        ),
      );
    }

    if (latestJury.result !== JuryResult.PARTIAL_SUCCESS_PENDING_CONFIRMATION) {
      failures.push(
        failure(
          "résultat de jury différent",
          `résultat du jury inactif le plus récent (${latestJury.id}): ${latestJury.result ?? "absent"}`,
        ),
      );
    }

    if (!latestJury.dateOfResult) {
      failures.push(
        failure(
          "date de résultat absente",
          `date de résultat absente sur le jury ${latestJury.id}`,
        ),
      );
    } else {
      resultDate = toParisDay(latestJury.dateOfResult);
      if (resultDateIsValid && resultDate !== row.resultat_sous_reserve_le) {
        failures.push(
          failure(
            "date de résultat différente",
            `date de résultat: attendue ${row.resultat_sous_reserve_le}, en base ${formatStoredDate(latestJury.dateOfResult)}`,
          ),
        );
      }
    }
  }

  const dossiers = [...candidacy.dossiersDeValidation].sort(byMostRecent);
  const activeDossiers = dossiers.filter((dossier) => dossier.isActive);

  let dossierId: string | null = null;
  let submissionDate: string | null = null;
  let previous: DossierSnapshot | null = null;

  if (activeDossiers.length === 0) {
    failures.push(
      failure(
        "aucun dossier de validation actif",
        "aucun dossier de validation actif",
      ),
    );
  } else if (activeDossiers.length > 1) {
    failures.push(
      failure(
        "plusieurs dossiers de validation actifs",
        `${activeDossiers.length} dossiers de validation actifs`,
      ),
    );
  } else {
    const latestActiveDossier = activeDossiers[0];
    const latestDossier = dossiers[0];

    if (latestDossier?.id !== latestActiveDossier.id) {
      failures.push(
        failure(
          "dépôt actif qui n'est pas le plus récent",
          `le dossier actif ${latestActiveDossier.id} n'est pas le dépôt le plus récent`,
        ),
      );
    } else {
      dossierId = latestActiveDossier.id;

      if (!latestActiveDossier.dossierDeValidationSentAt) {
        failures.push(
          failure(
            "date de dépôt absente",
            `date de dépôt absente sur le dossier ${latestActiveDossier.id}`,
          ),
        );
      } else {
        submissionDate = toParisDay(
          latestActiveDossier.dossierDeValidationSentAt,
        );
        if (submissionDateIsValid && submissionDate !== row.dv_redepose_le) {
          failures.push(
            failure(
              "date de dépôt différente",
              `date de dépôt: attendue ${row.dv_redepose_le}, en base ${formatStoredDate(latestActiveDossier.dossierDeValidationSentAt)}`,
            ),
          );
        }
      }

      const previousDossier = dossiers[1];
      if (!previousDossier) {
        failures.push(
          failure("aucun dépôt précédent", "aucun dépôt précédent à réactiver"),
        );
      } else if (previousDossier.isActive) {
        failures.push(
          failure(
            "dépôt précédent déjà actif",
            `le dépôt précédent ${previousDossier.id} est déjà actif`,
          ),
        );
      } else {
        previous = previousDossier;
      }
    }
  }

  if (
    failures.length > 0 ||
    !juryId ||
    !resultDate ||
    !dossierId ||
    !submissionDate ||
    !previous
  ) {
    if (failures.length === 0) {
      failures.push(
        failure(
          "contrôle incomplet",
          "les conditions ne sont pas toutes vérifiables",
        ),
      );
    }
    return { match: null, failures };
  }

  return {
    match: {
      candidacyId: candidacy.id,
      juryId,
      resultDate,
      dossierDeValidationId: dossierId,
      submissionDate,
      previousDossierDeValidationId: previous.id,
      previousSubmissionDate: previous.dossierDeValidationSentAt
        ? toParisDay(previous.dossierDeValidationSentAt)
        : null,
      previousDecision: previous.decision,
    },
    failures: [],
  };
};

const classify = (
  rows: InputRow[],
  candidacies: Map<string, CandidacySnapshot>,
): { matches: Match[]; rejections: Rejection[] } => {
  const seen = new Set<string>();
  const duplicateIds = new Set<string>();
  const uniqueRows: InputRow[] = [];

  for (const row of rows) {
    if (seen.has(row.candidature)) {
      duplicateIds.add(row.candidature);
      continue;
    }
    seen.add(row.candidature);
    uniqueRows.push(row);
  }

  const matches: Match[] = [];
  const rejections: Rejection[] = [];

  for (const row of uniqueRows) {
    if (duplicateIds.has(row.candidature)) {
      rejections.push({
        candidacyId: row.candidature,
        failures: [
          failure(
            "doublon dans le fichier",
            "cette candidature apparaît plusieurs fois dans le fichier",
          ),
        ],
      });
      continue;
    }

    const outcome = evaluateCandidacy(row, candidacies.get(row.candidature));
    if (outcome.match) {
      matches.push(outcome.match);
    } else {
      rejections.push({
        candidacyId: row.candidature,
        failures: outcome.failures,
      });
    }
  }

  matches.sort((left, right) =>
    left.candidacyId.localeCompare(right.candidacyId),
  );
  rejections.sort((left, right) =>
    left.candidacyId.localeCompare(right.candidacyId),
  );

  return { matches, rejections };
};

const formatMatch = (match: Match): string => {
  const previousDate = match.previousSubmissionDate ?? "date absente";
  return [
    match.candidacyId,
    `réactive le jury ${match.juryId} le ${match.resultDate}`,
    `supprime le dépôt ${match.dossierDeValidationId} du ${match.submissionDate}`,
    `réactive le dépôt ${match.previousDossierDeValidationId} du ${previousDate} (${match.previousDecision})`,
  ].join(" — ");
};

const printReport = (
  rowCount: number,
  matches: Match[],
  rejections: Rejection[],
  apply: boolean,
) => {
  const candidacyCount = matches.length + rejections.length;

  console.log(apply ? "Mode: apply" : "Mode: dry run");
  console.log(`Fichier: ${INPUT_PATH}`);
  console.log(
    "Contrôles: jury inactif le plus récent = PARTIAL_SUCCESS_PENDING_CONFIRMATION, date de résultat et date de dépôt du dossier de validation actif (jours calendaires Europe/Paris).",
  );
  console.log(
    "Une candidature correspondante remplit ces trois contrôles, a un dépôt précédent à réactiver, et n'a aucun jury déjà actif. Le jury inactif correspondant est réactivé.",
  );
  console.log(
    `Log en cas d'annulation: ADMIN_CUSTOM_ACTION — "${CANCELLATION_LOG_MESSAGE}"`,
  );
  console.log("");
  console.log(`Lignes lues: ${rowCount}`);
  console.log(`Candidatures: ${candidacyCount}`);
  console.log(`Correspondantes: ${matches.length}`);
  console.log(`Non correspondantes: ${rejections.length}`);

  console.log("");
  console.log("Candidatures correspondantes:");
  if (matches.length === 0) {
    console.log("- aucune");
  } else {
    for (const match of matches) {
      console.log(`- ${formatMatch(match)}`);
    }
  }

  console.log("");
  console.log("Candidatures non correspondantes:");
  if (rejections.length === 0) {
    console.log("- aucune");
  } else {
    for (const rejection of rejections) {
      console.log(`- ${rejection.candidacyId}`);
      for (const item of rejection.failures) {
        console.log(`  - ${item.detail}`);
      }
    }

    const counts = new Map<string, number>();
    for (const rejection of rejections) {
      for (const label of new Set(
        rejection.failures.map((item) => item.label),
      )) {
        counts.set(label, (counts.get(label) ?? 0) + 1);
      }
    }

    console.log("");
    console.log("Motifs (une candidature peut en cumuler plusieurs):");
    for (const [label, count] of [...counts.entries()].sort(
      (left, right) => right[1] - left[1] || left[0].localeCompare(right[0]),
    )) {
      console.log(`- ${count} ${label}`);
    }
  }
};

const assertUniqueIds = (ids: string[], label: string) => {
  if (new Set(ids).size !== ids.length) {
    throw new ScriptError(`Identifiants en double pour ${label}.`);
  }
};

type DossierToRestore = Prisma.DossierDeValidationGetPayload<{
  include: {
    amenagementSpecifique: true;
    dossierDeValidationOtherFiles: true;
  };
}>;

type ActiveFlagRow = {
  id: string;
  isActive: boolean;
  updatedAt: Date | null;
};

const dollarQuote = (value: string): string => {
  let tag = "reva";
  while (value.includes(`$${tag}$`)) {
    tag = `${tag}x`;
  }
  return `$${tag}$${value}$${tag}$`;
};

const sqlText = (value: string | null): string =>
  value === null ? "NULL" : dollarQuote(value);

const sqlTimestamp = (value: Date | null): string =>
  value === null
    ? "NULL::timestamptz"
    : `${dollarQuote(value.toISOString())}::timestamptz`;

const sqlUuid = (value: string): string => {
  if (!UUID_REGEX.test(value)) {
    throw new ScriptError(`UUID invalide dans le rollback: ${value}`);
  }
  return `'${value}'::uuid`;
};

const sqlBool = (value: boolean): string => (value ? "TRUE" : "FALSE");

const sqlDecision = (value: DossierDeValidationStatus): string => {
  if (!Object.values(DossierDeValidationStatus).includes(value)) {
    throw new ScriptError(`Décision de dossier inconnue: ${value}`);
  }
  return `'${value}'::"DossierDeValidationStatus"`;
};

const rollbackFilePath = (): string => {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  return path.join(
    __dirname,
    `cancelDepotDvJurySousReserve.rollback.${stamp}.sql`,
  );
};

const loadRowsForRollback = async (matches: Match[]) => {
  const [dossiers, previousDossiers, juries] = await Promise.all([
    prismaClient.dossierDeValidation.findMany({
      where: {
        id: { in: matches.map((match) => match.dossierDeValidationId) },
      },
      include: {
        amenagementSpecifique: true,
        dossierDeValidationOtherFiles: true,
      },
    }),
    prismaClient.dossierDeValidation.findMany({
      where: {
        id: { in: matches.map((match) => match.previousDossierDeValidationId) },
      },
      select: { id: true, isActive: true, updatedAt: true },
    }),
    prismaClient.jury.findMany({
      where: { id: { in: matches.map((match) => match.juryId) } },
      select: { id: true, isActive: true, updatedAt: true },
    }),
  ]);

  const dossiersById = new Map(
    dossiers.map((dossier) => [dossier.id, dossier]),
  );
  const previousById = new Map(
    previousDossiers.map((dossier) => [dossier.id, dossier]),
  );
  const juriesById = new Map(juries.map((jury) => [jury.id, jury]));

  for (const match of matches) {
    const dossier = dossiersById.get(match.dossierDeValidationId);
    const previous = previousById.get(match.previousDossierDeValidationId);
    const jury = juriesById.get(match.juryId);

    if (!dossier?.isActive) {
      throw new ScriptError(
        `Le dépôt ${match.dossierDeValidationId} n'est plus actif, rollback non généré.`,
      );
    }
    if (!previous || previous.isActive) {
      throw new ScriptError(
        `Le dépôt précédent ${match.previousDossierDeValidationId} n'est pas inactif, rollback non généré.`,
      );
    }
    if (!jury || jury.isActive) {
      throw new ScriptError(
        `Le jury ${match.juryId} n'est pas inactif, rollback non généré.`,
      );
    }
  }

  return { dossiersById, previousById, juriesById };
};

const updateFromValues = (
  table: string,
  rows: ActiveFlagRow[],
): string => `UPDATE ${table} AS target
SET
  is_active = data.is_active,
  updated_at = data.updated_at
FROM (
  VALUES
${rows
  .map(
    (row) =>
      `    (${sqlUuid(row.id)}, ${sqlBool(row.isActive)}, ${sqlTimestamp(row.updatedAt)})`,
  )
  .join(",\n")}
) AS data(id, is_active, updated_at)
WHERE target.id = data.id;`;

const buildRollbackSql = ({
  matches,
  dossiersById,
  previousById,
  juriesById,
  logIdsByCandidacyId,
}: {
  matches: Match[];
  dossiersById: Map<string, DossierToRestore>;
  previousById: Map<string, ActiveFlagRow>;
  juriesById: Map<string, ActiveFlagRow>;
  logIdsByCandidacyId: Map<string, string>;
}): string => {
  const dossiers = matches.map((match) => {
    const dossier = dossiersById.get(match.dossierDeValidationId);
    if (!dossier) {
      throw new ScriptError(
        `Dépôt introuvable pour le rollback: ${match.dossierDeValidationId}`,
      );
    }
    return dossier;
  });
  const amenagements = dossiers.flatMap((dossier) =>
    dossier.amenagementSpecifique ? [dossier.amenagementSpecifique] : [],
  );
  const otherFiles = dossiers.flatMap(
    (dossier) => dossier.dossierDeValidationOtherFiles,
  );
  const logIds = matches.map((match) => {
    const logId = logIdsByCandidacyId.get(match.candidacyId);
    if (!logId) {
      throw new ScriptError(
        `Log de rollback absent pour la candidature ${match.candidacyId}.`,
      );
    }
    return logId;
  });

  const dossierInsert = `INSERT INTO dossier_de_validation (
  id,
  candidacy_id,
  certification_authority_id,
  dossier_de_validation_file_id,
  dossier_de_validation_file_sent_at,
  decision,
  decision_comment,
  decision_sent_at,
  is_active,
  created_at,
  updated_at
)
VALUES
${dossiers
  .map((dossier) => {
    const values = [
      sqlUuid(dossier.id),
      sqlUuid(dossier.candidacyId),
      sqlUuid(dossier.certificationAuthorityId),
      sqlUuid(dossier.dossierDeValidationFileId),
      sqlTimestamp(dossier.dossierDeValidationSentAt),
      sqlDecision(dossier.decision),
      sqlText(dossier.decisionComment),
      sqlTimestamp(dossier.decisionSentAt),
      sqlBool(dossier.isActive),
      sqlTimestamp(dossier.createdAt),
      sqlTimestamp(dossier.updatedAt),
    ].join(", ");
    return `  (${values})`;
  })
  .join(",\n")};`;

  const amenagementInsert =
    amenagements.length === 0
      ? null
      : `INSERT INTO amenagement_specifique (
  id,
  dossier_de_validation_id,
  justification_file_id,
  justification_description,
  created_at,
  updated_at
)
VALUES
${amenagements
  .map((amenagement) => {
    const values = [
      sqlUuid(amenagement.id),
      sqlUuid(amenagement.dossierDeValidationId),
      amenagement.justificationFileId
        ? sqlUuid(amenagement.justificationFileId)
        : "NULL",
      sqlText(amenagement.justificationDescription),
      sqlTimestamp(amenagement.createdAt),
      sqlTimestamp(amenagement.updatedAt),
    ].join(", ");
    return `  (${values})`;
  })
  .join(",\n")};`;

  const otherFilesInsert =
    otherFiles.length === 0
      ? null
      : `INSERT INTO dossier_de_validation_other_files_on_file (
  id,
  dossier_de_validation_id,
  file_id
)
VALUES
${otherFiles
  .map(
    (file) =>
      `  (${sqlUuid(file.id)}, ${sqlUuid(file.dossierDeValidationId)}, ${sqlUuid(file.fileId)})`,
  )
  .join(",\n")};`;

  const candidacyNotes = matches
    .map((match) =>
      [
        `-- candidature ${match.candidacyId}`,
        `--   dépôt à restaurer ${match.dossierDeValidationId}`,
        `--   dépôt à désactiver ${match.previousDossierDeValidationId}`,
        `--   jury à désactiver ${match.juryId}`,
        `--   log à supprimer ${logIdsByCandidacyId.get(match.candidacyId)}`,
      ].join("\n"),
    )
    .join("\n");

  return [
    "-- Rollback généré par cancelDepotDvJurySousReserve.ts",
    `-- ${new Date().toISOString()}`,
    "-- Exécuter ce script seulement après un --apply validé.",
    "-- Il supprime les logs ADMIN_CUSTOM_ACTION créés par le script,",
    "-- remet les jurys réactivés et les dépôts précédents à is_active = false,",
    "-- puis réinsère les dossiers de validation supprimés et leurs lignes",
    "-- amenagement_specifique et dossier_de_validation_other_files_on_file.",
    "-- Les fichiers ne sont pas supprimés par le script, donc ils ne sont pas restaurés ici.",
    "",
    candidacyNotes,
    "",
    "BEGIN;",
    "",
    `DELETE FROM candidacy_log
WHERE id IN (
${logIds.map((logId) => `  ${sqlUuid(logId)}`).join(",\n")}
);`,
    "",
    updateFromValues(
      "jury",
      matches.map((match) => {
        const jury = juriesById.get(match.juryId);
        if (!jury) {
          throw new ScriptError(
            `Jury introuvable pour le rollback: ${match.juryId}`,
          );
        }
        return jury;
      }),
    ),
    "",
    updateFromValues(
      "dossier_de_validation",
      matches.map((match) => {
        const previous = previousById.get(match.previousDossierDeValidationId);
        if (!previous) {
          throw new ScriptError(
            `Dépôt précédent introuvable pour le rollback: ${match.previousDossierDeValidationId}`,
          );
        }
        return previous;
      }),
    ),
    "",
    dossierInsert,
    "",
    amenagementInsert,
    otherFilesInsert,
    "",
    "COMMIT;",
    "",
  ]
    .filter((part): part is string => part !== null)
    .join("\n");
};

const readAdminIdentity = (): {
  userKeycloakId: string;
  userEmail: string;
} => {
  const userKeycloakId = process.env.ASP_IMPORT_ADMIN_KEYCLOAK_ID?.trim();
  const userEmail = process.env.ASP_IMPORT_ADMIN_EMAIL?.trim();

  if (!userKeycloakId || !userEmail) {
    throw new ScriptError(
      "ASP_IMPORT_ADMIN_KEYCLOAK_ID et ASP_IMPORT_ADMIN_EMAIL sont requis pour --apply.",
    );
  }

  if (!UUID_REGEX.test(userKeycloakId)) {
    throw new ScriptError("ASP_IMPORT_ADMIN_KEYCLOAK_ID doit être un UUID.");
  }

  return { userKeycloakId, userEmail };
};

const applyCancellations = async (
  matches: Match[],
  admin: { userKeycloakId: string; userEmail: string },
): Promise<string> => {
  const deletedIds = matches.map((match) => match.dossierDeValidationId);
  const previousIds = matches.map(
    (match) => match.previousDossierDeValidationId,
  );
  const juryIds = matches.map((match) => match.juryId);
  const candidacyIds = matches.map((match) => match.candidacyId);
  assertUniqueIds(deletedIds, "les dépôts à supprimer");
  assertUniqueIds(previousIds, "les dépôts à réactiver");
  assertUniqueIds(juryIds, "les jurys à réactiver");
  assertUniqueIds(candidacyIds, "les candidatures à modifier");

  if (deletedIds.some((id) => previousIds.includes(id))) {
    throw new ScriptError(
      "Un dépôt à supprimer est aussi un dépôt à réactiver.",
    );
  }

  const { dossiersById, previousById, juriesById } =
    await loadRowsForRollback(matches);
  const logIdsByCandidacyId = new Map(
    matches.map((match) => [match.candidacyId, randomUUID()]),
  );
  const rollbackPath = rollbackFilePath();
  writeFileSync(
    rollbackPath,
    buildRollbackSql({
      matches,
      dossiersById,
      previousById,
      juriesById,
      logIdsByCandidacyId,
    }),
    "utf8",
  );
  console.log(`Fichier de rollback écrit: ${rollbackPath}`);

  try {
    await prismaClient.$transaction(
      async (tx) => {
        const fresh = await loadCandidacies(
          matches.map((match) => match.candidacyId),
          tx,
        );
        const createdLogIds: string[] = [];

        for (const match of matches) {
          const outcome = evaluateCandidacy(
            {
              candidature: match.candidacyId,
              resultat_sous_reserve_le: match.resultDate,
              dv_redepose_le: match.submissionDate,
            },
            fresh.get(match.candidacyId),
          );

          if (
            !outcome.match ||
            outcome.match.juryId !== match.juryId ||
            outcome.match.dossierDeValidationId !==
              match.dossierDeValidationId ||
            outcome.match.previousDossierDeValidationId !==
              match.previousDossierDeValidationId
          ) {
            const details =
              outcome.failures.map((item) => item.detail).join(" ; ") ||
              "la cible a changé";
            throw new ScriptError(
              `La candidature ${match.candidacyId} ne remplit plus les conditions: ${details}`,
            );
          }

          // amenagement_specifique and dossier_de_validation_other_files_on_file
          // are removed by ON DELETE CASCADE. File rows are left in place.
          await tx.dossierDeValidation.delete({
            where: { id: match.dossierDeValidationId },
          });
          await tx.dossierDeValidation.update({
            where: { id: match.previousDossierDeValidationId },
            data: { isActive: true },
          });
          await tx.jury.update({
            where: { id: match.juryId },
            data: { isActive: true },
          });
          const logId = logIdsByCandidacyId.get(match.candidacyId);
          if (!logId) {
            throw new ScriptError(
              `Log de rollback absent pour la candidature ${match.candidacyId}.`,
            );
          }
          await tx.candidacyLog.create({
            data: {
              id: logId,
              candidacyId: match.candidacyId,
              userKeycloakId: admin.userKeycloakId,
              userEmail: admin.userEmail,
              userProfile: CandidacyLogUserProfile.ADMIN,
              eventType: "ADMIN_CUSTOM_ACTION",
              details: { message: CANCELLATION_LOG_MESSAGE },
            },
          });
          createdLogIds.push(logId);
        }

        const stillPresent = await tx.dossierDeValidation.findMany({
          where: { id: { in: deletedIds } },
          select: { id: true },
        });
        const reactivated = await tx.dossierDeValidation.findMany({
          where: { id: { in: previousIds }, isActive: true },
          select: { id: true },
        });
        const storedLogCount = await tx.candidacyLog.count({
          where: {
            id: { in: createdLogIds },
            eventType: "ADMIN_CUSTOM_ACTION",
          },
        });
        const reactivatedJuries = await tx.jury.findMany({
          where: {
            id: { in: juryIds },
            isActive: true,
            result: JuryResult.PARTIAL_SUCCESS_PENDING_CONFIRMATION,
          },
          select: { id: true },
        });
        const otherActiveJuries = await tx.jury.findMany({
          where: {
            candidacyId: { in: candidacyIds },
            isActive: true,
            id: { notIn: juryIds },
          },
          select: { id: true },
        });

        if (
          stillPresent.length !== 0 ||
          reactivated.length !== previousIds.length ||
          storedLogCount !== matches.length ||
          reactivatedJuries.length !== juryIds.length ||
          otherActiveJuries.length !== 0
        ) {
          throw new ScriptError("La vérification des écritures a échoué.");
        }
      },
      { maxWait: 10_000, timeout: 60_000 },
    );
  } catch (error) {
    let rollbackRemoved = false;
    try {
      unlinkSync(rollbackPath);
      rollbackRemoved = true;
    } catch (unlinkError) {
      console.error(unlinkError);
    }
    const message = error instanceof Error ? error.message : String(error);
    const rollbackNote = rollbackRemoved
      ? "Le fichier de rollback a été supprimé."
      : `Le fichier de rollback n'a pas pu être supprimé: ${rollbackPath}`;
    throw new ScriptError(
      `Échec de l'annulation, aucune modification n'a été enregistrée.\n${rollbackNote}\n${message}`,
    );
  }

  return rollbackPath;
};

const run = async () => {
  const args = parseArgs();
  if (args === "help") {
    return;
  }

  const rows = readRows();
  const idsToLoad = [
    ...new Set(
      rows
        .map((row) => row.candidature)
        .filter((candidacyId) => UUID_REGEX.test(candidacyId)),
    ),
  ];
  const candidacies = await loadCandidacies(idsToLoad, prismaClient);
  const { matches, rejections } = classify(rows, candidacies);

  printReport(rows.length, matches, rejections, args.apply);
  console.log("");

  if (!args.apply) {
    console.log(
      matches.length === 0
        ? "Dry run: aucune écriture."
        : `Dry run: aucune écriture. Relancer avec --apply pour annuler ${matches.length} dépôt(s), réactiver ${matches.length} jury(s), écrire ${matches.length} log(s) admin et générer le SQL de rollback.`,
    );
    return;
  }

  if (matches.length === 0) {
    console.log("Aucune écriture: aucune candidature correspondante.");
    return;
  }

  const rollbackPath = await applyCancellations(matches, readAdminIdentity());
  console.log(
    `${matches.length} dépôt(s) supprimé(s), ${matches.length} dépôt(s) précédent(s) réactivé(s), ${matches.length} jury(s) réactivé(s), ${matches.length} log(s) admin créé(s).`,
  );
  console.log(`Rollback: ${rollbackPath}`);
};

const main = async () => {
  try {
    await run();
  } catch (error) {
    if (error instanceof ScriptError) {
      console.error(error.message);
    } else {
      console.error(error);
    }
    process.exitCode = 1;
  } finally {
    await prismaClient.$disconnect();
  }
};

main();
