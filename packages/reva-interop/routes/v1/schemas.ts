import { FastifyInstance } from "fastify";

export const candidacyIdSchema = {
  $id: "http://vae.gouv.fr/components/schemas/CandidatureId",
  type: "string",
  format: "uuid",
  example: "00a9fc60-bd2d-434e-9e97-97e029cbcd74",
  description: "Identifiant de la candidature",
} as const;

export const situationSchema = {
  $id: "http://vae.gouv.fr/components/schemas/Situation",
  type: "object",
  required: [
    "niveauCertificationObtenuePlusEleve",
    "intituleCertificationObtenuePlusEleve",
    "niveauFormationPlusEleve",
    "typologie",
  ],
  additionalProperties: false,
  properties: {
    niveauCertificationObtenuePlusEleve: {
      allOf: [{ $ref: "http://vae.gouv.fr/components/schemas/Diplome" }],
      nullable: true,
    },
    intituleCertificationObtenuePlusEleve: {
      type: "string",
      maxLength: 255,
      example: "Baccalauréat Scientifique",
      nullable: true,
    },
    niveauFormationPlusEleve: {
      allOf: [{ $ref: "http://vae.gouv.fr/components/schemas/Diplome" }],
      nullable: true,
    },
    typologie: {
      allOf: [
        { $ref: "http://vae.gouv.fr/components/schemas/TypologieCandidat" },
      ],
      nullable: true,
    },
  },
} as const;

export const organismeSchema = {
  $id: "http://vae.gouv.fr/components/schemas/Organisme",
  type: "object",
  required: ["nom", "contact", "siteWeb"],
  properties: {
    nom: {
      type: "string",
      maxLength: 255,
      example: "Organisme de Formation ABC",
    },
    contact: {
      $ref: "http://vae.gouv.fr/components/schemas/Contact",
    },
    siteWeb: {
      type: "string",
      maxLength: 255,
      format: "uri",
      example: "https://www.organisme-abc.fr",
      nullable: true,
    },
  },
} as const;

export const contactSchema = {
  $id: "http://vae.gouv.fr/components/schemas/Contact",
  type: "object",
  required: ["nom", "email", "telephone"],
  properties: {
    nom: {
      type: "string",
      maxLength: 255,
      example: "John Doe",
    },
    email: {
      type: "string",
      maxLength: 255,
      format: "email",
      example: "contact@organisme-abc.fr",
    },
    telephone: {
      type: "string",
      maxLength: 255,
      example: "+33123456789",
      nullable: true,
    },
  },
} as const;

export const candidatSchema = {
  $id: "http://vae.gouv.fr/components/schemas/Candidat",
  type: "object",
  required: [
    "genre",
    "prenom",
    "nom",
    "dateNaissance",
    "departementNaissance",
    "communeNaissance",
    "paysDeNaissance",
    "codePaysDeNaissance",
    "codeInseePaysDeNaissance",
    "nationalite",
    "email",
    "telephone",
    "adresse",
    "situation",
  ],
  properties: {
    genre: {
      allOf: [{ $ref: "http://vae.gouv.fr/components/schemas/Genre" }],
      nullable: true,
    },
    prenom: {
      type: "string",
      maxLength: 255,
      example: "Alice",
    },
    prenom2: {
      type: "string",
      maxLength: 255,
      example: "Marie",
      nullable: true,
    },
    prenom3: {
      type: "string",
      maxLength: 255,
      example: "Claire",
      nullable: true,
    },
    middleNames: {
      type: "string",
      maxLength: 255,
      example: "Marie Claire",
      nullable: true,
    },
    nom: {
      type: "string",
      maxLength: 255,
      example: "Doe",
    },
    nomUsage: {
      type: "string",
      maxLength: 255,
      example: "Poe",
      nullable: true,
    },
    communeNaissance: {
      type: "string",
      maxLength: 255,
      example: "Paris",
      nullable: true,
    },
    departementNaissance: {
      allOf: [{ $ref: "http://vae.gouv.fr/components/schemas/Departement" }],
      nullable: true,
    },
    paysDeNaissance: {
      type: "string",
      maxLength: 255,
      example: "France",
      nullable: true,
    },
    codePaysDeNaissance: {
      type: "string",
      pattern: "^[A-Z]{3}$",
      maxLength: 3,
      minLength: 3,
      description: "Code du pays de naissance (ISO 3166-1 alpha-3)",
      example: "FRA",
      nullable: true,
    },
    codeInseePaysDeNaissance: {
      type: "string",
      pattern: "^\\d{5}$",
      maxLength: 5,
      minLength: 5,
      description: "Code INSEE du pays de naissance",
      example: "99100",
      nullable: true,
    },
    dateNaissance: {
      type: "string",
      format: "date",
      example: "1980-01-01",
      nullable: true,
    },
    nationalite: {
      type: "string",
      maxLength: 255,
      example: "Française",
      nullable: true,
    },
    situation: {
      $ref: "http://vae.gouv.fr/components/schemas/Situation",
    },
    email: {
      type: "string",
      maxLength: 255,
      format: "email",
      example: "alice.doe@example.com",
    },
    telephone: {
      type: "string",
      maxLength: 10,
      minLength: 10,
      example: "+33612345678",
    },
    adresse: {
      $ref: "http://vae.gouv.fr/components/schemas/Adresse",
    },
  },
} as const;

