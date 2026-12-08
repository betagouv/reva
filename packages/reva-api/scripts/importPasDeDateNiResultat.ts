import { readFileSync } from "fs";
import path from "path";

import { JuryResult, Prisma } from "@prisma/client";

import { prismaClient } from "@/prisma/client";

const USAGE = `Usage: npx tsx scripts/importPasDeDateNiResultat.ts [--apply]

Lit scripts/pas_de_date_ni_resultat_sur_fva.json.
Sans --apply, le script fait un dry run et n'écrit rien.
--apply crée un jury actif par candidature importable :
  - date_of_session et date_of_result = le jour calendaire Europe/Paris de la date du fichier
  - result = le résultat du fichier, sans lignes de blocs de compétences
  - certification_authority_id = celui du dossier de validation actif le plus récent (created_at)
  - is_result_temporary = false
Les candidatures introuvables, sans dossier de validation actif, ou avec un jury
déjà actif sont ignorées. Aucun email n'est envoyé.
--apply écrit aussi un log ADMIN_CUSTOM_ACTION.
IMPORT_ADMIN_KEYCLOAK_ID et IMPORT_ADMIN_EMAIL sont requis pour --apply.`;

const INPUT_PATH = path.join(__dirname, "pas_de_date_ni_resultat_sur_fva.json");
const PARIS_TIME_ZONE = "Europe/Paris";
const US_DATE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LOG_MESSAGE =
  "Ajout de la date de session et du résultat de jury via l'import des candidatures sans date ni résultat sur FVA";

const JURY_RESULTS = new Set<string>(Object.values(JuryResult));

type InputRow = {
  "Candidacy ID": string;
  "Date ivae à intégrer en date of exam": string;
  "Résultat à intégrer": string;
};

type ImportRow = {
  candidacy_id: string;
  exam_date: string;
  result: JuryResult;
};

type InvalidRow = {
  index: number;
  candidacyId: string;
  reason: string;
};

type ApplyResult = {
  json_rows_count: bigint;
  duplicated_candidacies_count: bigint;
  duplicated_rows_count: bigint;
  candidacy_rows_to_import_count: bigint;
  missing_candidacies_count: bigint;
  missing_active_dossier_count: bigint;
  active_jury_count: bigint;
  expected_juries_count: bigint;
  inserted_juries_count: bigint;
  inserted_logs_count: bigint;
};

const isInputRow = (value: unknown): value is InputRow => {
  if (!value || typeof value !== "object") {
    return false;
  }

  const row = value as Record<string, unknown>;
  return (
    typeof row["Candidacy ID"] === "string" &&
    typeof row["Date ivae à intégrer en date of exam"] === "string" &&
    typeof row["Résultat à intégrer"] === "string"
  );
};

const parseExamDate = (value: string): string | null => {
  const match = US_DATE.exec(value.trim());
  if (!match) {
    return null;
  }

  const month = Number(match[1]);
  const day = Number(match[2]);
  const year = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));

  if (
    month < 1 ||
    month > 12 ||
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    return null;
  }

  const paddedMonth = String(month).padStart(2, "0");
  const paddedDay = String(day).padStart(2, "0");
  return `${year}-${paddedMonth}-${paddedDay}`;
};

const isJuryResult = (value: string): value is JuryResult =>
  JURY_RESULTS.has(value);

