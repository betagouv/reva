import { readFileSync } from "fs";
import path from "path";

import { JuryResult, Prisma } from "@prisma/client";

import { prismaClient } from "@/prisma/client";

const USAGE = `Usage: npx tsx scripts/importPasDeResultatFvae.ts [--apply]

Lit scripts/pas_de_resultat_fvae.json.
Sans --apply, le script fait un dry run et n'écrit rien.
--apply renseigne le jury actif unique dont le résultat est vide :
  - result = le résultat du fichier, sans lignes de blocs de compétences
  - date_of_result = la date déjà en base, sinon date_of_session
  - is_result_temporary = false
Les candidatures introuvables, sans jury actif, avec plusieurs jurys actifs,
ou dont le jury actif a déjà un résultat sont ignorées. Aucun email n'est envoyé.
--apply écrit aussi un log ADMIN_CUSTOM_ACTION.
IMPORT_ADMIN_KEYCLOAK_ID et IMPORT_ADMIN_EMAIL sont requis pour --apply.`;

const INPUT_PATH = path.join(__dirname, "pas_de_resultat_fvae.json");
const PARIS_TIME_ZONE = "Europe/Paris";
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LOG_MESSAGE =
  "Ajout du résultat de jury via l'import des candidatures sans résultat sur FVAE";

const JURY_RESULTS = new Set<string>(Object.values(JuryResult));