export const typologieCandidatSchema = {
  $id: "http://vae.gouv.fr/components/schemas/TypologieCandidat",
  type: "string",
  enum: [
    "NON_SPECIFIE",
    "SALARIE_PRIVE",
    "SALARIE_PUBLIC",
    "SALARIE_PUBLIC_HOSPITALIER",
    "SALARIE_ALTERNANT",
    "SALARIE_INTERIMAIRE",
    "SALARIE_INTERMITTENT",
    "SALARIE_EN_CONTRATS_AIDES",
    "TRAVAILLEUR_NON_SALARIE",
    "CONJOINT_COLLABORATEUR",
    "DEMANDEUR_EMPLOI",
    "AIDANTS_FAMILIAUX",
    "AIDANTS_FAMILIAUX_AGRICOLES",
    "BENEVOLE",
    "STAGIAIRE",
    "TITULAIRE_MANDAT_ELECTIF",
    "RETRAITE",
    "AUTRE",
  ],
  description: "Typologie du candidat",
  example: "SALARIE_PRIVE",
} as const;

export const diplomeSchema = {
  $id: "http://vae.gouv.fr/components/schemas/Diplome",
  type: "object",
  properties: {
    code: {
      type: "string",
      maxLength: 255,
      description:
        "Code du diplôme (N1_SANS, N2_CLEA, N3_CAP_BEP, N4_BAC, N5_BAC_2, N6_BAC_3_4, N7_BAC_5 ou N8_BAC_8)\n",
      example: "N4_BAC",
    },
    label: {
      type: "string",
      maxLength: 255,
      example: "Niveau 4 : Baccalauréat",
    },
    labelLong: {
      type: "string",
      maxLength: 255,
      example:
        "Niveau 4 (Bac pro, Brevet professionnel, CQP 4, MC 4, Titre professionnel 4, DE 4)",
    },
    niveau: {
      type: "integer",
      example: 4,
    },
  },
} as const;

export const departementSchema = {
  $id: "http://vae.gouv.fr/components/schemas/Departement",
  type: "object",
  properties: {
    code: {
      type: "string",
      maxLength: 5,
      description: "Code du département",
      example: "973",
    },
    nom: {
      type: "string",
      maxLength: 255,
      description: "Nom du département",
      example: "Guyane",
    },
  },
} as const;

export const adresseSchema = {
  $id: "http://vae.gouv.fr/components/schemas/Adresse",
  type: "object",
  required: ["codePostal", "rue", "ville", "departement", "pays", "codePays"],
  properties: {
    departement: {
      allOf: [{ $ref: "http://vae.gouv.fr/components/schemas/Departement" }],
      nullable: true,
    },
    codePostal: {
      type: "string",
      pattern: "^\\d{5}$",
      description: "Code postal",
      example: "75001",
      nullable: true,
    },
    rue: {
      type: "string",
      maxLength: 255,
      description: "Rue",
      example: "1234 rue de la Paix",
      nullable: true,
    },
    complementAdresse: {
      type: "string",
      maxLength: 255,
      description: "Complément d'adresse",
      example: "Bâtiment A",
      nullable: true,
    },
    ville: {
      type: "string",
      maxLength: 255,
      description: "Ville",
      example: "Paris",
      nullable: true,
    },
    pays: {
      type: "string",
      maxLength: 255,
      description: "Pays",
      example: "France",
      nullable: true,
    },
    codePays: {
      type: "string",
      maxLength: 3,
      description: "Code du pays (ISO 3166-1 alpha-3)",
      example: "FRA",
      nullable: true,
    },
    codeInseePays: {
      type: "string",
      pattern: "^\\d{5}$",
      maxLength: 5,
      minLength: 5,
      description: "Code INSEE du pays de résidence",
      example: "99100",
      nullable: true,
    },
  },
} as const;