const readRows = (): { rows: ImportRow[]; invalidRows: InvalidRow[] } => {
  const raw = readFileSync(INPUT_PATH, "utf8").replace(/^\uFEFF/, "");
  const parsed: unknown = JSON.parse(raw);

  if (!Array.isArray(parsed)) {
    throw new Error("Le fichier JSON doit contenir un tableau.");
  }

  const rows: ImportRow[] = [];
  const invalidRows: InvalidRow[] = [];

  parsed.forEach((value, index) => {
    if (!isInputRow(value)) {
      invalidRows.push({
        index,
        candidacyId: "",
        reason: "ligne incomplète ou de forme inattendue",
      });
      return;
    }

    const candidacyId = value["Candidacy ID"].trim();
    const examDate = parseExamDate(
      value["Date ivae à intégrer en date of exam"],
    );
    const result = value["Résultat à intégrer"].trim();
    const reasons: string[] = [];

    if (!UUID_REGEX.test(candidacyId)) {
      reasons.push("Candidacy ID invalide");
    }

    if (!examDate) {
      reasons.push(
        `date invalide "${value["Date ivae à intégrer en date of exam"]}" (attendu M/D/YYYY)`,
      );
    }

    if (!isJuryResult(result)) {
      reasons.push(`résultat inconnu "${result}"`);
    }

    if (!examDate || !isJuryResult(result) || reasons.length > 0) {
      invalidRows.push({
        index,
        candidacyId,
        reason: reasons.join(", "),
      });
      return;
    }

    rows.push({
      candidacy_id: candidacyId,
      exam_date: examDate,
      result,
    });
  });

  return { rows, invalidRows };
};

const duplicatedCandidacyIds = (rows: ImportRow[]): Set<string> => {
  const seen = new Set<string>();
  const duplicated = new Set<string>();

  for (const row of rows) {
    if (seen.has(row.candidacy_id)) {
      duplicated.add(row.candidacy_id);
    }
    seen.add(row.candidacy_id);
  }

  return duplicated;
};

const printIds = (label: string, candidacyIds: string[]) => {
  console.log(`${label}: ${candidacyIds.length}`);
  for (const candidacyId of candidacyIds) {
    console.log(`- ${candidacyId}`);
  }
};

const dryRun = async (rows: ImportRow[], duplicatedIds: Set<string>) => {
  const rowsByCandidacyId = new Map(
    rows
      .filter((row) => !duplicatedIds.has(row.candidacy_id))
      .map((row) => [row.candidacy_id, row]),
  );
  const duplicatedRowsCount = rows.filter((row) =>
    duplicatedIds.has(row.candidacy_id),
  ).length;
  const candidaciesToAnalyze = [...rowsByCandidacyId.values()];
  const candidacyIds = candidaciesToAnalyze.map((row) => row.candidacy_id);

  console.log(`DRY RUN: ${rows.length} ligne(s) valide(s) lue(s)`);

  if (duplicatedIds.size > 0) {
    printIds("Candidatures en doublon dans le fichier", [...duplicatedIds]);
    console.log(
      `Le dry run continue sur ${candidaciesToAnalyze.length} candidature(s) non dupliquée(s).`,
    );
  }

  if (candidacyIds.length === 0) {
    console.log("Aucune candidature à analyser.");
    return;
  }

  console.log(
    "Chargement des candidatures, jurys et dossiers de validation actifs...",
  );

  const existingCandidacies = await prismaClient.candidacy.findMany({
    where: { id: { in: candidacyIds } },
    select: {
      id: true,
      Jury: {
        select: { isActive: true, result: true },
      },
      dossierDeValidation: {
        where: { isActive: true },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: {
          id: true,
          certificationAuthorityId: true,
          createdAt: true,
        },
      },
    },
  });
  const existingCandidaciesById = new Map(
    existingCandidacies.map((candidacy) => [candidacy.id, candidacy]),
  );

  console.log(`${existingCandidacies.length} candidature(s) trouvée(s).`);

  const missingCandidacyIds: string[] = [];
  const candidacyIdsWithActiveJury: string[] = [];
  const candidacyIdsWithoutActiveDossier: string[] = [];
  const candidacyIdsWithSeveralActiveDossiers: string[] = [];
  const candidacyIdsWithOnlyInactiveJuries: string[] = [];

  for (const row of candidaciesToAnalyze) {
    const existingCandidacy = existingCandidaciesById.get(row.candidacy_id);

    if (!existingCandidacy) {
      missingCandidacyIds.push(row.candidacy_id);
      continue;
    }

    const activeJuries = existingCandidacy.Jury.filter((jury) => jury.isActive);
    const activeDossiers = existingCandidacy.dossierDeValidation;

    if (activeJuries.length > 0) {
      candidacyIdsWithActiveJury.push(row.candidacy_id);
    }

    if (activeDossiers.length === 0) {
      candidacyIdsWithoutActiveDossier.push(row.candidacy_id);
    }

    if (activeDossiers.length > 1) {
      candidacyIdsWithSeveralActiveDossiers.push(row.candidacy_id);
    }

    if (activeJuries.length === 0 && existingCandidacy.Jury.length > 0) {
      candidacyIdsWithOnlyInactiveJuries.push(row.candidacy_id);
    }
  }

  printIds("Candidatures introuvables", missingCandidacyIds);
  printIds(
    "Candidatures avec jury actif (ignorées)",
    candidacyIdsWithActiveJury,
  );
  printIds(
    "Candidatures sans dossier de validation actif (ignorées)",
    candidacyIdsWithoutActiveDossier,
  );
  printIds(
    "Candidatures avec plusieurs dossiers de validation actifs (le plus récent est retenu)",
    candidacyIdsWithSeveralActiveDossiers,
  );
  printIds(
    "Candidatures avec uniquement des jurys inactifs (importées si les autres contrôles passent)",
    candidacyIdsWithOnlyInactiveJuries,
  );

  const ignoredCandidacyIds = new Set([
    ...missingCandidacyIds,
    ...candidacyIdsWithActiveJury,
    ...candidacyIdsWithoutActiveDossier,
  ]);
  const juriesToCreateCount =
    candidaciesToAnalyze.length - ignoredCandidacyIds.size;

  console.log("");
  console.log(
    `${duplicatedRowsCount} ligne(s) avec candidacy_id en doublon seront ignorée(s).`,
  );
  console.log(
    `${ignoredCandidacyIds.size} candidature(s) seront ignorée(s) (introuvable, jury actif, ou sans dossier de validation actif).`,
  );
  console.log(
    `Total à créer: ${juriesToCreateCount} jury(s) et ${juriesToCreateCount} log(s) admin.`,
  );
  console.log(
    `Dates enregistrées en début de journée ${PARIS_TIME_ZONE}, sur date_of_session et date_of_result.`,
  );
  console.log(
    "Aucun résultat par bloc de compétences n'est créé. Aucun email n'est envoyé.",
  );
  console.log(
    `Relancer avec --apply pour créer ${juriesToCreateCount} jury(s) et ${juriesToCreateCount} log(s) admin.`,
  );
};

