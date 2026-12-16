import { prismaClient } from "@/prisma/client";
import { createCandidacyHelper } from "@/test/helpers/entities/create-candidacy-helper";
import { createCohorteVaeCollectiveHelper } from "@/test/helpers/entities/create-vae-collective-helper";

import { getCandidaciesByCohorteId } from "./getCandidaciesByCohorteId";

describe("getCandidaciesByCohorteId", () => {
  test("should return an empty page when the cohorte has no candidacy", async () => {
    const cohorteVaeCollective = await createCohorteVaeCollectiveHelper();

    const result = await getCandidaciesByCohorteId({
      cohorteVaeCollectiveId: cohorteVaeCollective.id,
    });

    expect(result.rows).toEqual([]);
    expect(result.info).toEqual({
      currentPage: 1,
      pageLength: 10000,
      totalRows: 0,
      totalPages: 0,
    });
  });

  test("should return only the candidacies belonging to the cohorte", async () => {
    const cohorteVaeCollective = await createCohorteVaeCollectiveHelper();
    const otherCohorteVaeCollective = await createCohorteVaeCollectiveHelper();

    const firstCandidacy = await createCandidacyHelper({
      candidacyArgs: { cohorteVaeCollectiveId: cohorteVaeCollective.id },
    });
    const secondCandidacy = await createCandidacyHelper({
      candidacyArgs: { cohorteVaeCollectiveId: cohorteVaeCollective.id },
    });
    await createCandidacyHelper({
      candidacyArgs: { cohorteVaeCollectiveId: otherCohorteVaeCollective.id },
    });
    await createCandidacyHelper();

    const result = await getCandidaciesByCohorteId({
      cohorteVaeCollectiveId: cohorteVaeCollective.id,
    });

    expect(result.rows.map((candidacy) => candidacy.id).sort()).toEqual(
      [firstCandidacy.id, secondCandidacy.id].sort(),
    );
    expect(result.info.totalRows).toBe(2);
  });

  test("should return candidacies ordered by createdAt descending", async () => {
    const cohorteVaeCollective = await createCohorteVaeCollectiveHelper();

    const oldest = await createCandidacyHelper({
      candidacyArgs: {
        cohorteVaeCollectiveId: cohorteVaeCollective.id,
        createdAt: new Date("2024-01-01T00:00:00.000Z"),
      },
    });
    const newest = await createCandidacyHelper({
      candidacyArgs: {
        cohorteVaeCollectiveId: cohorteVaeCollective.id,
        createdAt: new Date("2024-03-01T00:00:00.000Z"),
      },
    });
    const middle = await createCandidacyHelper({
      candidacyArgs: {
        cohorteVaeCollectiveId: cohorteVaeCollective.id,
        createdAt: new Date("2024-02-01T00:00:00.000Z"),
      },
    });

    const result = await getCandidaciesByCohorteId({
      cohorteVaeCollectiveId: cohorteVaeCollective.id,
    });

    expect(result.rows.map((candidacy) => candidacy.id)).toEqual([
      newest.id,
      middle.id,
      oldest.id,
    ]);
  });

  test("should paginate with limit and offset while keeping the total count", async () => {
    const cohorteVaeCollective = await createCohorteVaeCollectiveHelper();

    await createCandidacyHelper({
      candidacyArgs: {
        cohorteVaeCollectiveId: cohorteVaeCollective.id,
        createdAt: new Date("2024-01-01T00:00:00.000Z"),
      },
    });
    await createCandidacyHelper({
      candidacyArgs: {
        cohorteVaeCollectiveId: cohorteVaeCollective.id,
        createdAt: new Date("2024-03-01T00:00:00.000Z"),
      },
    });
    const middle = await createCandidacyHelper({
      candidacyArgs: {
        cohorteVaeCollectiveId: cohorteVaeCollective.id,
        createdAt: new Date("2024-02-01T00:00:00.000Z"),
      },
    });

    const result = await getCandidaciesByCohorteId({
      cohorteVaeCollectiveId: cohorteVaeCollective.id,
      limit: 1,
      offset: 1,
    });

    expect(result.rows.map((candidacy) => candidacy.id)).toEqual([middle.id]);
    expect(result.info).toEqual({
      currentPage: 2,
      pageLength: 1,
      totalRows: 3,
      totalPages: 3,
    });
  });

  test("should return an empty page when the offset is past the last candidacy", async () => {
    const cohorteVaeCollective = await createCohorteVaeCollectiveHelper();

    await createCandidacyHelper({
      candidacyArgs: { cohorteVaeCollectiveId: cohorteVaeCollective.id },
    });

    const result = await getCandidaciesByCohorteId({
      cohorteVaeCollectiveId: cohorteVaeCollective.id,
      limit: 10,
      offset: 10,
    });

    expect(result.rows).toEqual([]);
    expect(result.info).toEqual({
      currentPage: 2,
      pageLength: 10,
      totalRows: 1,
      totalPages: 1,
    });
  });

  describe("categorie filter", () => {
    const createCohorteWithCategorizedCandidacies = async () => {
      const cohorteVaeCollective = await createCohorteVaeCollectiveHelper();
      const [categorieA, categorieB] = await Promise.all(
        ["Catégorie A", "Catégorie B"].map((nom) =>
          prismaClient.categorieCohorteVaeCollective.create({
            data: { nom, cohorteVaeCollectiveId: cohorteVaeCollective.id },
          }),
        ),
      );

      const createCandidacyInCategorie = (
        categorieCohorteVaeCollectiveId: string | null,
      ) =>
        createCandidacyHelper({
          candidacyArgs: {
            cohorteVaeCollectiveId: cohorteVaeCollective.id,
            categorieCohorteVaeCollectiveId,
          },
        });

      const candidacyInA = await createCandidacyInCategorie(categorieA.id);
      const candidacyInB = await createCandidacyInCategorie(categorieB.id);
      const candidacyWithoutCategorie = await createCandidacyInCategorie(null);

      return {
        cohorteVaeCollectiveId: cohorteVaeCollective.id,
        categorieA,
        categorieB,
        candidacyInA,
        candidacyInB,
        candidacyWithoutCategorie,
      };
    };

    const sortedIds = (candidacies: { id: string }[]) =>
      candidacies.map((candidacy) => candidacy.id).sort();

    test("should return all candidacies when no categorie filter is given", async () => {
      const {
        cohorteVaeCollectiveId,
        candidacyInA,
        candidacyInB,
        candidacyWithoutCategorie,
      } = await createCohorteWithCategorizedCandidacies();

      const result = await getCandidaciesByCohorteId({
        cohorteVaeCollectiveId,
      });

      expect(sortedIds(result.rows)).toEqual(
        sortedIds([candidacyInA, candidacyInB, candidacyWithoutCategorie]),
      );
    });

    test("should return all candidacies when the filter is empty", async () => {
      const { cohorteVaeCollectiveId } =
        await createCohorteWithCategorizedCandidacies();

      const result = await getCandidaciesByCohorteId({
        cohorteVaeCollectiveId,
        categorieCohorteVaeCollectiveIds: [],
        includeCandidaciesWithoutCategorie: false,
      });

      expect(result.info.totalRows).toBe(3);
    });

    test("should return only the candidacies of the selected categorie", async () => {
      const { cohorteVaeCollectiveId, categorieA, candidacyInA } =
        await createCohorteWithCategorizedCandidacies();

      const result = await getCandidaciesByCohorteId({
        cohorteVaeCollectiveId,
        categorieCohorteVaeCollectiveIds: [categorieA.id],
      });

      expect(sortedIds(result.rows)).toEqual([candidacyInA.id]);
      expect(result.info.totalRows).toBe(1);
    });

    test("should return the candidacies of several selected categories", async () => {
      const {
        cohorteVaeCollectiveId,
        categorieA,
        categorieB,
        candidacyInA,
        candidacyInB,
      } = await createCohorteWithCategorizedCandidacies();

      const result = await getCandidaciesByCohorteId({
        cohorteVaeCollectiveId,
        categorieCohorteVaeCollectiveIds: [categorieA.id, categorieB.id],
      });

      expect(sortedIds(result.rows)).toEqual(
        sortedIds([candidacyInA, candidacyInB]),
      );
      expect(result.info.totalRows).toBe(2);
    });

    test("should return only the candidacies without categorie", async () => {
      const { cohorteVaeCollectiveId, candidacyWithoutCategorie } =
        await createCohorteWithCategorizedCandidacies();

      const result = await getCandidaciesByCohorteId({
        cohorteVaeCollectiveId,
        includeCandidaciesWithoutCategorie: true,
      });

      expect(sortedIds(result.rows)).toEqual([candidacyWithoutCategorie.id]);
      expect(result.info.totalRows).toBe(1);
    });

    test("should combine selected categories and candidacies without categorie", async () => {
      const {
        cohorteVaeCollectiveId,
        categorieA,
        candidacyInA,
        candidacyWithoutCategorie,
      } = await createCohorteWithCategorizedCandidacies();

      const result = await getCandidaciesByCohorteId({
        cohorteVaeCollectiveId,
        categorieCohorteVaeCollectiveIds: [categorieA.id],
        includeCandidaciesWithoutCategorie: true,
      });

      expect(sortedIds(result.rows)).toEqual(
        sortedIds([candidacyInA, candidacyWithoutCategorie]),
      );
      expect(result.info.totalRows).toBe(2);
    });

    test("should not return candidacies of another cohorte when filtering on its categorie", async () => {
      const { cohorteVaeCollectiveId } =
        await createCohorteWithCategorizedCandidacies();
      const { categorieA: otherCohorteCategorie } =
        await createCohorteWithCategorizedCandidacies();

      const result = await getCandidaciesByCohorteId({
        cohorteVaeCollectiveId,
        categorieCohorteVaeCollectiveIds: [otherCohorteCategorie.id],
      });

      expect(result.rows).toEqual([]);
      expect(result.info.totalRows).toBe(0);
    });
  });
});