export const certificationSchema = {
  $id: "http://vae.gouv.fr/components/schemas/Certification",
  type: "object",
  required: ["codeRncp", "nom", "estViseePartiellement"],
  properties: {
    codeRncp: {
      type: "string",
      maxLength: 255,
      example: "35830",
    },
    nom: {
      type: "string",
      maxLength: 255,
      example: "Diplôme d'Etat Aide soignant - DEAS",
    },
    estViseePartiellement: {
      type: "boolean",
      example: false,
      nullable: true,
    },
  },
} as const;

export const candidatureSchema = {
  $id: "http://vae.gouv.fr/components/schemas/Candidature",
  type: "object",
  required: ["id", "certification", "candidat"],
  properties: {
    id: {
      type: "string",
      format: "uuid",
      example: "123e4567-e89b-12d3-a456-426614174000",
    },
    certification: {
      $ref: "http://vae.gouv.fr/components/schemas/Certification",
    },
    candidat: {
      $ref: "http://vae.gouv.fr/components/schemas/Candidat",
    },
    organisme: {
      allOf: [{ $ref: "http://vae.gouv.fr/components/schemas/Organisme" }],
      nullable: true,
    },
  },
} as const;

export const typeDeDocumentSchemaDossierDeFaisabilite = {
  $id: "http://vae.gouv.fr/components/schemas/TypeDeDocumentDossierDeFaisabilite",
  type: "string",
  enum: [
    "DOSSIER_DE_FAISABILITE",
    "PIECE_D_IDENTITE",
    "JUSTIFICATIF_D_EQUIVALENCE_OU_DE_DISPENSE",
    "ATTESTATION_OU_CERTIFICAT_DE_FORMATION",
    "PIECE_SUPPLEMENTAIRE",
    "ATTESTATION_SUR_L_HONNEUR",
  ],
  description: "Type du document",
  example: "DOSSIER_DE_FAISABILITE",
} as const;

export const typeDeDocumentDossierDeValidationSchema = {
  $id: "http://vae.gouv.fr/components/schemas/TypeDeDocumentDossierDeValidation",
  type: "string",
  enum: ["DOSSIER_DE_VALIDATION", "PIECE_SUPPLEMENTAIRE"],
  description: "Type du document",
  example: "DOSSIER_DE_VALIDATION",
} as const;

export const fichierSchema = {
  $id: "http://vae.gouv.fr/components/schemas/Fichier",
  type: "object",
  required: ["nom", "url", "typeMime"],
  properties: {
    nom: {
      type: "string",
      maxLength: 255,
      example: "document.pdf",
    },
    url: {
      type: "string",
      example: "https://files.vae.gouv.fr/abc/document.pdf",
    },
    typeMime: {
      type: "string",
      maxLength: 255,
      example: "application/pdf",
    },
  },
} as const;

