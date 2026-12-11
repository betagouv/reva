export const CategoriesList = ({
  categories,
}: {
  categories: { id: string; nom: string }[];
}) => (
  <ul className="fr-raw-list" data-testid="categories-list">
    {categories.map((categorie, index) => (
      <li
        key={categorie.id}
        className={`break-words px-4 py-2 font-medium border-0 border-b border-solid border-[var(--border-default-grey)] ${index === 0 ? "border-t" : ""}`}
      >
        {categorie.nom}
      </li>
    ))}
  </ul>
);