const applyJuryResults = async (rows: ImportRow[]) => {
  const adminKeycloakId = process.env.IMPORT_ADMIN_KEYCLOAK_ID;
  const adminEmail = process.env.IMPORT_ADMIN_EMAIL;

  if (!adminKeycloakId || !adminEmail) {
    throw new Error(
      "IMPORT_ADMIN_KEYCLOAK_ID et IMPORT_ADMIN_EMAIL sont requis pour --apply.",
    );
  }

  if (!UUID_REGEX.test(adminKeycloakId)) {
    throw new Error("IMPORT_ADMIN_KEYCLOAK_ID n'est pas un UUID.");
  }

  console.log(`APPLY: ${rows.length} ligne(s) valide(s) à traiter`);

  const result = await prismaClient.$transaction(
    async (tx) => {
      const [result] = await tx.$queryRaw<ApplyResult[]>(Prisma.sql`
        WITH json_rows AS (
          SELECT *
          FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS s(
            candidacy_id uuid,
            exam_date text,
            result text
          )
        ),
        duplicated_candidacies AS (
          SELECT candidacy_id
          FROM json_rows
          GROUP BY candidacy_id
          HAVING COUNT(*) > 1
        ),
        candidacy_rows_to_import AS (
          SELECT
            json_rows.candidacy_id,
            json_rows.result::"JuryResult" AS result,
            (json_rows.exam_date::date::timestamp AT TIME ZONE 'Europe/Paris') AS exam_timestamptz
          FROM json_rows
          WHERE NOT EXISTS (
            SELECT 1
            FROM duplicated_candidacies
            WHERE duplicated_candidacies.candidacy_id = json_rows.candidacy_id
          )
        ),
        target AS (
          SELECT DISTINCT ON (candidacy_rows_to_import.candidacy_id)
            candidacy_rows_to_import.candidacy_id,
            candidacy_rows_to_import.result,
            candidacy_rows_to_import.exam_timestamptz,
            dossier_de_validation.certification_authority_id
          FROM candidacy_rows_to_import
          JOIN candidacy ON candidacy.id = candidacy_rows_to_import.candidacy_id
          JOIN dossier_de_validation
            ON dossier_de_validation.candidacy_id = candidacy_rows_to_import.candidacy_id
            AND dossier_de_validation.is_active = true
          ORDER BY
            candidacy_rows_to_import.candidacy_id,
            dossier_de_validation.created_at DESC,
            dossier_de_validation.id DESC
        ),
        juries_to_insert AS (
          SELECT target.*
          FROM target
          WHERE NOT EXISTS (
            SELECT 1
            FROM jury
            WHERE jury.candidacy_id = target.candidacy_id
              AND jury.is_active = true
          )
        ),
        inserted_juries AS (
          INSERT INTO jury (
            candidacy_id,
            certification_authority_id,
            result,
            date_of_session,
            date_of_result,
            is_active,
            is_result_temporary,
            created_at,
            updated_at
          )
          SELECT
            target.candidacy_id,
            target.certification_authority_id,
            target.result,
            target.exam_timestamptz,
            target.exam_timestamptz,
            true,
            false,
            now(),
            now()
          FROM juries_to_insert AS target
          RETURNING candidacy_id, result, date_of_session
        ),
        inserted_logs AS (
          INSERT INTO candidacy_log (
            user_keycloak_id,
            user_email,
            user_profile,
            candidacy_id,
            event_type,
            details,
            created_at,
            updated_at
          )
          SELECT
            ${adminKeycloakId}::uuid,
            ${adminEmail},
            'ADMIN',
            candidacy_id,
            'ADMIN_CUSTOM_ACTION',
            jsonb_build_object(
              'message',
              ${LOG_MESSAGE} || ' : ' || to_char(date_of_session AT TIME ZONE 'Europe/Paris', 'DD/MM/YYYY') || ', ' || result::text
            ),
            now(),
            now()
          FROM inserted_juries
          RETURNING candidacy_id
        )
        SELECT
          (SELECT COUNT(*) FROM json_rows) AS json_rows_count,
          (SELECT COUNT(*) FROM duplicated_candidacies) AS duplicated_candidacies_count,
          (
            SELECT COUNT(*)
            FROM json_rows
            JOIN duplicated_candidacies
              ON duplicated_candidacies.candidacy_id = json_rows.candidacy_id
          ) AS duplicated_rows_count,
          (SELECT COUNT(*) FROM candidacy_rows_to_import) AS candidacy_rows_to_import_count,
          (
            SELECT COUNT(*)
            FROM candidacy_rows_to_import
            WHERE NOT EXISTS (
              SELECT 1
              FROM candidacy
              WHERE candidacy.id = candidacy_rows_to_import.candidacy_id
            )
          ) AS missing_candidacies_count,
          (
            SELECT COUNT(*)
            FROM candidacy_rows_to_import
            WHERE EXISTS (
              SELECT 1
              FROM candidacy
              WHERE candidacy.id = candidacy_rows_to_import.candidacy_id
            )
            AND NOT EXISTS (
              SELECT 1
              FROM jury
              WHERE jury.candidacy_id = candidacy_rows_to_import.candidacy_id
                AND jury.is_active = true
            )
            AND NOT EXISTS (
              SELECT 1
              FROM dossier_de_validation
              WHERE dossier_de_validation.candidacy_id = candidacy_rows_to_import.candidacy_id
                AND dossier_de_validation.is_active = true
            )
          ) AS missing_active_dossier_count,
          (
            SELECT COUNT(*)
            FROM candidacy_rows_to_import
            WHERE EXISTS (
              SELECT 1
              FROM jury
              WHERE jury.candidacy_id = candidacy_rows_to_import.candidacy_id
                AND jury.is_active = true
            )
          ) AS active_jury_count,
          (SELECT COUNT(*) FROM juries_to_insert) AS expected_juries_count,
          (SELECT COUNT(*) FROM inserted_juries) AS inserted_juries_count,
          (SELECT COUNT(*) FROM inserted_logs) AS inserted_logs_count
      `);

      if (!result) {
        throw new Error("L'import n'a retourné aucun résultat.");
      }

      const jsonRowsCount = Number(result.json_rows_count);
      const duplicatedRowsCount = Number(result.duplicated_rows_count);
      const candidacyRowsToImportCount = Number(
        result.candidacy_rows_to_import_count,
      );
      const missingCandidaciesCount = Number(result.missing_candidacies_count);
      const missingActiveDossierCount = Number(
        result.missing_active_dossier_count,
      );
      const activeJuryCount = Number(result.active_jury_count);
      const expectedJuriesCount = Number(result.expected_juries_count);
      const insertedJuriesCount = Number(result.inserted_juries_count);
      const insertedLogsCount = Number(result.inserted_logs_count);

      if (
        jsonRowsCount !== rows.length ||
        jsonRowsCount - duplicatedRowsCount !== candidacyRowsToImportCount ||
        missingCandidaciesCount +
          missingActiveDossierCount +
          activeJuryCount +
          expectedJuriesCount !==
          candidacyRowsToImportCount ||
        insertedJuriesCount !== expectedJuriesCount ||
        insertedLogsCount !== insertedJuriesCount
      ) {
        throw new Error(
          [
            "L'import a échoué: les compteurs ne correspondent pas.",
            `Lignes JSON lues: ${jsonRowsCount}`,
            `Lignes passées au SQL: ${rows.length}`,
            `Lignes ignorées car candidacy_id en doublon: ${duplicatedRowsCount}`,
            `Lignes non dupliquées: ${candidacyRowsToImportCount}`,
            `Candidatures introuvables: ${missingCandidaciesCount}`,
            `Candidatures sans dossier de validation actif: ${missingActiveDossierCount}`,
            `Candidatures avec jury actif: ${activeJuryCount}`,
            `Jurys à créer: ${expectedJuriesCount}`,
            `Jurys préparés dans la transaction: ${insertedJuriesCount}`,
            `Logs admin préparés dans la transaction: ${insertedLogsCount}`,
          ].join("\n"),
        );
      }

      return result;
    },
    { maxWait: 10_000, timeout: 120_000 },
  );

  console.log(
    `Candidatures en doublon ignorées: ${Number(result.duplicated_candidacies_count)} (${Number(result.duplicated_rows_count)} ligne(s))`,
  );
  console.log(
    `Candidatures introuvables ignorées: ${Number(result.missing_candidacies_count)}`,
  );
  console.log(
    `Candidatures sans dossier de validation actif ignorées: ${Number(result.missing_active_dossier_count)}`,
  );
  console.log(
    `Candidatures avec jury actif ignorées: ${Number(result.active_jury_count)}`,
  );
  console.log(`Jurys à créer: ${Number(result.expected_juries_count)}`);
  console.log(`Jurys créés: ${Number(result.inserted_juries_count)}`);
  console.log(`Logs admin créés: ${Number(result.inserted_logs_count)}`);
  console.log("Import terminé: les compteurs jurys/logs correspondent.");
};

const main = async () => {
  const apply = process.argv.includes("--apply");

  if (process.argv.includes("--help")) {
    console.log(USAGE);
    return;
  }

  const { rows, invalidRows } = readRows();

  if (invalidRows.length > 0) {
    console.error(`${invalidRows.length} ligne(s) invalide(s):`);
    for (const invalidRow of invalidRows) {
      console.error(
        `- ligne ${invalidRow.index + 1} ${invalidRow.candidacyId}: ${invalidRow.reason}`,
      );
    }
    throw new Error(
      "Import interrompu: le fichier contient des lignes invalides.",
    );
  }

  const duplicatedIds = duplicatedCandidacyIds(rows);

  if (!apply) {
    await dryRun(rows, duplicatedIds);
    return;
  }

  await applyJuryResults(rows);
};

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prismaClient.$disconnect();
  });