export const dossierDeFaisabiliteSchema = {
  $id: "http://vae.gouv.fr/components/schemas/DossierDeFaisabilite",
  type: "object",
  required: [
    "candidatureId",
    "dateEnvoi",
    "statut",
    "experiences",
    // "documents",
  ],
  properties: {
    candidatureId: {
      $ref: "http://vae.gouv.fr/components/schemas/CandidatureId",
    },
    dateEnvoi: {
      type: "string",
      format: "date-time",
      example: "2023-10-01T10:00:00Z",
      nullable: true,
    },
    documents: {
      type: "array",
      description:
        "Le dossier de faisabilité, la pièce d'identité et autres documents éventuels",
      items: {
        type: "object",
        properties: {
          type: {
            $ref: "http://vae.gouv.fr/components/schemas/TypeDeDocumentDossierDeFaisabilite",
          },
          fichier: {
            $ref: "http://vae.gouv.fr/components/schemas/Fichier",
          },
        },
      },
      nullable: true,
    },
    experiences: {
      type: "array",
      description: "Les expériences du candidat",
      items: {
        $ref: "http://vae.gouv.fr/components/schemas/Experience",
      },
      nullable: true,
    },
    statut: {
      allOf: [
        {
          $ref: "http://vae.gouv.fr/components/schemas/StatutDossierDeFaisabilite",
        },
      ],
      nullable: true,
    },
    blocsDeCompetences: {
      type: "array",
      description:
        "Blocs de compétences visés par la certification. Certains blocs peuvent avoir déjà été validés lors d'une session de jury précédente. Le `id` sert de `competenceBlocId` pour l'envoi d'un résultat de jury.",
      items: {
        $ref: "http://vae.gouv.fr/components/schemas/BlocDeCompetence",
      },
      nullable: true,
    },
  },
} as const;

export const blocDeCompetenceSchema = {
  $id: "http://vae.gouv.fr/components/schemas/BlocDeCompetence",
  type: "object",
  required: ["id", "libelle"],
  properties: {
    id: {
      type: "string",
      format: "uuid",
      description: "Identifiant interne du bloc de compétences",
      example: "3a1b9c7e-1234-4a2b-8c9d-0e1f2a3b4c5d",
    },
    code: {
      type: "string",
      description: "Code RNCP du bloc de compétences",
      example: "RNCP35830BC01",
      nullable: true,
    },
    libelle: {
      type: "string",
      description: "Libellé du bloc de compétences",
      example: "Accompagnement et soins de la personne",
    },
  },
} as const;

export const experienceSchema = {
  $id: "http://vae.gouv.fr/components/schemas/Experience",
  type: "object",
  required: ["titre", "description", "duree", "dateDemarrage"],
  properties: {
    titre: {
      type: "string",
      description: "Titre de l'expérience",
      example: "Boulanger",
    },
    description: {
      type: "string",
      description: "Description de l'expérience",
      example: "Préparation et cuisson de pains et viennoiseries",
    },
    duree: {
      $ref: "http://vae.gouv.fr/components/schemas/DureeExperience",
    },
    dateDemarrage: {
      type: "string",
      format: "date",
      description: "Date de démarrage de l'expérience",
      example: "2021-01-01",
    },
  },
} as const;

export const dossierDeFaisabiliteDecisionSchema = {
  $id: "http://vae.gouv.fr/components/schemas/DossierDeFaisabiliteDecision",
  type: "object",
  required: ["decision"],
  properties: {
    decision: {
      $ref: "http://vae.gouv.fr/components/schemas/DecisionDossierDeFaisabilite",
    },
    commentaire: {
      type: "string",
      description: "Motifs éventuels de la décision",
      example: "La pièce d'identité n'est pas lisible.",
      nullable: true,
    },
    dateEnvoi: {
      type: "string",
      format: "date-time",
      description: "Date d'envoi de la décision",
      example: "2023-10-05T15:00:00Z",
      nullable: true,
    },
    document: {
      allOf: [{ $ref: "http://vae.gouv.fr/components/schemas/Fichier" }],
      nullable: true,
    },
  },
} as const;

export const dossierDeValidationSchema = {
  $id: "http://vae.gouv.fr/components/schemas/DossierDeValidation",
  type: "object",
  required: [
    "id",
    "candidatureId",
    "dateEnvoi",
    // "documents",
  ],
  properties: {
    id: {
      type: "string",
      format: "uuid",
      example: "123e4567-e89b-12d3-a456-426614174000",
      description: "ID du dossier de validation",
    },
    candidatureId: {
      $ref: "http://vae.gouv.fr/components/schemas/CandidatureId",
    },
    dateEnvoi: {
      type: "string",
      format: "date-time",
      example: "2023-11-01T10:00:00Z",
    },
    demandeAmenagementSpecifique: {
      type: "object",
      properties: {
        description: {
          type: "string",
          description: "Justification de la demande d'aménagement spécifique",
        },
        justificatif: {
          $ref: "http://vae.gouv.fr/components/schemas/Fichier",
        },
      },
      nullable: true,
    },
    documents: {
      type: "array",
      description: "La dossier de validation et autres documents éventuels",
      items: {
        type: "object",
        properties: {
          type: {
            $ref: "http://vae.gouv.fr/components/schemas/TypeDeDocumentDossierDeValidation",
          },
          fichier: {
            $ref: "http://vae.gouv.fr/components/schemas/Fichier",
          },
        },
      },
    },
    statut: {
      $ref: "http://vae.gouv.fr/components/schemas/StatutDossierDeValidation",
    },
  },
} as const;

