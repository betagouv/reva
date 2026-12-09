-- AlterEnum
ALTER TYPE "PermissionVaeCollective" ADD VALUE 'MODIFIER_CATEGORIES_COHORTE';

COMMIT;

insert into
    role_permission_vae_collective (role, permission)
values
    ('ADMINISTRATEUR_PORTEUR_DE_PROJET', 'MODIFIER_CATEGORIES_COHORTE'),
    ('EDITEUR_COHORTE', 'MODIFIER_CATEGORIES_COHORTE');