const parisDayFormatter = new Intl.DateTimeFormat("fr-FR", {
  timeZone: PARIS_TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

type InputRow = {
  "Candidacy ID": string;
  "Résultat à intégrer": string;
};

type ImportRow = {
  candidacy_id: string;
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
  no_active_jury_count: bigint;
  several_active_juries_count: bigint;
  result_already_set_count: bigint;
  expected_updates_count: bigint;
  updated_juries_count: bigint;
  inserted_logs_count: bigint;
};

const isInputRow = (value: unknown): value is InputRow => {
  if (!value || typeof value !== "object") {
    return false;
  }

  const row = value as Record<string, unknown>;
  return (
    typeof row["Candidacy ID"] === "string" &&
    typeof row["Résultat à intégrer"] === "string"
  );
};

const isJuryResult = (value: string): value is JuryResult =>
  JURY_RESULTS.has(value);

const formatParisDay = (date: Date): string => {
  const parts = parisDayFormatter.formatToParts(date);
  const day = parts.find((part) => part.type === "day")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const year = parts.find((part) => part.type === "year")?.value;
  return `${day}/${month}/${year}`;
};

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
    const result = value["Résultat à intégrer"].trim();
    const reasons: string[] = [];

    if (!UUID_REGEX.test(candidacyId)) {
      reasons.push("Candidacy ID invalide");
    }

    if (!isJuryResult(result)) {
      reasons.push(`résultat inconnu "${result}"`);
    }

    if (!isJuryResult(result) || reasons.length > 0) {
      invalidRows.push({
        index,
        candidacyId,
        reason: reasons.join(", "),
      });
      return;
    }

    rows.push({ candidacy_id: candidacyId, result });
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

  console.log("Chargement des candidatures et jurys actifs...");

  const existingCandidacies = await prismaClient.candidacy.findMany({
    where: { id: { in: candidacyIds } },
    select: {
      id: true,
      Jury: {
        where: { isActive: true },
        select: {
          id: true,
          result: true,
          dateOfSession: true,
          dateOfResult: true,
        },
      },
    },
  });
  const existingCandidaciesById = new Map(
    existingCandidacies.map((candidacy) => [candidacy.id, candidacy]),
  );

  console.log(`${existingCandidacies.length} candidature(s) trouvée(s).`);

  const missingCandidacyIds: string[] = [];
  const candidacyIdsWithoutActiveJury: string[] = [];
  const candidacyIdsWithSeveralActiveJuries: string[] = [];
  const candidacyIdsWithResultAlreadySet: string[] = [];
  const candidacyIdsWithFutureSession: string[] = [];
  const updates: string[] = [];
  const now = new Date();

  for (const row of candidaciesToAnalyze) {
    const existingCandidacy = existingCandidaciesById.get(row.candidacy_id);

    if (!existingCandidacy) {
      missingCandidacyIds.push(row.candidacy_id);
      continue;
    }

    const activeJuries = existingCandidacy.Jury;

    if (activeJuries.length === 0) {
      candidacyIdsWithoutActiveJury.push(row.candidacy_id);
      continue;
    }

    if (activeJuries.length > 1) {
      candidacyIdsWithSeveralActiveJuries.push(row.candidacy_id);
      continue;
    }

    const jury = activeJuries[0];

    if (jury.result) {
      candidacyIdsWithResultAlreadySet.push(
        `${row.candidacy_id} (${jury.result})`,
      );
      continue;
    }

    if (jury.dateOfSession > now) {
      candidacyIdsWithFutureSession.push(row.candidacy_id);
    }

    const resultDate = jury.dateOfResult
      ? `${formatParisDay(jury.dateOfResult)} (déjà renseignée)`
      : `${formatParisDay(jury.dateOfSession)} (reprise de la date de session)`;
    updates.push(
      `${row.candidacy_id} ${row.result}, date de résultat ${resultDate}`,
    );
  }

  printIds("Candidatures introuvables", missingCandidacyIds);
  printIds(
    "Candidatures sans jury actif (ignorées)",
    candidacyIdsWithoutActiveJury,
  );
  printIds(
    "Candidatures avec plusieurs jurys actifs (ignorées)",
    candidacyIdsWithSeveralActiveJuries,
  );
  printIds(
    "Candidatures dont le jury actif a déjà un résultat (ignorées)",
    candidacyIdsWithResultAlreadySet,
  );
  printIds(
    "Jurys à mettre à jour dont la date de session est encore dans le futur",
    candidacyIdsWithFutureSession,
  );

  console.log(`Jurys à mettre à jour: ${updates.length}`);
  for (const update of updates) {
    console.log(`- ${update}`);
  }

  console.log("");
  console.log(
    `${duplicatedRowsCount} ligne(s) avec candidacy_id en doublon seront ignorée(s).`,
  );
  console.log(
    `Total à mettre à jour: ${updates.length} jury(s) et ${updates.length} log(s) admin.`,
  );
  console.log(
    "date_of_result vide est remplie avec date_of_session. Une date de résultat déjà présente est conservée.",
  );
  console.log(
    "Aucun résultat par bloc de compétences n'est créé. Aucun email n'est envoyé.",
  );
  console.log(
    `Relancer avec --apply pour mettre à jour ${updates.length} jury(s) et créer ${updates.length} log(s) admin.`,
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
            json_rows.result::"JuryResult" AS result
          FROM json_rows
          WHERE NOT EXISTS (
            SELECT 1
            FROM duplicated_candidacies
            WHERE duplicated_candidacies.candidacy_id = json_rows.candidacy_id
          )
        ),
        single_active_jury AS (
          SELECT
            jury.id,
            jury.candidacy_id,
            jury.result AS current_result
          FROM jury
          WHERE jury.is_active = true
            AND jury.candidacy_id IN (SELECT candidacy_id FROM candidacy_rows_to_import)
            AND (
              SELECT COUNT(*)
              FROM jury AS other
              WHERE other.candidacy_id = jury.candidacy_id
                AND other.is_active = true
            ) = 1
        ),
        classified AS (
          SELECT
            candidacy_rows_to_import.candidacy_id,
            candidacy_rows_to_import.result,
            single_active_jury.id AS jury_id,
            CASE
              WHEN NOT EXISTS (
                SELECT 1
                FROM candidacy
                WHERE candidacy.id = candidacy_rows_to_import.candidacy_id
              ) THEN 'missing'
              WHEN NOT EXISTS (
                SELECT 1
                FROM jury
                WHERE jury.candidacy_id = candidacy_rows_to_import.candidacy_id
                  AND jury.is_active = true
              ) THEN 'no_active_jury'
              WHEN (
                SELECT COUNT(*)
                FROM jury
                WHERE jury.candidacy_id = candidacy_rows_to_import.candidacy_id
                  AND jury.is_active = true
              ) > 1 THEN 'several_active_juries'
              WHEN single_active_jury.current_result IS NOT NULL THEN 'result_already_set'
              ELSE 'updatable'
            END AS status
          FROM candidacy_rows_to_import
          LEFT JOIN single_active_jury
            ON single_active_jury.candidacy_id = candidacy_rows_to_import.candidacy_id
        ),
        updated_juries AS (
          UPDATE jury
          SET
            result = classified.result,
            date_of_result = COALESCE(jury.date_of_result, jury.date_of_session),
            is_result_temporary = false,
            updated_at = now()
          FROM classified
          WHERE classified.status = 'updatable'
            AND jury.id = classified.jury_id
            AND jury.is_active = true
            AND jury.result IS NULL
          RETURNING jury.candidacy_id, jury.result, jury.date_of_result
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
              ${LOG_MESSAGE} || ' : ' || to_char(date_of_result AT TIME ZONE 'Europe/Paris', 'DD/MM/YYYY') || ', ' || result::text
            ),
            now(),
            now()
          FROM updated_juries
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
          (SELECT COUNT(*) FROM classified WHERE status = 'missing') AS missing_candidacies_count,
          (SELECT COUNT(*) FROM classified WHERE status = 'no_active_jury') AS no_active_jury_count,
          (SELECT COUNT(*) FROM classified WHERE status = 'several_active_juries') AS several_active_juries_count,
          (SELECT COUNT(*) FROM classified WHERE status = 'result_already_set') AS result_already_set_count,
          (SELECT COUNT(*) FROM classified WHERE status = 'updatable') AS expected_updates_count,
          (SELECT COUNT(*) FROM updated_juries) AS updated_juries_count,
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
      const noActiveJuryCount = Number(result.no_active_jury_count);
      const severalActiveJuriesCount = Number(
        result.several_active_juries_count,
      );
      const resultAlreadySetCount = Number(result.result_already_set_count);
      const expectedUpdatesCount = Number(result.expected_updates_count);
      const updatedJuriesCount = Number(result.updated_juries_count);
      const insertedLogsCount = Number(result.inserted_logs_count);

      if (
        jsonRowsCount !== rows.length ||
        jsonRowsCount - duplicatedRowsCount !== candidacyRowsToImportCount ||
        missingCandidaciesCount +
          noActiveJuryCount +
          severalActiveJuriesCount +
          resultAlreadySetCount +
          expectedUpdatesCount !==
          candidacyRowsToImportCount ||
        updatedJuriesCount !== expectedUpdatesCount ||
        insertedLogsCount !== updatedJuriesCount
      ) {
        throw new Error(
          [
            "L'import a échoué: les compteurs ne correspondent pas.",
            `Lignes JSON lues: ${jsonRowsCount}`,
            `Lignes passées au SQL: ${rows.length}`,
            `Lignes ignorées car candidacy_id en doublon: ${duplicatedRowsCount}`,
            `Lignes non dupliquées: ${candidacyRowsToImportCount}`,
            `Candidatures introuvables: ${missingCandidaciesCount}`,
            `Candidatures sans jury actif: ${noActiveJuryCount}`,
            `Candidatures avec plusieurs jurys actifs: ${severalActiveJuriesCount}`,
            `Candidatures avec résultat déjà renseigné: ${resultAlreadySetCount}`,
            `Jurys à mettre à jour: ${expectedUpdatesCount}`,
            `Jurys mis à jour dans la transaction: ${updatedJuriesCount}`,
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
    `Candidatures sans jury actif ignorées: ${Number(result.no_active_jury_count)}`,
  );
  console.log(
    `Candidatures avec plusieurs jurys actifs ignorées: ${Number(result.several_active_juries_count)}`,
  );
  console.log(
    `Candidatures avec résultat déjà renseigné ignorées: ${Number(result.result_already_set_count)}`,
  );
  console.log(
    `Jurys à mettre à jour: ${Number(result.expected_updates_count)}`,
  );
  console.log(`Jurys mis à jour: ${Number(result.updated_juries_count)}`);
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