export const decisionDossierDeValidationSchema = {
  $id: "http://vae.gouv.fr/components/schemas/DecisionDossierDeValidation",
  type: "string",
  enum: ["SIGNALE", "VERIFIE"],
  description: "Décision sur le dossier de validation.\n",
  example: "SIGNALE",
} as const;

export const dossierDeValidationDecisionSchema = {
  $id: "http://vae.gouv.fr/components/schemas/DossierDeValidationDecision",
  type: "object",
  properties: {
    decision: {
      $ref: "http://vae.gouv.fr/components/schemas/DecisionDossierDeValidation",
    },
    commentaire: {
      type: "string",
      description: "Commentaire sur la décision",
      example: "Le dossier n'est pas lisible.",
    },
    dateEnvoi: {
      type: "string",
      format: "date-time",
      description: "Date d'envoi de la décision",
      example: "2023-11-05T16:00:00Z",
    },
  },
} as const;

export const statutDossierDeFaisabiliteSchema = {
  $id: "http://vae.gouv.fr/components/schemas/StatutDossierDeFaisabilite",
  type: "string",
  enum: [
    "EN_ATTENTE",
    "IRRECEVABLE",
    "RECEVABLE",
    "INCOMPLET",
    "COMPLET",
    "ARCHIVE",
    "ABANDONNE",
    "VAE_COLLECTIVE",
  ],
  description: "Statut pour filtrer les dossiers de faisabilité",
  example: "EN_ATTENTE",
} as const;

export const statutDossierDeValidationSchema = {
  $id: "http://vae.gouv.fr/components/schemas/StatutDossierDeValidation",
  type: "string",
  enum: ["EN_ATTENTE", "SIGNALE", "VERIFIE"],
  description: "Statut pour filtrer les dossiers de validation.\n",
  example: "VERIFIE",
} as const;

export const statutJurySchema = {
  $id: "http://vae.gouv.fr/components/schemas/StatutJury",
  type: "string",
  enum: ["PROGRAMME", "PASSE"],
  description: "Statut pour filtrer les jurys.\n",
  example: "PROGRAMME",
} as const;

export const informationJurySchema = {
  $id: "http://vae.gouv.fr/components/schemas/InformationJury",
  type: "object",
  properties: {
    candidatureId: {
      $ref: "http://vae.gouv.fr/components/schemas/CandidatureId",
    },
    statut: {
      $ref: "http://vae.gouv.fr/components/schemas/StatutJury",
    },
  },
} as const;

export const sessionJurySchema = {
  $id: "http://vae.gouv.fr/components/schemas/SessionJury",
  type: "object",
  properties: {
    date: {
      type: "string",
      format: "date",
      description: "Date de la session du jury",
      example: "2023-12-15",
    },
    heure: {
      type: "string",
      format: "time",
      description: "Heure de la session du jury",
      example: "14:30",
    },
    adresseSession: {
      type: "string",
      description: "Adresse où se tient la session",
      example: "876 rue de l'Université, 75007 Paris",
    },
    informationsSession: {
      type: "string",
      description: "Informations supplémentaires sur la session",
      example: "Se présenter 15 minutes avant le début de la session.",
    },
  },
} as const;

export const resultatSessionJurySchema = {
  $id: "http://vae.gouv.fr/components/schemas/ResultatSessionJury",
  type: "object",
  properties: {
    resultat: {
      $ref: "http://vae.gouv.fr/components/schemas/ResultatJury",
    },
    dateEnvoi: {
      type: "string",
      format: "date-time",
      description: "Date d'envoi du résultat du jury",
      example: "2023-10-01T10:00:00Z",
    },
    commentaire: {
      type: "string",
      description: "Informations supplémentaires sur le résultat",
      example: "Validation totale sous réserve de présentation de l’AFGSU.",
    },
    blocs: {
      type: "array",
      description: "Résultat enregistré par bloc de compétences",
      items: {
        $ref: "http://vae.gouv.fr/components/schemas/ResultatBloc",
      },
    },
  },
} as const;

export const resultatBlocSchema = {
  $id: "http://vae.gouv.fr/components/schemas/ResultatBloc",
  type: "object",
  required: ["competenceBlocId", "libelle", "estValide"],
  properties: {
    competenceBlocId: {
      type: "string",
      format: "uuid",
      description: "Identifiant interne du bloc de compétences",
      example: "3a1b9c7e-1234-4a2b-8c9d-0e1f2a3b4c5d",
    },
    code: {
      type: "string",
      description: "Code RNCP du bloc de compétences",
      example: "RNCP35830BC01",
      nullable: true,
    },
    libelle: {
      type: "string",
      description: "Libellé du bloc de compétences",
      example: "Accompagnement et soins de la personne",
    },
    estValide: {
      type: "boolean",
      description: "Le bloc de compétences est-il validé ?",
      example: true,
    },
  },
} as const;

export const resultatJurySchema = {
  $id: "http://vae.gouv.fr/components/schemas/ResultatJury",
  type: "string",
  enum: [
    "SUCCES_TOTAL_CERTIFICATION_COMPLETE",
    "SUCCES_TOTAL_CERTIFICATION_COMPLETE_SOUS_RESERVE",
    "SUCCES_PARTIEL_CERTIFICATION_COMPLETE",
    "SUCCES_TOTAL_CERTIFICATION_PARTIELLE",
    "SUCCES_PARTIEL_CERTIFICATION_PARTIELLE",
    "ECHEC",
    "CANDIDAT_EXCUSE",
    "CANDIDAT_ABSENT",
  ],
  description: "Résultat d'un jury.\n",
  example: "SUCCES_TOTAL_CERTIFICATION_COMPLETE_SOUS_RESERVE",
} as const;

export const decisionDossierDeFaisabiliteSchema = {
  $id: "http://vae.gouv.fr/components/schemas/DecisionDossierDeFaisabilite",
  type: "string",
  enum: ["IRRECEVABLE", "RECEVABLE", "INCOMPLET", "COMPLET", "EN_ATTENTE"],
  description: "Décision sur le dossier de faisabilité.",
  example: "INCOMPLET",
} as const;

export const genreSchema = {
  $id: "http://vae.gouv.fr/components/schemas/Genre",
  type: "string",
  enum: ["HOMME", "FEMME", "NON_SPECIFIE"],
  example: "FEMME",
  description: "Genre du candidat",
} as const;

export const dureeExperienceSchema = {
  $id: "http://vae.gouv.fr/components/schemas/DureeExperience",
  type: "string",
  enum: [
    "INCONNU",
    "MOINS_D_UN_AN",
    "ENTRE_UN_ET_TROIS_ANS",
    "PLUS_DE_TROIS_ANS",
    "PLUS_DE_CINQ_ANS",
    "PLUS_DE_DIX_ANS",
  ],
  description: "Durée de l'expérience",
  example: "ENTRE_UN_ET_TROIS_ANS",
} as const;

const schemas = [
  candidacyIdSchema,
  situationSchema,
  organismeSchema,
  contactSchema,
  typologieCandidatSchema,
  genreSchema,
  diplomeSchema,
  departementSchema,
  adresseSchema,
  candidatSchema,
  certificationSchema,
  candidatureSchema,
  typeDeDocumentSchemaDossierDeFaisabilite,
  typeDeDocumentDossierDeValidationSchema,
  fichierSchema,
  resultatJurySchema,
  statutJurySchema,
  informationJurySchema,
  sessionJurySchema,
  resultatSessionJurySchema,
  resultatBlocSchema,
  blocDeCompetenceSchema,
  dossierDeFaisabiliteSchema,
  statutDossierDeFaisabiliteSchema,
  decisionDossierDeFaisabiliteSchema,
  statutDossierDeValidationSchema,
  experienceSchema,
  decisionDossierDeValidationSchema,
  dossierDeFaisabiliteDecisionSchema,
  dossierDeValidationDecisionSchema,
  dossierDeValidationSchema,
  dureeExperienceSchema,
];

export const addSchemas = (fastify: FastifyInstance) => {
  for (const schema of schemas) {
    fastify.addSchema(schema);
  }
};
